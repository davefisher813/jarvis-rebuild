#!/usr/bin/env bash
# Real-Postgres proof for migration 0121 (an assistant can ASK to delete named records, 2 January 2027). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./agentdelete.sh
#
# The order: "build the agent delete path so the 4 approved HAiGEN junk items can be cleaned out". His law: delete is never a free power and
# always a card. So: the ask is the server's alone to make and is never free; it names 1 to 20 tasks, reminders or notes of his, each once,
# by id, kind and name, and never an event, a bill, a decision, a person or anybody else's record; asking deletes nothing and approving
# deletes nothing (the app does that, on his tap, into the Trash); one operation id is one request; his tap is bound to the payload's hash;
# 0076's own functions are not replaced and carry the new rows as they are (decide, settle, undone, status, withdraw, the stale reasons,
# the crash check, revocation); Never refuses at the ask and makes a waiting card stale; the migration runs twice; the rollback cancels what
# only waited, keeps what he decided, and gives 0076's shape check back.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=agentdelete_test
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
fail=0; n=0
check() { n=$((n+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
CLAUDE=50000000-0000-0000-0000-00000000000a
ASTRA=50000000-0000-0000-0000-0000000000a2
TASKB=20000000-0000-0000-0000-00000000000b
BILL=30000000-0000-0000-0000-00000000000a
DECISION=40000000-0000-0000-0000-00000000000a
T1=21000000-0000-0000-0000-000000000001
T2=21000000-0000-0000-0000-000000000002
REM=21000000-0000-0000-0000-000000000003
NOTE=21000000-0000-0000-0000-000000000004
EVENT=21000000-0000-0000-0000-000000000005
T3=21000000-0000-0000-0000-000000000006
NOWHERE=21000000-0000-0000-0000-0000000000ff
SVC=service_role
AUTH=authenticated
UP="$here/../migrations/0121_agent_delete_request.sql"
DOWN="$here/../rollback/0121_agent_delete_request_down.sql"
src() { q -c "select md5(prosrc) from pg_proc where proname='$1'"; }

echo "-- the guard: without 0076 it stops and changes nothing"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 007[6-9]_*|008*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
check "it stops and says what it needs" "0121 stopped, nothing changed. It needs 0076." \
  "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -f "$UP" 2>&1 | sed -n 's/.*ERROR:  \(0121 stopped.*\)/\1/p' | head -1)"
check "and nothing of it is there" 0 "$(q -c "select count(*) from pg_proc where proname in ('continuity_request_delete','continuity_preflight_delete')")"

echo "-- forward on 0076 alone, twice; 0076's own functions are not replaced"
q -f "$here/../migrations/0076_agent_execution.sql" >/dev/null
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
before="$(src continuity_request)|$(src continuity_preflight)|$(src request_decide)|$(src request_settle)|$(src request_undone)|$(src continuity_request_status)|$(src continuity_request_withdraw)|$(src jarvis_request_json)"
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "the ask, the tap, the settle, the Undo, status and withdraw are 0076's text still" "$before" \
  "$(src continuity_request)|$(src continuity_preflight)|$(src request_decide)|$(src request_settle)|$(src request_undone)|$(src continuity_request_status)|$(src continuity_request_withdraw)|$(src jarvis_request_json)"
check "the operation check takes the new word" t "$(q -c "select pg_get_constraintdef(oid) like '%record.delete%' from pg_constraint where conname='work_request_operation_check'")"
check "and there is one such check, not two" 1 "$(q -c "select count(*) from pg_constraint where conrelid='work_request'::regclass and pg_get_constraintdef(oid) like '%task.create%'")"

q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
q >/dev/null <<SQL
insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject)
  values ('$ASTRA','$A','chatgpt','Astra','connected','https','{read_context,propose}',now(),'read_only','sub-astra');
insert into item (id, owner_id, entity_type, data) values
  ('$T1','$A','task','{"text":"Test task one","category":"","done":false}'),
  ('$T2','$A','task','{"text":"Test task two","category":"","done":true}'),
  ('$REM','$A','task','{"text":"Test reminder","category":"","done":false,"reminder":{"repeat":"once"}}'),
  ('$NOTE','$A','note','{"title":"Test note","blocks":[]}'),
  ('$EVENT','$A','event','{"title":"Standing meeting"}'),
  ('$T3','$A','task','{"text":"Keep this one","category":"","done":false}');
SQL
items() { q -c "select count(*) from item where owner_id='$A' and id in ('$T1','$T2','$REM','$NOTE','$EVENT','$T3')"; }
FOUR="[{\"id\":\"$T1\",\"kind\":\"task\",\"title\":\"Test task one\"},{\"id\":\"$T2\",\"kind\":\"task\",\"title\":\"Test task two\"},{\"id\":\"$REM\",\"kind\":\"reminder\",\"title\":\"Test reminder\"},{\"id\":\"$NOTE\",\"kind\":\"note\",\"title\":\"Test note\"}]"
ask() { as_user $A $SVC "select continuity_request_delete('$A','${3:-$CLAUDE}','{\"request_id\":\"$1\",\"operation\":\"record.delete\",\"payload\":$2}')"; }
pay() { echo "{\"items\":$1,\"reason\":\"${2:-Left over from testing}\"}"; }
one() { echo "[{\"id\":\"$1\",\"kind\":\"${2:-task}\",\"title\":\"${3:-Keep this one}\"}]"; }

echo "-- who may call what"
check "the browser cannot ask as an agent" 42501 "$(as_user_state $A $AUTH "select continuity_request_delete('$A','$CLAUDE','{}')")"
check "anon cannot ask" 42501 "$(as_user_state $A anon "select continuity_request_delete('$A','$CLAUDE','{}')")"
check "the browser cannot preflight as an agent" 42501 "$(as_user_state $A $AUTH "select continuity_preflight_delete('$A','$CLAUDE')")"
check "the ask is the server's" t "$(q -c "select has_function_privilege('service_role','continuity_request_delete(uuid,uuid,jsonb)','execute')")"
check "and not the browser's, by grant" "false|false" "$(q -c "select has_function_privilege('authenticated','continuity_request_delete(uuid,uuid,jsonb)','execute') || '|' || has_function_privilege('anon','continuity_preflight_delete(uuid,uuid,uuid)','execute')")"
check "the tier helper is nobody's to call" "false|false|false" "$(q -c "select has_function_privilege('authenticated','jarvis_request_delete_never(uuid,uuid)','execute') || '|' || has_function_privilege('anon','jarvis_request_delete_never(uuid,uuid)','execute') || '|' || has_function_privilege('service_role','jarvis_request_delete_never(uuid,uuid)','execute')")"
check "the shape check is still not the browser's" f "$(q -c "select has_function_privilege('authenticated','jarvis_request_shape_ok(text,jsonb)','execute')")"
check "the server still cannot approve as the person" 42501 "$(as_user_state $A $SVC "select request_decide('$A','approve','x')")"

echo "-- preflight: a card or a refusal, never free"
PF=$(as_user $A $SVC "select continuity_preflight_delete('$A','$CLAUDE')")
check "a delete needs the card" "record.delete|True|card|7" "$(echo "$PF" | jget operation)|$(echo "$PF" | jget allowed)|$(echo "$PF" | jget approval)|$(echo "$PF" | jget card_lasts_days)"
check "it says what may be named" '["task", "reminder", "note"]|20' "$(echo "$PF" | jget kinds)|$(echo "$PF" | jget max_items)"
check "a read-only assistant may not ask" "False|none|MODE_CEILING" "$(as_user $A $SVC "select continuity_preflight_delete('$A','$ASTRA')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(str(d['allowed'])+'|'+d['approval']+'|'+d['refused'])")"
check "and its ask is refused" MODE_CEILING "$(ask ro-1 "$(pay "$(one $T3)")" $ASTRA | jget error)"
check "0076's own preflight is as it was: it does not offer it" NOT_OFFERED "$(as_user $A $SVC "select continuity_preflight('$A','$CLAUDE','record.delete',null)" | jget refused)"
check "0076's own ask is as it was: it does not take it" SCOPE_DENIED "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"old-door\",\"operation\":\"record.delete\",\"payload\":$(pay "$(one $T3)")}')" | jget error)"
check "this door takes the one operation" SCOPE_DENIED "$(as_user $A $SVC "select continuity_request_delete('$A','$CLAUDE','{\"request_id\":\"wrong-op\",\"operation\":\"task.create\",\"payload\":{\"text\":\"x\"}}')" | jget error)"
check "and an operation nobody has" SCOPE_DENIED "$(as_user $A $SVC "select continuity_request_delete('$A','$CLAUDE','{\"request_id\":\"wrong-op2\",\"operation\":\"event.delete\",\"payload\":$(pay "$(one $T3)")}')" | jget error)"

echo "-- the payload: named records and nothing else"
bad() { check "$1" INVALID_PAYLOAD "$(ask "shape-$n" "$2" | jget error)"; }
bad "no records" "$(pay "[]")"
bad "21 records" "$(pay "$(python3 -c "import json; print(json.dumps([{'id':'21000000-0000-0000-0000-%012d' % i,'kind':'task','title':'x'} for i in range(100,121)]))")")"
bad "the same record twice" "$(pay "[{\"id\":\"$T3\",\"kind\":\"task\",\"title\":\"Keep this one\"},{\"id\":\"$T3\",\"kind\":\"task\",\"title\":\"Keep this one\"}]")"
bad "an event" "$(pay "$(one $EVENT event "Standing meeting")")"
bad "a person" "$(pay "$(one $T3 person)")"
bad "a bill" "$(pay "$(one $BILL bill "Con Edison")")"
bad "a decision" "$(pay "$(one $DECISION decision "Cap the trip")")"
bad "a message" "$(pay "$(one $T3 chat_message)")"
bad "an extra key on a record" "$(pay "[{\"id\":\"$T3\",\"kind\":\"task\",\"title\":\"Keep this one\",\"forever\":true}]")"
bad "a record with no name" "$(pay "[{\"id\":\"$T3\",\"kind\":\"task\"}]")"
bad "a blank name" "$(pay "$(one $T3 task "   ")")"
bad "a name past 200 characters" "$(pay "$(one $T3 task "$(printf 'x%.0s' $(seq 1 201))")")"
bad "an id that is not an id" "$(pay "$(one not-an-id)")"
bad "records that are not a list" "{\"items\":{\"id\":\"$T3\"},\"reason\":\"x\"}"
bad "a record that is not an object" "$(pay "[\"$T3\"]")"
bad "no reason" "{\"items\":$(one $T3)}"
bad "a blank reason" "$(pay "$(one $T3)" " ")"
bad "an extra key on the payload" "{\"items\":$(one $T3),\"reason\":\"x\",\"everything\":true}"
bad "authority inside the payload" "{\"items\":$(one $T3),\"reason\":\"x\",\"approved\":true}"
bad "a payload that is not an object" "[]"
check "no operation id" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_request_delete('$A','$CLAUDE','{\"operation\":\"record.delete\",\"payload\":$(pay "$(one $T3)")}')" | jget error)"
check "none of those saved anything" 0 "$(q -c "select count(*) from work_request")"

echo "-- only his own tasks and notes can be named"
gone() { check "$1" NOT_FOUND "$(ask "find-$n" "$2" | jget error)"; }
gone "another person's task" "$(pay "$(one $TASKB task "Order tiles")")"
gone "an event named as a task" "$(pay "$(one $EVENT task "Standing meeting")")"
gone "an event named as a note" "$(pay "$(one $EVENT note "Standing meeting")")"
gone "a bill named as a task" "$(pay "$(one $BILL task "Con Edison")")"
gone "a decision named as a note" "$(pay "$(one $DECISION note "Cap the trip")")"
gone "a note named as a task" "$(pay "$(one $NOTE task "Test note")")"
gone "a task named as a note" "$(pay "$(one $T3 note)")"
gone "an id that is not there" "$(pay "$(one $NOWHERE)")"
gone "one bad record among good ones" "$(pay "[{\"id\":\"$T1\",\"kind\":\"task\",\"title\":\"Test task one\"},{\"id\":\"$TASKB\",\"kind\":\"task\",\"title\":\"Order tiles\"}]")"
check "and none of those saved anything" 0 "$(q -c "select count(*) from work_request")"

echo "-- the ask, its card, his tap"
R1=$(ask del-1 "$(pay "$FOUR")"); ID=$(echo "$R1" | jget id); HASH=$(echo "$R1" | jget payload_hash)
check "it waits as a card" "pending|card" "$(echo "$R1" | jget status)|$(echo "$R1" | jget approval)"
check "asking deleted nothing" 6 "$(items)"
check "the row is a delete request with no single target" "record.delete|true" "$(q -c "select operation || '|' || (target_item_id is null) from work_request where id='$ID'")"
check "the same operation id again is a replay" "$ID|True" "$(ask del-1 "$(pay "$FOUR")" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['id']+'|'+str(d['replay']))")"
check "a different list under the same id is refused" IDEMPOTENCY_CONFLICT "$(ask del-1 "$(pay "$(one $T3)")" | jget error)"
check "a different reason under the same id is refused too: it is under the hash" IDEMPOTENCY_CONFLICT "$(ask del-1 "$(pay "$FOUR" "Another reason")" | jget error)"
check "still one request" 1 "$(q -c "select count(*) from work_request")"
OV=$(as_user $A $AUTH "select continuity_overview()")
check "his overview carries the card naming every record" "4|Test task one|task|Test reminder|reminder|Test note|note" \
  "$(echo "$OV" | jget requests.0.payload.items | python3 -c "import json,sys; print(len(json.load(sys.stdin)))")|$(echo "$OV" | jget requests.0.payload.items.0.title)|$(echo "$OV" | jget requests.0.payload.items.0.kind)|$(echo "$OV" | jget requests.0.payload.items.2.title)|$(echo "$OV" | jget requests.0.payload.items.2.kind)|$(echo "$OV" | jget requests.0.payload.items.3.title)|$(echo "$OV" | jget requests.0.payload.items.3.kind)"
check "and who asked, what for, and why" "Claude|record.delete|Left over from testing|Left over from testing" "$(echo "$OV" | jget requests.0.agent)|$(echo "$OV" | jget requests.0.operation)|$(echo "$OV" | jget requests.0.payload.reason)|$(echo "$OV" | jget requests.0.reason)"
check "the feed says what was asked, by name" "Asks to record delete: 4 records: Test task one, Test task two, Test reminder, Test note" "$(q -c "select summary from work_event where ref_id='$ID' and kind='request'")"
check "a tap on a different payload is refused" REVIEW_CHANGED "$(as_user $A $AUTH "select request_decide('$ID','approve','not-the-hash')" | jget error)"
check "another person cannot approve it" NOT_FOUND "$(as_user $B $AUTH "select request_decide('$ID','approve','$HASH')" | jget error)"
check "the agent reads it waiting, by its operation id" pending "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','del-1')" | jget status)"
AP=$(as_user $A $AUTH "select request_decide('$ID','approve','$HASH')")
check "his tap approves it, with the payload for the app to act on" "approved|4" "$(echo "$AP" | jget status)|$(echo "$AP" | jget payload.items | python3 -c "import json,sys; print(len(json.load(sys.stdin)))")"
check "approving deleted nothing: the app does that, into the Trash" 6 "$(items)"
check "a second tap is a replay" True "$(as_user $A $AUTH "select request_decide('$ID','approve','$HASH')" | jget replay)"
check "a decline after approval is refused" VERSION_CONFLICT "$(as_user $A $AUTH "select request_decide('$ID','decline',null)" | jget error)"
RES="{\"receipt\":\"3 Deleted · 1 Already Gone\",\"undo\":{\"kind\":\"undelete\",\"items\":[{\"id\":\"$T1\",\"kind\":\"task\"},{\"id\":\"$REM\",\"kind\":\"reminder\"},{\"id\":\"$NOTE\",\"kind\":\"note\"}]},\"skipped\":[{\"id\":\"$T2\",\"why\":\"gone\"}]}"
DONE=$(as_user $A $AUTH "select request_settle('$ID','done','$RES',null)")
check "the app settles it with what happened" "done|3 Deleted · 1 Already Gone" "$(echo "$DONE" | jget status)|$(echo "$DONE" | jget result.receipt)"
ST=$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','del-1')")
check "the agent reads the outcome, and which record was left" "done|3 Deleted · 1 Already Gone|$T2|gone" "$(echo "$ST" | jget status)|$(echo "$ST" | jget result.receipt)|$(echo "$ST" | jget result.skipped.0.id)|$(echo "$ST" | jget result.skipped.0.why)"
check "settling twice is a replay" True "$(as_user $A $AUTH "select request_settle('$ID','done',null,null)" | jget replay)"
check "his Undo is recorded" undone "$(as_user $A $AUTH "select request_undone('$ID')" | jget status)"
check "and the agent reads that too" undone "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','del-1')" | jget status)"
check "the feed carries the ask, the result and the Undo" "Asks to record delete|Done: 3 Deleted · 1 Already Gone|Undone: 3 Deleted · 1 Already Gone" \
  "$(q -c "select string_agg(case when kind='request' then split_part(summary, ':', 1) else summary end, '|' order by seq) from work_event where ref_id='$ID'")"
check "the agent's inbox lists it" True "$(as_user $A $SVC "select continuity_inbox('$A','$CLAUDE',0)" | python3 -c "import json,sys; print(any(r['request_id']=='del-1' and r['operation']=='record.delete' for r in json.load(sys.stdin)['my_requests']))")"

echo "-- not now, withdrawn, nothing to delete, the call's own reason"
D=$(ask del-2 "$(pay "$(one $T3)")" | jget id)
check "he can say not now" declined "$(as_user $A $AUTH "select request_decide('$D','decline',null)" | jget status)"
check "and the agent hears no" declined "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','del-2')" | jget status)"
ask del-3 "$(pay "$(one $T3)")" >/dev/null
check "the agent can withdraw one that waits" cancelled "$(as_user $A $SVC "select continuity_request_withdraw('$A','$CLAUDE','del-3')" | jget status)"
check "another assistant cannot read it" NOT_FOUND "$(as_user $A $SVC "select continuity_request_status('$A','$ASTRA','del-1')" | jget error)"
N=$(ask del-4 "$(pay "$(one $T3)")"); NID=$(echo "$N" | jget id)
as_user $A $AUTH "select request_decide('$NID','approve','$(echo "$N" | jget payload_hash)')" >/dev/null
check "every record had changed or gone: settled as stale, nothing deleted, in words" "stale|changed|Nothing Deleted · 1 Changed" \
  "$(as_user $A $AUTH "select request_settle('$NID','changed',null,'Nothing Deleted · 1 Changed')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['status']+'|'+d['stale_reason']+'|'+d['failure'])")"
