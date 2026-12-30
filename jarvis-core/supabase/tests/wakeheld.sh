#!/usr/bin/env bash
# Real-Postgres proof for migration 0101 (a wake held back by the day's ceiling shows itself). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./wakeheld.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_wakeheld_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
qerr() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@" 2>&1 | sed -n 's/.*ERROR:  //p' | head -1; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

M="$here/../migrations/0101_wake_held_back.sql"; DOWN="$here/../rollback/0101_wake_held_back_down.sql"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id='$A'" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
CL=$(add Duet); DOT=$(add Dot)
for c in $CL $DOT; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
dave() { j id "$(as_user $A authenticated "select room_post('$1', ${2:-null})")"; }
hear() { q -c "select continuity_room_deliver('$A','$1','$2',0,null,false)"; }
take() { q -c "select room_knock_take()"; }
n() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1])))" "$1"; }
sweep() { q -c "select room_knock_sweep()"; }
held() { q -c "select count(*) from agent_flag where kind='knock_held_back' ${1-and resolved_at is null}"; }
arrive() { q -c "set session_replication_role = replica; update agent_knock set state='arrived', arrived_at=clock_timestamp()-interval '10 minutes', accepted_at=clock_timestamp()-interval '10 minutes' where state='asked'" >/dev/null; }
clean() { q -c "set session_replication_role = replica; delete from agent_knock; delete from agent_flag; delete from agent_room_delivery; delete from agent_room_message; delete from owner_ping" >/dev/null; }
due() { q -c "select coalesce(string_agg(connection_id::text || ':' || message_id::text, ',' order by connection_id), '') from jarvis_knock_due()"; }

q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_duet','Duet on call','Duet','duet')" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, key_name) values ('$DOT','$A','wake_email','dot','Dot on call','dot')" >/dev/null
hear $CL Duet >/dev/null; hear $CL P1 >/dev/null; hear $DOT "" >/dev/null
q -c "update agent_seat set holding_until=null" >/dev/null

echo "-- the rule is 0097's, word for word"
check "0101's rule is 0097's text with the ceiling as its one argument" "same" "$(python3 - "$here/../migrations/0097_owner_room_wake.sql" "$M" <<'PY'
import re, sys
def body(path, name):
    s = open(path).read()
    m = re.search(r"create or replace function " + re.escape(name) + r"\n(returns table \([^\n]*\))\nlanguage sql stable security definer set search_path = public as \$\$\n(.*?)\n\$\$;", s, re.S)
    return m.group(1) + "\n" + m.group(2)
a = body(sys.argv[1], "jarvis_knock_due()").replace("(l->>'per_day')::int", "p_per_day")
b = body(sys.argv[2], "jarvis_knock_owed(p_per_day integer)")
print("same" if a == b else "DIFFERENT")
PY
)"
check "the undo carries 0097's text unchanged" "same" "$(python3 - "$here/../migrations/0097_owner_room_wake.sql" "$DOWN" <<'PY'
import re, sys
def body(path):
    s = open(path).read()
    m = re.search(r"create or replace function jarvis_knock_due\(\)\n(returns table \([^\n]*\))\nlanguage sql stable security definer set search_path = public as \$\$\n(.*?)\n\$\$;", s, re.S)
    return m.group(1) + "\n" + m.group(2)
print("same" if body(sys.argv[1]) == body(sys.argv[2]) else "DIFFERENT")
PY
)"
dave "Everyone, before" >/dev/null
BEFORE=$(due)
check "(0097 alone: both cold doors are due)" "2" "$(echo "$BEFORE" | tr ',' '\n' | grep -c .)"
check "without 0097's rule here it refuses to run" "0101 stopped, nothing changed. jarvis_knock_due() here is not 0097's. Apply 0097 first." \
  "$(q -f "$here/../rollback/0097_owner_room_wake_down.sql" >/dev/null; qerr -f "$M"; q -f "$here/../migrations/0097_owner_room_wake.sql" >/dev/null)"
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "running it twice is fine" "1|1|1" "$(q -c "select (select count(*) from pg_proc where proname='jarvis_knock_owed')||'|'||(select count(*) from pg_proc where proname='room_knock_sweep_0089')||'|'||(select count(*) from pg_proc where proname='owner_ping_words_0092')")"
check "who is due is exactly who was due before it" "$BEFORE" "$(due)"
check "the kind is allowed and the older kinds still are" "t|t|t" "$(q -c "select (pg_get_constraintdef(oid) like '%knock_held_back%')::text||'|'||(pg_get_constraintdef(oid) like '%knock_no_answer%')::text||'|'||(pg_get_constraintdef(oid) like '%send_stuck%')::text from pg_constraint where conname='agent_flag_kind_check'" | sed 's/true/t/g')"
clean

echo "-- under the ceiling nothing is said"
dave "Everyone, one" >/dev/null
check "a normal wake goes" "2" "$(n "$(take)")"
sweep >/dev/null
check "and no flag is raised" "0" "$(held)"
arrive; clean

