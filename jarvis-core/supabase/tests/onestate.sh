#!/usr/bin/env bash
# Real-Postgres proof for 0085 (the urgent offer reaching a second assistant, Dave settling and cancelling, a hold stopping the next
# action, flags that clear with their cause, the turn budget, the one state). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./onestate.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=onestate_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
qs() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "$1" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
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
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

echo "-- the database: stub, every migration through 0084, fixtures, then 0085 twice"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0085*|0087*|0088*|0089*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -c "do \$\$ begin if not exists (select 1 from pg_publication where pubname='supabase_realtime') then create publication supabase_realtime; end if; end \$\$" >/dev/null
A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
CL=$(add Claude); DOT=$(add Dot); ALF=$(add Alfred)
for c in $CL $DOT $ALF; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
q -f "$here/../migrations/0085_one_state.sql" >/dev/null
q -f "$here/../migrations/0085_one_state.sql" >/dev/null
check "running it twice is fine" "1" "$(q -c "select count(*) from pg_class where relname='work_offer' and relkind='r'")"

new_work() { j work_id "$(q -c "select continuity_checkpoint('$A','$1',null,null,'{\"title\":\"$2\",\"goal\":\"$2, done.\",\"proof_required\":\"Tests\"}')")"; }
hold() { q -c "select continuity_room_deliver('$A','$1','',0,null,true)" >/dev/null; }
away() { q -c "update agent_seat set holding_until = null where connection_id='$1'" >/dev/null; }
claim() { q -c "select continuity_claim_v2('$A','$1','$2',$3,'',${4:-false})"; }
offer() { q -c "select continuity_offer_urgent('$A','$1','$2','Dave is waiting on it')"; }
tick() { q -c "select room_watchdog_tick()"; }
flags() { q -c "select count(*) from agent_flag where kind='$1' and work_item_id='$2' and resolved_at is null"; }
state() { q -c "select state from work_offer where work_item_id='$1' order by created_at desc limit 1"; }

echo "-- the urgent offer: one Holding assistant, then the next, inside 60 seconds"
W=$(new_work $CL "Fix the outage")
hold $DOT; hold $ALF; q -c "update agent_seat set last_ack_at = now() where connection_id='$DOT'" >/dev/null
O=$(offer $CL $W)
check "it goes to one assistant that is Holding" "Dot" "$(j offered_to "$O")"
check "as a private assignment about that work" "agent|assignment|$W" "$(q -c "select to_kind||'|'||purpose||'|'||work_item_id from agent_room_message where to_connection='$DOT' order by created_at desc limit 1")"
check "nobody else was handed it" "0" "$(q -c "select count(*) from agent_room_message where to_connection='$ALF'")"
check "asking again is the same offer" "true|$(j offer_id "$O")" "$(R=$(offer $CL $W); echo "$(j replay "$R")|$(j offer_id "$R")")"
check "before 20 seconds it does not move" "0" "$(j offers_moved "$(tick)")"
q -c "update work_offer set turn_until = now() - interval '1 second'" >/dev/null
check "unclaimed, it moves to the second assistant" "1" "$(j offers_moved "$(tick)")"
check "who is Alfred, under the same deadline" "1|60" "$(q -c "select count(*) from agent_room_message where to_connection='$ALF' and work_item_id='$W'")|$(q -c "select round(extract(epoch from deadline - created_at)) from work_offer where work_item_id='$W'")"
check "Alfred claims it" "true" "$(j urgent "$(claim $ALF $W 0 true)")"
check "and the offer is closed" "claimed" "$(state $W)"
check "work someone holds is not offered" "CLAIMED" "$(j error "$(offer $CL $W)")"

