#!/usr/bin/env bash
# Real-Postgres proof for 0096 (his quiet hours hold his phone's ping; the kinds he lets through ring; a test always rings; the ledger says
# QUIET; who may call; the wrap survives 0092 being run again). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./pingquiet.sh
#
# 10/10 item 21 (Astra): "Interrupt only for action that cannot wait until the next briefing. Honor quiet hours and an explicit urgent
# bypass." Time is never slept through: each case sets his quiet hours around the database's own clock, in UTC.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=pingquiet_test
UP="$here/../migrations/0096_owner_ping_quiet.sql"; DOWN="$here/../rollback/0096_owner_ping_quiet_down.sql"; P92="$here/../migrations/0092_owner_ping.sql"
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
check "without 0092 it stops" "0096 stopped, nothing changed. It needs 0092." "$(stops "$UP" '0096 stopped, nothing changed. It needs 0092.')"
check "and leaves no table behind" "" "$(q -c "select coalesce(to_regclass('owner_ping_rule')::text, '')")"
q -f "$P92" >/dev/null
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "running it twice is fine: one table, one wrap" "1|1|1" "$(q -c "select (select count(*) from pg_class where relname='owner_ping_rule') || '|' ||
  (select count(*) from pg_proc where proname='owner_ping_take') || '|' || (select count(*) from pg_proc where proname='owner_ping_take_0092')")"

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
as_user $A authenticated "select push_device_set('https://push.example/a', 'p256-key', 'auth-key')" >/dev/null
as_user $B authenticated "select push_device_set('https://push.example/b', 'p256-key', 'auth-key')" >/dev/null

echo "-- no rule, no quiet hours"
M=$(say "No rule yet"); T=$(take)
check "with no rule a message rings as before" "message|due||message" "$(row $M)|$(sent "$T")"
check "and nothing is held" "f" "$(q -c "select owner_ping_quiet('$A','message')")"
clean

echo "-- his rule"
R=$(rule "'$IN_FROM'" "'$IN_TO'")
check "he sets his quiet hours, and is told the take is live" "true|true|true|UTC" "$(j ok "$R")|$(j quiet "$R")|$(j live "$R")|$(j tz "$R")"
check "the row holds his hours and no word" "owner_id,quiet_from,quiet_to,tz,bypass,updated_at" "$(q -c "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_name='owner_ping_rule'")"
check "a bad time is refused" "BAD_TIME|BAD_TIME|BAD_TIME" "$(j code "$(rule "'25:00'" "'07:00'")")|$(j code "$(rule "'7pm'" "'07:00'")")|$(j code "$(rule "'22:00'" "'22:00'")")"
check "a zone the database does not know is refused" "BAD_ZONE" "$(j code "$(rule "'22:00'" "'07:00'" "'Mars/Olympus'")")"
check "and the refused ones changed nothing" "$IN_FROM|$IN_TO" "$(q -c "select to_char(quiet_from,'HH24:MI') || '|' || to_char(quiet_to,'HH24:MI') from owner_ping_rule where owner_id='$A'")"
check "a kind that is not one is dropped from the bypass" "[\"trouble\"]" "$(j bypass "$(rule "'$IN_FROM'" "'$IN_TO'" "'UTC'" "'{trouble,everything,test}'")")"
rule "'$IN_FROM'" "'$IN_TO'" >/dev/null
check "signed out, nothing is set" "NOT_SIGNED_IN" "$(j code "$(q -c "select owner_ping_rule_set('22:00','07:00','UTC','{}')")")"

echo "-- held"
M=$(say "At three in the morning"); Q=$(ask "Which one"); flag stalled job-1; T=$(take)
check "in his quiet hours nothing is handed to the sender" "" "$(sent "$T")"
check "the message is settled as held, by name" "message|skipped|QUIET" "$(row $M)"
check "and so is the question" "question|skipped|QUIET" "$(row $Q)"
check "every ping of his is accounted for: none due, none failed" "0|0" "$(q -c "select (select count(*) from owner_ping where state='due') || '|' || (select count(*) from owner_ping where state='failed')")"
check "a held ping is never taken later" "" "$(sent "$(take)")"
check "the thing itself is untouched: the message is still his to read" "1" "$(q -c "select count(*) from agent_room_message where id='$M'")"
check "someone else is not held by his rule" "f" "$(q -c "select owner_ping_quiet('$B','message')")"
clean

