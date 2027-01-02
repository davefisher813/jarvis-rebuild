#!/usr/bin/env bash
# Real-Postgres proof for 0114 (the morning digest, Dave's picks K1 to K5): one report a day at his local time, zero activity said, the three
# newest changes and every unresolved issue, the retry once after five minutes, the twelve hours that pause new autonomous runs, the one
# flag, the lift the moment he acknowledges, who may call, and the way back. No clock is waited on: digest_tick is handed the moment it
# looks from, and every day is built from the database's own clock. No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./digest.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=digest_test
UP="$here/../migrations/0114_morning_digest.sql"; DOWN="$here/../rollback/0114_morning_digest_down.sql"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=error" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=error" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=error" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
n() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1] or '[]')))" "$1"; }
fail=0; count=0
TMP=$(mktemp); trap 'rm -f "$TMP"' EXIT
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:400}]"; fail=$((fail+1)); fi; }
stops() { q -f "$1" 2>&1 | grep -o "$2" | head -1 || true; }

echo "-- the database: stub, every migration before the 01xx, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
CL=50000000-0000-0000-0000-00000000000a
Z=America/New_York
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}'" >/dev/null
WORDS_BEFORE=$(q -c "select md5(pg_get_functiondef('owner_ping_words(uuid, text, uuid)'::regprocedure))")
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "running it twice is fine: one table, one words, 0092's own body kept beside it" "1|1|1|$WORDS_BEFORE" \
  "$(q -c "select (select count(*) from pg_class where relname='owner_digest') || '|' || (select count(*) from pg_proc where proname='owner_ping_words') || '|' || (select count(*) from pg_proc where proname='owner_ping_words_before_digest') || '|' || md5(replace(pg_get_functiondef('owner_ping_words_before_digest(uuid, text, uuid)'::regprocedure), 'owner_ping_words_before_digest', 'owner_ping_words'))")"
check "the row can hold no word of his: every text column is a short code" "ack_how,pause_why,state" \
  "$(q -c "select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_name='owner_digest' and data_type in ('text','character varying','jsonb','json')")"
check "the two kinds are added to what each check already held" "t|t|t|t" \
  "$(q -c "select (pg_get_constraintdef(a.oid) like '%digest_unread%') || '|' || (pg_get_constraintdef(a.oid) like '%knock_no_answer%') || '|' || (pg_get_constraintdef(b.oid) like '%''digest''%') || '|' || (pg_get_constraintdef(b.oid) like '%''trouble''%') from pg_constraint a, pg_constraint b where a.conname='agent_flag_kind_check' and b.conname='owner_ping_kind_check'" | sed 's/true/t/g')"

