#!/usr/bin/env bash
# Real-Postgres proof for migration 0075 (the agent layer, Phase 2: coordination, 2026-12-19). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./coordination.sh
#
# Astra: "Test an offline receiver, two simultaneous claims and an answer delivered twice." All three are here, with the rest:
# a lease renews without moving the item's revision; a lapsed holder cannot commit a late write; a new owner gets a higher lease
# version; a handoff leaves the sender accountable until the receiver confirms its sources and states its next step; a decline
# says why; a question is asked once and wakes what waits on it; a deadline never answers; another owner sees nothing.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=coordination_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
jget() { python3 -c "import json,sys; d=json.load(sys.stdin); v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if isinstance(v,list) and len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else v))" "$1"; }
jlen() { python3 -c "import json,sys; print(len(json.load(sys.stdin)))"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

echo "-- forward: stub, chain, fixtures; rollback 0075 gives 0074 back; forward twice"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 007[6-9]_*|00[89]*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -f "$here/../rollback/0075_agent_coordination_down.sql" >/dev/null
check "rollback removes the three tables" 0 "$(q -c "select count(*) from pg_class where relname in ('work_claim','work_handoff','work_question')")"
check "rollback gives 0074's functions their names back" "t|f" "$(q -c "select (to_regprocedure('continuity_inbox(uuid,uuid,bigint)') is not null)::text||'|'||(to_regprocedure('jarvis_inbox_0074(uuid,uuid,bigint)') is not null)::text" | sed 's/true/t/;s/false/f/;s/true/t/;s/false/f/')"
q -f "$here/../migrations/0075_agent_coordination.sql" >/dev/null
q -f "$here/../migrations/0075_agent_coordination.sql" >/dev/null
check "forward again is idempotent" 3 "$(q -c "select count(*) from pg_class where relname in ('work_claim','work_handoff','work_question') and relkind='r'")"

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
CLAUDE=50000000-0000-0000-0000-00000000000a
ASTRA=50000000-0000-0000-0000-0000000000a2
GEMINI=50000000-0000-0000-0000-0000000000a3
SVC=service_role
AUTH=authenticated
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject) values ('$ASTRA','$A','chatgpt','Astra','connected','https','{read_context}',now(),'read_only','sub-astra'), ('$GEMINI','$A','gemini','Gemini','connected','https','{read_context}',now(),'read_only','sub-gemini')" >/dev/null

echo "-- who may call what"
check "the browser cannot claim" 42501 "$(as_user_state $A $AUTH "select continuity_claim('$A','$CLAUDE','$A',0)")"
check "the browser cannot ask as an agent" 42501 "$(as_user_state $A $AUTH "select continuity_ask('$A','$CLAUDE','{}')")"
check "anon cannot answer" 42501 "$(as_user_state $A anon "select question_answer('$A','a')")"
check "the server cannot answer as the person" 42501 "$(as_user_state $A $SVC "select question_answer('$A','a')")"
check "the browser cannot write a claim" 42501 "$(as_user_state $A $AUTH "insert into work_claim (work_item_id, owner_id) values ('$A','$A')")"

new_work() { as_user $A $SVC "select continuity_checkpoint('$A','$1',null,null,'{\"title\":\"$2\",\"goal\":\"$2, done and proven.\",\"proof_required\":\"Tests and a live check\"}')" | jget work_id; }
rev() { q -c "select revision from work_item where id='$1'"; }

