#!/usr/bin/env bash
# Real-Postgres proof for 10/10 item 14, "a dependable handoff" (Astra's pass line, word for word): "Crash an agent after it acts and
# before it reports. Recover the job, preserve proof and prevent duplicate effects. A seen question remains open. A second seat on the
# same connection receives its own ping."
#
# It adds no migration. It runs her scenario, start to end, against the WHOLE chain as it stands in the repository (0001 to the newest),
# so it proves the pieces built in 0075 (questions), 0083 (one delivery record a seat), 0084 (the action ledger, generations, the
# watchdog) and 0086 (done needs proof) still hold TOGETHER under everything laid on top of them. Nothing here touches a real project.
# Time is driven by backdating rows, never by sleeping.
#
# Usage: eval "$(./local_pg.sh start)"; ./handoff.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=handoff_test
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
CL=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Claude') returning id")
DOT=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Dot') returning id")
for c in $CL $DOT; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done

new_work() { j work_id "$(q -c "select continuity_checkpoint('$A','$1',null,null,'{\"title\":\"$2\",\"goal\":\"$2, done and proven.\",\"proof_required\":\"The live address answers\"}')")"; }
claim() { q -c "select continuity_claim_v2('$A','$1','$2',$3,'${4:-}',${5:-false})"; }
gen() { q -c "select lease_version from work_claim where work_item_id='$1'"; }
rev() { q -c "select revision from work_item where id='$1'"; }
begin() { q -c "select continuity_effect_begin('$A','$1','$2',$3,'$4','$5',${6:-null},${7:-true})"; }
settle() { q -c "select continuity_effect_settle('$A','$1','$2','$3',${4:-null})"; }
tick() { q -c "select room_watchdog_tick()"; }

echo "-- 1. an agent acts, then dies before it reports"
W=$(new_work $CL "Deploy the site")
C=$(claim $CL $W 0); G=$(j generation "$C")
check "Claude holds the job, generation 1" "1" "$G"
q -c "select continuity_checkpoint('$A','$CL','$W',$(rev $W),'{\"next_step\":\"Deploy, then read the live address back\",\"artifacts\":[{\"kind\":\"commit\",\"title\":\"The build that goes out\",\"location\":\"abc1234\"}]}')" >/dev/null
check "its proof so far is on the record" "abc1234" "$(q -c "select location from work_artifact where work_item_id='$W'")"
E1=$(begin $CL $W $G "deploy:site:abc1234" "vercel.deploy" "'production'")
check "it says what it is about to do, under a permanent key, and is told to go" "true|intended" "$(j go "$E1")|$(j effect.state "$E1")"
# The deploy happens out in the world. The agent's process dies here: no settle, no checkpoint, no release.
q -c "update work_claim set expires_at = now() - interval '1 second' where work_item_id='$W'" >/dev/null
tick >/dev/null
check "the dead claim has lapsed; the job itself is still open and still Claude's last word" "t|in_progress" "$(q -c "select (expires_at < now())::text || '|' || (select status from work_item where id='$W') from work_claim where work_item_id='$W'" | sed 's/true/t/')"

echo "-- 2. another seat recovers the job, and the proof is still there"
C2=$(claim $DOT $W $G); G2=$(j generation "$C2")
check "Dot's claim is the next generation" "2" "$G2"
check "and it is handed the action nobody reported on, as uncertain, before it does anything" "deploy:site:abc1234" "$(python3 -c "import json,sys; print(','.join(sorted(x['key'] for x in json.loads(sys.argv[1]).get('uncertain_effects',[]))))" "$C2")"
check "the commit Claude recorded survived the crash" "abc1234|1" "$(q -c "select location || '|' || count(*) over () from work_artifact where work_item_id='$W'")"
check "the last checkpoint survived too: the next step is still written down" "Deploy, then read the live address back" "$(q -c "select next_step from work_checkpoint where work_item_id='$W' order by created_at desc limit 1")"

echo "-- 3. no duplicate effect, on either side"
check "Dot cannot run the deploy again: it is uncertain until somebody reconciles it" "UNCERTAIN" "$(j error "$(begin $DOT $W $G2 "deploy:site:abc1234" "vercel.deploy" "'production'")")"
check "the dead agent, back from the grave under its old generation, cannot run it either" "CLAIM_SUPERSEDED" "$(j error "$(begin $CL $W $G "deploy:site:abc1234" "vercel.deploy" "'production'")")"
check "nor start anything new" "CLAIM_SUPERSEDED" "$(j error "$(begin $CL $W $G "deploy:site:again" "vercel.deploy" "'production'")")"
check "nor checkpoint over Dot" "CLAIMED" "$(j error "$(q -c "select continuity_checkpoint('$A','$CL','$W',$(rev $W),'{\"next_step\":\"I am back\"}')")")"
check "Dot cannot wave it through on its word: reconciling needs evidence" "INVALID_PAYLOAD" "$(j error "$(settle $DOT "deploy:site:abc1234" done)")"
S=$(settle $DOT "deploy:site:abc1234" done "'deployment dpl_42 is live and serves abc1234'")
check "Dot checks the world, finds the deploy live, and settles it with what it saw" "done" "$(j effect.state "$S")"
A3=$(begin $DOT $W $G2 "deploy:site:abc1234" "vercel.deploy" "'production'")
check "asked again, the ledger says it is done and not to do it again" "false|Already done. Do not do it again." "$(j go "$A3")|$(j words "$A3")"
check "one action in the ledger, done once, with its evidence" "1|done|deployment dpl_42 is live and serves abc1234" "$(q -c "select count(*) || '|' || max(state) || '|' || max(evidence) from work_effect where work_item_id='$W'")"