# A day of his, k days on from the day after tomorrow, so nothing here depends on what time the proof is run.
due() { q -c "select (((now() at time zone '$Z')::date + 2 + $1) + time '${2:-07:00}') at time zone '$Z'"; }
tick() { q -c "select digest_tick('$1'::timestamptz ${2:-})"; }
at() { echo "'$1'::timestamptz ${2:-}"; }
rowof() { q -c "select state || '|' || coalesce(changes::text,'') || '|' || coalesce(issues::text,'') || '|' || (delivered_at is not null) || '|' || coalesce(pause_why,'') || '|' || (acknowledged_at is not null) || '|' || (escalated_at is not null) from owner_digest where owner_id='${2:-$A}' and day = ((now() at time zone '$Z')::date + 2 + $1)" | sed 's/true/t/g; s/false/f/g'; }
rows() { q -c "select count(*) from owner_digest where owner_id='${1:-$A}'"; }
paused() { q -c "select digest_runs_paused('${1:-$A}')" | sed 's/true/t/; s/false/f/'; }
flags() { q -c "select count(*) || '|' || coalesce(sum(times),0) from agent_flag where owner_id='$A' and kind='digest_unread' and resolved_at is null"; }
ping() { q -c "select coalesce((select p.state || '|' || coalesce(p.code,'') from owner_ping p join owner_digest d on p.source_id = case when '${2:-first}' = 'again' then d.again_id else d.id end where p.kind='digest' and d.owner_id='$A' and d.day = ((now() at time zone '$Z')::date + 2 + $1)), 'none')"; }
setping() { q -c "update owner_ping p set state='$3', code=${4:-null} from owner_digest d where p.kind='digest' and p.source_id = case when '$2' = 'again' then d.again_id else d.id end and d.owner_id='$A' and d.day = ((now() at time zone '$Z')::date + 2 + $1)" >/dev/null; }
today() { as_user ${1:-$A} authenticated "select digest_today()"; }
ack() { as_user ${2:-$A} authenticated "select digest_ack(${1:-})"; }
event() { q -c "insert into work_event (owner_id, kind, ref_id, summary, actor_display, created_at) values ('$A', '${3:-checkpoint}', gen_random_uuid(), '$1', '${4:-Claude}', '$2'::timestamptz)" >/dev/null; }
ask() { j question_id "$(q -c "select continuity_ask('$A','$CL','{\"question\":\"$1\",\"decision_maker\":\"dave\",\"alternatives\":[{\"key\":\"a\",\"label\":\"One\"},{\"key\":\"b\",\"label\":\"Two\"}]}')")"; }
RN=0
req() { RN=$((RN+1)); j id "$(q -c "select continuity_request('$A','$CL','{\"request_id\":\"op-$RN\",\"operation\":\"task.create\",\"payload\":{\"text\":\"$1\"},\"reason\":\"Because\"}')")"; }
flag() { q -c "select jarvis_flag_raise('$A','$1','$2',null,'$CL','For agents only: detail words.')"; }

echo "-- K2: a zone nobody saved is never guessed"
D0=$(due 0)
check "an account with an assistant and no saved zone gets no report" '0|0' "$(j made "$(tick "$D0" "+ interval '1 minute'")")|$(rows)"
check "and his read says so: on, 07:00, no zone, the clock seen" "true|07:00||true|true" "$(R=$(today); echo "$(j rule.on "$R")|$(j rule.at "$R")|$(j rule.tz "$R")|$(j rule.live "$R")|$(j rule.push "$R")")"
as_user $A authenticated "select owner_clock_set('$Z')" >/dev/null
check "his phone saved its zone (0093): the read has it" "$Z" "$(j rule.tz "$(today)")"

echo "-- K1 and K2: one report a day, at 07:00 his time, and a day nothing ran still gets one"
check "a minute before 07:00 his time: nothing" "0|0" "$(j made "$(tick "$D0" "- interval '1 minute'")")|$(rows)"
check "at 07:00 his time: the report is made" "1|1" "$(j made "$(tick "$D0")")|$(rows)"
check "built, nothing ran, nothing open, not delivered yet, nothing paused" "built|0|0|f||f|f" "$(rowof 0)"
check "its ping is owed in 0092's ledger" "due|" "$(ping 0)"
check "the same minute again, and an hour later: still one report that day" "0|0|1" "$(j made "$(tick "$D0")")|$(j made "$(tick "$D0" "+ interval '1 hour'")")|$(rows)"
check "an account with no assistant and no setting of its own gets none" "0" "$(rows $B)"
W=$(q -c "select owner_ping_words('$A','digest',(select id from owner_digest where owner_id='$A' limit 1))")
check "K1: a day nothing ran says so, in fixed words" "Your Morning Report|Nothing Ran Since the Last Report|/?open=hub" "$(j title "$W")|$(j body "$W")|$(j url "$W")"
check "with no phone set up the ping is skipped, which is no failure" "skipped|NO_DEVICE" "$(q -c "select owner_ping_take(100)" >/dev/null; ping 0)"
check "five minutes on: no retry, no pause, no flag" "0|f|0|0" "$(j retried "$(tick "$D0" "+ interval '6 minutes'")")|$(paused)|$(flags)"
R=$(today)
check "his read: the report, with no changes and nothing unresolved" "built|0|0|0|false" "$(j report.state "$R")|$(n "$(j report.changes "$R")")|$(j report.more "$R")|$(n "$(j report.issues "$R")")|$(j paused "$R")"
check "reading it acknowledges nothing" "f" "$(rowof 0 | cut -d'|' -f6)"
check "opening it does" "1|t" "$(j acknowledged "$(ack)")|$(rowof 0 | cut -d'|' -f6)"
check "its ping would not be sent now: there is nothing to call him for" "SETTLED" "$(j code "$(q -c "select owner_ping_words('$A','digest',(select id from owner_digest where owner_id='$A' limit 1))")")"