echo "-- claims"
W=$(new_work $CLAUDE "Build the question sheet")
C1=$(as_user $A $SVC "select continuity_claim('$A','$CLAUDE','$W',0)")
check "a first claim takes lease 1" "1|False" "$(echo "$C1" | jget lease_version)|$(echo "$C1" | jget renewed)"
REV=$(rev $W)
check "another agent's claim is refused while the lease is live" CLAIMED "$(as_user $A $SVC "select continuity_claim('$A','$ASTRA','$W',1)" | jget error)"
check "another agent cannot checkpoint it" CLAIMED "$(as_user $A $SVC "select continuity_checkpoint('$A','$ASTRA','$W',$REV,'{\"next_step\":\"x\"}')" | jget error)"
check "but it can still read it" "Build the question sheet, done and proven." "$(as_user $A $SVC "select continuity_resume('$A','$ASTRA','$W',0)" | jget goal)"
check "the holder renews with the version it holds" "1|true" "$(as_user $A $SVC "select continuity_claim('$A','$CLAUDE','$W',1)" | python3 -c "import json,sys; d=json.load(sys.stdin); print(str(d['lease_version'])+'|'+str(d['renewed']).lower())")"
check "renewing does not move the item's revision" "$REV" "$(rev $W)"
check "the holder checkpoints" "" "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$REV,'{\"verified_fact\":\"sheet drawn\"}')" | jget error)"
q -c "update work_claim set expires_at = now() - interval '1 second' where work_item_id='$W'" >/dev/null
REV=$(rev $W)
check "a lapsed holder cannot commit a late write" LEASE_EXPIRED "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$REV,'{\"verified_fact\":\"late\"}')" | jget error)"
check "a new owner takes the lapsed lease at a higher version" 2 "$(as_user $A $SVC "select continuity_claim('$A','$ASTRA','$W',1)" | jget lease_version)"
check "the old holder's version is stale now" VERSION_CONFLICT "$(as_user $A $SVC "select continuity_claim('$A','$CLAUDE','$W',1)" | jget error)"
check "and its late write still lands nowhere" CLAIMED "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$REV,'{\"verified_fact\":\"late\"}')" | jget error)"
check "no late checkpoint was written" 0 "$(q -c "select count(*) from work_checkpoint where work_item_id='$W' and verified_fact='late'")"
check "the claim is in the feed" 2 "$(q -c "select count(*) from work_event where kind='claim' and work_item_id='$W'")"
check "release ends the lease" True "$(as_user $A $SVC "select continuity_release('$A','$ASTRA','$W',2)" | jget released)"
check "an unclaimed item checkpoints as in Phase 1" "" "$(as_user $A $SVC "select continuity_checkpoint('$A','$GEMINI','$W',$(rev $W),'{\"next_step\":\"anyone\"}')" | jget error)"

echo "-- two simultaneous claims"
W2=$(new_work $CLAUDE "Race for the lease")
race() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $SVC" \
  -c "begin" -c "select continuity_claim('$A','$1','$W2',0)" -c "select pg_sleep(0.5)" -c "commit" 2>&1 | grep '^{' ; }
race $CLAUDE > "$here/.race1" & race $ASTRA > "$here/.race2" & wait
WON=$(cat "$here/.race1" "$here/.race2" | grep -v '"error"' | grep -c '"lease_version": 1' || true)
LOST=$(cat "$here/.race1" "$here/.race2" | grep -c '"error"' || true)
rm -f "$here/.race1" "$here/.race2"
check "exactly one claim wins" "1|1" "$WON|$LOST"
check "one holder, lease 1" 1 "$(q -c "select count(*) from work_claim where work_item_id='$W2' and holder is not null and lease_version=1")"

