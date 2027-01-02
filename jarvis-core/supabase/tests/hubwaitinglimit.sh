#!/usr/bin/env bash
# Real-Postgres proof for 0109: a check-in is handed the newest 50 Room messages it has not seen and a count of the rest. Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./hubwaitinglimit.sh
#
# Proves: with 0078 alone a check-in builds every message since the cursor; with 0109 it builds 50, the newest, oldest first, and says how many
# older ones it left out; a short backlog is handed whole with nothing left out; every other key is the same as 0078's; talk set to Never still
# hands nothing; the check-in moves the cursor to the newest message, so the next one starts clean; 0098's count still counts every one; the
# function is still not a browser's to call; the migration runs twice; and the rollback puts 0078's text back.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=hubwaitinglimit_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
A=00000000-0000-0000-0000-00000000000a
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0081*|009[0-79]*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
q >/dev/null <<SQL
insert into agent_connection (owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject)
  select '$A', 'manual', 'Agent ' || g, 'connected', 'https', '{read_context,propose}', now(), 'help_me', 'subject-' || g from generate_series(1, 4) g;
insert into agent_checkin (connection_id, owner_id, room_cursor, last_checkin_at, policy)
  select id, owner_id, case n when 1 then null when 2 then now() - interval '95 minutes' else null end, null,
         case n when 3 then '{"talk":"never"}'::jsonb else '{}'::jsonb end
    from (select id, owner_id, row_number() over (order by display_name) n from agent_connection where owner_id = '$A' and display_name like 'Agent %') s
  on conflict (connection_id) do nothing;
insert into agent_room_message (owner_id, author_kind, author_connection, author_display, to_kind, body, created_at)
  select '$A', 'agent', a.id, a.display_name, 'everyone', 'message ' || g, now() - (300 - g) * interval '10 minutes'
    from generate_series(1, 300) g, (select id, display_name from agent_connection where owner_id = '$A' and display_name = 'Agent 4') a;
insert into work_item (owner_id, title, goal, next_owner, status) select '$A', 'Work ' || g, 'Done', 'agent 1', 'ready' from generate_series(1, 3) g;
SQL
c() { q -c "select id from agent_connection where owner_id = '$A' and display_name = 'Agent $1'"; }
C1=$(c 1); C2=$(c 2); C3=$(c 3); C4=$(c 4)
w() { q -c "select $2 from (select jarvis_hub_waiting('$A', '$1') j) s"; }

check "0078 alone builds every message since the cursor" 300 "$(w "$C1" "jsonb_array_length(j->'room')")"
rest_before=$(w "$C1" "md5((j - 'room')::text)")
q -f "$here/../migrations/0109_hub_waiting_limit.sql" >/dev/null; q -f "$here/../migrations/0109_hub_waiting_limit.sql" >/dev/null
check "with 0109 it builds 50" 50 "$(w "$C1" "jsonb_array_length(j->'room')")"
check "and says how many older ones were left out" 250 "$(w "$C1" "j->>'room_more'")"
check "the 50 are the newest" "message 251" "$(w "$C1" "j->'room'->0->>'body'")"
check "oldest first, as before" "message 300" "$(w "$C1" "j->'room'->49->>'body'")"
check "a short backlog is handed whole" 10 "$(w "$C2" "jsonb_array_length(j->'room')")"
check "with nothing left out" 0 "$(w "$C2" "j->>'room_more'")"
check "talk set to Never still hands nothing" "0 0" "$(w "$C3" "jsonb_array_length(j->'room') || ' ' || (j->>'room_more')")"
check "its own messages are still not handed to their author" "0 0" "$(w "$C4" "jsonb_array_length(j->'room') || ' ' || (j->>'room_more')")"
check "every other key is 0078's" "$rest_before" "$(w "$C1" "md5((j - 'room' - 'room_more')::text)")"
check "0098's count still counts every one" 300 "$(q -c "select jarvis_hub_counts('$A', '$C1')->>'room'")"
check "a check-in answers with the page" "50 250" "$(q -c "set role service_role" -c "select set_config('request.jwt.claims', '{\"sub\":\"$A\",\"role\":\"service_role\"}', false)" -c "select jsonb_array_length(j->'room') || ' ' || (j->>'room_more') from (select continuity_checkin('$A', '$C1') j) s" | tail -1)"
check "a check-in moves the cursor to the newest, so the next one starts clean" "0 0" "$(w "$C1" "jsonb_array_length(j->'room') || ' ' || (j->>'room_more')")"
check "the function is not a browser's to call" 1 "$(q -c "set role authenticated" -c "select jarvis_hub_waiting('$A', '$C2')" 2>&1 | grep -c 'permission denied')"
q -f "$here/../rollback/0109_hub_waiting_limit_down.sql" >/dev/null
check "the rollback puts 0078's text back" "10 false" "$(w "$C2" "jsonb_array_length(j->'room') || ' ' || (j ? 'room_more')")"
exit $fail