echo "-- K3: the three newest changes with their targets, and every unresolved issue"
as_user $A authenticated "select push_device_set('https://push.example/a', 'p256-key', 'auth-key')" >/dev/null
D1=$(due 1)
WK=$(q -c "insert into work_item (owner_id, title, goal) values ('$A','Ship the build','A goal') returning id" | head -1)
q -c "delete from work_event where owner_id='$A'" >/dev/null
for i in 1 2 3 4 5; do event "Step $i done" "$(q -c "select '$D1'::timestamptz - interval '$((10 - i)) hours'")"; done
q -c "update work_event set work_item_id='$WK' where summary='Step 5 done'" 2>/dev/null >/dev/null || q -c "set session_replication_role = replica; update work_event set work_item_id='$WK' where summary='Step 5 done'" >/dev/null
event "His own edit" "$(q -c "select '$D1'::timestamptz - interval '2 hours'")" status Dave
event "Before the last report" "$(q -c "select '$D0'::timestamptz - interval '1 hour'")"
event "After this report" "$(q -c "select '$D1'::timestamptz + interval '1 hour'")"
F1=$(flag stalled job-1); Q1=$(ask "Which venue?"); R1=$(req "Add a task")
flag unacknowledged "$CL/seat" >/dev/null
check "day two: made" "1" "$(j made "$(tick "$D1")")"
check "five of the assistant's changes since the last report, three things open" "built|5|3|f||f|f" "$(rowof 1)"
W=$(q -c "select owner_ping_words('$A','digest',(select id from owner_digest where owner_id='$A' order by day desc limit 1))")
check "the ping says counts and no word of his" "Your Morning Report|5 Changes · 3 Need You" "$(j title "$W")|$(j body "$W")"
T=$(q -c "select owner_ping_take(100)")
check "the worker is handed it like any other ping" "digest|Your Morning Report|5 Changes · 3 Need You|1" \
  "$(python3 -c "import json,sys; r=[x for x in json.loads(sys.argv[1]) if x['kind']=='digest']; print('|'.join([r[0]['kind'],r[0]['title'],r[0]['body'],str(len(r[0]['devices']))]) if r else 'none')" "$T")"
R=$(today)
check "his read: the three newest, newest first, and how many more" "Step 5 done|Step 4 done|Step 3 done|2|5" \
  "$(j report.changes.0.summary "$R")|$(j report.changes.1.summary "$R")|$(j report.changes.2.summary "$R")|$(j report.more "$R")|$(j report.count "$R")"
check "a change names its target" "$WK|Ship the build|Claude" "$(j report.changes.0.work_id "$R")|$(j report.changes.0.work_title "$R")|$(j report.changes.0.who "$R")"
check "his own edit, and what fell outside the day, are not in it" "0" "$(python3 -c "import json,sys; print(sum(1 for c in json.loads(sys.argv[1])['report']['changes'] if c['summary'] in ('His own edit','Before the last report','After this report')))" "$R")"
check "every unresolved issue, each with the id its Needs You line goes by" "flag:$F1,question:$Q1,request:$R1" \
  "$(python3 -c "import json,sys; print(','.join(sorted(i['is']+':'+i['id'] for i in json.loads(sys.argv[1])['report']['issues'])))" "$R")"
