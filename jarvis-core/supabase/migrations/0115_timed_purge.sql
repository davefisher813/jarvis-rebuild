-- 0115: THE TIMED PURGE (Dave's picks of 18 December 2026, M5 and R2).
-- Needs 0001 (item), 0044 (action, receipt_event, context_package, jarvis_is_server) and 0060 (item_change). Nothing later is needed,
-- and it runs after any of them. It reads 0116's receipt store when that is here.
--
--   M5  "Within 24 hours: block retrieval immediately. Purge live derived copies within 24 hours."
--   R2  "365 days: expire each resolved receipt 365 days after resolution."
--
-- WHAT FORGETTING ALREADY DOES. A thing HAiGEN remembers is one row of `item` (a `strand`, a `brain_memory`, a `learned_rule`), and
-- forgetting it deletes the row. From that moment the server can hand it to nobody, and 0060's own trigger blanks every value its
-- history held in the same statement. Nothing an assistant reads through the gateway ever carried one of these kinds.
--
-- WHAT WAS MISSING, AND IS HERE.
--   1. A mark that it was forgotten (`forgotten_item`: the id, the kind and the time, never a word). His other phone asks for the marks
--      (`forgotten_list`) and drops its own copy; without a mark a phone could only find out by reading the whole list again.
--   2. The copies that outlive the row. At the purge mark (7 days: Dave, 2 January 2027, "Keep my 7 days — change 0115's window to
--      7 days before running it." It was 12 hours, which ended a chat forget's Undo before R3's 7 days were up):
--        a. any value still standing in its history (`item_change`), blanked again;
--        b. the way back kept on a line of his conversation (`chat_message`, `provenance.ask.undo`), which holds the whole record so
--           that Undo can write it again: taken off, so that line no longer offers an Undo;
--        c. what was packed for an assistant (`context_package` whose manifest names it): its kept copy is deleted and it is revoked.
--      The Trash holds none of these kinds, so nothing is purged there, and the Trash's own 30 days are not touched.
--   3. A record of each purge: what kind of thing, how many, when (`purge_log`). Never content, never an id of his things.
--
-- A FORGET TAKEN BACK. Undo writes the record again under its own id; the mark goes with it and nothing is purged.
--
-- R2. Once a day's clock passes 365 days after a receipt was resolved:
--        a. a bare receipt in his conversations (R1: a `chat_message` row with `receipt: true`, what is left of a deleted line) is deleted;
--        b. the receipt rows of an action that ended (`receipt_event` of an `action` that is confirmed, failed or cancelled) are deleted.
--           An action whose outcome is not known is not resolved, and its rows stay;
--        c. 0116's reviewed marks and mail receipts, by its own function, when 0116 is here.
--      A line still standing in a conversation is his conversation, not a bare receipt, and is not touched.
--
-- The clock is ops/timed_purge_cron.sql (pg_cron is not in this chain). Until it runs nothing is purged or expired, and
-- forgotten_list still answers, because the marks are written by a trigger and need no clock.
-- Safe to run twice. Rollback: rollback/0115_timed_purge_down.sql. Proof: tests/timedpurge.sh.
begin;

do $$
declare missing text;
begin
  select string_agg(n, ', ') into missing
    from unnest(array['item', 'item_change', 'action', 'receipt_event', 'context_package']) n
   where to_regclass('public.' || n) is null;
  if missing is not null then
    raise exception '0115 stopped, nothing changed. Missing here: %. It needs 0001, 0044 and 0060.', missing;
  end if;
  if to_regclass('jarvis_private.context_snapshot') is null or to_regprocedure('public.jarvis_is_server()') is null then
    raise exception '0115 stopped, nothing changed. The substrate here is not as 0044 wrote it.';
  end if;
end $$;

-- The numbers, in one place. forget_hours is when the copies go: 168, his 7 days (2 January 2027, above), so the Undo of a forget lasts
-- as long as R3 says. forget_by_hours is M5's 24 as it was written; since that ruling it no longer bounds the purge, and no screen draws it.
create or replace function jarvis_purge_limits()
returns jsonb language sql immutable as $$
  select jsonb_build_object('forget_hours', 168, 'forget_by_hours', 24, 'receipt_days', 365, 'mark_days', 365, 'log_days', 730, 'live_seconds', 3600, 'list', 500);
$$;
-- What a forget is a forget OF: the kinds that are what HAiGEN remembers about him.
create or replace function jarvis_forget_kinds()
returns text[] language sql immutable as $$ select array['strand', 'brain_memory', 'learned_rule']; $$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE THREE TABLES. Service only. No column can hold a word of his: ids, short codes, numbers and times.

create table if not exists forgotten_item (
  owner_id uuid not null,
  item_id uuid not null,
  entity_type text not null check (entity_type ~ '^[a-z_]{1,40}$'),
  forgotten_at timestamptz not null default now(),
  purged_at timestamptz,
  primary key (owner_id, item_id)
);
create index if not exists forgotten_item_due_idx on forgotten_item (forgotten_at) where purged_at is null;

create table if not exists purge_log (
  id bigint generated always as identity primary key,
  owner_id uuid,
  what text not null check (what in ('history', 'undo', 'package', 'bare_receipt', 'action_receipt', 'reviewed_mark', 'mail_receipt', 'forget_mark')),
  n integer not null check (n > 0),
  at timestamptz not null default now()
);
create index if not exists purge_log_owner_idx on purge_log (owner_id, at desc);

create table if not exists jarvis_purge_clock (
  id integer primary key check (id = 1),
  last_tick_at timestamptz,
  ticks bigint not null default 0
);
insert into jarvis_purge_clock (id) values (1) on conflict (id) do nothing;

alter table forgotten_item enable row level security;
alter table purge_log enable row level security;
alter table jarvis_purge_clock enable row level security;
revoke all on table forgotten_item, purge_log, jarvis_purge_clock from public, anon, authenticated;
grant all on table forgotten_item, purge_log, jarvis_purge_clock to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE MARK. Written in the statement that forgets, whoever forgets and by whichever door; taken off by the statement that puts it back.

create or replace function jarvis_forget_mark()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.entity_type = any (jarvis_forget_kinds()) then
      insert into forgotten_item (owner_id, item_id, entity_type, forgotten_at) values (old.owner_id, old.id, old.entity_type, now())
      on conflict (owner_id, item_id) do update set forgotten_at = excluded.forgotten_at, purged_at = null, entity_type = excluded.entity_type;
    end if;
    return old;
  end if;
  if new.entity_type = any (jarvis_forget_kinds()) then
    delete from forgotten_item where owner_id = new.owner_id and item_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function jarvis_forget_mark() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.item'::regclass and tgname = 'item_forget_mark' and not tgisinternal) then
    create trigger item_forget_mark after insert or delete on item for each row execute function jarvis_forget_mark();
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- WHAT HIS OTHER PHONE ASKS. The ids he has forgotten, newest first, so a phone that still holds a copy drops it. Ids and times only.

create or replace function forgotten_list(p_since timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'sign in first' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true, 'at', now(),
    'by_hours', (jarvis_purge_limits()->>'forget_by_hours')::int,
    'live', coalesce((select c.last_tick_at > now() - make_interval(secs => (jarvis_purge_limits()->>'live_seconds')::int) from jarvis_purge_clock c where c.id = 1), false),
    'ids', coalesce((select jsonb_agg(x.item_id order by x.forgotten_at desc) from (
        select f.item_id, f.forgotten_at from forgotten_item f
         where f.owner_id = v_owner and (p_since is null or f.forgotten_at > p_since)
         order by f.forgotten_at desc limit (jarvis_purge_limits()->>'list')::int) x), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- THE PURGE. Handed the moment it looks from, so a proof never waits on a clock. One forgotten thing at a time, each in its own block:
-- one that cannot be purged is left for the next look and never stops the others.

create or replace function jarvis_purge_note(p_owner uuid, p_what text, p_n integer, p_at timestamptz)
returns void language sql security definer set search_path = public as $$
  insert into purge_log (owner_id, what, n, at) select p_owner, p_what, p_n, p_at where coalesce(p_n, 0) > 0;
$$;
revoke all on function jarvis_purge_note(uuid, text, integer, timestamptz) from public, anon, authenticated;

create or replace function timed_purge(p_now timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_now timestamptz := coalesce(p_now, now());
  lim jsonb := jarvis_purge_limits();
  f record; o record;
  n integer; v_id text;
  forgot integer := 0; history integer := 0; undo integer := 0; packages integer := 0; failed integer := 0;
  bare integer := 0; acts integer := 0; marks integer := 0; more jsonb := '{}'::jsonb;
begin
  if not jarvis_is_server() then raise exception 'server only' using errcode = '42501'; end if;
  update jarvis_purge_clock set last_tick_at = clock_timestamp(), ticks = ticks + 1 where id = 1;

  -- M5: the copies of what he forgot.
  for f in select * from forgotten_item
            where purged_at is null and forgotten_at <= v_now - make_interval(hours => (lim->>'forget_hours')::int)
            order by forgotten_at limit 500 for update skip locked loop
    begin
      v_id := f.item_id::text;
      -- Back since, by another road than the trigger saw: it is not forgotten, and the mark goes.
      if exists (select 1 from item i where i.id = f.item_id and i.owner_id = f.owner_id) then
        delete from forgotten_item where owner_id = f.owner_id and item_id = f.item_id;
        continue;
      end if;
      update item_change set before = null, after = null, erased_at = coalesce(erased_at, v_now)
       where owner_id = f.owner_id and item_id = f.item_id and (before is not null or after is not null or erased_at is null) and op <> 'delete';
      get diagnostics n = row_count; history := history + n; perform jarvis_purge_note(f.owner_id, 'history', n, v_now);

      update item set data = data #- '{provenance,ask,undo}'
       where owner_id = f.owner_id and entity_type = 'chat_message'
         and position(v_id in coalesce(data #>> '{provenance,ask,undo}', '')) > 0;
      get diagnostics n = row_count; undo := undo + n; perform jarvis_purge_note(f.owner_id, 'undo', n, v_now);

      delete from jarvis_private.context_snapshot s using context_package p
       where s.package_id = p.id and p.owner_id = f.owner_id
         and exists (select 1 from jsonb_array_elements(p.manifest) e where e->>'resource_id' = v_id);
      update context_package p set status = case when status = 'active' then 'revoked' else status end, purged_at = coalesce(purged_at, v_now)
       where p.owner_id = f.owner_id and (p.purged_at is null or p.status = 'active')
         and exists (select 1 from jsonb_array_elements(p.manifest) e where e->>'resource_id' = v_id);
      get diagnostics n = row_count; packages := packages + n; perform jarvis_purge_note(f.owner_id, 'package', n, v_now);

      update forgotten_item set purged_at = v_now where owner_id = f.owner_id and item_id = f.item_id;
      forgot := forgot + 1;
    exception when others then
      failed := failed + 1;
    end;
  end loop;
  -- An account that is gone left marks behind when its rows went: ids of nothing, taken out.
  delete from forgotten_item g where not exists (select 1 from auth.users u where u.id = g.owner_id);
  delete from purge_log l where l.owner_id is not null and not exists (select 1 from auth.users u where u.id = l.owner_id);
  -- A mark long purged has told every phone that will ever ask.
  delete from forgotten_item where purged_at is not null and purged_at <= v_now - make_interval(days => (lim->>'mark_days')::int);

  -- R2: resolved receipts, 365 days on. A bare receipt was resolved when its line was written (`ts`; the row's own time when that cannot be read).
  for o in select i.owner_id, count(*)::int as k from item i
            where i.entity_type = 'chat_message' and i.data->>'receipt' = 'true'
              and jarvis_purge_when(i.data->>'ts', i.created_at) <= v_now - make_interval(days => (lim->>'receipt_days')::int)
            group by i.owner_id loop
    delete from item i where i.owner_id = o.owner_id and i.entity_type = 'chat_message' and i.data->>'receipt' = 'true'
       and jarvis_purge_when(i.data->>'ts', i.created_at) <= v_now - make_interval(days => (lim->>'receipt_days')::int);
    get diagnostics n = row_count; bare := bare + n; perform jarvis_purge_note(o.owner_id, 'bare_receipt', n, v_now);
  end loop;
  -- An action that ended was resolved at its last receipt.
  for o in select a.owner_id, array_agg(a.id) as ids from action a
            where a.state in ('confirmed', 'failed', 'cancelled')
              and exists (select 1 from receipt_event r where r.action_id = a.id)
              and (select max(r.occurred_at) from receipt_event r where r.action_id = a.id) <= v_now - make_interval(days => (lim->>'receipt_days')::int)
            group by a.owner_id loop
    delete from receipt_event r where r.owner_id = o.owner_id and r.action_id = any (o.ids);
    get diagnostics n = row_count; acts := acts + n; perform jarvis_purge_note(o.owner_id, 'action_receipt', n, v_now);
  end loop;
  -- 0116's own store, by its own rule, when it is here.
  if to_regprocedure('public.jarvis_receipts_expire(timestamp with time zone)') is not null then
    execute 'select public.jarvis_receipts_expire($1)' into more using v_now;
    marks := coalesce((more->>'reviewed_mark')::int, 0) + coalesce((more->>'mail_receipt')::int, 0);
  end if;

  delete from purge_log where at <= v_now - make_interval(days => (lim->>'log_days')::int);
  return jsonb_build_object('ok', true, 'at', v_now, 'forgotten', forgot, 'history', history, 'undo', undo, 'package', packages, 'failed', failed,
    'bare_receipt', bare, 'action_receipt', acts, 'store', marks);
end;
$$;

-- A time written as text by the app, read without ever failing the purge.
create or replace function jarvis_purge_when(p_text text, p_else timestamptz)
returns timestamptz language plpgsql immutable as $$
begin
  if p_text is null or p_text !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' then return p_else; end if;
  return p_text::timestamptz;
exception when others then return p_else;
end;
$$;

-- What was purged for him, as counts: the page that says so reads this. Never content.
create or replace function purge_summary()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'sign in first' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true,
    'live', coalesce((select c.last_tick_at > now() - make_interval(secs => (jarvis_purge_limits()->>'live_seconds')::int) from jarvis_purge_clock c where c.id = 1), false),
    'waiting', (select count(*) from forgotten_item f where f.owner_id = v_owner and f.purged_at is null),
    'purged', coalesce((select jsonb_object_agg(x.what, x.n) from (select l.what, sum(l.n)::int as n from purge_log l where l.owner_id = v_owner group by l.what) x), '{}'::jsonb),
    'last_at', (select max(l.at) from purge_log l where l.owner_id = v_owner));
end;
$$;

revoke all on function jarvis_purge_limits(), jarvis_forget_kinds(), jarvis_purge_when(text, timestamptz) from public, anon;
revoke all on function forgotten_list(timestamptz), purge_summary(), timed_purge(timestamptz) from public, anon, authenticated;
grant execute on function jarvis_purge_limits(), jarvis_forget_kinds(), jarvis_purge_when(text, timestamptz) to authenticated, service_role;
grant execute on function forgotten_list(timestamptz), purge_summary() to authenticated, service_role;
grant execute on function timed_purge(timestamptz) to service_role;

commit;
