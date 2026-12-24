# A send is seen before he sees it fail (0091)

Built 24 December 2026 for Astra's 10/10 spec, item 05 ("See failures before Dave does"). Not applied live yet. Nothing here has touched
the live database.

## What is recorded

One trail per thing his phone sends, under the id the phone already gave it: a Room message (`room`), a line to HAiGEN (`chat`), and one
per drop of the Room's live channel (`live`). A trail holds:

- **Steps**, as milliseconds from the tap: `tap`, `local` (written to the phone), `shown` (his words stand in the thread), `try` (a try on
  the network began), `server` (saved), `drawn` (the Room draws it from its own read), `failed`, `stuck`, `gone` (taken back, or given back
  to him).
- **A count of tries, and a reason code**: the app's own codes (`UNAVAILABLE`, `NOT_FOUND`, `SAVE_REFUSED`, `OFFLINE`, a channel status).
  Anything that is not a short code in capitals is stored as `OTHER`.
- **Where the time went**: `local_ms` (tap to the phone's write), `network_ms` (last try to the save), `model_ms` (the AI's lane, from
  the ask to its answer, its own network included; chat only, and only on turns that reach the model).
- **The Room message it became** (`msg`, an id), so the trail meets the delivery record of 0083.

**No message body, no recipient name, no file name, ever.** In the app a reason and a server id are types only `code()` and `serverId()`
can make, `mark` checks them again at run time, and what leaves the phone is built field by field from numbers (`box/trace.ts`, `wire`).
In the database the table has three text columns, each held to a pattern or a list, and `send_trace_put` refuses any row with a key it
does not know. Proof: `box/trace.test.ts` ("a trail cannot carry a word of his"), `tests/sendtrace.sh`.

The phone keeps its last 200 under `haigen.trace.v1:` plus the account. It reports when the app is open and online: two seconds after a
tap, then at most once in 30 seconds, 50 rows a call. A database without 0091 is asked once per app open and not again. The tap's time on
the server is the server's clock less the age the phone gives, so the phone's clock is never trusted.

## What raises a flag

`send_trace_watch()` runs each minute and raises ONE flag per incident through 0084's `agent_flag` (`jarvis_flag_raise`, the same one
open flag per owner, kind and subject). It writes a flag only when it is new or says something new.

| Flag | When | It says (in `detail`, which no screen draws) |
|---|---|---|
| `send_stuck`, subject the lane | something is not saved 60 seconds after its tap | `step=server code=UNAVAILABLE lane=room id=... tries=2 open=1` |
| `send_failing`, subject `sends` | 3 or more sends failed for one owner inside 10 minutes | `failed=3 step=server code=... lane=... id=...` |
| `send_probe_failed`, subject `probe` | the probe post did not go | `step=grants code=NOT_GRANTED` |
| `send_watch_overdue`, subject `watch` or `probe` | the watch has not run for 3 minutes, or the probe for 15 | `step=watch code=NOT_RUNNING` |

`step` is the step that never happened: `local`, `try`, `server`, or `subscribe` for the live channel. **Recovery:** `send_stuck` clears
when the stuck send itself is saved, or a later send in the same lane is; `send_failing` clears when a send after the last failure is
saved. The resolved flag stays as the record.

**60 seconds, not 120.** The order said 120. The watch runs each minute, so a 120 second limit is seen between 2 and 3 minutes after the
tap, which misses the pass-when ("detect within two minutes"). At 60 the worst case is 30 seconds for the phone's report, then the limit,
then the next watch: two minutes. The number is `stuck_seconds` in `send_trace_limits()`.

A send that failed and went back into his box is still unsent, so it stays flagged until something is saved after it or a day has passed.
Words he took back before anything failed are nobody's failure.

## The probe: what it does and what it does not

`send_trace_synthetic()`, every five minutes, in the database only:

1. `room_post_once`, `room_post`, `agent_room_message` and `agent_room_delivery` are there.
2. `authenticated` may run `room_post_once` and `send_trace_put`.
3. Where the realtime publication exists, `agent_room_message` is in it.
4. A post by an owner nobody is (`send_trace_probe_owner()`), twice under one key, inside a subtransaction that is always rolled back:
   the post is saved, and the second call answers with the first. Nothing is committed: no message, no delivery record, no ring.

It does **not** cover: the network between his phone and the server, PostgREST, the gateway (`/api/agent`, `/mcp`), realtime actually
delivering, the fan-out to an assistant's seat (the probe owner has no assistant), or an assistant receiving anything. A probe from
outside, through the real front door, would cover those and is not built.

## The monitor is watched

`room_watchdog_tick()` (0084's clock, every 5 seconds) now ends by asking `send_trace_guard()`. The tick that was in force is kept whole
as `jarvis_watchdog_before_0091` and called first; the guard runs inside its own block and cannot fail the tick. A watch that has not run
for 3 minutes, or was never started, raises `send_watch_overdue`, which `room_state()` carries like any flag. `send_trace_health()` is the
same reading for anyone who asks. `room_state()` itself is not replaced. 0084's heartbeat table holds exactly one row by its own check,
so the monitor keeps its own (`send_trace_monitor`) in the same shape. If pg_cron itself stops, both clocks stop, and the line his phone
already draws for that ("Problem Checks Have Stopped") is the signal.

## On his phone

Nothing new is drawn. The four kinds are rows of `agent_flag`, so `room_state()` returns them, and `hub/agentState.ts` leaves them out of
Needs a Look: his own thread already says a message has not sent, with Try Again. **A build from before this one does not know the kinds
and would draw a blank Needs a Look line with Got It, so deploy the app first.** That they stay off his phone is the team's call inside his
24 December ruling (power and interruption are settings, and no basic question of this kind goes back to him): a second notice of a thing
his thread already shows is noise. They are for whoever keeps the app running.

## Not covered, plainly

- **Nobody is pinged.** A flag is a row. Alfred or an assistant has to read it (the queries below). No gateway method hands flags to an
  assistant, and nothing posts to the Room about one.
- **A phone that cannot reach the server reports nothing**, and the server cannot tell that from a quiet evening. The trail is still on
  the phone and goes up when it is back.
- **A broken subscription** is seen only for the Room's live channel, while the Room is open and the app visible (`useRoomRefresh`:
  the drop, the status as its code, up again or the Room closed). The other realtime channels are not traced. When the phone stops
  reporting a drop for two minutes the flag clears, and the row says whether the channel ever came back (`server`) or not.