check "a reason on the call is kept beside the payload's" "Said on the call|Left over from testing" \
  "$(as_user $A $SVC "select continuity_request_delete('$A','$CLAUDE','{\"request_id\":\"del-5\",\"operation\":\"record.delete\",\"reason\":\"Said on the call\",\"payload\":$(pay "$(one $T3)")}')" >/dev/null; q -c "select reason || '|' || (payload->>'reason') from work_request where request_id='del-5'")"
as_user $A $SVC "select continuity_request_withdraw('$A','$CLAUDE','del-5')" >/dev/null

echo "-- stale approvals, as 0076 wrote them"
S1=$(ask del-6 "$(pay "$(one $T3)")"); S1ID=$(echo "$S1" | jget id); S1H=$(echo "$S1" | jget payload_hash)
as_user $A $AUTH "select ruling_publish('{\"scope\":\"tasks\",\"title\":\"No clean-ups this week\",\"words\":\"Leave my lists alone this week.\"}')" >/dev/null
check "a ruling recorded after the ask makes the tap refuse" STALE_SCOPE "$(as_user $A $AUTH "select request_decide('$S1ID','approve','$S1H')" | jget error)"
check "and it is stale, not approved" "stale|ruling" "$(q -c "select status||'|'||stale_reason from work_request where id='$S1ID'")"
E1=$(ask del-7 "$(pay "$(one $T3)")")
q -c "update work_request set expires_at = now() - interval '1 second' where request_id='del-7'" >/dev/null
check "a card past its seven days is refused" APPROVAL_EXPIRED "$(as_user $A $AUTH "select request_decide('$(echo "$E1" | jget id)','approve','$(echo "$E1" | jget payload_hash)')" | jget error)"
W=$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE',null,null,'{\"title\":\"Clean out the test records\",\"goal\":\"Nothing left over.\"}')" | jget work_id)
H1=$(as_user $A $SVC "select continuity_request_delete('$A','$CLAUDE','{\"request_id\":\"del-8\",\"operation\":\"record.delete\",\"work_item_id\":\"$W\",\"payload\":$(pay "$(one $T3)")}')")
check "a request can belong to a piece of work" "$W" "$(q -c "select work_item_id from work_request where request_id='del-8'")"
check "work that is not his is refused" NOT_FOUND "$(as_user $A $SVC "select continuity_request_delete('$A','$CLAUDE','{\"request_id\":\"del-8b\",\"operation\":\"record.delete\",\"work_item_id\":\"$NOWHERE\",\"payload\":$(pay "$(one $T3)")}')" | jget error)"
as_user $A $AUTH "select hold_place('{\"work_item_id\":\"$W\",\"words\":\"Hold the clean-out.\"}')" >/dev/null
check "a hold on its work refuses the tap" HELD "$(as_user $A $AUTH "select request_decide('$(echo "$H1" | jget id)','approve','$(echo "$H1" | jget payload_hash)')" | jget error)"
check "held work takes no new delete requests" HELD "$(as_user $A $SVC "select continuity_request_delete('$A','$CLAUDE','{\"request_id\":\"del-9\",\"operation\":\"record.delete\",\"work_item_id\":\"$W\",\"payload\":$(pay "$(one $T3)")}')" | jget error)"
check "and the preflight says so" HELD "$(as_user $A $SVC "select continuity_preflight_delete('$A','$CLAUDE','$W')" | jget refused)"

