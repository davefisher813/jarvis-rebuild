#!/usr/bin/env bash
# Real-Postgres proof for the restore fix of 26 December 2026: the delete record a restore reads (src/backup/deleteRecord.ts). No migration.
#
# Usage: eval "$(./local_pg.sh start)"; ./restorerecord.sh
#
# The questions the app asks, as the app's own role: a note and a health log deleted by the owner are on the record; nobody else sees them;
# the browser can keep and read its own old-id to new-id rows; and a record brought back under its own id is a live row again.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=restorerecord_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b; U=authenticated
N=ee000000-0000-0000-0000-000000000001; H=ee000000-0000-0000-0000-000000000002; K=ee000000-0000-0000-0000-000000000003
for r in "$N|note|{\"title\":\"The private note\",\"blocks\":[]}" "$H|metric_log|{\"note\":\"The private log\"}" "$K|task|{\"text\":\"Still here\"}"; do
  IFS='|' read -r id type data <<<"$r"; as $A $U "insert into item (id, owner_id, entity_type, data) values ('$id','$A','$type','$data')" >/dev/null; done
ASK="select coalesce(string_agg(item_id::text, ',' order by item_id), 'none') from item_change where owner_id='$A' and op='delete' and item_id in ('$N','$H','$K')"
check "nothing is on the record while they live" none "$(as $A $U "$ASK")"
as $A $U "delete from item where id in ('$N','$H')" >/dev/null
check "the note and the health log are on the record, the task is not" "$N,$H" "$(as $A $U "$ASK")"
check "the record holds no word of either" 0 "$(q -c "select count(*) from item_change where item_id in ('$N','$H') and (before is not null or after is not null)")"
check "another account sees none of it" none "$(as $B $U "$ASK")"
case "$(as $B anon "$ASK")" in *"permission denied"*) R=refused;; *) R=open;; esac
check "and nobody signed out can read it" refused "$R"
check "the account can say when its record begins" t "$(as $A $U "select min(at) <= now() from item_change where owner_id='$A'")"
as $A $U "insert into scalar_setting (owner_id, key, value) values ('$A','restore.ids.1','[[\"$N\",\"$K\"]]')" >/dev/null
check "where a restore put things is kept, for its owner" "1|0" "$(as $A $U "select count(*) from scalar_setting where key like 'restore.ids.%'")|$(as $B $U "select count(*) from scalar_setting where key like 'restore.ids.%'")"
as $A $U "insert into item (id, owner_id, entity_type, data) values ('$N','$A','note','{\"title\":\"The private note\",\"blocks\":[]}')" >/dev/null
check "one he brings back is a live row again, under its own id" 1 "$(as $A $U "select count(*) from item where id='$N'")"
echo; if [ "$fail" = 0 ]; then echo "restorerecord: all $count checks passed"; else echo "restorerecord: FAILED"; exit 1; fi