echo "-- handoffs, and an offline receiver"
W3=$(new_work $ASTRA "Ship the Hub questions")
as_user $A $SVC "select continuity_claim('$A','$ASTRA','$W3',0)" >/dev/null
check "only the one who has the work hands it over" SCOPE_DENIED "$(as_user $A $SVC "select continuity_handoff_offer('$A','$CLAUDE','$W3','$GEMINI','{\"objective\":\"x\"}')" | jget error)"
check "an offer needs an objective" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_handoff_offer('$A','$ASTRA','$W3','$GEMINI','{}')" | jget error)"
HO=$(as_user $A $SVC "select continuity_handoff_offer('$A','$ASTRA','$W3','$GEMINI','{\"objective\":\"Finish the question sheet and land it\",\"what_changed\":\"The schema is in\",\"last_verified\":\"coordination.sh passes\",\"remaining_steps\":[\"draw the sheet\",\"land it\"],\"proof_required\":\"Live on the Hub\"}')")
H=$(echo "$HO" | jget handoff_id)
check "the sender stays accountable until accepted" "offered|Astra" "$(echo "$HO" | jget status)|$(echo "$HO" | jget owner_until_accepted)"
check "one open offer per item" VERSION_CONFLICT "$(as_user $A $SVC "select continuity_handoff_offer('$A','$ASTRA','$W3','$CLAUDE','{\"objective\":\"x\"}')" | jget error)"
check "the item is still the sender's" "Astra" "$(q -c "select next_owner from work_item where id='$W3'")"
check "the receiver has never connected" "" "$(q -c "select coalesce(last_used_at::text,'') from agent_connection where id='$GEMINI'")"
IN=$(as_user $A $SVC "select continuity_inbox('$A','$GEMINI',0)")
check "the offline receiver finds the offer when it checks in" "Finish the question sheet and land it" "$(echo "$IN" | jget handoffs_offered.0.objective)"
check "with the remaining steps" '["draw the sheet", "land it"]' "$(echo "$IN" | jget handoffs_offered.0.remaining_steps)"
REV=$(rev $W3)
check "accepting needs the sources confirmed" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_handoff_accept('$A','$GEMINI','$H',$REV,false,'draw the sheet')" | jget error)"
check "accepting needs a stated next step" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_handoff_accept('$A','$GEMINI','$H',$REV,true,' ')" | jget error)"
check "another agent cannot accept it" NOT_FOUND "$(as_user $A $SVC "select continuity_handoff_accept('$A','$CLAUDE','$H',$REV,true,'x')" | jget error)"
check "a stale revision is refused" VERSION_CONFLICT "$(as_user $A $SVC "select continuity_handoff_accept('$A','$GEMINI','$H',$((REV+3)),true,'draw the sheet')" | jget error)"
AC=$(as_user $A $SVC "select continuity_handoff_accept('$A','$GEMINI','$H',$REV,true,'Draw the sheet from the catalog')")
check "accepted, with a fresh lease at a higher version" "accepted|2" "$(echo "$AC" | jget status)|$(echo "$AC" | jget lease_version)"
check "the work moved in the same step" "Gemini|$GEMINI" "$(q -c "select next_owner||'|'||owner_connection_id from work_item where id='$W3'")"
check "the receiver's next step is on the record" "Draw the sheet from the catalog" "$(as_user $A $SVC "select continuity_resume('$A','$ASTRA','$W3',0)" | jget handoff.receiver_next_step)"
check "the sender can no longer write it" CLAIMED "$(as_user $A $SVC "select continuity_checkpoint('$A','$ASTRA','$W3',$(rev $W3),'{\"next_step\":\"x\"}')" | jget error)"
check "accepting twice is a replay" True "$(as_user $A $SVC "select continuity_handoff_accept('$A','$GEMINI','$H',$REV,true,'again')" | jget replay)"
check "and moved nothing" 2 "$(q -c "select lease_version from work_claim where work_item_id='$W3'")"
check "the sender hears it was accepted" accepted "$(as_user $A $SVC "select continuity_inbox('$A','$ASTRA',0)" | jget my_offers.0.status)"
H2=$(as_user $A $SVC "select continuity_handoff_offer('$A','$GEMINI','$W3','$CLAUDE','{\"objective\":\"Review it\"}')" | jget handoff_id)
check "a decline says why" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_handoff_decline('$A','$CLAUDE','$H2','')" | jget error)"
check "declined, and the work stays with the sender" "declined|Gemini" "$(as_user $A $SVC "select continuity_handoff_decline('$A','$CLAUDE','$H2','I cannot open the Drive folder')" | jget status)|$(q -c "select next_owner from work_item where id='$W3'")"
H3=$(as_user $A $SVC "select continuity_handoff_offer('$A','$GEMINI','$W3','$CLAUDE','{\"objective\":\"Review it\",\"accept_by\":\"2026-01-01T00:00:00Z\"}')" | jget handoff_id)
check "a lapsed offer cannot be accepted" OFFER_EXPIRED "$(as_user $A $SVC "select continuity_handoff_accept('$A','$CLAUDE','$H3',$(rev $W3),true,'x')" | jget error)"
check "and reads as expired" expired "$(as_user $A $SVC "select continuity_resume('$A','$GEMINI','$W3',0)" | jget handoff.status)"
check "the work stays owned and visible" "Gemini" "$(q -c "select next_owner from work_item where id='$W3'")"
check "a revoked receiver cannot be offered work" NOT_FOUND "$(q -c "update agent_connection set status='revoked', revoked_at=now() where id='$ASTRA'" >/dev/null; as_user $A $SVC "select continuity_handoff_offer('$A','$GEMINI','$W3','$ASTRA','{\"objective\":\"x\"}')" | jget error)"
q -c "update agent_connection set status='connected', revoked_at=null where id='$ASTRA'" >/dev/null