echo "-- a crash after the tap; revocation in the middle"
q -c "delete from work_event where kind in ('ruling','hold')" >/dev/null
K=$(ask del-10 "$(pay "$(one $T3)")"); KID=$(echo "$K" | jget id)
as_user $A $AUTH "select request_decide('$KID','approve','$(echo "$K" | jget payload_hash)')" >/dev/null
q -c "update work_request set decided_at = now() - interval '5 minutes' where id='$KID'" >/dev/null
OV=$(as_user $A $AUTH "select continuity_overview()")
check "approved and never settled is reported to check, not to run" "$KID|record.delete" "$(echo "$OV" | jget unsettled.0.id)|$(echo "$OV" | jget unsettled.0.operation)"
check "it is not a card again" 0 "$(echo "$OV" | python3 -c "import json,sys; print(len([r for r in json.load(sys.stdin)['requests'] if r['id']=='$KID']))")"
check "the app looked and settles it" done "$(as_user $A $AUTH "select request_settle('$KID','done','{\"receipt\":\"Made before the page closed\"}',null)" | jget status)"
ask del-11 "$(pay "$(one $T3)")" >/dev/null
q -c "update agent_connection set status='revoked', revoked_at=now() where id='$CLAUDE'" >/dev/null
check "what was only asked is cancelled at once" cancelled "$(q -c "select status from work_request where request_id='del-11'")"
check "a revoked assistant cannot ask" CONNECTION_REVOKED "$(ask del-12 "$(pay "$(one $T3)")" | jget error)"
q -c "update agent_connection set status='connected', revoked_at=null where id='$CLAUDE'" >/dev/null
X=$(ask del-13 "$(pay "$(one $T3)")")
q -c "insert into item (owner_id, entity_type, data) values ('$A','profile','{\"ai\":{\"level\":\"off\"}}')" >/dev/null
check "AI Off refuses the tap" AI_DISABLED "$(as_user $A $AUTH "select request_decide('$(echo "$X" | jget id)','approve','$(echo "$X" | jget payload_hash)')" | jget error)"
check "and AI Off refuses a new ask" AI_DISABLED "$(ask del-14 "$(pay "$(one $T3)")" | jget error)"
q -c "delete from item where owner_id='$A' and entity_type='profile'" >/dev/null
check "none of this deleted a record" 6 "$(items)"

