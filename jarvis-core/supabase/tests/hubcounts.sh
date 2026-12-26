#!/usr/bin/env bash
# Real-Postgres proof for 0098: the Room's read counts what waits for each assistant once. Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./hubcounts.sh
#
# Proves: the answer is the same, field for field, as 0078's over a Room of 600 messages with assistants that checked in at different times, a talk
# and an ask set to Never, questions, answers, handoffs, requests and work; the old read built each waiting list many times over and the new one builds
# none; the rollback puts 0078's read back; and only the signed-in owner may call it.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=hubcounts_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
A=00000000-0000-0000-0000-00000000000a
as() { q -c "set role $1" -c "select set_config('request.jwt.claims', '{\"sub\":\"$A\",\"role\":\"$1\"}', false)" -c "$2" 2>&1 | tail -1; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0081*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q >/dev/null <<SQL
insert into agent_connection (owner_id, provider_key, display_name) select '$A', 'manual', 'Agent ' || g from generate_series(1, 6) g;
insert into agent_checkin (connection_id, owner_id, room_cursor, last_checkin_at, policy)
  select id, owner_id, case when n = 1 then null else now() - n * interval '20 hours' end, case when n = 2 then null else now() - n * interval '20 hours' end,
         case n when 3 then '{"talk":"never"}'::jsonb when 4 then '{"ask":"never","read":"never","coordinate":"never"}'::jsonb else '{}'::jsonb end
    from (select id, owner_id, row_number() over (order by display_name) n from agent_connection where owner_id = '$A' and display_name like 'Agent %') s
  on conflict (connection_id) do nothing;
insert into agent_room_message (owner_id, author_kind, author_connection, author_display, to_kind, to_connection, body, created_at)
  select '$A', 'agent', a.id, a.display_name, case when g % 7 = 0 then 'agent' else 'everyone' end, case when g % 7 = 0 then b.id end, repeat(md5(g::text) || ' ', 45), now() - (600 - g) * interval '10 minutes'
    from generate_series(1, 600) g
    join (select id, display_name, row_number() over (order by display_name) - 1 n from agent_connection where owner_id = '$A' and display_name like 'Agent %') a on a.n = g % 6
    join (select id, row_number() over (order by display_name) - 1 n from agent_connection where owner_id = '$A' and display_name like 'Agent %') b on b.n = (g + 1) % 6;
insert into work_item (owner_id, title, goal, next_owner, status) select '$A', 'Work ' || g, 'Done', 'agent ' || (g % 6 + 1), case when g % 5 = 0 then 'done' else 'ready' end from generate_series(1, 30) g;
insert into work_question (owner_id, asked_by_connection, asked_by, decision_maker, question, dedupe_key, alternatives, status, answered_at, answer_key)
  select '$A', c.id, c.display_name, 'Agent ' || (g % 6 + 1), 'Which ' || g, 'k' || g, '[{"key":"a","label":"A"},{"key":"b","label":"B"}]', case when g % 2 = 0 then 'answered' else 'queued' end, case when g % 2 = 0 then now() - g * interval '3 hours' end, case when g % 2 = 0 then 'a' end
    from generate_series(1, 24) g join (select id, display_name, row_number() over (order by display_name) n from agent_connection where owner_id = '$A' and display_name like 'Agent %') c on c.n = g % 6 + 1;
insert into work_handoff (owner_id, work_item_id, from_display, to_connection, objective, accept_by, status)
  select '$A', w.id, 'Agent 1', c.id, 'Take it', now() + interval '1 hour', 'offered'
    from (select id, row_number() over (order by title) n from work_item where owner_id = '$A' and title like 'Work %') w
    join (select id, row_number() over (order by display_name) n from agent_connection where owner_id = '$A' and display_name like 'Agent %') c on c.n = w.n where w.n <= 6;
insert into work_request (owner_id, connection_id, agent_display, request_id, operation, payload, payload_hash, status, decided_at)
  select '$A', c.id, c.display_name, 'r' || c.n, 'task.create', '{}', 'h', 'declined', now() - c.n * interval '15 hours'
    from (select id, display_name, row_number() over (order by display_name) n from agent_connection where owner_id = '$A' and display_name like 'Agent %') c;
analyze;
SQL
calls() { q -c "set track_functions = 'all'" -c "select pg_stat_reset()" >/dev/null
  q -c "set track_functions = 'all'" -c "select set_config('request.jwt.claims', '{\"sub\":\"$A\",\"role\":\"authenticated\"}', false)" -c "select agent_hub_overview() is null" >/dev/null; sleep 1
  q -c "select coalesce(sum(calls), 0) from pg_stat_user_functions where funcname = 'jarvis_hub_waiting'"; }
ms() { q -c "select set_config('request.jwt.claims', '{\"sub\":\"$A\",\"role\":\"authenticated\"}', false)" -c "select agent_hub_overview() is null" -c "explain (analyze, timing off, costs off) select agent_hub_overview()" | sed -n 's/^Execution Time: \([0-9]*\).*/\1/p'; }

old=$(as authenticated "select agent_hub_overview()"); was=$(calls); wasms=$(ms)
q -f "$here/../migrations/0098_hub_counts.sql" >/dev/null; q -f "$here/../migrations/0098_hub_counts.sql" >/dev/null
new=$(as authenticated "select agent_hub_overview()"); now=$(calls); nowms=$(ms)
check "the answer is the same, field for field" "$(echo "$old" | md5sum)" "$(echo "$new" | md5sum)"
check "and it is a real one: every count is above zero for somebody" "True" "$(echo "$new" | python3 -c "
import json,sys; a=[x['waiting'] for x in json.load(sys.stdin)['agents']]; print(all(any(w[k]>0 for w in a) for k in ('room','questions','answers','handoffs','requests','work')))")"
check "the old read built each waiting list more than once" yes "$([ "$was" -gt 7 ] && echo yes || echo "no: $was")"
check "the new read builds none" 0 "$now"
echo "     the read took $wasms ms before and $nowms ms after, for 600 messages"
check "a read with nobody signed in is refused" 1 "$(q -c "set role anon" -c "select agent_hub_overview()" 2>&1 | grep -c 'permission denied')"
check "the count is not for a browser to call" 1 "$(as authenticated "select jarvis_hub_counts('$A', '$A')" 2>&1 | grep -c 'permission denied')"
q -f "$here/../rollback/0098_hub_counts_down.sql" >/dev/null
check "the rollback puts 0078's read back" "$(echo "$old" | md5sum)" "$(as authenticated "select agent_hub_overview()" | md5sum)"
check "and takes the count away" 0 "$(q -c "select count(*) from pg_proc where proname = 'jarvis_hub_counts'")"
exit $fail
