#!/usr/bin/env bash
# Real-Postgres proof for 0106 (one assistant quiet in the Room: its message to him is held and named MUTED and still arrives, every other
# assistant still rings, its question still rings, a quiet kind and quiet hours still work beside it, who may call, what a re-run of 0099
# does, and the way back). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./pingmute.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=pingmute_test
UP="$here/../migrations/0106_owner_ping_agent_quiet.sql"; DOWN="$here/../rollback/0106_owner_ping_agent_quiet_down.sql"
P92="$here/../migrations/0092_owner_ping.sql"; P96="$here/../migrations/0096_owner_ping_quiet.sql"; P99="$here/../migrations/0099_owner_ping_kinds.sql"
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
CL=50000000-0000-0000-0000-00000000000a; CB=50000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}'" >/dev/null
DOT=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Dot') returning id")
as_user $A authenticated "select connection_key_set('$DOT', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null
q -f "$P92" >/dev/null; q -f "$P96" >/dev/null
check "without 0099 it stops" "0106 stopped, nothing changed. It needs 0092, 0096 and 0099." "$(stops "$UP" '0106 stopped, nothing changed. It needs 0092, 0096 and 0099.')"
check "and leaves no table behind" "" "$(q -c "select coalesce(to_regclass('owner_ping_agent_quiet')::text, '')")"
q -f "$P99" >/dev/null
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "running it twice is fine: one table, one take" "1|1" "$(q -c "select (select count(*) from pg_class where relname='owner_ping_agent_quiet') || '|' || (select count(*) from pg_proc where proname='owner_ping_take')")"
check "the take is 0099's with one line more" "same" "$(python3 - "$P99" "$UP" <<'PY'
import re, sys
def fn(path):
    s = open(path).read()
    return list(re.finditer(r"create or replace function owner_ping_take\(.*?\n\$\$;", s, re.S))[-1].group(0)
a, b = fn(sys.argv[1]), fn(sys.argv[2])
cut = re.sub(r"  update owner_ping p set state = 'skipped', code = 'MUTED'.*?p\.owner_id\);\n", "", b, flags=re.S)
print("same" if a == cut and a != b else "DIFFERENT")
PY
)"

say() { j id "$(q -c "select continuity_room_post_seat('$A','${2:-$CL}','','$1','dave')")"; }
ask() { j question_id "$(q -c "select continuity_ask('$A','${2:-$CL}','{\"question\":\"$1\",\"decision_maker\":\"dave\",\"alternatives\":[{\"key\":\"a\",\"label\":\"One\"},{\"key\":\"b\",\"label\":\"Two\"}]}')")"; }
row() { q -c "select kind || '|' || state || '|' || coalesce(code, '') from owner_ping where source_id = '$1'"; }
take() { q -c "select owner_ping_take(100)"; }
sent() { python3 -c "import json,sys; print(','.join(sorted(x['kind'] for x in json.loads(sys.argv[1] or '[]'))))" "${1:-}"; }
clean() { q -c "set session_replication_role = replica; delete from owner_ping; delete from agent_flag; delete from work_question; delete from agent_room_message" >/dev/null; }
mute() { as_user ${3:-$A} authenticated "select owner_ping_agent_set('$1', '$2')"; }
muted() { as_user ${1:-$A} authenticated "select owner_ping_agents()"; }
kind() { as_user $A authenticated "select owner_ping_kind_set('$1', '$2')"; }
around() { q -c "select to_char((now() at time zone 'UTC') ${1} interval '1 hour', 'HH24:MI')"; }
as_user $A authenticated "select push_device_set('https://push.example/a', 'p256-key', 'auth-key')" >/dev/null
as_user $B authenticated "select push_device_set('https://push.example/b', 'p256-key', 'auth-key')" >/dev/null

echo "-- nobody quiet, everything rings as today"
R=$(muted)
check "the list is empty, and the sender is reading it" "true|true|[]" "$(j ok "$R")|$(j live "$R")|$(j quiet "$R")"
M1=$(say "Hello from Claude"); M2=$(say "Hello from Dot" $DOT); T=$(take)
check "both assistants' messages ring" "message,message" "$(sent "$T")"
clean

