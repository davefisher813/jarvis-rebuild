#!/usr/bin/env bash
# Real-Postgres proof for 10/10 item 15, "reachability people can trust" (Astra): "Show Holding only with a current server-observed
# wait. Scheduled shows the next check ... and Not live. Offer urgent work only to eligible live seats. If unclaimed in 60 seconds,
# escalate once with a tested fallback. Keep repeated failures in one incident." And from her pass line: "Kill a listener ... Prove the
# alternate route or label it unavailable."
#
# It adds no migration. It runs her scenario against the WHOLE chain as it stands in the repository, so 0083 (presence from the
# record), 0084 and 0085 (the urgent offer, one flag an incident) and 0087 (the knock, the alternate route) are seen to hold TOGETHER.
# Nothing here touches a real project. Time is driven by backdating rows, never by sleeping.
#
# What this cannot show, and does not claim: the 200 timed deliveries on each live route, and anything on a phone. Those are measured
# on the real HAiGEN (docs/catalog/PING-STATE.md says where each stands).
#
# Usage: eval "$(./local_pg.sh start)"; ./reach.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=reach_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v,sort_keys=True) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

echo "-- the database: stub, every migration in the repository, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
mk() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
CL=$(mk Claude); DOT=$(mk Dot); ALF=$(mk Alfred)
for c in $CL $DOT $ALF; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done

new_work() { j work_id "$(q -c "select continuity_checkpoint('$A','$1',null,null,'{\"title\":\"$2\",\"goal\":\"$2, done.\",\"proof_required\":\"Tests\"}')")"; }
hold() { q -c "select continuity_room_deliver('$A','$1','',0,null,true)" >/dev/null; }
claim() { q -c "select continuity_claim_v2('$A','$1','$2',$3,'',${4:-false})"; }
offer() { q -c "select continuity_offer_urgent('$A','$1','$2','Dave is waiting on it')"; }
tick() { q -c "select room_watchdog_tick()"; }
seat() { python3 -c "import json,sys; s=[x for x in json.loads(sys.argv[1])['seats'] if x['connection_id']==sys.argv[2] and x['seat']==''] ; print(s[0]['state'] if s else 'none')" "$(as_user $A authenticated "select room_state()")" "$1"; }
flags() { q -c "select count(*) || '|' || coalesce(max(times),0) from agent_flag where kind='$1' and resolved_at is null"; }

echo "-- 1. Holding is a wait the server saw, and nothing else"
check "connected, checked in, never held a wait: not Holding" "false" "$([ "$(seat $DOT)" = holding ] && echo true || echo false)"
q -c "insert into agent_checkin (connection_id, owner_id, last_checkin_at) values ('$DOT','$A', now()) on conflict (connection_id) do update set last_checkin_at = now()" >/dev/null 2>&1 || true
check "a check-in a second ago is still not presence" "false" "$([ "$(seat $DOT)" = holding ] && echo true || echo false)"
hold $DOT
check "a wait held just now: Holding" "holding" "$(seat $DOT)"

echo "-- 2. kill the listener"
# The process dies: no more waits. Nothing tells the server; it only stops seeing one.
q -c "update agent_seat set holding_until = now() - interval '1 second' where connection_id = '$DOT'" >/dev/null
check "its hold has run out: no longer Holding, with no word from the dead listener" "false" "$([ "$(seat $DOT)" = holding ] && echo true || echo false)"
q -c "insert into agent_checkin (connection_id, owner_id, next_due_at) values ('$DOT','$A', now() + interval '1 hour') on conflict (connection_id) do update set next_due_at = now() + interval '1 hour'" >/dev/null
check "with a rhythm and its next check ahead it is Scheduled, which is not live" "scheduled" "$(seat $DOT)"
check "and the state carries when that next check is, for the app to say in his own time" "true" "$(python3 -c "import json,sys; s=[x for x in json.loads(sys.argv[1])['seats'] if x['connection_id']==sys.argv[2]][0]; print(str(bool(s.get('next_due_at'))).lower())" "$(as_user $A authenticated "select room_state()")" "$DOT")"

echo "-- 3. urgent work goes only to a seat that is live"
W=$(new_work $CL "Call the venue back")
check "the dead listener cannot take urgent work" "NOT_HOLDING" "$(j error "$(claim $DOT $W 0 true)")"
hold $ALF
O=$(offer $CL $W)
check "the offer goes to the one seat that is Holding, never to the Scheduled one" "Alfred" "$(j offered_to "$O")"
check "one offer message, to Alfred alone" "1|0" "$(q -c "select count(*) filter (where to_connection='$ALF') || '|' || count(*) filter (where to_connection='$DOT') from agent_room_message where work_item_id='$W'")"