echo "-- questions: asked once, routed to one decision maker, an answer delivered twice"
W4=$(new_work $CLAUDE "Pick the sheet order")
W5=$(new_work $GEMINI "Write the sheet tests")
as_user $A $SVC "select continuity_checkpoint('$A','$GEMINI','$W5',$(rev $W5),'{\"status\":\"waiting\",\"waiting_on\":\"The sheet order\"}')" >/dev/null
ASK='{"work_item_id":"'$W4'","question":"Which goes first on the sheet?","decision_maker":"dave","alternatives":[{"key":"rec","label":"Recommendation first","unblocks":"The sheet and its tests"},{"key":"order","label":"As asked","unblocks":"The sheet only"}],"recommendation":"rec","delay_cost":"The sheet waits","deadline":"2099-01-01T00:00:00Z","fallback":"Ship with the recommendation first, marked"}'
Q1=$(as_user $A $SVC "select continuity_ask('$A','$CLAUDE','$ASK')")
QID=$(echo "$Q1" | jget question_id)
check "a question is queued" "queued|False" "$(echo "$Q1" | jget status)|$(echo "$Q1" | jget existing)"
check "its work waits on the actual question" "waiting|Which goes first on the sheet?|dave" "$(q -c "select status||'|'||waiting_on||'|'||next_owner from work_item where id='$W4'")"
ASK2='{"work_item_id":"'$W4'","question":"which goes FIRST on the sheet","decision_maker":"dave","alternatives":[{"key":"a","label":"x"},{"key":"b","label":"y"}],"blocked_work":["'$W5'"]}'
Q2=$(as_user $A $SVC "select continuity_ask('$A','$GEMINI','$ASK2')")
check "the same question asked again is the same question" "$QID|True" "$(echo "$Q2" | jget question_id)|$(echo "$Q2" | jget existing)"
check "and the new blocked work is attached to it" "{$W5}" "$(q -c "select blocked_work from work_question where id='$QID'")"
check "one question, not two" 1 "$(q -c "select count(*) from work_question")"
check "alternatives need a key and a label each" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_ask('$A','$CLAUDE','{\"question\":\"x?\",\"alternatives\":[{\"key\":\"a\"},{\"key\":\"b\",\"label\":\"b\"}]}')" | jget error)"
check "two alternatives at least" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_ask('$A','$CLAUDE','{\"question\":\"x?\",\"alternatives\":[{\"key\":\"a\",\"label\":\"a\"}]}')" | jget error)"
check "queued until it reaches him" queued "$(q -c "select status from work_question where id='$QID'")"
OV=$(as_user $A $AUTH "select continuity_overview()")
check "his overview carries it, with the recommendation" "Which goes first on the sheet?|rec" "$(echo "$OV" | jget questions.0.question)|$(echo "$OV" | jget questions.0.recommendation)"
check "and that marks it delivered, not seen" delivered "$(q -c "select status from work_question where id='$QID'")"
check "seen only when he opens it" True "$(as_user $A $AUTH "select question_seen('$QID')" | jget marked)"
check "seen" seen "$(q -c "select status from work_question where id='$QID'")"
check "an answer outside the alternatives is refused" INVALID_PAYLOAD "$(as_user $A $AUTH "select question_answer('$QID','maybe')" | jget error)"
check "an agent cannot answer a question that is his" SCOPE_DENIED "$(as_user $A $SVC "select continuity_answer('$A','$CLAUDE','$QID','rec',null)" | jget error)"
ANS=$(as_user $A $AUTH "select question_answer('$QID','rec','Recommendation first, always')")
check "answered" "answered|rec" "$(echo "$ANS" | jget status)|$(echo "$ANS" | jget answer_key)"
check "the answer wakes every task that waited on it" 2 "$(echo "$ANS" | jget woke | jlen)"
check "both are ready now" "ready|ready" "$(q -c "select string_agg(status,'|') from work_item where id in ('$W4','$W5')")"
EV=$(q -c "select count(*) from work_event")
ANS2=$(as_user $A $AUTH "select question_answer('$QID','rec','Recommendation first, always')")
check "the same answer delivered twice is a replay" True "$(echo "$ANS2" | jget replay)"
check "and changes nothing, wakes nothing" "$EV" "$(q -c "select count(*) from work_event")"
check "a different answer afterwards is refused" VERSION_CONFLICT "$(as_user $A $AUTH "select question_answer('$QID','order')" | jget error)"
check "the asker sees the answer" "rec" "$(as_user $A $SVC "select continuity_inbox('$A','$CLAUDE',0)" | jget answers.0.answer_key)"
check "only the asker marks it applied" NOT_FOUND "$(as_user $A $SVC "select continuity_question_applied('$A','$GEMINI','$QID')" | jget error)"
check "applied" applied "$(as_user $A $SVC "select continuity_question_applied('$A','$CLAUDE','$QID')" | jget status)"
check "the item names its question and answer" "rec" "$(as_user $A $SVC "select continuity_resume('$A','$ASTRA','$W5',0)" | jget questions.0.answer_key)"