check "an unconfirmed message is not an issue (0085: a word on Who Is Here)" "3" "$(n "$(j report.issues "$R")")"
check "another account reads none of it" "true||false" "$(RB=$(today $B); echo "$(j ok "$RB")|$(j report "$RB")|$(j paused "$RB")")"

echo "-- delivered is the push service's yes, never the build"
check "before the worker has answered: not delivered" "f" "$(tick "$D1" "+ interval '2 minutes'" >/dev/null; rowof 1 | cut -d'|' -f4)"
setping 1 first sent
check "sent: the next look writes it delivered" "1|t" "$(j delivered "$(tick "$D1" "+ interval '3 minutes'")")|$(rowof 1 | cut -d'|' -f4)"

echo "-- K4: twelve hours with no acknowledgment pauses new autonomous runs and raises ONE flag"
check "eleven hours fifty-nine: nothing" "0|f|0|0" "$(j paused "$(tick "$D1" "+ interval '11 hours 59 minutes'")")|$(paused)|$(flags)"
check "twelve hours: paused, and one flag" "1|t|1|1" "$(j paused "$(tick "$D1" "+ interval '12 hours'")")|$(paused)|$(flags)"
check "the row says why" "unread" "$(rowof 1 | cut -d'|' -f5)"
check "an hour later: the same pause, the same one flag, not raised again" "0|t|1|1" "$(j paused "$(tick "$D1" "+ interval '13 hours'")")|$(paused)|$(flags)"
FL=$(q -c "select id from agent_flag where owner_id='$A' and kind='digest_unread' and resolved_at is null")
check "the flag owes him a trouble ping (0092), in fixed words" "trouble|Your Morning Report Is Waiting" \
  "$(q -c "select kind from owner_ping where source_id='$FL'")|$(j body "$(q -c "select owner_ping_words('$A','trouble','$FL')")")"
check "another flag's words are still 0092's own" "Claude Stopped Making Progress" "$(j body "$(q -c "select owner_ping_words('$A','trouble','$F1')")")"
check "his read says paused, and why" "true|true|unread" "$(R=$(today); echo "$(j paused "$R")|$(j report.paused "$R")|$(j report.pause_why "$R")")"
check "another account is not paused by it" "f" "$(paused $B)"
check "IT LIFTS THE MOMENT HE ACKNOWLEDGES: opened, the pause is over and the flag is down" "1|f|0|0" "$(j acknowledged "$(ack)")|$(paused)|$(flags)"
check "and a later look does not pause it again" "0|f" "$(j paused "$(tick "$D1" "+ interval '14 hours'")")|$(paused)"

echo "-- Got It on the flag is the same acknowledgment"
D2=$(due 2)
tick "$D2" >/dev/null; setping 2 first sent; tick "$D2" "+ interval '12 hours'" >/dev/null
FL=$(q -c "select id from agent_flag where owner_id='$A' and kind='digest_unread' and resolved_at is null")
check "(paused again on day three)" "t|1|1" "$(paused)|$(flags)"
check "Got It (0084's room_flag_ack): the flag closes, the report is acknowledged, the pause lifts" "true|f|0|0|flag" \
  "$(j acknowledged "$(as_user $A authenticated "select room_flag_ack('$FL')")")|$(paused)|$(flags)|$(q -c "select ack_how from owner_digest where owner_id='$A' order by day desc limit 1")"

