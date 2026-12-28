# The intake, the database side (0093)

Dave, 24 December 2026: "when an agent goes into HAiGEN there's a handful of things it automatically does initially, right away."

Files: `jarvis-core/supabase/migrations/0093_intake.sql`, `rollback/0093_intake_down.sql`, `ops/intake_day_on.sql`, proof
`tests/intake.sh` (270 checks on a local Postgres 16). **Not applied live.** Nothing here was run against a real project. It needs 0078 and 0084 (with 0075 and 0076
under them) and nothing later: it runs the same with or without 0089 to 0092.

The database only hands over rows, keeps the answers, and holds his switch, his clock and each assistant's lines. What repeats
when, what is late and what clashes is worked out by the app's own code (`jarvis-app/src/intake/build.ts`), not in SQL.
Nothing in 0093 writes to `item` or to any work table, and no function in it deletes, completes, sends or widens a permission.

## What each function returns

For the gateway (service role only). Each runs `jarvis_hub_agent` first and hands back its refusal unchanged
(`{"error":"SCOPE_DENIED"}`, `CONNECTION_REVOKED`, `ADMIN_AI_DISABLED`).

| Function | Returns |
| --- | --- |
| `intake_rows(p_owner, p_connection)` | `{"blocked":"read"}` when his read tier is Never. `{"blocked":"day"}` when he has not given this assistant his day. Otherwise `{version, as_of, timezone, zone_from, items, more, waiting, answers, section}`. Reads only. |
| `intake_answer(p_owner, p_connection, p_key, p_rev, p_disposition, p_reason, p_until)` | `{"ok":true,"key","disposition"}`. `{"ok":false,"held_by","disposition"}` when another assistant has that revision. `{"error":"POLICY_NEVER"}` when read is Never or the day is not given. `{"error":"INVALID_PAYLOAD","detail":"key"\|"rev"\|"disposition"\|"reason"\|"until"}`. |
| `intake_section_set(p_owner, p_connection, p_lines)` | `{"ok":true,"lines":n}`, or `{"error":"INVALID_PAYLOAD","detail":"lines"\|"line"}`. Six lines at most, each one line of 1 to 160 characters. Allowed whatever his switch says: it reads nothing. |

For Dave, signed in (authenticated only, always his own rows):

| Function | Returns |
| --- | --- |
| `owner_clock_set(p_timezone)` | `{"ok":true}`, or `{"ok":false,"error":"INVALID_PAYLOAD"}` for a name the server does not know. |
| `intake_grant_set(p_connection, p_day)` | `{"ok":true,"day":"free"\|"never"}`, or `{"ok":false,"error":"INVALID_PAYLOAD"\|"NOT_FOUND"\|"AUTH_REQUIRED"}`. |
| `intake_digest()` | `{raised:[{key, rev, by, reason, at}], more, sections:[{connection, name, lines}], grants:[{connection, name, day}]}`. Raised is oldest first, 50 at most, and `more` says when it was cut. Marks nothing. |
| `intake_digest_dismiss(p_key, p_rev default null)` | `{"ok":true}`, or `{"ok":false,"error":"NOT_FOUND"}`. Out of his view only. The record is not touched. |

### What is in the rows

- `items`: `{id, type, rev, updated_at, data}`, newest change first, 1500 at most, `more` true when cut.
  - Open tasks. Never a bill. A reminder (a task whose `reminder` is an object) comes as type `reminder` whatever `done` says.
  - Events that repeat and are not over (`until` empty, unreadable, or yesterday or later). One-off events dated from yesterday to
    two days out. A date that is not a real `YYYY-MM-DD` day is skipped and never an error.
  - Waiting rows whose status is open or not written. They carry no area, so a private area cannot hide one.
  - Days are counted on the server's UTC date. The window is a day wide on each side so his own today is inside it.
- `rev` is the row's `updated_at` in microseconds since 1970, as text. For a question, a request or a flag it is the time it was made.
- `data` is a whitelist, in `intake_data()`. Task: text, due, recurrence, lastDone, category, projectId, priority, slips, and
  `blockedBy.since` alone. Reminder: text, category, done, and thirteen named fields of `reminder`. Event: title, date, start, end,
  category, recurrence, until, days, interval, exdates, location, travelMin, bufferMin, zone. Waiting: title, waitingFor,
  counterpartyDisplay, startedAt, followUpOn. Notes, goals, projects, money and health are not rows at all.