echo "-- his tier (0078, 0094): Never refuses, and nothing is ever free"
check "without the hub there is no tier to read, and the door's check stands alone" f "$(q -c "select jarvis_request_delete_never('$A','$CLAUDE')")"
for f in 0077 0078 0094; do q -f "$(ls "$here"/../migrations/${f}_*.sql)" >/dev/null; done
tier() { as_user $A $AUTH "select agent_hub_set('$CLAUDE','{\"every\":\"none\"}','UTC','{\"request\":\"$1\"}')"; }
check "with no word from him the tier is Ask Me: a card" "True|card" "$(as_user $A $SVC "select continuity_preflight_delete('$A','$CLAUDE')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(str(d['allowed'])+'|'+d['approval'])")"
check "he cannot set an assistant's asks to Free: there is no such tier" INVALID_PAYLOAD "$(tier free | jget error)"
V=$(ask del-15 "$(pay "$(one $T3)")"); VID=$(echo "$V" | jget id); VH=$(echo "$V" | jget payload_hash)
tier never >/dev/null
check "Never: the preflight refuses" "False|none|POLICY_NEVER" "$(as_user $A $SVC "select continuity_preflight_delete('$A','$CLAUDE')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(str(d['allowed'])+'|'+d['approval']+'|'+d['refused'])")"
check "Never: the ask refuses, and saves nothing" "POLICY_NEVER|0" "$(ask del-16 "$(pay "$(one $T3)")" | jget error)|$(q -c "select count(*) from work_request where request_id='del-16'")"
check "Never: the card that already waited cannot be approved" "POLICY_NEVER|never" "$(as_user $A $AUTH "select request_decide('$VID','approve','$VH')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['error']+'|'+d['stale_reason'])")"
tier ask >/dev/null
F=$(ask del-17 "$(pay "$(one $T3)")")
check "turned back on, a new ask is a card he can approve" "pending|approved" "$(echo "$F" | jget status)|$(as_user $A $AUTH "select request_decide('$(echo "$F" | jget id)','approve','$(echo "$F" | jget payload_hash)')" | jget status)"
check "and still nothing was deleted by the database" 6 "$(items)"