echo "-- 4. a seen question remains open"
ASK='{"work_item_id":"'$W'","question":"Point the main address at the new deploy?","decision_maker":"dave","alternatives":[{"key":"yes","label":"Point it","unblocks":"The launch"},{"key":"no","label":"Leave it","unblocks":"Nothing"}],"recommendation":"yes"}'
QID=$(j question_id "$(as_user $A service_role "select continuity_ask('$A','$DOT','$ASK')")")
check "asked: queued" "queued" "$(q -c "select status from work_question where id='$QID'")"
OV=$(as_user $A authenticated "select continuity_overview()")
check "it reaches his overview: delivered" "delivered" "$(q -c "select status from work_question where id='$QID'")"
as_user $A authenticated "select question_seen('$QID')" >/dev/null
check "he opens it: seen" "seen" "$(q -c "select status from work_question where id='$QID'")"
check "seen is not answered: nothing was decided" "|" "$(q -c "select coalesce(answer_key,'') || '|' || coalesce(answered_at::text,'') from work_question where id='$QID'")"
check "the job still waits on it" "waiting|dave" "$(q -c "select status || '|' || next_owner from work_item where id='$W'")"
OV2=$(as_user $A authenticated "select continuity_overview()")
check "it is still in front of him the next time he looks" "Point the main address at the new deploy?" "$(python3 -c "import json,sys; print(','.join(x['question'] for x in json.loads(sys.argv[1]).get('questions',[]) if x['id']==sys.argv[2]))" "$OV2" "$QID")"
q -c "update work_question set created_at = created_at - interval '3 days', seen_at = seen_at - interval '3 days' where id='$QID'" >/dev/null 2>&1 || q -c "update work_question set created_at = created_at - interval '3 days' where id='$QID'" >/dev/null
tick >/dev/null
OV3=$(as_user $A authenticated "select continuity_overview()")
check "three days on, unanswered, it is still open and still his" "seen|1" "$(q -c "select status from work_question where id='$QID'")|$(python3 -c "import json,sys; print(len([x for x in json.loads(sys.argv[1]).get('questions',[]) if x['id']==sys.argv[2]]))" "$OV3" "$QID")"
ANS=$(as_user $A authenticated "select question_answer('$QID','yes','Point it')")
check "only his answer closes it" "answered|yes" "$(j status "$ANS")|$(j answer_key "$ANS")"

echo "-- 5. a second seat on the same connection receives its own ping"
deliver() { q -c "select continuity_room_deliver('$A', '$1', '$2', ${3:-0}, ${4:-null}, ${5:-false})"; }
bodies() { python3 -c "import json,sys; d=json.loads(sys.argv[1]); print(','.join(m['body'] for m in d.get('messages',[])))" "$1"; }
idlist() { python3 -c "import json,sys; d=json.loads(sys.argv[1]); print(\"array[\" + ','.join(\"'%s'::uuid\" % m['id'] for m in d.get('messages',[])) + \"]::uuid[]\")" "$1"; }
deliver $CL P1 >/dev/null; deliver $CL Duet >/dev/null
M=$(as_user $A authenticated "select room_post('Both of you: read the launch plan')")
MID=$(j id "$M")
[ -n "$MID" ] || MID=$(q -c "select id from agent_room_message where body = 'Both of you: read the launch plan' order by created_at desc limit 1")
check "one message from Dave is owed to each seat on Claude's connection, separately" "P1:1|Duet:1" "$(q -c "select 'P1:' || count(*) filter (where seat='P1') || '|Duet:' || count(*) filter (where seat='Duet') from agent_room_delivery where message_id='$MID' and connection_id='$CL'")"
D1=$(deliver $CL P1)
check "P1 is handed it" "Both of you: read the launch plan" "$(bodies "$D1")"
q -c "select continuity_room_ack('$A', '$CL', 'P1', $(idlist "$D1"))" >/dev/null
check "P1 confirming it confirms nothing for Duet" "P1:t|Duet:f" "$(q -c "select 'P1:' || bool_or(acked_at is not null) filter (where seat='P1') || '|Duet:' || bool_or(acked_at is not null) filter (where seat='Duet') from agent_room_delivery where message_id='$MID' and connection_id='$CL'" | sed 's/true/t/g; s/false/f/g')"
D2=$(deliver $CL Duet)
check "Duet still gets its own" "Both of you: read the launch plan" "$(bodies "$D2")"
q -c "select continuity_room_ack('$A', '$CL', 'Duet', $(idlist "$D2"))" >/dev/null
check "and now both have it, each on its own record" "2" "$(q -c "select count(*) from agent_room_delivery where message_id='$MID' and connection_id='$CL' and seat in ('P1','Duet') and acked_at is not null")"

echo
if [ "$fail" = 0 ]; then echo "handoff: all $count checks passed"; else echo "handoff: FAILED"; exit 1; fi
