-- Migration 0100: one guarded door for everything a mailbox read writes (26 December 2026).
-- Additive; rollback in rollback/0100_email_read_guard_down.sql. NOT APPLIED by the session that wrote it.
--
-- What was wrong. A mailbox read takes seconds: it asks Gmail what changed, fetches those messages, and writes them. Two can run at once (the
-- hourly clock and the open app, two devices), and the write takes whatever comes last. An older read landing after a newer one puts back a
-- message he had already moved. While every read was all or nothing the next one repaired that. Once a read may keep a part and carry on from
-- there (which a large backlog needs: Gmail gives about 300 message reads a minute), it can stay wrong until the message changes again. The
-- same goes for Load More and for a search, which write what they fetched and never move the place to read from.
--
-- What this adds:
--   email_account.sync_version  moves whenever anything a read depends on moves: the state, the sign-in, the place to read from, the crawl,
--                               the freshness, the pause. And with every write the door accepts, so of two reads that began together only the
--                               first to arrive is kept. A read takes it BEFORE it asks Gmail anything, and hands it back with what it wrote.
--   email_account.sync_read     the messages past the place to read from that were already read, and up to which history record. It is what
--                               lets one Gmail change that covers more messages than one call may read be finished over several calls. It is
--                               written in the same transaction as those messages, and it goes when the sign-in changes or the read completes.
--   email_sync_guarded          the one door. In one transaction, under the account's row lock: is the version the one this read began with,
--                               and is the mailbox neither paused nor disconnected? If not, MOVED, and nothing at all is written. If so, it
--                               hands the work to the functions of 0065 and 0071, unchanged, which already hold every other rule.
--
-- A sign-in moves the version even when the mailbox was connected already (the trigger on google_tokens.granted_at): the account is an
-- address, and the address may be another mailbox since. A renewed access token is not a sign-in and moves nothing.
--
-- The app works with or without this file. Without it, email_coverage_state answers no sync_version and the app reads as it did before.

-- Not the row's own revision (0044): that moves on every touch, and opening one message touches the account.
alter table email_account add column if not exists sync_version bigint not null default 0;
alter table email_account add column if not exists sync_read jsonb;

create or replace function jarvis_email_account_version()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  -- Read by name, so rolling back an earlier migration that owns one of these columns leaves ordinary updates working.
  facts constant text[] := array['state', 'connected_at', 'disconnected_at', 'cursor', 'last_sync_at', 'sync_state', 'sync_epoch', 'coverage_crawl', 'verified_through_at', 'sync_read'];
  n jsonb := to_jsonb(new);
  o jsonb := to_jsonb(old);
begin
  if exists (select 1 from unnest(facts) k where n -> k is distinct from o -> k) then
    new.sync_version := old.sync_version + 1;
  end if;
  return new;
end;
$$;
drop trigger if exists email_account_version on email_account;
create trigger email_account_version before update on email_account for each row execute function jarvis_email_account_version();

-- A new grant from Google. What was read under the last one is not remembered as read.
create or replace function jarvis_email_signin_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) -> 'granted_at') is not distinct from (to_jsonb(old) -> 'granted_at') then return new; end if;
  update email_account set sync_version = sync_version + 1, sync_read = null where owner_id = new.user_id and address = lower(new.email);
  return new;
end;
$$;
drop trigger if exists google_tokens_signin_version on google_tokens;
create trigger google_tokens_signin_version after insert or update on google_tokens for each row execute function jarvis_email_signin_version();

-- 0065's facts, with the version and what was already read.
create or replace function jarvis_coverage_json(a email_account)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'account_id', a.id, 'sync_state', a.sync_state, 'sync_epoch', a.sync_epoch, 'coverage_start', a.coverage_start,
    'verified_through_at', a.verified_through_at, 'last_sync_at', a.last_sync_at, 'cursor', a.cursor, 'crawl', a.coverage_crawl,
    'sync_version', a.sync_version, 'read', coalesce(a.sync_read, '{}'::jsonb));
$$;