echo "-- K5: a push that fails is tried again once, only after five minutes, and then the same one flag"
D3=$(due 3)
tick "$D3" >/dev/null; setping 3 first failed "'HTTP_500'"
check "four minutes on: no retry yet, nothing paused" "0|f|none" "$(j retried "$(tick "$D3" "+ interval '4 minutes'")")|$(paused)|$(ping 3 again)"
check "five minutes on: paused, and the report is owed again, once" "1|t|due|" "$(j retried "$(tick "$D3" "+ interval '5 minutes'")")|$(paused)|$(ping 3 again)"
check "a minute later it is not owed a third time: two pings for that day, ever" "0|2" "$(j retried "$(tick "$D3" "+ interval '6 minutes'")")|$(q -c "select count(*) from owner_ping p join owner_digest d on p.source_id in (d.id, d.again_id) where p.kind='digest' and d.owner_id='$A' and d.day = ((now() at time zone '$Z')::date + 2 + 3)")"
setping 3 again failed "'HTTP_500'"
check "still missing five minutes after the retry: the one flag goes up, and it stays paused" "1|t|1|1|t" "$(j escalated "$(tick "$D3" "+ interval '10 minutes'")")|$(paused)|$(flags)|$(rowof 3 | cut -d'|' -f7)"
check "twelve hours on it is the SAME incident: one flag, seen twice" "1|2" "$(tick "$D3" "+ interval '12 hours'" >/dev/null; flags)"
check "he opens it: everything lifts" "f|0|0" "$(ack >/dev/null; echo "$(paused)|$(flags)")"

echo "-- K5: a retry that gets through lifts the pause with no flag"
D4=$(due 4)
tick "$D4" >/dev/null; setping 4 first failed "'HTTP_500'"; tick "$D4" "+ interval '5 minutes'" >/dev/null
check "(paused while it is missing)" "t" "$(paused)"
setping 4 again sent
check "the retry was sent: delivered, the pause is over, no flag" "1|t|f|0|0" "$(j delivered "$(tick "$D4" "+ interval '6 minutes'")")|$(rowof 4 | cut -d'|' -f4)|$(paused)|$(flags)"
ack >/dev/null

echo "-- K5: a report that cannot be made pauses at the due time, is tried once more, then the flag"
D5=$(due 5)
q -c "alter function jarvis_digest_build(uuid, timestamptz, timestamptz) rename to jarvis_digest_build_real" >/dev/null
q -c "create function jarvis_digest_build(p_owner uuid, p_since timestamptz, p_until timestamptz) returns jsonb language plpgsql as \$\$ begin raise exception 'planted'; end \$\$" >/dev/null
check "the build fails: the row is missing and runs pause AT the due time" "missing|||f|missing|f|f|t" "$(tick "$D5" >/dev/null; rowof 5)|$(paused)"
check "four minutes on it is not tried again" "0" "$(j retried "$(tick "$D5" "+ interval '4 minutes'")")"
check "five minutes on it is tried once more; still failing, the flag goes up" "1|1|failed|t|1|1" \
  "$(T=$(tick "$D5" "+ interval '5 minutes'"); echo "$(j retried "$T")|$(j escalated "$T")")|$(rowof 5 | cut -d'|' -f1)|$(paused)|$(flags)"
check "and never a third time" "0|2" "$(j retried "$(tick "$D5" "+ interval '20 minutes'")")|$(q -c "select tries from owner_digest where owner_id='$A' order by day desc limit 1")"
check "his read still answers, and opening it lifts the pause" "failed|1|f|0|0" "$(j report.state "$(today)")|$(j acknowledged "$(ack)")|$(paused)|$(flags)"
D6=$(due 6)
tick "$D6" >/dev/null
check "(day seven: missing and paused)" "missing|t" "$(rowof 6 | cut -d'|' -f1)|$(paused)"
q -c "drop function jarvis_digest_build(uuid, timestamptz, timestamptz)" -c "alter function jarvis_digest_build_real(uuid, timestamptz, timestamptz) rename to jarvis_digest_build" >/dev/null
check "the retry gets through: built, owed its ping, the pause lifted, no flag" "1|0|built|f|0|0|due|" \
  "$(T=$(tick "$D6" "+ interval '5 minutes'"); echo "$(j retried "$T")|$(j escalated "$T")")|$(rowof 6 | cut -d'|' -f1)|$(paused)|$(flags)|$(ping 6)"
ack >/dev/null

