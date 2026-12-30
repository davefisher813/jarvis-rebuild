#!/usr/bin/env bash
# Real-Postgres proof for migration 0078 (the hub, Dave's order of 18 December). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./hub.sh
#
# Dave: one chat room where he and the agents talk to each other, under his three tiers (Never / Ask me / You're free); a message
# inbox per agent that shows everything waiting the moment it checks in; a per-agent check-in rhythm he sets.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=hub_test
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

echo "-- forward: stub, chain, fixtures; rollback 0078; forward twice"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0079_*|008*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -f "$here/../rollback/0078_agent_hub_down.sql" >/dev/null
check "rollback removes both tables" 0 "$(q -c "select count(*) from pg_class where relname in ('agent_room_message','agent_checkin')")"
check "rollback leaves 0077's work alone" 1 "$(q -c "select count(*) from pg_class where relname='work_stage'")"
q -f "$here/../migrations/0078_agent_hub.sql" >/dev/null
q -f "$here/../migrations/0078_agent_hub.sql" >/dev/null
check "forward again is idempotent" 2 "$(q -c "select count(*) from pg_class where relname in ('agent_room_message','agent_checkin') and relkind='r'")"

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
CLAUDE=50000000-0000-0000-0000-00000000000a
ASTRA=50000000-0000-0000-0000-0000000000a2
GEMINI=50000000-0000-0000-0000-0000000000a3
SVC=service_role
AUTH=authenticated
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject) values ('$ASTRA','$A','chatgpt','Astra','connected','https','{read_context,propose}',now(),'help_me','sub-astra')" >/dev/null
q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject) values ('$GEMINI','$A','gemini','Gemini','connected','https','{read_context}',now(),'read_only','sub-gemini')" >/dev/null

echo "-- who may call what"
check "the browser cannot check in as an agent" 42501 "$(as_user_state $A $AUTH "select continuity_checkin('$A','$CLAUDE')")"
check "the browser cannot post as an agent" 42501 "$(as_user_state $A $AUTH "select continuity_room_post('$A','$CLAUDE','hi')")"
check "the browser cannot ask the gateway's tier" 42501 "$(as_user_state $A $AUTH "select agent_hub_tier('$A','$CLAUDE','talk')")"
check "the server cannot post as the person" 42501 "$(as_user_state $A $SVC "select room_post('hi')")"
check "the server cannot set his rhythm" 42501 "$(as_user_state $A $SVC "select agent_hub_set('$CLAUDE','{\"every\":\"hour\"}','UTC','{}')")"
check "anon cannot read the hub" 42501 "$(as_user_state $A anon "select agent_hub_overview()")"
check "the browser cannot write the room directly" 42501 "$(as_user_state $A $AUTH "insert into agent_room_message (owner_id, author_kind, author_display, to_kind, body) values ('$A','user','Dave','everyone','x')")"
check "the browser cannot write a rhythm directly" 42501 "$(as_user_state $A $AUTH "insert into agent_checkin (connection_id, owner_id) values ('$CLAUDE','$A')")"