- **The receiving side's render** (an assistant's runtime drawing or reading the message) is not recorded. The assistant's receipt is
  0083's `acked_at`, joined by id below.
- **The final effect** of what a message asked for (0084's `work_effect`) has its own key and is not joined to a send.
- **For a line to HAiGEN, `server` is the conversation's store answering saved.** `shown` is the thread's commit with his words in it,
  not the paint.
- **Typing time is not measured here**, and no screen shows `summary()` yet.

## Alfred's steps

APPLIED LIVE by Alfred on 24 December 2026, with its clock: the first watch and probe were clean and no flag was open. The steps, kept for a rebuild:

Deploy the app first (see "On his phone"). 0090 must be applied: 0091 stops without `room_post_once`.

**1. Apply.** Paste `jarvis-core/supabase/migrations/0091_send_trace.sql` from main into the SQL Editor and run it once. It is one
transaction and safe to run twice. "0091 stopped, nothing changed" means just that: send back the whole line, and do not edit the file.
If a later migration or a rollback puts its own `room_watchdog_tick` back (0085's rollback does), run 0091 again; `watchdog_watches_it`
below reads false until then.

**2. The clock, straight after.** Paste and run `jarvis-core/supabase/ops/send_trace_cron.sql`. It schedules the watch each minute and
the probe every five, runs each once, and answers `clocks = 2` with a health reading where `watch.overdue` is false and `probe.ok` is
true. Left for more than 3 minutes without it, the watchdog raises `send_watch_overdue`; the first watch clears it.

**3. Verify (reads only).** One row, seven columns, all true:

```sql
select
  (select relrowsecurity from pg_class where oid = 'send_trace'::regclass) as trail_is_owner_only,
  has_table_privilege('authenticated', 'send_trace', 'select') and not has_table_privilege('authenticated', 'send_trace', 'insert')
    and not has_table_privilege('authenticated', 'send_trace', 'update') as browser_reads_never_writes,
  has_function_privilege('authenticated', 'send_trace_put(jsonb)', 'execute')
    and not has_function_privilege('anon', 'send_trace_put(jsonb)', 'execute') as report_is_signed_in_only,
  not has_function_privilege('authenticated', 'send_trace_watch()', 'execute')
    and not has_function_privilege('authenticated', 'send_trace_synthetic()', 'execute') as watch_is_server_only,
  (select pg_get_constraintdef(oid) ~ 'send_stuck' and pg_get_constraintdef(oid) ~ 'send_failing' and pg_get_constraintdef(oid) ~ 'send_probe_failed'
      and pg_get_constraintdef(oid) ~ 'send_watch_overdue' from pg_constraint where conrelid = 'agent_flag'::regclass and conname = 'agent_flag_kind_check') as flags_take_the_four_kinds,
  (select prosrc ~ 'send_trace_guard' and prosrc ~ 'jarvis_watchdog_before_0091' from pg_proc where oid = 'room_watchdog_tick()'::regprocedure)
    and to_regprocedure('jarvis_watchdog_before_0091()') is not null as watchdog_watches_it,
  not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'send_trace'
                 and data_type in ('text', 'character varying') and column_name not in ('id', 'kind', 'reason')) as no_column_for_words;
```

After the clock, `select send_trace_health();` reads `"overdue": false` twice and `"ok": true`.

**4. Record.**

```sql
insert into supabase_migrations.schema_migrations (version, name) values ('0091', 'send_trace') on conflict (version) do nothing;
```

**5. Roll back, if ever needed.** Stop the two clocks (the line is at the top of the file), run
`jarvis-core/supabase/rollback/0091_send_trace_down.sql`, then `delete from supabase_migrations.schema_migrations where version = '0091';`.
The watchdog is the function it was, word for word. The trails and 0091's own flags are removed. No message and no other flag is touched.

## Reading it

What is open now, for everyone (service role):

```sql
select owner_id, kind, subject, detail, raised_at, times from agent_flag where kind like 'send\_%' and resolved_at is null order by raised_at;
```

One hour of sends, each with the Room message it became and every assistant's receipt of it:

```sql
select t.id, t.kind, t.steps, t.tries, t.reason, t.local_ms, t.network_ms, t.model_ms, t.settled,
       m.id as message, d.connection_id, d.delivered_at, d.acked_at, d.answered_at
  from send_trace t
  left join agent_room_message m on m.owner_id = t.owner_id and (m.id = t.msg or m.client_key = t.id or m.client_key like t.id || ':%')
  left join agent_room_delivery d on d.message_id = m.id
 where t.tapped_at > now() - interval '1 hour'
 order by t.tapped_at desc;
```

Proof: `jarvis-core/supabase/tests/sendtrace.sh`, `jarvis-app/src/box/trace.test.ts`, `jarvis-app/src/hub/agentState.test.tsx`.
