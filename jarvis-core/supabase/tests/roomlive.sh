#!/usr/bin/env bash
# Real-Postgres proof for 0081 (the Room live on Dave's phone). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./roomlive.sh
#
# Proves: the four tables the Room is drawn from join the realtime publication; running it twice changes nothing; no row, grant or
# policy moves; each table still answers only its owner under the select policy Realtime authorises against; the rollback takes them
# out again and leaves `item` where 0034 put it.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=roomlive_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
pub() { q -c "select string_agg(tablename, ',' order by tablename) from pg_publication_tables where pubname = 'supabase_realtime'"; }
shape() { q -c "select md5(string_agg(x, '|' order by x)) from (
  select 'g:' || table_name || ':' || grantee || ':' || privilege_type x from information_schema.role_table_grants where table_schema = 'public'
  union all select 'p:' || tablename || ':' || policyname || ':' || coalesce(qual, '') from pg_policies where schemaname = 'public'
  union all select 'c:' || table_name || ':' || column_name from information_schema.columns where table_schema = 'public') s"; }

echo "-- the database: stub, every migration through 0080, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0081*|0082*|0083*|0084*|0085*|0087*|0088*|0089*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
before=$(shape)
check "before: only item is published" item "$(pub)"

echo "-- 0081"
q -f "$here/../migrations/0081_room_live.sql" >/dev/null
check "the Room's four tables join the publication" "agent_checkin,agent_room_message,item,work_request,work_stage" "$(pub)"
q -f "$here/../migrations/0081_room_live.sql" >/dev/null
check "running it twice changes nothing" "agent_checkin,agent_room_message,item,work_request,work_stage" "$(pub)"
check "no row, grant, policy or column moved" "$before" "$(shape)"
for t in agent_room_message agent_checkin work_request work_stage; do
  check "$t answers only its owner (the policy Realtime checks)" "(owner_id = auth.uid())" "$(q -c "select qual from pg_policies where tablename = '$t' and cmd = 'SELECT'")"
done

echo "-- the rollback"
q -f "$here/../rollback/0081_room_live_down.sql" >/dev/null
check "the four leave; item stays" item "$(pub)"
check "and nothing else moved" "$before" "$(shape)"

[ $fail -eq 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
