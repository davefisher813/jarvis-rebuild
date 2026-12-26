#!/usr/bin/env bash
# Real-Postgres proof for 0082 (the Room's job cards). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./roomjobs.sh
#
# Proves: room_jobs answers only its owner; waiting is every pending request, newest first; settled is every request settled in the
# last 36 hours (done, failed, undone, declined, stale), newest first, an older one and an unsettled one left out; a stored Undo rides
# back exactly as written; no signed-out caller, anon or service role reads it; nothing is written; the rollback removes it.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=roomjobs_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
CA=50000000-0000-0000-0000-00000000000a; CB=50000000-0000-0000-0000-00000000000b

echo "-- the database: stub, every migration through 0081, fixtures, then 0082"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0082*|0083*|0084*|0085*|0087*|0088*|0089*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -f "$here/../migrations/0082_room_jobs.sql" >/dev/null

ins() { q -c "insert into work_request (owner_id, connection_id, agent_display, request_id, operation, payload, payload_hash, status, decided_at, settled_at, result, created_at)
  values ('$1', '$2', '$3', '$4', 'task.create', '{\"text\":\"$4\"}', 'h-$4', '$5', $6, $6, $7, $8)"; }
ins $A $CA Duet w-old pending null null "now() - interval '2 hours'"
ins $A $CA Duet w-new pending null null "now() - interval '1 minute'"
ins $A $CA Alfred s-done done "now() - interval '10 minutes'" "'{\"receipt\":\"Added: s-done\",\"undo\":{\"kind\":\"delete_task\",\"id\":\"t-1\"}}'" "now() - interval '20 minutes'"
ins $A $CA Tyrion s-undone undone "now() - interval '5 minutes'" "'{\"receipt\":\"Added: s-undone\"}'" "now() - interval '30 minutes'"
ins $A $CA Duet s-declined declined "now() - interval '1 hour'" null "now() - interval '2 hours'"
ins $A $CA Duet s-ancient done "now() - interval '40 hours'" null "now() - interval '41 hours'"
ins $A $CA Duet s-approved approved "now() - interval '1 minute'" null "now() - interval '3 minutes'"
q -c "update work_request set settled_at = null where request_id = 's-approved'"
ins $B $CB Other b-pending pending null null "now()"
rows=$(q -c "select count(*) from work_request")

j="select room_jobs()"
check "waiting: his pending requests, newest first" "w-new,w-old" "$(as $A authenticated "select string_agg(x->>'request_id', ',' order by n) from jsonb_array_elements(($j)->'waiting') with ordinality t(x, n)")"
check "settled: the last 36 hours, newest first, never an unsettled one" "s-undone,s-done,s-declined" "$(as $A authenticated "select string_agg(x->>'request_id', ',' order by n) from jsonb_array_elements(($j)->'settled') with ordinality t(x, n)")"
check "a stored Undo rides back as written" '{"id": "t-1", "kind": "delete_task"}' "$(as $A authenticated "select x->'result'->'undo' from jsonb_array_elements(($j)->'settled') x where x->>'request_id' = 's-done'")"
check "who took it rides on each card" "Alfred" "$(as $A authenticated "select x->>'agent' from jsonb_array_elements(($j)->'settled') x where x->>'request_id' = 's-done'")"
check "the other owner sees only their own" "b-pending|0" "$(as $B authenticated "select (($j)->'waiting'->0->>'request_id') || '|' || jsonb_array_length(($j)->'settled')")"
check "signed out: refused" "AUTH_REQUIRED" "$(as '' authenticated "select ($j)->>'error'")"
check "anon cannot call it" "1" "$(as $A anon "$j" | grep -c 'permission denied' || true)"
check "service role cannot call it" "1" "$(as $A service_role "$j" | grep -c 'permission denied' || true)"
check "nothing was written" "$rows" "$(q -c "select count(*) from work_request")"

echo "-- the rollback"
q -f "$here/../rollback/0082_room_jobs_down.sql" >/dev/null
check "room_jobs is gone" "0" "$(q -c "select count(*) from pg_proc where proname = 'room_jobs'")"
q -f "$here/../migrations/0082_room_jobs.sql" >/dev/null
check "and it applies again cleanly" "1" "$(q -c "select count(*) from pg_proc where proname = 'room_jobs'")"

[ $fail -eq 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