echo "-- a question for an agent; a deadline never answers"
W6=$(new_work $CLAUDE "Name the receipts")
AQ=$(as_user $A $SVC "select continuity_ask('$A','$CLAUDE','{\"work_item_id\":\"$W6\",\"question\":\"Which wording do the receipts use?\",\"decision_maker\":\"Astra\",\"alternatives\":[{\"key\":\"a\",\"label\":\"Saved\"},{\"key\":\"b\",\"label\":\"Done\"}],\"deadline\":\"2026-01-01T00:00:00Z\",\"fallback\":\"Keep Saved\"}')" | jget question_id)
check "the named agent finds it in its inbox" "Which wording do the receipts use?" "$(as_user $A $SVC "select continuity_inbox('$A','$ASTRA',0)" | jget questions_for_me.0.question)"
check "it is not on Dave's screen" 0 "$(as_user $A $AUTH "select continuity_overview()" | jget questions | jlen)"
check "a passed deadline is said, never answered" "true|queued|" "$(as_user $A $SVC "select continuity_resume('$A','$CLAUDE','$W6',0)" | python3 -c "import json,sys; q=json.load(sys.stdin)['questions'][0]; print(str(q['overdue']).lower()+'|'+q['status']+'|'+(q['answer_key'] or ''))")"
check "another agent cannot answer for the one named" SCOPE_DENIED "$(as_user $A $SVC "select continuity_answer('$A','$GEMINI','$AQ','a',null)" | jget error)"
check "the named agent answers" answered "$(as_user $A $SVC "select continuity_answer('$A','$ASTRA','$AQ','a','Saved')" | jget status)"
check "Dave cannot answer an agent's question" SCOPE_DENIED "$(as_user $A $AUTH "select question_answer('$AQ','a')" | jget error)"

echo "-- the feed, AI Off, another owner"
check "the feed carries the new kinds" "answer claim handoff question" "$(q -c "select string_agg(distinct kind,' ' order by kind) from work_event where kind in ('claim','handoff','question','answer')")"
check "the answer is in Dave's name" "Dave" "$(q -c "select actor_display from work_event where kind='answer' and ref_id='$QID'")"
q -c "insert into item (owner_id, entity_type, data) values ('$A','profile','{\"ai\":{\"level\":\"off\"}}')" >/dev/null
check "AI Off answers a claim" AI_DISABLED "$(as_user $A $SVC "select continuity_claim('$A','$CLAUDE','$W6',0)" | jget error)"
check "AI Off answers an ask" AI_DISABLED "$(as_user $A $SVC "select continuity_ask('$A','$CLAUDE','$ASK')" | jget error)"
q -c "delete from item where owner_id='$A' and entity_type='profile'" >/dev/null
check "another owner's connection cannot claim A's work" SCOPE_DENIED "$(as_user $B $SVC "select continuity_claim('$B','$CLAUDE','$W6',0)" | jget error)"
check "another person cannot answer A's question" NOT_FOUND "$(as_user $B $AUTH "select question_answer('$QID','rec')" | jget error)"
check "another person sees no questions" 0 "$(as_user $B $AUTH "select count(*) from work_question")"
check "another person sees no handoffs" 0 "$(as_user $B $AUTH "select count(*) from work_handoff")"

echo
if [ "$fail" = 0 ]; then echo "ALL OK"; else echo "SOME CHECKS FAILED"; exit 1; fi