- Private areas: a record is left out when its category, extraCategories, categoryIds or tags names a private area, when its project
  is in one, or (a task) when its event is hidden. Turning the area's switch off brings them back.
- `waiting`: `{key, kind, rev, at, title}` for open questions put to Dave, requests waiting on his OK, and open flags other than
  `unacknowledged` and `send_*` (the same three rules as 0092). The title is one line, 160 characters at most.
- `answers`: `{key, rev, disposition, by, mine, until, expires_at, answered_at}` for every answer that still stands.
- `timezone`: his own (`zone_from` owner), else the one he set for this assistant when it is not UTC (`assistant`), else null.

### The answers

One row per finding, the last answer given. The first assistant on a revision has it. Looking holds for 30 minutes, later holds
until its time (30 days at most), raised, handled and no action hold for good. Not mine and unavailable are kept and shown but
hold nobody, so another assistant can take the finding. The assistant that has it may change its own answer. Any other revision
replaces. A reason is one line of 200 characters at most, and no action and unavailable need one.

### His switch

`intake_grant` holds free or never per assistant, and no row reads never. **0093 writes no row.** After it, every assistant of
every account reads never, his included: `intake_rows` answers `{"blocked":"day"}` and `intake_answer` answers `POLICY_NEVER`.
Dave, 24 December 2026: "how much power the app and the agents have is the USER'S setting", and "I don't want to fucking decide
that for people." His level is never the default for other people.

A person turns it on for an assistant themselves (`intake_grant_set`, signed in). Dave's own assistants are turned on once, by his
order, with `ops/intake_day_on.sql`. That is an order for one account, not a default.

`ops/intake_day_on.sql`, for ONE account, chosen by sign-in email in one marked place at the top:

- Every assistant that account has at that moment and has not removed gets free. An assistant that already has a row is left as
  it is, so a Never he chose is never written over. No other account is read or changed.
- It stops with `intake_day_on stopped, nothing changed.` and a reason when the marked place is unchanged or holds no email, when
  no account signs in with that email, when more than one does, or when 0093 is not there.
- It prints one line per assistant he has not removed: name and day.
- The second run changes nothing. A later run does give free to an assistant added since, so it is run once.

A rollback drops the table. Applying 0093 again gives nothing to anyone: there is no refill to lose and none is made. His
assistants read never until the ops script is run again, or he turns each on himself.

## Applying it (Alfred)

1. Paste `jarvis-core/supabase/migrations/0093_intake.sql` from main into the SQL Editor and run it once. It is one transaction.
   If something it needs is missing it stops with `0093 stopped, nothing changed.` and names it.
2. It adds four tables (`owner_clock`, `intake_section`, `intake_finding`, `intake_grant`) and eighteen functions. It alters no
   existing table, replaces no existing function and writes no row.
3. Run the verify query below. `given_his_day` must read 0.
4. Paste `jarvis-core/supabase/ops/intake_day_on.sql` into the SQL Editor. In the editor only, put Dave's sign-in email between
   the quotes in the one marked place at the top, and run it once. **Never save the file with his email in it, and never put his
   email or id in the repo.** It must print one line per assistant he has not removed, each with `free`:

   ```
   name   | day
   -------+------
   <one of his assistants> | free
   ...
   ```

   A `never` on a line means that assistant already had a row saying never, and the script left it. If it stops, it says why and
   has changed nothing. Run the verify query again: `given_his_day` is now the number of lines it printed with `free`.
5. Record the migration, the way 0074 to 0078 were (`AGENT-HUB-APPLY.md`, step 3). It writes one row, and nothing if the table is
   not there. The ops script is not a migration and is not recorded:

```sql
do $$
begin
  if to_regclass('supabase_migrations.schema_migrations') is null then
    raise notice 'no schema_migrations table: nothing to record';
    return;
  end if;
  insert into supabase_migrations.schema_migrations (version, name) values ('0093', 'intake') on conflict (version) do nothing;
end $$;
```

To undo step 4: he sets Never on the assistant's page. Or, for all of his at once, in the editor, with his user id from
`auth.users` typed there and never saved: `delete from public.intake_grant where owner_id = '<his user id>';`