echo "-- the tiers"
check "with no choice made, reading is free" free "$(as_user $A $SVC "select agent_hub_tier('$A','$CLAUDE','read')" | jget tier)"
check "and a change is always his card" ask "$(as_user $A $SVC "select agent_hub_tier('$A','$CLAUDE','request')" | jget tier)"
check "an action not on the list is never" never "$(as_user $A $SVC "select agent_hub_tier('$A','$CLAUDE','delete')" | jget tier)"
check "a change can never be set free" INVALID_PAYLOAD "$(as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"none\"}','UTC','{\"request\":\"free\"}')" | jget error)"
check "ask is not a tier for the room" INVALID_PAYLOAD "$(as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"none\"}','UTC','{\"talk\":\"ask\"}')" | jget error)"
check "an unknown action is refused" INVALID_PAYLOAD "$(as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"none\"}','UTC','{\"spend\":\"free\"}')" | jget error)"
check "another person's assistant cannot be set" NOT_FOUND "$(as_user $B $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"none\"}','UTC','{}')" | jget error)"
check "a time zone that does not exist is refused" INVALID_PAYLOAD "$(as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"hour\"}','Mars/Olympus','{}')" | jget error)"
check "a day needs its time" INVALID_PAYLOAD "$(as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"day\"}','UTC','{}')" | jget error)"
check "a week needs its day" INVALID_PAYLOAD "$(as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"week\",\"at\":\"09:00\"}','UTC','{}')" | jget error)"
check "a time is a real time" INVALID_PAYLOAD "$(as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"day\",\"at\":\"25:00\"}','UTC','{}')" | jget error)"
S=$(as_user $A $AUTH "select agent_hub_set('$GEMINI','{\"every\":\"none\"}','UTC','{\"talk\":\"never\",\"request\":\"never\"}')")
check "Gemini's room is never" never "$(echo "$S" | jget policy.talk)"
check "Never reaches the gateway's tier" never "$(as_user $A $SVC "select agent_hub_tier('$A','$GEMINI','talk')" | jget tier)"
check "and the function refuses again" POLICY_NEVER "$(as_user $A $SVC "select continuity_room_post('$A','$GEMINI','hello')" | jget error)"
check "and reading the room" POLICY_NEVER "$(as_user $A $SVC "select continuity_room_read('$A','$GEMINI')" | jget error)"

echo "-- the rhythm"
H=$(as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"hour\"}','America/New_York','{}')")
check "every hour: due an hour out" t "$(q -c "select (next_due_at between now() + interval '59 minutes' and now() + interval '61 minutes')::text from agent_checkin where connection_id='$CLAUDE'" | cut -c1)"
check "not late" False "$(echo "$H" | jget late)"
check "a day at 9 is 9 on his clock" "09:00:00" "$(q -c "select to_char(jarvis_checkin_next('{\"every\":\"day\",\"at\":\"09:00\"}','America/New_York','2026-12-19 18:00:00+00') at time zone 'America/New_York','HH24:MI:SS')")"
check "the next 9 is tomorrow once today's has passed" "2026-12-20" "$(q -c "select (jarvis_checkin_next('{\"every\":\"day\",\"at\":\"09:00\"}','America/New_York','2026-12-19 18:00:00+00') at time zone 'America/New_York')::date")"
check "and today when it has not" "2026-12-19" "$(q -c "select (jarvis_checkin_next('{\"every\":\"day\",\"at\":\"15:00\"}','America/New_York','2026-12-19 18:00:00+00') at time zone 'America/New_York')::date")"
check "a week on Monday at 8 is the coming Monday" "2026-12-21 08:00" "$(q -c "select to_char(jarvis_checkin_next('{\"every\":\"week\",\"at\":\"08:00\",\"day\":1}','America/New_York','2026-12-19 18:00:00+00') at time zone 'America/New_York','YYYY-MM-DD HH24:MI')")"
check "the same day, later, is a week out once its time has passed" "2026-12-26 08:00" "$(q -c "select to_char(jarvis_checkin_next('{\"every\":\"week\",\"at\":\"08:00\",\"day\":6}','America/New_York','2026-12-19 18:00:00+00') at time zone 'America/New_York','YYYY-MM-DD HH24:MI')")"
check "his clock time holds across the spring change" "09:00" "$(q -c "select to_char(jarvis_checkin_next('{\"every\":\"day\",\"at\":\"09:00\"}','America/New_York','2027-03-14 12:00:00+00') at time zone 'America/New_York','HH24:MI')")"
check "none has no appointment" "" "$(q -c "select jarvis_checkin_next('{\"every\":\"none\"}','UTC',now())")"
q -c "update agent_checkin set next_due_at = now() - interval '20 minutes' where connection_id='$CLAUDE'" >/dev/null
check "twenty minutes past due is late, on his Hub" True "$(as_user $A $AUTH "select agent_hub_overview()" | python3 -c "import json,sys; print([a for a in json.load(sys.stdin)['agents'] if a['display_name']=='Claude'][0]['late'])")"