echo "-- the explicit bypass"
rule "'$IN_FROM'" "'$IN_TO'" "'UTC'" "'{trouble}'" >/dev/null
M=$(say "Still quiet"); flag stalled job-1; T=$(take)
check "trouble he let through rings in quiet hours; the message is held" "trouble|message|skipped|QUIET" "$(sent "$T")|$(row $M)"
check "his own test always rings" "true|test" "$(j ok "$(as_user $A authenticated "select owner_ping_test()")")|$(sent "$(take)")"
clean

echo "-- outside his hours, and across midnight"
rule "'$OUT_FROM'" "'$OUT_TO'" >/dev/null
M=$(say "Quiet hours are over"); T=$(take)
check "after his quiet hours end it rings" "message|message|due|" "$(sent "$T")|$(row $M)"
check "22:00 to 07:00 is one stretch across midnight" "true|true|false|false" "$(q -c "insert into owner_ping_rule (owner_id, quiet_from, quiet_to, tz) values ('$B','22:00','07:00','UTC')
  on conflict (owner_id) do update set quiet_from='22:00', quiet_to='07:00', tz='UTC';
  select owner_ping_quiet('$B','message','2026-03-01 23:30+00') || '|' || owner_ping_quiet('$B','message','2026-03-01 06:59+00') || '|' ||
         owner_ping_quiet('$B','message','2026-03-01 07:00+00') || '|' || owner_ping_quiet('$B','message','2026-03-01 12:00+00')" | tail -1)"
check "his hours are on his clock, summer and winter: 22:00 in New York" "true|false|true|false" "$(q -c "update owner_ping_rule set tz='America/New_York' where owner_id='$B';
  select owner_ping_quiet('$B','message','2026-01-15 03:30+00') || '|' || owner_ping_quiet('$B','message','2026-01-15 02:30+00') || '|' ||
         owner_ping_quiet('$B','message','2026-07-15 02:30+00') || '|' || owner_ping_quiet('$B','message','2026-07-15 01:30+00')" | tail -1)"
clean

echo "-- off again"
R=$(rule null null)
check "quiet hours off removes his row" "true|false|0" "$(j ok "$R")|$(j quiet "$R")|$(q -c "select count(*) from owner_ping_rule where owner_id='$A'")"
M=$(say "No quiet hours"); check "and everything rings" "message" "$(sent "$(take)")"
clean

echo "-- who may call"
check "a signed-in person cannot take pings or read the rule table" "42501|42501|42501" "$(as_user_state $A authenticated "select owner_ping_take(1)")|$(as_user_state $A authenticated "select owner_ping_take_0092(1)")|$(as_user_state $A authenticated "select * from owner_ping_rule")"
check "nor ask whether someone else is held" "42501" "$(as_user_state $A authenticated "select owner_ping_quiet('$B','message')")"
check "signed out, the rule cannot be set through the API role" "42501" "$(as_user_state $A anon "select owner_ping_rule_set('22:00','07:00','UTC','{}')")"

echo "-- 0092 run again, and the way back"
rule "'$IN_FROM'" "'$IN_TO'" >/dev/null
q -f "$P92" >/dev/null
check "0092 run again puts its own take back, and the rule says it is not live" "false" "$(j live "$(rule "'$IN_FROM'" "'$IN_TO'")")"
q -f "$UP" >/dev/null
M=$(say "Wrapped again"); T=$(take)
check "this file run again wraps it again" "true||message|skipped|QUIET" "$(j live "$(rule "'$IN_FROM'" "'$IN_TO'")")|$(sent "$T")|$(row $M)"
clean
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
M=$(say "Rolled back"); T=$(take)
check "rolled back, 0092's take answers and nothing is held" "message||0" "$(sent "$T")|$(q -c "select coalesce(to_regclass('owner_ping_rule')::text, '')")|$(q -c "select count(*) from pg_proc where proname='owner_ping_take_0092'")"
q -f "$UP" >/dev/null
check "and it applies again" "1" "$(q -c "select count(*) from pg_proc where proname='owner_ping_take_0092'")"

echo
if [ $fail = 0 ]; then echo "ALL OK ($count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
