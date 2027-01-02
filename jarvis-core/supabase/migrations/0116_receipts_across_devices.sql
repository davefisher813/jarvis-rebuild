-- 0116: RECEIPTS, REVIEWED MARKS AND THE GRANT, THE SAME ON EVERY DEVICE (Dave's picks of 18 December 2026: W1, G2, and the mail receipts).
-- Needs 0044 (jarvis_is_server). Nothing later is needed, and it runs after anything. 0115's clock expires what is here when both
-- are applied; without 0115 each account's own old rows are still cleared whenever it writes.
--
--   W1  "Include each result until its receipt is opened or explicitly marked reviewed. Opening Today changes nothing."
--       Which results he has reviewed was kept on the phone he reviewed them on, so his other phone showed them all again.
--       `receipt_mark`: the receipt's id, when, and how (opened or marked). The first review of a receipt stands.
--   Mail receipts. A mail move he made (archive, trash) could be taken back for 24 hours from While You Were Away, on that one tab
--       of that one phone. `mail_receipt`: which move, when, and the ids of the messages. Never a subject, a sender or a word.
--   G2  "One assistant × account × workspace × action. New workspaces require their own grant."
--       The one grant still kept only on a phone is the free inbox grant (G3: task adds, moves and completions; G4: 30 days; G5: five
--       changes). `owner_grant` holds it for the account, keyed as the pick says, and counts its uses in one place, so two phones
--       cannot each spend five. The migration gives nobody a grant: a row exists only when the signed-in owner gives one.
--
-- Nothing here widens what anyone may do. grant_use can only say no more often than a phone alone would: it answers yes while the
-- owner's own grant is live and under its five, and never otherwise. No assistant connection can call any function in this file.
-- Every table is service only, read and written through the functions below, which act for auth.uid() and nobody else.
-- Safe to run twice. Rollback: rollback/0116_receipts_across_devices_down.sql. Proof: tests/receiptmarks.sh.
begin;

do $$
begin
  if to_regprocedure('public.jarvis_is_server()') is null then
    raise exception '0116 stopped, nothing changed. jarvis_is_server() is not here. It needs 0044.';
  end if;
end $$;

-- The numbers, in one place. The grant's two are his picks G4 and G5.
create or replace function jarvis_receipt_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('mark_days', 365, 'mail_hours', 24, 'grant_days', 30, 'grant_changes', 5, 'batch', 200, 'read', 500, 'ahead_seconds', 300);
$$;
-- What a grant may be FOR. A closed list: his ruling of 18 December names one thing an assistant may do without asking.
create or replace function jarvis_grant_actions()
returns text[] language sql immutable as $$ select array['inbox_task']; $$;

create table if not exists receipt_mark (
  owner_id uuid not null references auth.users (id) on delete cascade,
  receipt_id text not null check (receipt_id ~ '^[A-Za-z0-9:_.-]{1,80}$'),
  reviewed_at timestamptz not null,
  how text not null check (how in ('opened', 'marked')),
  saved_at timestamptz not null default now(),
  primary key (owner_id, receipt_id)
);
create index if not exists receipt_mark_saved_idx on receipt_mark (owner_id, saved_at);

create table if not exists mail_receipt (
  owner_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[0-9]{10,16}:(archive|trash)$'),
  op text not null check (op in ('archive', 'trash')),
  message_ids text[] not null check (cardinality(message_ids) between 1 and 200),
  at timestamptz not null,
  saved_at timestamptz not null default now(),
  primary key (owner_id, key)
);

create table if not exists owner_grant (
  owner_id uuid not null references auth.users (id) on delete cascade,
  assistant text not null check (assistant ~ '^[a-z0-9_:-]{1,64}$'),
  workspace text not null check (workspace ~ '^[a-z0-9_:-]{1,64}$'),
  action text not null check (action ~ '^[a-z_]{1,40}$'),
  given_at timestamptz not null,
  until_at timestamptz not null,
  ended_at timestamptz,
  uses integer not null default 0 check (uses >= 0),
  revision integer not null default 1,
  primary key (owner_id, assistant, workspace, action)
);
create table if not exists owner_grant_use (
  owner_id uuid not null references auth.users (id) on delete cascade,
  use_id uuid not null,
  assistant text not null, workspace text not null, action text not null,
  revision integer not null,
  at timestamptz not null default now(),
  primary key (owner_id, use_id)
);

alter table receipt_mark enable row level security;
alter table mail_receipt enable row level security;
alter table owner_grant enable row level security;
alter table owner_grant_use enable row level security;
revoke all on table receipt_mark, mail_receipt, owner_grant, owner_grant_use from public, anon, authenticated;
grant all on table receipt_mark, mail_receipt, owner_grant, owner_grant_use to service_role;

create or replace function jarvis_receipt_owner()
returns uuid language plpgsql stable as $$
declare v uuid := auth.uid();
begin
  if v is null or coalesce(auth.role(), '') <> 'authenticated' then raise exception 'sign in first' using errcode = '42501'; end if;
  return v;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- W1: THE REVIEWED MARKS.

-- [{id, at, how}], up to 200 at a time. A mark already here keeps its first time and its first how. A time from a phone's clock is
-- believed only between the year this rule keeps a mark and five minutes ahead of now.
create or replace function receipt_marks_put(p_marks jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner(); lim jsonb := jarvis_receipt_limits(); taken integer := 0; m jsonb; v_at timestamptz;
begin
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) > (lim->>'batch')::int then
    return jsonb_build_object('ok', false, 'code', 'BAD_MARKS');
  end if;
  for m in select * from jsonb_array_elements(p_marks) loop
    continue when jsonb_typeof(m) <> 'object' or coalesce(m->>'id', '') !~ '^[A-Za-z0-9:_.-]{1,80}$';
    begin v_at := (m->>'at')::timestamptz; exception when others then v_at := null; end;
    v_at := least(coalesce(v_at, now()), now() + make_interval(secs => (lim->>'ahead_seconds')::int));
    continue when v_at <= now() - make_interval(days => (lim->>'mark_days')::int);
    insert into receipt_mark (owner_id, receipt_id, reviewed_at, how)
    values (v_owner, m->>'id', v_at, case when m->>'how' = 'opened' then 'opened' else 'marked' end)
    on conflict (owner_id, receipt_id) do update set reviewed_at = least(receipt_mark.reviewed_at, excluded.reviewed_at), saved_at = receipt_mark.saved_at
      where excluded.reviewed_at < receipt_mark.reviewed_at;
    taken := taken + 1;
  end loop;
  -- His own marks past their year go as he writes, clock or no clock (R2).
  delete from receipt_mark where owner_id = v_owner and reviewed_at <= now() - make_interval(days => (lim->>'mark_days')::int);
  return jsonb_build_object('ok', true, 'taken', taken, 'at', now());
end;
$$;

-- His marks saved since `p_since` (the server's own `at` from the last read), newest first.
create or replace function receipt_marks_read(p_since timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner(); lim jsonb := jarvis_receipt_limits();
begin
  return jsonb_build_object('ok', true, 'at', now(), 'marks', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.receipt_id, 'at', x.reviewed_at, 'how', x.how) order by x.saved_at desc) from (
      select r.receipt_id, r.reviewed_at, r.how, r.saved_at from receipt_mark r
       where r.owner_id = v_owner and (p_since is null or r.saved_at > p_since)
         and r.reviewed_at > now() - make_interval(days => (lim->>'mark_days')::int)
       order by r.saved_at desc limit (lim->>'read')::int) x), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE MAIL RECEIPTS. Ids only. A move is one row, named by when it was made and what it was, so the same move sent twice is one row.

create or replace function mail_receipts_put(p_key text, p_op text, p_ids text[], p_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner(); lim jsonb := jarvis_receipt_limits(); v_ids text[];
begin
  select array_agg(distinct x) into v_ids from unnest(coalesce(p_ids, '{}')) x where x ~ '^[A-Za-z0-9_.:-]{1,80}$';
  if p_key is null or p_key !~ '^[0-9]{10,16}:(archive|trash)$' or p_op is null or p_key not like '%:' || p_op or v_ids is null or cardinality(v_ids) > 200
     or p_at is null or p_at > now() + make_interval(secs => (lim->>'ahead_seconds')::int) or p_at <= now() - make_interval(hours => (lim->>'mail_hours')::int) then
    return jsonb_build_object('ok', false, 'code', 'BAD_RECEIPT');
  end if;
  insert into mail_receipt (owner_id, key, op, message_ids, at) values (v_owner, p_key, p_op, v_ids, p_at)
  on conflict (owner_id, key) do nothing;
  delete from mail_receipt where owner_id = v_owner and at <= now() - make_interval(hours => (lim->>'mail_hours')::int);
  return jsonb_build_object('ok', true);
end;
$$;

-- A message taken back, or settled some other way, leaves every move of his that named it. A move with none left is gone.
create or replace function mail_receipts_drop(p_ids text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner(); n integer;
begin
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 500 then return jsonb_build_object('ok', false, 'code', 'BAD_RECEIPT'); end if;
  delete from mail_receipt where owner_id = v_owner and message_ids <@ p_ids;
  update mail_receipt set message_ids = (select array_agg(x) from unnest(message_ids) x where not x = any (p_ids))
   where owner_id = v_owner and message_ids && p_ids;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'changed', n);
end;
$$;

create or replace function mail_receipts_read()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner(); lim jsonb := jarvis_receipt_limits();
begin
  return jsonb_build_object('ok', true, 'at', now(), 'jobs', coalesce((
    select jsonb_agg(jsonb_build_object('key', r.key, 'op', r.op, 'ids', to_jsonb(r.message_ids), 'at', r.at) order by r.at desc)
      from mail_receipt r where r.owner_id = v_owner and r.at > now() - make_interval(hours => (lim->>'mail_hours')::int)), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- G2: THE GRANT. One row for one assistant, in one workspace, for one action, of one account.

create or replace function jarvis_grant_json(g owner_grant)
returns jsonb language sql stable as $$
  select jsonb_build_object('assistant', g.assistant, 'workspace', g.workspace, 'action', g.action, 'given_at', g.given_at, 'until', g.until_at,
    'ended', g.ended_at is not null, 'uses', g.uses, 'revision', g.revision,
    'live', g.ended_at is null and g.until_at > now(),
    'left', case when g.ended_at is null and g.until_at > now() then greatest(0, (jarvis_receipt_limits()->>'grant_changes')::int - g.uses) else 0 end);
$$;

create or replace function grant_read()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner();
begin
  return jsonb_build_object('ok', true, 'at', now(), 'days', (jarvis_receipt_limits()->>'grant_days')::int, 'changes', (jarvis_receipt_limits()->>'grant_changes')::int,
    'grants', coalesce((select jsonb_agg(jarvis_grant_json(g) order by g.assistant, g.workspace, g.action) from owner_grant g where g.owner_id = v_owner), '[]'::jsonb));
end;
$$;

-- He gives it: 30 days from now, its count at nothing (G4: "Renewal requires a fresh review", so giving it again is a new grant).
create or replace function grant_give(p_assistant text, p_workspace text, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner(); lim jsonb := jarvis_receipt_limits(); g owner_grant;
begin
  if coalesce(p_assistant, '') !~ '^[a-z0-9_:-]{1,64}$' or coalesce(p_workspace, '') !~ '^[a-z0-9_:-]{1,64}$' or not coalesce(p_action, '') = any (jarvis_grant_actions()) then
    return jsonb_build_object('ok', false, 'code', 'BAD_GRANT');
  end if;
  insert into owner_grant (owner_id, assistant, workspace, action, given_at, until_at)
  values (v_owner, p_assistant, p_workspace, p_action, now(), now() + make_interval(days => (lim->>'grant_days')::int))
  on conflict (owner_id, assistant, workspace, action) do update
    set given_at = excluded.given_at, until_at = excluded.until_at, ended_at = null, uses = 0, revision = owner_grant.revision + 1
  returning * into g;
  return jsonb_build_object('ok', true, 'grant', jarvis_grant_json(g));
end;
$$;

-- He takes it back. Nothing is left live, on any device.
create or replace function grant_end(p_assistant text, p_workspace text, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner(); g owner_grant;
begin
  update owner_grant set ended_at = coalesce(ended_at, now()), revision = revision + 1
   where owner_id = v_owner and assistant = p_assistant and workspace = p_workspace and action = p_action and ended_at is null
  returning * into g;
  if not found then return jsonb_build_object('ok', true, 'grant', null); end if;
  return jsonb_build_object('ok', true, 'grant', jarvis_grant_json(g));
end;
$$;

-- One change under the grant. Yes only while it is live and under its five; the same use asked twice is one use. No is the answer for
-- everything else, a grant that is not there included: the caller then asks him, as it would with no grant.
create or replace function grant_use(p_assistant text, p_workspace text, p_action text, p_use uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_owner uuid := jarvis_receipt_owner(); lim jsonb := jarvis_receipt_limits(); g owner_grant; had owner_grant_use;
begin
  if p_use is null then return jsonb_build_object('ok', false, 'code', 'BAD_GRANT'); end if;
  select * into g from owner_grant where owner_id = v_owner and assistant = p_assistant and workspace = p_workspace and action = p_action for update;
  if not found then return jsonb_build_object('ok', true, 'allowed', false, 'why', 'none', 'grant', null); end if;
  select * into had from owner_grant_use where owner_id = v_owner and use_id = p_use;
  if found then
    return jsonb_build_object('ok', true, 'allowed', had.revision = g.revision and g.ended_at is null and had.assistant = p_assistant and had.workspace = p_workspace and had.action = p_action,
      'why', 'again', 'grant', jarvis_grant_json(g));
  end if;
  if g.ended_at is not null then return jsonb_build_object('ok', true, 'allowed', false, 'why', 'ended', 'grant', jarvis_grant_json(g)); end if;
  if g.until_at <= now() then return jsonb_build_object('ok', true, 'allowed', false, 'why', 'expired', 'grant', jarvis_grant_json(g)); end if;
  if g.uses >= (lim->>'grant_changes')::int then return jsonb_build_object('ok', true, 'allowed', false, 'why', 'spent', 'grant', jarvis_grant_json(g)); end if;
  insert into owner_grant_use (owner_id, use_id, assistant, workspace, action, revision) values (v_owner, p_use, p_assistant, p_workspace, p_action, g.revision);
  update owner_grant set uses = uses + 1 where owner_id = v_owner and assistant = p_assistant and workspace = p_workspace and action = p_action returning * into g;
  return jsonb_build_object('ok', true, 'allowed', true, 'why', 'live', 'grant', jarvis_grant_json(g));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- WHAT THE CLOCK CLEARS (0115's timed_purge calls this when both are here). Counts only.

create or replace function jarvis_receipts_expire(p_now timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_now timestamptz := coalesce(p_now, now()); lim jsonb := jarvis_receipt_limits(); o record; marks integer := 0; mail integer := 0; n integer;
  noted boolean := to_regprocedure('public.jarvis_purge_note(uuid, text, integer, timestamp with time zone)') is not null;
begin
  if not jarvis_is_server() then raise exception 'server only' using errcode = '42501'; end if;
  for o in select owner_id, count(*)::int as k from receipt_mark where reviewed_at <= v_now - make_interval(days => (lim->>'mark_days')::int) group by owner_id loop
    delete from receipt_mark where owner_id = o.owner_id and reviewed_at <= v_now - make_interval(days => (lim->>'mark_days')::int);
    get diagnostics n = row_count; marks := marks + n;
    if noted then execute 'select public.jarvis_purge_note($1, $2, $3, $4)' using o.owner_id, 'reviewed_mark', n, v_now; end if;
  end loop;
  for o in select owner_id, count(*)::int as k from mail_receipt where at <= v_now - make_interval(hours => (lim->>'mail_hours')::int) group by owner_id loop
    delete from mail_receipt where owner_id = o.owner_id and at <= v_now - make_interval(hours => (lim->>'mail_hours')::int);
    get diagnostics n = row_count; mail := mail + n;
    if noted then execute 'select public.jarvis_purge_note($1, $2, $3, $4)' using o.owner_id, 'mail_receipt', n, v_now; end if;
  end loop;
  -- A grant that ended or ran out a year ago, and its uses, say nothing anyone will ask.
  delete from owner_grant_use u where u.at <= v_now - make_interval(days => (lim->>'mark_days')::int);
  delete from owner_grant g where coalesce(g.ended_at, g.until_at) <= v_now - make_interval(days => (lim->>'mark_days')::int);
  return jsonb_build_object('reviewed_mark', marks, 'mail_receipt', mail);
end;
$$;

revoke all on function jarvis_receipt_limits(), jarvis_grant_actions(), jarvis_receipt_owner(), jarvis_grant_json(owner_grant) from public, anon;
revoke all on function receipt_marks_put(jsonb), receipt_marks_read(timestamptz), mail_receipts_put(text, text, text[], timestamptz), mail_receipts_drop(text[]), mail_receipts_read(),
  grant_read(), grant_give(text, text, text), grant_end(text, text, text), grant_use(text, text, text, uuid), jarvis_receipts_expire(timestamptz) from public, anon, authenticated;
grant execute on function jarvis_receipt_limits(), jarvis_grant_actions(), jarvis_receipt_owner(), jarvis_grant_json(owner_grant) to authenticated, service_role;
grant execute on function receipt_marks_put(jsonb), receipt_marks_read(timestamptz), mail_receipts_put(text, text, text[], timestamptz), mail_receipts_drop(text[]), mail_receipts_read(),
  grant_read(), grant_give(text, text, text), grant_end(text, text, text), grant_use(text, text, text, uuid) to authenticated;
grant execute on function jarvis_receipts_expire(timestamptz) to service_role;

commit;