echo "-- at the ceiling"
sent=0; for i in $(seq 1 16); do dave "Everyone $i" >/dev/null; K=$(take); sent=$((sent + $(n "$K"))); arrive; done
check "sixteen cold broadcasts with two doors: 24 wakes, then the ceiling" "24" "$sent"
q -c "set session_replication_role = replica; update agent_room_message set created_at = created_at - interval '40 minutes'" >/dev/null
sweep >/dev/null
check "at the ceiling with nothing waiting: no flag (the ceiling alone is not trouble)" "0" "$(held)"
M1=$(dave "Everyone, after the ceiling")
check "past the ceiling nothing is sent (the ceiling did not move)" "0|24" "$(n "$(take)")|$(q -c "select count(*) from agent_knock where state <> 'refused'")"
check "the sweep answers as before" "0" "$(sweep)"
check "and ONE flag says a wake was held back" "1|day|1" "$(q -c "select count(*)||'|'||min(subject)||'|'||min(times) from agent_flag where kind='knock_held_back' and resolved_at is null")"
F=$(q -c "select id from agent_flag where kind='knock_held_back' and resolved_at is null")
check "its note for agents counts who was not woken" "2 assistant(s) were not woken" "$(q -c "select substring(detail from '[0-9]+ assistant\(s\) were not woken') from agent_flag where id='$F'")"
dave "Everyone, again" >/dev/null; sweep >/dev/null; sweep >/dev/null
check "more messages and more sweeps: still one flag, raised once" "1|1" "$(held "")|$(q -c "select times from agent_flag where id='$F'")"
ST=$(as_user $A authenticated "select room_state()")
check "his one state carries it" "knock_held_back" "$(python3 -c "import json,sys; print(','.join(f['kind'] for f in json.loads(sys.argv[1])['flags']))" "$ST")"
check "his phone is owed one ping for it" "1" "$(q -c "select count(*) from owner_ping where kind='trouble' and source_id='$F'")"
check "the ping says what it is" "Something Needs You|No Wakes Left Today" "$(q -c "select (w->>'title')||'|'||(w->>'body') from owner_ping_words('$A','trouble','$F') w")"
check "another kind of trouble keeps 0092's words" "Duet Could Not Be Woken" "$(F2=$(q -c "select jarvis_flag_raise('$A','knock_no_answer','$CL',null,'$CL','x')"); q -c "select w->>'body' from owner_ping_words('$A','trouble','$F2') w"; q -c "delete from agent_flag where id='$F2'" >/dev/null)"
check "a message's ping keeps 0092's words" "t" "$(q -c "select (owner_ping_words('$A','test',null)->>'body' = 'Test Alert')::text" | sed 's/true/t/')"
check "he can mark it seen" "true" "$(j acknowledged "$(as_user $A authenticated "select room_flag_ack('$F')")")"
check "seen, it is still there until a wake is free" "1" "$(held)"

echo "-- a wake is free again"
q -c "set session_replication_role = replica; update agent_knock set asked_at = asked_at - interval '25 hours' where id in (select id from agent_knock order by asked_at limit 2)" >/dev/null
sweep >/dev/null
check "the flag closes by itself" "0" "$(held)"
check "and the message that waited is knocked" "2" "$(n "$(take)")"
arrive
dave "Everyone, over it again" >/dev/null; sweep >/dev/null
check "over the ceiling again the same day: no second flag" "0|1" "$(held)|$(held "")"
q -c "set session_replication_role = replica; update agent_flag set raised_at = raised_at - interval '25 hours' where kind='knock_held_back'" >/dev/null
sweep >/dev/null
check "a day later it may be said once more" "1|2" "$(held)|$(held "")"
clean

echo "-- the watch can never stop the clock's sweep"
q -c "create or replace function room_knock_held_watch() returns integer language plpgsql as \$f\$ begin raise exception 'watch down'; end \$f\$" >/dev/null
M2=$(dave "Everyone, watch down")
take >/dev/null
q -c "set session_replication_role = replica; update agent_knock set asked_at = asked_at - interval '301 seconds'" >/dev/null
check "the sweep still does its own work with the watch broken" "2|2" "$(sweep)|$(q -c "select count(*) from agent_flag where kind='knock_no_answer' and resolved_at is null")"
q -f "$M" >/dev/null
clean