echo "-- 0076's three operations are as they were"
check "a task can still be asked for" pending "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"old-1\",\"operation\":\"task.create\",\"payload\":{\"text\":\"Draft the plan\"}}')" | jget status)"
check "a change to a task too" pending "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"old-2\",\"operation\":\"task.update\",\"payload\":{\"task_id\":\"$T3\",\"basis\":{\"text\":\"Keep this one\"},\"change\":{\"done\":true}}}')" | jget status)"
check "and a decision" pending "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"old-3\",\"operation\":\"decision.capture\",\"payload\":{\"decision\":\"Ship on Friday\"}}')" | jget status)"
check "a delete payload under another operation is refused" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"old-4\",\"operation\":\"task.create\",\"payload\":$(pay "$(one $T3)")}')" | jget error)"
check "an unknown key on a task is still refused" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"old-5\",\"operation\":\"task.create\",\"payload\":{\"text\":\"x\",\"items\":[]}}')" | jget error)"

echo "-- rollback: what only waited is cancelled, what he decided is kept; forward again"
P=$(ask del-18 "$(pay "$(one $T3)")")
q -c "create table decided_before as select id, status, result, stale_reason from work_request where operation='record.delete' and status <> 'pending'" >/dev/null
waited=$(q -c "select count(*) from work_request where operation='record.delete' and status = 'pending'")
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "the new functions are gone" 0 "$(q -c "select count(*) from pg_proc where proname in ('continuity_request_delete','continuity_preflight_delete','jarvis_request_delete_never')")"
check "the one that waited is cancelled" cancelled "$(q -c "select status from work_request where id='$(echo "$P" | jget id)'")"
check "every one that waited is, and none is left waiting" "$waited|0" "$(q -c "select count(*) from work_request r where operation='record.delete' and status='cancelled' and not exists (select 1 from decided_before d where d.id = r.id)")|$(q -c "select count(*) from work_request where operation='record.delete' and status='pending'")"
check "every one he decided is kept as it was" "0|t" "$(q -c "select count(*) from decided_before d left join work_request r on r.id = d.id where r.id is null or r.status <> d.status or r.result is distinct from d.result or r.stale_reason is distinct from d.stale_reason")|$(q -c "select count(*) > 5 from decided_before")"
q -c "drop table decided_before" >/dev/null
check "so the check still takes the word, and the record stands" t "$(q -c "select pg_get_constraintdef(oid) like '%record.delete%' from pg_constraint where conname='work_request_operation_check'")"
check "the shape check is 0076's again" f "$(q -c "select jarvis_request_shape_ok('record.delete', '$(pay "$(one $T3)")'::jsonb)")"
check "and 0076's three still pass it" t "$(q -c "select jarvis_request_shape_ok('task.create', '{\"text\":\"x\"}'::jsonb)")"
check "the shape check is still not the browser's" f "$(q -c "select has_function_privilege('authenticated','jarvis_request_shape_ok(text,jsonb)','execute')")"
q -c "delete from work_request where operation='record.delete'" >/dev/null
q -f "$DOWN" >/dev/null
check "with no delete request left, the check is 0076's three" f "$(q -c "select pg_get_constraintdef(oid) like '%record.delete%' from pg_constraint where conname='work_request_operation_check'")"
q -f "$UP" >/dev/null
check "forward again: the ask works" pending "$(ask del-19 "$(pay "$FOUR")" | jget status)"
check "and no record of his was touched from first to last" 6 "$(items)"

echo "$n checks"
if [ "$fail" = 0 ]; then echo "ALL PASS"; else echo "FAILURES"; exit 1; fi
