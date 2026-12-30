#!/usr/bin/env bash
# Real-Postgres proof for 0099 (which kinds of ping buzz his phone: a quiet kind is held and named KIND, every other still rings, a test always
# rings, quiet hours still work beside it, who may call, what a re-run of 0096 does, and the way back). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./pingkinds.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=pingkinds_test
UP="$here/../migrations/0099_owner_ping_kinds.sql"; DOWN="$here/../rollback/0099_owner_ping_kinds_down.sql"; P92="$here/../migrations/0092_owner_ping.sql"; P96="$here/../migrations/0096_owner_ping_quiet.sql"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:400}]"; fail=$((fail+1)); fi; }
stops() { q -f "$1" 2>&1 | grep -o "$2" | head -1 || true; }

echo "-- the database: stub, every migration through 0091, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 009[2-9]*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
CL=50000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}'" >/dev/null
q -f "$P92" >/dev/null
check "without 0096 it stops" "0099 stopped, nothing changed. It needs 0092 and 0096." "$(stops "$UP" '0099 stopped, nothing changed. It needs 0092 and 0096.')"
check "and leaves no table behind" "" "$(q -c "select coalesce(to_regclass('owner_ping_kind')::text, '')")"
q -f "$P96" >/dev/null
BEFORE=$(q -c "select md5(pg_get_functiondef('owner_ping_take(integer)'::regprocedure))")
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "running it twice is fine: one table, one take" "1|1" "$(q -c "select (select count(*) from pg_class where relname='owner_ping_kind') || '|' || (select count(*) from pg_proc where proname='owner_ping_take')")"

say() { j id "$(q -c "select continuity_room_post_seat('$A','$CL','','$1','dave')")"; }
ask() { j question_id "$(q -c "select continuity_ask('$A','$CL','{\"question\":\"$1\",\"decision_maker\":\"dave\",\"alternatives\":[{\"key\":\"a\",\"label\":\"One\"},{\"key\":\"b\",\"label\":\"Two\"}]}')")"; }
flag() { q -c "select jarvis_flag_raise('$A','$1','$2',null,'$CL','For agents only: detail words.')" >/dev/null; }
row() { q -c "select kind || '|' || state || '|' || coalesce(code, '') from owner_ping where source_id = '$1'"; }
take() { q -c "select owner_ping_take(100)"; }
sent() { python3 -c "import json,sys; print(','.join(sorted(x['kind'] for x in json.loads(sys.argv[1] or '[]'))))" "${1:-}"; }
clean() { q -c "set session_replication_role = replica; delete from owner_ping; delete from agent_flag; delete from work_question; delete from agent_room_message" >/dev/null; }
rule() { as_user ${5:-$A} authenticated "select owner_ping_rule_set($1, $2, ${3:-'UTC'}, ${4:-'{}'})"; }
# his quiet hours, set around the database's clock: "in" holds now, "out" ended an hour ago
around() { q -c "select to_char((now() at time zone 'UTC') ${1} interval '1 hour', 'HH24:MI')"; }
IN_FROM=$(around -); IN_TO=$(around +); OUT_FROM=$(around "- interval '3 hours' +"); OUT_TO=$(around -)
kind() { as_user ${3:-$A} authenticated "select owner_ping_kind_set('$1', '$2')"; }
kinds() { as_user ${1:-$A} authenticated "select owner_ping_kinds()"; }
as_user $A authenticated "select push_device_set('https://push.example/a', 'p256-key', 'auth-key')" >/dev/null
as_user $B authenticated "select push_device_set('https://push.example/b', 'p256-key', 'auth-key')" >/dev/null

echo "-- nothing chosen, everything rings as today"
R=$(kinds)
check "every kind reads buzz, and the sender is reading them" "true|true|buzz|buzz|buzz|buzz" "$(j ok "$R")|$(j live "$R")|$(j kinds.message "$R")|$(j kinds.question "$R")|$(j kinds.request "$R")|$(j kinds.trouble "$R")"
M=$(say "Hello"); Q=$(ask "Which one"); T=$(take)
check "a message and a question both ring" "message,question" "$(sent "$T")"
clean

