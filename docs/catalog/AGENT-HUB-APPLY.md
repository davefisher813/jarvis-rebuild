# Applying 0078 (the hub), and recording 0074 to 0078

**Done (Alfred, 19 December, about 5:44 PM):** steps 1 to 3 ran in the SQL Editor at main 868dfbc2. Step 2 returned six rows,
all true; step 3's select returned the five rows 0074 to 0078. Step 4, the keys, is open and is Alfred's.

For Alfred, 19 December 2026. Written after Alfred's report that 0074 to 0077 ran clean in the JARVIS project's SQL Editor
(ref roonancpktqigdndrumo) at main 1542bacc. Those four files have not changed since (checked: no diff from 1542bacc to main).

Nothing here has been run by the code seat. This session cannot reach the JARVIS database, so the steps below are for whoever
holds it.

## Why 0078 comes before the keys

The gateway checks Dave's tier for the calling assistant on every method (step 4c, `agent_hub_tier`, from 0078). Without 0078 the
check cannot be read, and the gateway fails closed: every agent call answers "unavailable". That is on purpose (an assistant is
never let through when its tier cannot be read). So the order is: 0078 first, then the keys. A key minted before 0078 is applied
does nothing until it is.

## Step 1: apply 0078

Paste `jarvis-core/supabase/migrations/0078_agent_hub.sql` from main, exactly as written, into the SQL Editor and run it once.

- It only adds: two new tables (`agent_room_message`, `agent_checkin`) and new functions. It alters no existing table, and
  reads, changes or deletes no existing row. With no backups on the free plan, that is the property that matters.
- One paste runs as one statement batch, so a failure part way leaves nothing behind.
- It is safe to run twice (`if not exists`, `create or replace`, policies dropped before they are made).
- Undo, if ever needed: `jarvis-core/supabase/rollback/0078_agent_hub_down.sql` drops only what 0078 made.
- Proof before it was handed over: 75 checks on real Postgres (`tests/hub.sh`), with 0074 to 0077 under it, and those four
  phases' own tests still passing with 0078 on top.

## Step 2: check it (read-only)

```sql
select 'agent_room_message' as part, to_regclass('public.agent_room_message') is not null as present
union all select 'agent_checkin', to_regclass('public.agent_checkin') is not null
union all select 'agent_hub_tier', exists (select 1 from pg_proc where proname = 'agent_hub_tier')
union all select 'continuity_checkin', exists (select 1 from pg_proc where proname = 'continuity_checkin')
union all select 'room_post', exists (select 1 from pg_proc where proname = 'room_post')
union all select 'agent_hub_overview', exists (select 1 from pg_proc where proname = 'agent_hub_overview');
```

Six rows, all `true`.

## Step 3: record 0074 to 0078 as applied

Run after step 2 shows all true. It writes only to `supabase_migrations.schema_migrations`, adds a row only where none exists,
and writes nothing if that table is not there (then the check `select` after it errors, which only means there is nothing to record).

```sql
do $$
begin
  if to_regclass('supabase_migrations.schema_migrations') is null then
    raise notice 'no schema_migrations table: nothing to record';
    return;
  end if;
  insert into supabase_migrations.schema_migrations (version, name)
  values ('0074', 'agent_continuity'), ('0075', 'agent_coordination'), ('0076', 'agent_execution'),
         ('0077', 'agent_verification'), ('0078', 'agent_hub')
  on conflict (version) do nothing;
end $$;

select version, name from supabase_migrations.schema_migrations where version between '0074' and '0078' order by version;
```

Five rows back. One thing to know: the repo's migrations are numbered (`0074_...`), not timestamped, and the repo has no
Supabase CLI project, so nothing here runs `supabase db push`. The rows are a record for people, not a guard the repo relies on.
The October package (`PACKAGE-2026-10-31.md`) found earlier migrations pasted through the editor with no rows either; this does
not backfill those.

## Step 4: the keys

Alfred's lane. A connection becomes callable only through `agent_connection_verify` (service role), which stores the key's hash.

## What the app does at each point

- Now (0074 to 0077 live, 0078 not): the Hub's work board should read live data (not checked from here: this session cannot reach the database). The Room's row says "Opens Once Your Assistants Are
  Connected" and each assistant's page says its hub groups open then. No agent call gets through (step 4c above).
- After step 1: the Room opens, and Dave can set each assistant's tiers and check-in rhythm and see what waits for it.
- After step 4: an assistant can check in, read and post in the Room, and use every Phase 1 to 4 method its tiers allow.