echo "-- the room"
check "an empty message is refused" INVALID_PAYLOAD "$(as_user $A $AUTH "select room_post('   ')" | jget error)"
check "a message to another person's assistant is refused" NOT_FOUND "$(as_user $B $AUTH "select room_post('hi','$CLAUDE')" | jget error)"
M1=$(as_user $A $AUTH "select room_post('Morning. Hub build is up; Claude, take the room.')")
check "his message to everyone" "everyone|Dave" "$(echo "$M1" | jget to)|$(echo "$M1" | jget from)"
M2=$(as_user $A $AUTH "select room_post('Astra, hold the gateway until 0078 is in.','$ASTRA')")
check "his message to one assistant" "agent|Astra" "$(echo "$M2" | jget to)|$(echo "$M2" | jget to_name)"
P=$(as_user $A $SVC "select continuity_room_post('$A','$CLAUDE','On it. Room and check-in first.')")
check "an assistant posts under its own name" "Claude|everyone" "$(echo "$P" | jget from)|$(echo "$P" | jget to)"
check "to Dave only" owner "$(as_user $A $SVC "select continuity_room_post('$A','$CLAUDE','One thing for you only.','Dave')" | jget to)"
check "to another assistant by name" "agent|Astra" "$(as_user $A $SVC "select continuity_room_post('$A','$CLAUDE','Astra: 0078 adds checkin.','astra')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['to']+'|'+d['to_name'])")"
check "to a name that is not here" NOT_FOUND "$(as_user $A $SVC "select continuity_room_post('$A','$CLAUDE','x','Nobody')" | jget error)"
check "to itself is not a conversation" NOT_FOUND "$(as_user $A $SVC "select continuity_room_post('$A','$CLAUDE','x','Claude')" | jget error)"
check "a message is never edited" fail "$(q -c "update agent_room_message set body='changed'" >/dev/null 2>&1 && echo edited || echo fail)"
check "Dave reads all five" 5 "$(as_user $A $AUTH "select agent_hub_overview()" | jget room | jlen)"
check "another person reads none of it" 0 "$(as_user $B $AUTH "select count(*) from agent_room_message")"
check "Astra reads everyone's, hers, and none of Claude's to Dave" 4 "$(as_user $A $SVC "select continuity_room_read('$A','$ASTRA')" | jget messages | jlen)"
check "Claude reads what it sent and everyone's, not Dave's word to Astra" 4 "$(as_user $A $SVC "select continuity_room_read('$A','$CLAUDE')" | jget messages | jlen)"