echo "-- 4. unclaimed in 60 seconds: one escalation, however long it goes on"
q -c "update work_offer set turn_until = now() - interval '1 second', deadline = now() - interval '1 second' where work_item_id='$W'" >/dev/null
T=$(tick)
check "at the deadline the offer ends unclaimed" "1|unclaimed" "$(j urgent_unclaimed "$T")|$(q -c "select state from work_offer where work_item_id='$W' order by created_at desc limit 1")"
check "Dave is told, once" "1|1" "$(flags urgent_unclaimed)"
tick >/dev/null; tick >/dev/null; tick >/dev/null
check "three more looks later it is still one incident, not four" "1" "$(q -c "select count(*) from agent_flag where kind='urgent_unclaimed'")"
check "and it is in the one state the app reads, with the job's name" "Call the venue back" "$(python3 -c "import json,sys; print(','.join(f.get('work_title','') for f in json.loads(sys.argv[1])['flags'] if f['kind']=='urgent_unclaimed'))" "$(as_user $A authenticated "select room_state()")")"
hold $ALF
check "the fallback is real: the job is still there to take, and a live seat takes it" "true" "$(j urgent "$(claim $ALF $W 0 true)")"
check "taken: the incident closes by itself" "0|0" "$(flags urgent_unclaimed)"

echo "-- 5. the alternate route for a seat that is not there: the knock, or it is said to be unavailable"
pass() { q -c "set session_replication_role = replica; update agent_room_message set created_at = created_at - interval '$1 seconds';
  update agent_knock set asked_at = asked_at - interval '$1 seconds', message_at = message_at - interval '$1 seconds', accepted_at = accepted_at - interval '$1 seconds',
    arrived_at = arrived_at - interval '$1 seconds', settled_at = settled_at - interval '$1 seconds'; update agent_knock_door set created_at = created_at - interval '$1 seconds'" >/dev/null; }
n() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1])))" "$1"; }
as_user $A authenticated "select room_post('Dot, are you there?', '$DOT')" >/dev/null
pass 25
check "Dot has no door: nothing is knocked, and nothing pretends to be" "0" "$(n "$(q -c "select room_knock_take()")")"
check "the message stays owed and unconfirmed on Dot's own record" "1" "$(q -c "select count(*) from agent_room_delivery d join agent_room_message m on m.id = d.message_id where d.connection_id='$DOT' and m.body = 'Dot, are you there?' and d.acked_at is null")"
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat) values ('$CL','$A','claude_task','trig_test','Duet on call')" >/dev/null
as_user $A authenticated "select room_post('Claude, are you there?', '$CL')" >/dev/null
# 0097 (26 December 2026): a seat that is not on a held wait is knocked at once. It was "not in the first seconds, then one knock at 20";
# the 20 seconds now belong only to a seat that is holding the Room open, and tests/doors.sh holds that case.
K=$(q -c "select room_knock_take()")
check "Claude has a door and is not there: one knock, at once, on Claude's own door" "1" "$(n "$K")"
check "and only one: a second look takes nothing" "0" "$(n "$(q -c "select room_knock_take()")")"
KID=$(q -c "select id from agent_knock order by asked_at desc limit 1")
q -c "select room_knock_settle('$KID','accepted',null,'session_x')" >/dev/null
check "the door saying yes is accepted, not arrived" "accepted" "$(q -c "select state from agent_knock where id='$KID'")"
pass 320; q -c "select room_knock_sweep()" >/dev/null
check "nobody came in five minutes: the route is said to have failed, on one line for Dave" "no_answer|1" "$(q -c "select state from agent_knock where id='$KID'")|$(q -c "select count(*) from agent_flag where kind='knock_no_answer' and resolved_at is null")"
q -c "select continuity_room_deliver('$A','$CL','Duet on call',0,null,true)" >/dev/null
check "the woken session arriving is seen by the server, and the line clears" "arrived|0" "$(q -c "select state from agent_knock where id='$KID'")|$(q -c "select count(*) from agent_flag where kind='knock_no_answer' and resolved_at is null")"

echo
if [ "$fail" = 0 ]; then echo "reach: all $count checks passed"; else echo "reach: FAILED"; exit 1; fi