echo "-- his quiet hours hold the ping, and that is no failure"
D7=$(due 7)
as_user $A authenticated "select owner_ping_rule_set(to_char((now() at time zone 'UTC') - interval '1 hour', 'HH24:MI'), to_char((now() at time zone 'UTC') + interval '1 hour', 'HH24:MI'), 'UTC', '{}')" >/dev/null
tick "$D7" >/dev/null; q -c "select owner_ping_take(100)" >/dev/null
check "held by quiet hours" "skipped|QUIET" "$(ping 7)"
check "five and ten minutes on: no retry, no pause, no flag; the report stands on the page" "0|0|f|0|0|built" \
  "$(j retried "$(tick "$D7" "+ interval '6 minutes'")")|$(j escalated "$(tick "$D7" "+ interval '11 minutes'")")|$(paused)|$(flags)|$(j report.state "$(today)")"
as_user $A authenticated "select owner_ping_rule_set(null, null, 'UTC', '{}')" >/dev/null
ack >/dev/null

echo "-- the time and the off switch are his"
check "a time that is not a time, a zone that is not a zone and no choice are refused" "BAD_TIME|BAD_ZONE|BAD_CHOICE" \
  "$(j code "$(as_user $A authenticated "select digest_set(true, '7am', null)")")|$(j code "$(as_user $A authenticated "select digest_set(true, '07:00', 'Mars/Olympus')")")|$(j code "$(as_user $A authenticated "select digest_set(null)")")"
check "09:30, in the zone his phone names" "true|09:30|America/Chicago|true" "$(R=$(as_user $A authenticated "select digest_set(true, '09:30', 'America/Chicago')"); echo "$(j ok "$R")|$(j rule.at "$R")|$(j rule.tz "$R")|$(j rule.on "$R")")"
D8C=$(q -c "select (((now() at time zone 'America/Chicago')::date + 2 + 9) + time '09:30') at time zone 'America/Chicago'")
check "at 07:00 New York that day: nothing; at 09:30 Chicago: the report" "0|1" "$(j made "$(tick "$(due 9)")")|$(j made "$(tick "$D8C")")"
check "more than six hours late is not sent that day" "0" "$(q -c "delete from owner_digest where owner_id='$A' and day = (select max(day) from owner_digest where owner_id='$A')" >/dev/null; j made "$(tick "$D8C" "+ interval '6 hours'")")"
tick "$D8C" >/dev/null; tick "$D8C" "+ interval '12 hours'" >/dev/null
check "(paused, with a flag)" "t|1" "$(paused)|$(flags | cut -d'|' -f1)"
check "OFF: what is open is acknowledged with it, so nothing stays paused behind a switch" "false|f|0|off" \
  "$(j rule.on "$(as_user $A authenticated "select digest_set(false)")")|$(paused)|$(flags | cut -d'|' -f1)|$(q -c "select ack_how from owner_digest where owner_id='$A' order by day desc limit 1")"
check "off: the next day makes none, and the time he chose is kept" "0|09:30" "$(j made "$(tick "$D8C" "+ interval '1 day'")")|$(j rule.at "$(today)")"
check "an account with no assistant that sets a time itself gets its report" "1" "$(as_user $B authenticated "select digest_set(true, '07:00', '$Z')" >/dev/null; j made "$(tick "$(due 12)")")"
as_user $A authenticated "select digest_set(true, '07:00', '$Z')" >/dev/null

echo "-- who may call"
check "a signed-in person cannot run the clock, ask the gateway's question, or read the tables" "42501|42501|42501|42501" \
  "$(as_user_state $A authenticated "select digest_tick()")|$(as_user_state $A authenticated "select digest_runs_paused('$A')")|$(as_user_state $A authenticated "select * from owner_digest")|$(as_user_state $A authenticated "select owner_ping_words('$A','digest','$A')")"