echo "-- check-in: everything waiting, once"
W=$(as_user $A $SVC "select continuity_checkpoint('$A','$ASTRA',null,null,'{\"title\":\"Gateway check\",\"goal\":\"Prove the door\",\"next_owner\":\"Astra\"}')" | jget work_id)
ASK='{"work_item_id":"'$W'","question":"Gateway first or room first?","decision_maker":"dave","alternatives":[{"key":"g","label":"Gateway"},{"key":"r","label":"Room"}],"recommendation":"g"}'
QID=$(as_user $A $SVC "select continuity_ask('$A','$ASTRA','$ASK')" | jget question_id)
as_user $A $AUTH "select question_answer('$QID','g','Gateway first')" >/dev/null
WT=$(as_user $A $AUTH "select agent_waiting('$ASTRA')")
check "his preview of Astra's inbox: the room she may read, not her own" 4 "$(echo "$WT" | jget room | jlen)"
check "and his answer" "Gateway first" "$(echo "$WT" | jget answers.0.answer_words)"
check "and her work" "Gateway check" "$(echo "$WT" | jget work.0.title)"
check "the preview marks nothing" "" "$(q -c "select last_checkin_at from agent_checkin where connection_id='$ASTRA'")"
OV=$(as_user $A $AUTH "select agent_hub_overview()")
check "his Hub counts what waits for her" "4|1" "$(echo "$OV" | python3 -c "import json,sys; a=[x for x in json.load(sys.stdin)['agents'] if x['display_name']=='Astra'][0]['waiting']; print(str(a['room'])+'|'+str(a['answers']))")"
C1=$(as_user $A $SVC "select continuity_checkin('$A','$ASTRA')")
check "checking in hands her the room" 4 "$(echo "$C1" | jget room | jlen)"
check "and the answer" 1 "$(echo "$C1" | jget answers | jlen)"
check "and her inbox, with its cursor" t "$(echo "$C1" | python3 -c "import json,sys; d=json.load(sys.stdin); print('t' if d['inbox']['cursor']>0 and d['inbox']['agent']=='Astra' else 'f')")"
check "and her tiers" ask "$(echo "$C1" | jget policy.request)"
check "with no rhythm set, no appointment" "" "$(echo "$C1" | jget next_due_at)"
C2=$(as_user $A $SVC "select continuity_checkin('$A','$ASTRA')")
check "a second check-in hands over nothing twice: the room" 0 "$(echo "$C2" | jget room | jlen)"
check "nor the answer" 0 "$(echo "$C2" | jget answers | jlen)"
check "nor the changes" 0 "$(echo "$C2" | jget inbox.changes | jlen)"
check "but her work is still hers" "Gateway check" "$(echo "$C2" | jget work.0.title)"
as_user $A $AUTH "select room_post('Astra, one more.','$ASTRA')" >/dev/null
check "a new message waits for the next" 1 "$(as_user $A $SVC "select continuity_checkin('$A','$ASTRA')" | jget room | jlen)"
CC=$(as_user $A $SVC "select continuity_checkin('$A','$CLAUDE')")
check "Claude checks in: the late flag clears and the next hour is set" "False" "$(echo "$CC" | jget late)"
check "due an hour after this check-in" t "$(q -c "select (next_due_at between now() + interval '59 minutes' and now() + interval '61 minutes')::text from agent_checkin where connection_id='$CLAUDE'" | cut -c1)"
check "Gemini's room is never: her check-in carries none of it" 0 "$(as_user $A $SVC "select continuity_checkin('$A','$GEMINI')" | jget room | jlen)"
as_user $A $AUTH "select agent_hub_set('$ASTRA','{\"every\":\"none\"}','UTC','{\"read\":\"never\"}')" >/dev/null
check "read never: no inbox in the check-in" "" "$(as_user $A $SVC "select continuity_checkin('$A','$ASTRA')" | jget inbox)"

echo "-- revoked and switched off"
q -c "update agent_connection set status='revoked', revoked_at=now() where id='$GEMINI'" >/dev/null
check "a revoked assistant cannot check in" CONNECTION_REVOKED "$(as_user $A $SVC "select continuity_checkin('$A','$GEMINI')" | jget error)"
check "and is gone from his Hub" 2 "$(as_user $A $AUTH "select agent_hub_overview()" | jget agents | jlen)"
check "and cannot be written to" NOT_FOUND "$(as_user $A $AUTH "select room_post('hi','$GEMINI')" | jget error)"
q -c "update auth.users set raw_app_meta_data = '{\"ai_allowed\":false}' where id='$A'" >/dev/null
check "AI off by the admin: no check-in" ADMIN_AI_DISABLED "$(as_user $A $SVC "select continuity_checkin('$A','$CLAUDE')" | jget error)"
check "and no post" ADMIN_AI_DISABLED "$(as_user $A $SVC "select continuity_room_post('$A','$CLAUDE','x')" | jget error)"

if [ $fail -ne 0 ]; then echo "SOME FAILED"; exit 1; fi
echo "ALL OK"