echo "-- one assistant quiet"
R=$(mute $DOT quiet)
check "he sets Dot to quiet" "true|quiet|true" "$(j ok "$R")|$(j how "$R")|$(j live "$R")"
mute $DOT quiet >/dev/null
check "and it is said back, once" "[\"$DOT\"]|1" "$(j quiet "$(muted)")|$(q -c "select count(*) from owner_ping_agent_quiet")"
M1=$(say "Claude still buzzes"); M2=$(say "Dot is quiet" $DOT); T=$(take)
check "Dot's message is held and the other assistant's rings" "message" "$(sent "$T")"
check "the ledger names why" "message|skipped|MUTED" "$(row $M2)"
check "the other one went out" "message|sent|" "$(q -c "select kind || '|' || case when state in ('due','sent') then 'sent' else state end || '|' || coalesce(code, '') from owner_ping where source_id = '$M1'")"
check "it is not sent later" "" "$(sent "$(take)")"
check "and the message is still in the Room for him to read" "1" "$(q -c "select count(*) from agent_room_message where id='$M2' and to_kind='owner'")"
Q=$(ask "Which one" $DOT); T=$(take)
check "a question from the quiet assistant still rings: it needs him" "question" "$(sent "$T")"
check "nobody else's list is touched by his choice" "[]" "$(j quiet "$(muted $B)")"
check "his own test always rings" "true|test" "$(j ok "$(as_user $A authenticated "select owner_ping_test()")")|$(sent "$(take)")"
clean

echo "-- beside a quiet kind and his quiet hours"
kind message quiet >/dev/null
M1=$(say "Kind quiet"); M2=$(say "Both quiet" $DOT); T=$(take)
check "with messages quiet by kind, the quiet assistant's says MUTED and the other says KIND" "|message|skipped|KIND|message|skipped|MUTED" "$(sent "$T")|$(row $M1)|$(row $M2)"
check "and 0099 still reads as live" "true" "$(j live "$(as_user $A authenticated "select owner_ping_kinds()")")"
clean; kind message buzz >/dev/null
as_user $A authenticated "select owner_ping_rule_set('$(around -)', '$(around +)', 'UTC', '{}')" >/dev/null
M1=$(say "At night"); T=$(take)
check "his quiet hours still hold everyone else" "|message|skipped|QUIET" "$(sent "$T")|$(row $M1)"
check "and 0096 still reads as live" "true" "$(j live "$(as_user $A authenticated "select owner_ping_rule_set(null, null, 'UTC', '{}')")")"
clean

echo "-- back to buzz"
mute $DOT buzz >/dev/null
M2=$(say "Dot is back" $DOT); T=$(take)
check "back to buzz, it rings, and no row is left" "message|0" "$(sent "$T")|$(q -c "select count(*) from owner_ping_agent_quiet")"
clean

echo "-- what is refused, and who may call"
check "a choice that is not one is refused" "BAD_CHOICE" "$(j code "$(mute $DOT off)")"
check "an assistant that is not his is refused, and one that does not exist" "NOT_FOUND|NOT_FOUND" "$(j code "$(mute $CB quiet)")|$(j code "$(mute 00000000-0000-0000-0000-0000000000ff quiet)")"
check "and wrote nothing" "0" "$(q -c "select count(*) from owner_ping_agent_quiet")"
check "signed out, nothing is read or set" "NOT_SIGNED_IN|NOT_SIGNED_IN" "$(j code "$(q -c "select owner_ping_agents()")")|$(j code "$(q -c "select owner_ping_agent_set('$DOT','quiet')")")"
check "the API's signed-out role cannot call either" "42501|42501" "$(as_user_state $A anon "select owner_ping_agents()")|$(as_user_state $A anon "select owner_ping_agent_set('$DOT','quiet')")"
check "a signed-in person cannot take pings or read the table" "42501|42501" "$(as_user_state $A authenticated "select owner_ping_take(1)")|$(as_user_state $A authenticated "select * from owner_ping_agent_quiet")"
mute $CL quiet >/dev/null

echo "-- 0099 run again, and the way back"
q -f "$P99" >/dev/null
check "0099 run again puts its own take back, and the app is told the list is not live" "false" "$(j live "$(muted)")"
M1=$(say "Rings meanwhile"); T=$(take)
check "and meanwhile it rings, which is said, never hidden" "message" "$(sent "$T")"
clean
q -f "$UP" >/dev/null
M1=$(say "Read again"); T=$(take)
check "this file run again reads the list again" "true||message|skipped|MUTED" "$(j live "$(muted)")|$(sent "$T")|$(row $M1)"
clean
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
M1=$(say "Rolled back"); T=$(take)
check "rolled back, everything rings and nothing of this is left" "message||0" "$(sent "$T")|$(q -c "select coalesce(to_regclass('owner_ping_agent_quiet')::text, '')")|$(q -c "select count(*) from pg_proc where proname like 'owner_ping_agent%'")"
check "and 0099's choices are still read" "true" "$(j live "$(as_user $A authenticated "select owner_ping_kinds()")")"
clean
q -f "$UP" >/dev/null
check "and it applies again" "true" "$(j live "$(muted)")"

psql -qAt -d postgres -c "drop database if exists $DB" >/dev/null
echo
if [ $fail = 0 ]; then echo "ALL OK ($count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