check "nobody signed out can read or set anything" "42501|42501|42501" "$(as_user_state "" anon "select digest_today()")|$(as_user_state "" anon "select digest_set(true)")|$(as_user_state "" anon "select digest_ack()")"
check "the server may ask" "ok|ok" "$(as_user_state "" service_role "select digest_runs_paused('$A')")|$(as_user_state "" service_role "select digest_tick()")"
check "an acknowledgment takes only his two words" "BAD_CHOICE" "$(j code "$(ack "'off'")")"

echo "-- beside 0101, which wraps the same words, in every order"
for f in $(ls "$here"/../migrations/01*.sql | sort); do case "$(basename "$f")" in 011[4-9]*) continue;; esac; q -f "$f" >/dev/null; done
D13=$(due 13); tick "$D13" >/dev/null
digestwords() { j body "$(q -c "select owner_ping_words('$A','digest',(select id from owner_digest where owner_id='$A' order by day desc limit 1))")"; }
check "0101 to 0107 run AFTER this file: the digest is still read, through 0101's wrap" "No Changes · 3 Need You|true" "$(digestwords)|$(j rule.push "$(today)")"
q -f "$UP" >/dev/null
check "this file run again then: rewritten where it stands, nothing loops, the top is still 0101's" "No Changes · 3 Need You|Claude Stopped Making Progress|0|true" \
  "$(digestwords)|$(j body "$(q -c "select owner_ping_words('$A','trouble','$F1')")")|$(q -c "select position('owner_ping_words_before_digest(' in pg_get_functiondef('owner_ping_words(uuid, text, uuid)'::regprocedure))")|$(j rule.push "$(today)")"
T=$(q -c "select owner_ping_take(100)")
check "with 0106's take in, the worker is still handed the digest with its words" "Your Morning Report" \
  "$(python3 -c "import json,sys; r=[x for x in json.loads(sys.argv[1]) if x['kind']=='digest']; print(r[0]['title'] if r else 'none')" "$T")"

echo "-- the way back, and forward again"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "rolled back: no table, no function, and the words are as they were before it" "||0|0" \
  "$(q -c "select coalesce(to_regclass('owner_digest')::text,'') || '|' || coalesce(to_regprocedure('digest_today()')::text,'') || '|' || (select count(*) from pg_proc where proname='owner_ping_words_before_digest') || '|' || (select count(*) from pg_proc where prosrc like '%owner_ping_words_before_digest(%')")"
check "no digest flag is left standing" "0" "$(q -c "select count(*) from agent_flag where kind='digest_unread' and resolved_at is null")"
check "a trouble ping still has its words" "Claude Stopped Making Progress" "$(j body "$(q -c "select owner_ping_words('$A','trouble','$F1')")")"
q -f "$UP" >/dev/null
check "applied again AFTER 0101 (the order they are numbered in): on top, and live" "true|true|t" \
  "$(R=$(today); echo "$(j ok "$R")|$(j rule.push "$R")")|$(q -c "select position('owner_ping_words_before_digest(' in pg_get_functiondef('owner_ping_words(uuid, text, uuid)'::regprocedure)) > 0" | sed 's/true/t/')"
# 0101's own words, as its file writes them, put back on top: what an earlier file run again does (the whole file cannot run after 0103).
python3 - "$here/../migrations/0101_wake_held_back.sql" > "$TMP" <<'PYX'
import sys
s = open(sys.argv[1]).read()
a = s.index("create or replace function owner_ping_words(")
print(s[a:s.index("$$;", a) + 3])
PYX
q -f "$TMP" >/dev/null
check "0101's words run again on top take the digest's words away, and his read says so" "false" "$(j rule.push "$(today)")"
q -f "$UP" >/dev/null
D14=$(due 14); tick "$D14" >/dev/null
check "this file again puts them back, over 0101's" "true|No Changes · 3 Need You|Claude Stopped Making Progress" \
  "$(j rule.push "$(today)")|$(digestwords)|$(j body "$(q -c "select owner_ping_words('$A','trouble','$F1')")")"

echo
if [ $fail = 0 ]; then echo "ALL OK ($count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