-- p_kind says what the read brings:
--   append   messages from Load More or a search. Nothing else moves.
--   begin    a new crawl of the window (p_place: the mailbox's clock), as email_coverage_begin.
--   page     one crawl page (p_args: epoch, label, page, next, removed), as email_coverage_page.
--   part     some of the changes since the place to read from. p_place is how far it is settled (null: no further), p_read what was read past it.
--            The mailbox is catching up; the freshness does not move.
--   all      every change since the place. p_place is the new cursor. Current, as email_sync_apply with email_coverage_checked, or, with a
--            crawl open, email_coverage_complete.
--   failed   what went wrong (p_args: error, reauth), as email_sync_failed. A late error from an older read says nothing about the mailbox now.
-- Answers {error: MOVED, state} when the mailbox is no longer as this read found it, and then nothing was written.
create or replace function email_sync_guarded(p_owner uuid, p_account uuid, p_version bigint, p_kind text, p_messages jsonb default '[]', p_removed text[] default '{}',
                                              p_place text default null, p_read jsonb default '{}', p_args jsonb default '{}')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a email_account%rowtype;
  r jsonb;
begin
  if not jarvis_is_server() then raise exception 'server only' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('append', 'begin', 'page', 'part', 'all', 'failed') then return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'kind'); end if;
  if jsonb_typeof(coalesce(p_read, '{}'::jsonb)) <> 'object' then return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'read'); end if;
  if length(coalesce(p_place, '')) > 64 or (p_kind in ('begin', 'all') and coalesce(length(p_place), 0) = 0) then return jsonb_build_object('error', 'INVALID_PAYLOAD', 'detail', 'place'); end if;
  select * into a from email_account where id = p_account and owner_id = p_owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_version is null or a.sync_version <> p_version or a.state = 'disconnected' or a.sync_state is not distinct from 'paused' then
    return jsonb_build_object('error', 'MOVED', 'state', jarvis_coverage_json(a));
  end if;

  if p_kind = 'failed' then
    return email_sync_failed(p_owner, p_account, p_args ->> 'error', coalesce((p_args ->> 'reauth')::boolean, false));
  elsif p_kind = 'begin' then
    r := email_coverage_begin(p_owner, p_account, p_place, array(select jsonb_array_elements_text(p_args -> 'labels')), (p_args ->> 'days')::integer);
  elsif p_kind = 'page' then
    r := email_coverage_page(p_owner, p_account, (p_args ->> 'epoch')::integer, p_args ->> 'label', p_args ->> 'page', p_args ->> 'next', p_messages, p_removed);
  elsif p_kind = 'all' and a.coverage_crawl is not null then
    r := email_coverage_complete(p_owner, p_account, a.sync_epoch, p_messages, p_removed, p_place);
  elsif p_kind = 'all' then
    if a.verified_through_at is null then return jsonb_build_object('error', 'NOT_LISTED', 'state', jarvis_coverage_json(a)); end if;
    r := email_sync_apply(p_owner, p_account, p_messages, p_removed, p_place, true);
    if not r ? 'error' then perform email_coverage_checked(p_owner, p_account, a.sync_epoch, true); end if;
  else
    -- A part of a crawl's last step only once every label is listed, like its completion.
    if p_kind = 'part' and exists (select 1 from jsonb_each(coalesce(a.coverage_crawl -> 'labels', '{}'::jsonb)) l where not coalesce((l.value ->> 'done')::boolean, false)) then
      return jsonb_build_object('error', 'NOT_LISTED', 'state', jarvis_coverage_json(a));
    end if;
    r := email_sync_apply(p_owner, p_account, p_messages, p_removed, null, false);
  end if;
  if r ? 'error' then return r; end if;

  if p_kind = 'part' then
    update email_account
       set cursor = case when coverage_crawl is null then coalesce(p_place, cursor) else cursor end,
           coverage_crawl = case when coverage_crawl is null or p_place is null then coverage_crawl else jsonb_set(coverage_crawl, '{history_id}', to_jsonb(p_place)) end,
           sync_read = nullif(coalesce(p_read, '{}'::jsonb), '{}'::jsonb), sync_state = 'catching_up'
     where id = p_account;
  elsif p_kind = 'all' then
    update email_account set sync_read = null where id = p_account and sync_read is not null;
  end if;
  -- Load More and a search move no fact about the mailbox, and still change what is in the cache.
  update email_account set sync_version = sync_version + 1 where id = p_account and sync_version = p_version;
  select * into a from email_account where id = p_account;
  return jsonb_build_object('upserted', coalesce(r -> 'upserted', '0'::jsonb), 'removed', coalesce(r -> 'removed', '0'::jsonb), 'last_sync_at', a.last_sync_at, 'state', jarvis_coverage_json(a));
end;
$$;

revoke all on function jarvis_email_account_version() from public, anon, authenticated;
revoke all on function jarvis_email_signin_version() from public, anon, authenticated;
revoke all on function email_sync_guarded(uuid, uuid, bigint, text, jsonb, text[], text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function email_sync_guarded(uuid, uuid, bigint, text, jsonb, text[], text, jsonb, jsonb) to service_role;