echo "-- nobody took it: one flag for Dave, cleared when the work moves"
W2=$(new_work $CL "Send the invoice")
away $DOT; away $ALF
check "with nobody Holding the offer waits" "" "$(j offered_to "$(offer $CL $W2)")"
q -c "update work_offer set deadline = now() - interval '1 second' where work_item_id='$W2'" >/dev/null
check "at the deadline it ends" "1|unclaimed" "$(j urgent_unclaimed "$(tick)")|$(state $W2)"
tick >/dev/null
check "one flag" "1" "$(flags urgent_unclaimed $W2)"
ST=$(as_user $A authenticated "select room_state()")
check "the one state names the work" "Send the invoice" "$(python3 -c "import json,sys; print([f['work_title'] for f in json.loads(sys.argv[1])['flags'] if f['kind']=='urgent_unclaimed'][0])" "$ST")"
claim $DOT $W2 0 >/dev/null
check "claimed: the flag clears" "0" "$(flags urgent_unclaimed $W2)"
q -c "select continuity_release('$A','$DOT','$W2',1)" >/dev/null
as_user $A authenticated "select agent_hub_set('$DOT','{\"every\":\"none\"}','UTC','{\"coordinate\":\"never\"}')" >/dev/null
W3=$(new_work $CL "Tier check"); hold $DOT
check "an assistant set to Never for coordinating is not offered work" "" "$(j offered_to "$(offer $CL $W3)")"
as_user $A authenticated "select agent_hub_set('$DOT','{\"every\":\"none\"}','UTC','{}')" >/dev/null

echo "-- Dave settles what nobody can check"
W4=$(new_work $CL "Email the client")
claim $CL $W4 0 >/dev/null
q -c "select continuity_effect_begin('$A','$CL','$W4',1,'w4:email','email.send','client',false)" >/dev/null
q -c "update work_claim set expires_at = now() where work_item_id='$W4'" >/dev/null
tick >/dev/null
F=$(q -c "select id from agent_flag where subject='w4:email' and resolved_at is null")
ST=$(as_user $A authenticated "select room_state()")
check "the flag names the action and its target" "email.send|client" "$(python3 -c "import json,sys; f=[f for f in json.loads(sys.argv[1])['flags'] if f['kind']=='uncertain_effect'][0]; print(f['action']+'|'+f['target'])" "$ST")"
check "another person cannot settle it" "NOT_FOUND" "$(j error "$(as_user $B authenticated "select room_flag_settle('$F', true)")")"
check "he says it happened: done" "done" "$(j state "$(as_user $A authenticated "select room_flag_settle('$F', true)")")"
check "the flag closes, his word is the evidence" "0|Dave says it happened." "$(q -c "select count(*) from agent_flag where id='$F' and resolved_at is null")|$(q -c "select evidence from work_effect where idem_key='w4:email'")"
claim $CL $W4 1 >/dev/null
check "and it is never done again" "false" "$(j go "$(q -c "select continuity_effect_begin('$A','$CL','$W4',2,'w4:email','email.send','client',false)")")"

echo "-- one go per action: a second session on the same claim is never told to do it again"
W4B=$(new_work $CL "Send the second email"); claim $CL $W4B 0 >/dev/null
ebegin() { j go "$(q -c "select continuity_effect_begin('$A','$CL','$W4B',1,'w4b:email','email.send','client',true)")"; }
check "the first session goes, the second does not" "true|false" "$(ebegin)|$(ebegin)"
q -c "select continuity_effect_settle('$A','$CL','w4b:email','failed','the mail server refused it')" >/dev/null
check "settled as not done, it may be begun once more" "true|false" "$(ebegin)|$(ebegin)"