## Verify (read-only)

```sql
select (select count(*) from pg_class where relname in ('owner_clock','intake_section','intake_finding','intake_grant') and relkind = 'r' and relrowsecurity) as tables,
       (select count(*) from pg_policies where tablename in ('owner_clock','intake_section','intake_finding','intake_grant')) as policies,
       (select count(*) from pg_proc where proname like 'intake\_%' or proname = 'owner_clock_set') as functions,
       has_function_privilege('service_role', 'intake_rows(uuid,uuid)', 'execute') as gateway_reads,
       has_function_privilege('authenticated', 'intake_rows(uuid,uuid)', 'execute') as browser_reads,
       has_function_privilege('authenticated', 'intake_digest()', 'execute') as owner_reads,
       has_table_privilege('authenticated', 'intake_finding', 'select') as browser_table,
       (select count(*) from intake_grant where day = 'free') as given_his_day,
       (select count(*) from agent_connection) as assistants;
```

Expected right after 0093, one row: `4 | 0 | 18 | t | f | t | f | 0 | N`, where N is how many assistants every account has
between them. `given_his_day` is 0 because the migration gives it to nobody. After `ops/intake_day_on.sql` it is the number of his
assistants the script printed with `free`. The proof runs this query as written, before the ops script (there it reads 0 and 6).

## 0105: two more fields (27 December 2026)

Run `jarvis-core/supabase/migrations/0105_intake_repeats.sql` in the SQL Editor. It needs 0093, changes one function (`intake_data`, the list of
fields), and stops with "0105 stopped, nothing changed" if what is there is not 0093's. No table, no grant, no switch. Safe to run twice.
Then, read only:

```sql
select intake_data('event', '{"title":"x","nth":[1]}'::jsonb) ? 'nth' as event_nth,
       (intake_data('reminder', '{"text":"x","reminder":{"time":"08:00","until":"2027-06-01"}}'::jsonb)->'reminder') ? 'until' as reminder_until,
       has_function_privilege('authenticated', 'intake_rows(uuid,uuid)', 'execute') as browser_reads;
```

Expected: `t | t | f`. Then record it: `insert into supabase_migrations.schema_migrations (version, name) values ('0105', 'intake_repeats') on conflict (version) do nothing;`
APPLIED LIVE: Alfred ran it in the live project's SQL Editor on 28 December 2026, on Dave's word at 8:09 that morning, and Supabase answered "Success. No rows returned". That is his report; the chat seat has no way to read that database and did not check it. Rollback: `rollback/0105_intake_repeats_down.sql`. Proof: `tests/intakerepeats.sh` (15 checks, local Postgres).

## Rollback

`jarvis-core/supabase/rollback/0093_intake_down.sql`. It drops the four tables and the eighteen functions and nothing else. Every
answer, his time zone, each assistant's lines and every switch go with it. Safe to run twice. The proof runs it, checks that
`continuity_checkin`, `agent_hub_tier` and `agent_hub_overview` still answer, applies forward again, sees every assistant blocked,
and runs the ops script again to turn his back on.

## Not proven here, and known limits

- Live. The proof is a local Postgres with a stand-in for Supabase's roles. PostgREST calling these functions is not proven.
- The ops script is proven with `psql` as the database's own superuser. The SQL Editor running it is not proven. It leaves the
  email in a setting (`intake_day_on.email`) on that one database connection until the connection closes.
- Supabase keeps sign-in emails in lower case. The script compares in lower case, so the capitals typed do not matter.
- `delete_owned` (0066) does not name `intake_finding` or `owner_clock`. They go when the `auth.users` row goes. A wipe that keeps
  the account keeps them. `intake_section` and `intake_grant` go with the assistant.
- `intake_finding` is never pruned. An answer for a record that is later deleted stays, and `answers` hands over all of them.
- One row per finding means one answer is remembered. If two assistants each say not mine, each sees the other's and is shown
  the finding again.
- A revision is compared, never ordered: an assistant holding an older revision can replace an answer given on a newer one.
- Nothing sets `seen_at` yet. The column is there and is cleared with `dismissed_at`.
- A time zone his phone knows and the server's zone list does not is refused, and the rows then carry no zone.
- The proof lays its dates from the clock when it starts. A run that crosses midnight UTC can fail on the day edges.