echo "-- ops/wake_proof.sql: the proof is read, and reading changes nothing"
MP=$(dave "Everyone, a secret word: zebrafinch")
K=$(take)
KID=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])[0]['id'])" "$K")
q -c "select room_knock_settle('$KID','accepted','200','session_x')" >/dev/null
q -c "set session_replication_role = replica; update agent_knock set arrived_at = asked_at + interval '6.5 seconds', state='arrived' where id='$KID'" >/dev/null
q -c "select continuity_room_ack('$A','$CL','Duet',(select array_agg(id) from agent_room_message))" >/dev/null
BEFORE_ROWS=$(q -c "select (select count(*) from agent_knock)||'|'||(select count(*) from agent_flag)||'|'||(select count(*) from agent_room_delivery where acked_at is not null)||'|'||(select count(*) from owner_ping)")
P=$(q -f "$here/../ops/wake_proof.sql")
check "it reads the same twice and changes no row" "$BEFORE_ROWS" "$(q -f "$here/../ops/wake_proof.sql" >/dev/null; q -c "select (select count(*) from agent_knock)||'|'||(select count(*) from agent_flag)||'|'||(select count(*) from agent_room_delivery where acked_at is not null)||'|'||(select count(*) from owner_ping)")"
check "setup: the rule, the flag, two doors by name" "True|True|Dot,Duet|24" "$(python3 -c "import json,sys; d=json.loads(sys.argv[1])['setup']; print(str(d['rule_0097'])+'|'+str(d['held_back_flag_0101'])+'|'+','.join(x['assistant'] for x in d['doors'])+'|'+str(d['ceiling_a_day']))" "$P")"
check "a wake's four times are there, and awake is the proof" "Dave|6.5|True|True" "$(python3 -c "import json,sys; w=[x for x in json.loads(sys.argv[1])['wakes'] if x['awake']][0]; print(w['from']+'|'+str(w['seconds_knock_to_awake'])+'|'+str(w['question'] is not None and w['knock'] is not None)+'|'+str(w['provider_said_yes'] is not None))" "$P")"
check "a knock nobody came for shows awake empty, never a guess" "1" "$(python3 -c "import json,sys; print(sum(1 for x in json.loads(sys.argv[1])['wakes'] if x['awake'] is None and x['seconds_knock_to_awake'] is None))" "$P")"
check "confirmations are counted per assistant with no 95th under 200" "Duet|True|True|None" "$(python3 -c "import json,sys; a=[x for x in json.loads(sys.argv[1])['acks'] if x['assistant']=='Duet'][0]; print(a['assistant']+'|'+str(a['confirmed']>=1)+'|'+str(a['median_seconds'] is not None)+'|'+str(a['p95_seconds']))" "$P")"
check "it carries no word of his, no address, no wake ID and no key" "clean" "$(python3 -c "import sys; p=sys.argv[1]; print('clean' if not any(x in p for x in ['zebrafinch','trig_duet','wake_hash','secret','@']) else 'LEAK')" "$P")"
clean

echo "-- who may run it"
check "nobody from the app or an API key runs the new functions" "f|f|f|f|f|f" "$(q -c "select has_function_privilege('anon','public.jarvis_knock_owed(integer)','execute')::text||'|'||has_function_privilege('authenticated','public.jarvis_knock_owed(integer)','execute')::text||'|'||has_function_privilege('authenticated','public.room_knock_held_watch()','execute')::text||'|'||has_function_privilege('authenticated','public.room_knock_sweep()','execute')::text||'|'||has_function_privilege('authenticated','public.room_knock_sweep_0089()','execute')::text||'|'||has_function_privilege('authenticated','public.owner_ping_words(uuid,text,uuid)','execute')::text" | sed 's/false/f/g;s/true/t/g')"
check "the clock's role still runs the sweep" "t" "$(q -c "select has_function_privilege('service_role','public.room_knock_sweep()','execute')::text" | sed 's/true/t/')"

echo "-- the undo"
dave "Everyone, before the undo" >/dev/null
NOW=$(due)
q -c "select jarvis_flag_raise('$A','knock_held_back','day',null,null,'x')" >/dev/null
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "undone twice: the wrapped functions are back under their own names and the rest is gone" "1|0|1|0|0|0" "$(q -c "select (select count(*) from pg_proc where proname='room_knock_sweep')||'|'||(select count(*) from pg_proc where proname='room_knock_sweep_0089')||'|'||(select count(*) from pg_proc where proname='owner_ping_words')||'|'||(select count(*) from pg_proc where proname='owner_ping_words_0092')||'|'||(select count(*) from pg_proc where proname='jarvis_knock_owed')||'|'||(select count(*) from pg_proc where proname='room_knock_held_watch')")"
check "who is due is who was due" "$NOW" "$(due)"
check "an open flag of the kind is closed, not left forever" "0" "$(held)"
check "the sweep and a wake work as 0097 left them" "0|2" "$(sweep)|$(n "$(take)")"
check "0097's own undo still applies after it" "ok" "$(q -f "$here/../rollback/0097_owner_room_wake_down.sql" >/dev/null && echo ok)"
q -f "$here/../migrations/0097_owner_room_wake.sql" >/dev/null; q -f "$M" >/dev/null
check "and both go back on" "1" "$(q -c "select count(*) from pg_proc where proname='jarvis_knock_owed'")"

if [ "$fail" = 0 ]; then echo "ALL OK"; else echo "SOME FAILED"; exit 1; fi