echo "-- a hold mid-work stops the next action; Dave cancels a job underway"
q -c "select continuity_effect_begin('$A','$CL','$W4',2,'w4:a','git.push','main',true)" >/dev/null
q -c "select continuity_effect_settle('$A','$CL','w4:a','done','pushed')" >/dev/null
H=$(q -c "insert into work_hold (owner_id, work_item_id, words, source_kind, recorded_by_kind) values ('$A','$W4','Stop','direct','user') returning id")
check "held: the next action is refused under a live claim" "HELD" "$(j error "$(q -c "select continuity_effect_begin('$A','$CL','$W4',2,'w4:b','git.push','main',true)")")"
q -c "update work_hold set lifted_at = now(), lift_words = 'Go' where id='$H'" >/dev/null 2>&1 || q -c "delete from work_hold where id='$H'" >/dev/null
q -c "select continuity_effect_begin('$A','$CL','$W4',2,'w4:c','vercel.deploy','prod',true)" >/dev/null
check "another person cannot cancel it" "NOT_FOUND" "$(j error "$(as_user $B authenticated "select work_cancel('$W4')")")"
check "he cancels it" "cancelled" "$(j status "$(as_user $A authenticated "select work_cancel('$W4')")")"
check "the remaining work stops" "WORK_CANCELLED" "$(j error "$(q -c "select continuity_effect_begin('$A','$CL','$W4',2,'w4:d','git.push','main',true)")")"
check "what was done stays recorded, what was underway is uncertain" "done|uncertain" "$(q -c "select state from work_effect where idem_key='w4:a'")|$(q -c "select state from work_effect where idem_key='w4:c'")"
check "the worker can still say what happened to it" "done" "$(j effect.state "$(q -c "select continuity_effect_settle('$A','$CL','w4:c','done','dpl_1')")")"
check "and is told, privately" "cancellation|agent" "$(q -c "select purpose||'|'||to_kind from agent_room_message where work_item_id='$W4' and to_connection='$CL' order by created_at desc limit 1")"
check "a second cancel is a replay" "true" "$(j replay "$(as_user $A authenticated "select work_cancel('$W4')")")"

echo "-- the turn budget: assistants answering each other stop; Dave is always reachable; his word starts them again"
say() { q -c "select continuity_room_post_seat('$A','$1','','$2',${3:-null},null,'information',null,${4:-null})"; }
M=$(j id "$(say $CL 'one')"); n=1; who=$DOT; last=""
while [ $n -lt 30 ]; do R=$(say $who "Got it" null "'$M'"); last=$(j error "$R"); [ -n "$last" ] && break; M=$(j id "$R"); n=$((n+1)); [ $who = $DOT ] && who=$CL || who=$DOT; done
check "automatic acknowledgments stop at 12 linked messages" "TURN_BUDGET|12" "$last|$n"
check "a message to Dave still goes" "owner" "$(j to "$(say $who 'We are looping' "'dave'" "'$M'")")"
n=0; last=""; while [ $n -lt 80 ]; do R=$(say $who "Ok $n"); last=$(j error "$R"); [ -n "$last" ] && break; n=$((n+1)); [ $who = $DOT ] && who=$CL || who=$DOT; done
check "and without replies linked, the back-and-forth still stops" "TURN_BUDGET" "$last"
as_user $A authenticated "select room_post('Carry on', null)" >/dev/null
check "Dave speaks: they may talk again" "" "$(j error "$(say $CL 'Carrying on')")"

echo "-- the doors"
check "his phone reads only his own flags" "ok|0" "$(as_user_state $A authenticated "select * from agent_flag")|$(as_user $B authenticated "select count(*) from agent_flag")"
check "the browser cannot write one" 42501 "$(as_user_state $A authenticated "insert into agent_flag (owner_id, kind, subject) values ('$A','stalled','x')")"
check "the browser cannot make an offer" 42501 "$(as_user_state $A authenticated "select continuity_offer_urgent('$A','$CL','$W3','x')")"
check "anon cannot cancel" 42501 "$(as_user_state $A anon "select work_cancel('$W3')")"
check "a new flag reaches the open Room live" "1" "$(q -c "select count(*) from pg_publication_tables where pubname='supabase_realtime' and tablename='agent_flag'")"

echo "-- rollback, and forward again"
before=$(q -c "select count(*) from agent_room_message")
q -f "$here/../rollback/0085_one_state_down.sql" >/dev/null
check "every message kept, 0083's post and 0084's watchdog answer" "$before|1" "$(q -c "select count(*) from agent_room_message")|$(j ticks "$(q -c "update jarvis_watchdog set ticks = 0; select room_watchdog_tick(); select json_build_object('ticks', ticks) from jarvis_watchdog" | tail -1)")"
check "0084's one state answers" "false" "$(j watchdog.overdue "$(as_user $A authenticated "select room_state()")")"
q -f "$here/../migrations/0085_one_state.sql" >/dev/null
check "and 0085 applies again cleanly" "0" "$(j urgent_unclaimed "$(tick)")"

if [ $fail -ne 0 ]; then echo "SOME FAILED"; exit 1; fi
echo "ALL OK"