echo "-- one kind quiet"
R=$(kind message quiet)
check "he sets messages to quiet" "true|quiet|true" "$(j ok "$R")|$(j how "$R")|$(j live "$R")"
kind message quiet >/dev/null
check "and it is said back, once" "quiet|buzz|1" "$(j kinds.message "$(kinds)")|$(j kinds.question "$(kinds)")|$(q -c "select count(*) from owner_ping_kind")"
M=$(say "Quiet please"); Q=$(ask "Which one"); flag stalled job-1; T=$(take)
check "the message is held, the question and the trouble ring" "question,trouble" "$(sent "$T")"
check "the ledger names why" "message|skipped|KIND" "$(row $M)"
check "it is not sent later" "" "$(sent "$(take)")"
check "and it is still his to read" "1" "$(q -c "select count(*) from agent_room_message where id='$M'")"
check "nobody else is touched by his choice" "buzz" "$(j kinds.message "$(kinds $B)")"
check "his own test always rings" "true|test" "$(j ok "$(as_user $A authenticated "select owner_ping_test()")")|$(sent "$(take)")"
clean
kind trouble quiet >/dev/null; flag stalled job-2; T=$(take)
check "trouble can be quiet too" "" "$(sent "$T")"
clean
kind message buzz >/dev/null; kind trouble buzz >/dev/null
M=$(say "Back on"); T=$(take)
check "back to buzz, it rings, and no row is left" "message|0" "$(sent "$T")|$(q -c "select count(*) from owner_ping_kind")"
clean

echo "-- beside his quiet hours"
rule "'$IN_FROM'" "'$IN_TO'" "'UTC'" "'{trouble}'" >/dev/null
kind question quiet >/dev/null
M=$(say "At night"); Q=$(ask "At night"); flag stalled job-3; T=$(take)
check "quiet hours still hold the rest, and the kind he quieted says so" "trouble|message|skipped|QUIET|question|skipped|KIND" "$(sent "$T")|$(row $M)|$(row $Q)"
check "and 0096 still reads as live" "true" "$(j live "$(rule "'$IN_FROM'" "'$IN_TO'")")"
clean; rule null null >/dev/null; kind question buzz >/dev/null

echo "-- what is refused, and who may call"
check "a kind or a choice that is not one is refused" "BAD_KIND|BAD_KIND|BAD_CHOICE" "$(j code "$(kind test quiet)")|$(j code "$(kind everything quiet)")|$(j code "$(kind message off)")"
check "and wrote nothing" "0" "$(q -c "select count(*) from owner_ping_kind")"
check "signed out, nothing is read or set" "NOT_SIGNED_IN|NOT_SIGNED_IN" "$(j code "$(q -c "select owner_ping_kinds()")")|$(j code "$(q -c "select owner_ping_kind_set('message','quiet')")")"
check "the API's signed-out role cannot call either" "42501|42501" "$(as_user_state $A anon "select owner_ping_kinds()")|$(as_user_state $A anon "select owner_ping_kind_set('message','quiet')")"
check "a signed-in person cannot take pings or read the table" "42501|42501" "$(as_user_state $A authenticated "select owner_ping_take(1)")|$(as_user_state $A authenticated "select * from owner_ping_kind")"

echo "-- 0096 run again, and the way back"
kind message quiet >/dev/null
q -f "$P96" >/dev/null
check "0096 run again puts its own take back, and the page is told these are not live" "false" "$(j live "$(kinds)")"
q -f "$UP" >/dev/null
M=$(say "Read again"); T=$(take)
check "this file run again reads them again" "true||message|skipped|KIND" "$(j live "$(kinds)")|$(sent "$T")|$(row $M)"
clean
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
M=$(say "Rolled back"); T=$(take)
check "rolled back, everything rings and nothing of this is left" "message||0" "$(sent "$T")|$(q -c "select coalesce(to_regclass('owner_ping_kind')::text, '')")|$(q -c "select count(*) from pg_proc where proname like 'owner_ping_kind%'")"
clean
rule "'$IN_FROM'" "'$IN_TO'" >/dev/null; M=$(say "Still night"); T=$(take)
check "and his quiet hours still hold" "|message|skipped|QUIET" "$(sent "$T")|$(row $M)"
q -f "$UP" >/dev/null
check "and it applies again" "true" "$(j live "$(kinds)")"

echo
if [ $fail = 0 ]; then echo "ALL OK ($count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
