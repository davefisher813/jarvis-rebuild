#!/usr/bin/env bash
# Real-Postgres proof for migration 0076 (the agent layer, Phase 3: execution, 2026-12-19). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./execution.sh
#
# Astra: "Test stale approvals, mid-job revocation and a crash after the provider accepts." Dave (18 Dec): "Keep unattended remote
# execution off." So: an agent never writes, it requests; nothing is free; a card is bound to its payload's hash and used once; a
# stale card is refused at the tap and says why; a revoked connection's open requests are cancelled; an approval is written before
# the change, so a crash leaves an approved, unsettled request the app finds and checks, never one it runs twice; the agent reads
# the outcome by its own operation id and a repeat is a replay.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=execution_test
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

echo "-- forward: stub, chain, fixtures; rollback 0076 gives 0075 back; forward twice"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 007[7-9]_*|00[89]*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -f "$here/../rollback/0076_agent_execution_down.sql" >/dev/null
check "rollback removes the table" 0 "$(q -c "select count(*) from pg_class where relname='work_request'")"
check "rollback gives 0075's inbox its name back" t "$(q -c "select (to_regprocedure('continuity_inbox(uuid,uuid,bigint)') is not null and to_regprocedure('jarvis_inbox_0075(uuid,uuid,bigint)') is null)::text" | cut -c1)"
q -f "$here/../migrations/0076_agent_execution.sql" >/dev/null
q -f "$here/../migrations/0076_agent_execution.sql" >/dev/null
check "forward again is idempotent" 1 "$(q -c "select count(*) from pg_class where relname='work_request' and relkind='r'")"

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
CLAUDE=50000000-0000-0000-0000-00000000000a
ASTRA=50000000-0000-0000-0000-0000000000a2
TASK=20000000-0000-0000-0000-00000000000a
TASKB=20000000-0000-0000-0000-00000000000b
SVC=service_role
AUTH=authenticated
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject) values ('$ASTRA','$A','chatgpt','Astra','connected','https','{read_context,propose}',now(),'read_only','sub-astra')" >/dev/null

echo "-- who may call what"
check "the browser cannot request as an agent" 42501 "$(as_user_state $A $AUTH "select continuity_request('$A','$CLAUDE','{}')")"
check "the server cannot approve as the person" 42501 "$(as_user_state $A $SVC "select request_decide('$A','approve','x')")"
check "the server cannot settle as the person" 42501 "$(as_user_state $A $SVC "select request_settle('$A','done')")"
check "anon cannot approve" 42501 "$(as_user_state $A anon "select request_decide('$A','approve','x')")"
check "the browser cannot write a request" 42501 "$(as_user_state $A $AUTH "insert into work_request (owner_id) values ('$A')")"

echo "-- preflight: nothing is free"
PF=$(as_user $A $SVC "select continuity_preflight('$A','$CLAUDE','task.create',null)")
check "a menu operation needs the card" "True|card" "$(echo "$PF" | jget allowed)|$(echo "$PF" | jget approval)"
check "delete is not offered" "NOT_OFFERED" "$(as_user $A $SVC "select continuity_preflight('$A','$CLAUDE','task.delete',null)" | jget refused)"
check "a send is not offered" "NOT_OFFERED" "$(as_user $A $SVC "select continuity_preflight('$A','$CLAUDE','email.send',null)" | jget refused)"
check "a read-only agent may not ask, even verified to propose" "MODE_CEILING" "$(as_user $A $SVC "select continuity_preflight('$A','$ASTRA','task.create',null)" | jget refused)"
check "and its request is refused" "MODE_CEILING" "$(as_user $A $SVC "select continuity_request('$A','$ASTRA','{\"request_id\":\"x\",\"operation\":\"task.create\",\"payload\":{\"text\":\"x\"}}')" | jget error)"

echo "-- a request, its card, his tap"
RQ='{"request_id":"op-1","operation":"task.create","payload":{"text":"Draft the Q1 plan","due":"2026-12-22","priority":"high"},"reason":"The plan is due Monday"}'
R1=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','$RQ')")
ID=$(echo "$R1" | jget id); HASH=$(echo "$R1" | jget payload_hash)
check "it waits as a card" "pending|card" "$(echo "$R1" | jget status)|$(echo "$R1" | jget approval)"
check "nothing was written by asking" 0 "$(q -c "select count(*) from item where data->>'text'='Draft the Q1 plan'")"
check "the same operation id again is a replay" "$ID|True" "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','$RQ')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['id']+'|'+str(d['replay']))")"
check "different content under the same id is refused" IDEMPOTENCY_CONFLICT "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-1\",\"operation\":\"task.create\",\"payload\":{\"text\":\"Other\"}}')" | jget error)"
check "a payload that smuggles authority is refused" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-x\",\"operation\":\"task.create\",\"payload\":{\"text\":\"x\",\"approved\":true}}')" | jget error)"
check "an operation off the menu is refused" SCOPE_DENIED "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-y\",\"operation\":\"task.delete\",\"payload\":{\"task_id\":\"$TASK\"}}')" | jget error)"
check "another owner's task cannot be named" NOT_FOUND "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-z\",\"operation\":\"task.update\",\"payload\":{\"task_id\":\"$TASKB\",\"basis\":{\"text\":\"Order tiles\"},\"change\":{\"done\":true}}}')" | jget error)"
OV=$(as_user $A $AUTH "select continuity_overview()")
check "his overview carries the card with the exact payload" "Draft the Q1 plan|2026-12-22|high" "$(echo "$OV" | jget requests.0.payload.text)|$(echo "$OV" | jget requests.0.payload.due)|$(echo "$OV" | jget requests.0.payload.priority)"
check "and who asked, and why" "Claude|The plan is due Monday" "$(echo "$OV" | jget requests.0.agent)|$(echo "$OV" | jget requests.0.reason)"
check "a tap on a different payload is refused" REVIEW_CHANGED "$(as_user $A $AUTH "select request_decide('$ID','approve','not-the-hash')" | jget error)"
AP=$(as_user $A $AUTH "select request_decide('$ID','approve','$HASH')")
check "his tap approves it, with the payload for the app to make" "approved|Draft the Q1 plan" "$(echo "$AP" | jget status)|$(echo "$AP" | jget payload.text)"
check "a second tap is a replay" True "$(as_user $A $AUTH "select request_decide('$ID','approve','$HASH')" | jget replay)"
check "a decline after approval is refused" VERSION_CONFLICT "$(as_user $A $AUTH "select request_decide('$ID','decline',null)" | jget error)"
check "the agent reads it by its operation id" approved "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','op-1')" | jget status)"
DONE=$(as_user $A $AUTH "select request_settle('$ID','done','{\"receipt\":\"Added: Draft the Q1 plan\",\"refs\":[{\"kind\":\"task\",\"id\":\"t-new\"}]}',null)")
check "the app settles it with what it made" "done|Added: Draft the Q1 plan" "$(echo "$DONE" | jget status)|$(echo "$DONE" | jget result.receipt)"
check "settling twice is a replay" True "$(as_user $A $AUTH "select request_settle('$ID','done',null,null)" | jget replay)"
check "the agent sees the outcome, not a guess" "done|Added: Draft the Q1 plan" "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','op-1')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['status']+'|'+d['result']['receipt'])")"
check "his Undo is recorded" undone "$(as_user $A $AUTH "select request_undone('$ID')" | jget status)"
check "the feed carries the request and its result" "request result" "$(q -c "select string_agg(distinct kind,' ' order by kind) from work_event where kind in ('request','result')")"

echo "-- declined"
D=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-2\",\"operation\":\"decision.capture\",\"payload\":{\"decision\":\"Ship on Friday\"}}')" | jget id)
check "he can say no" declined "$(as_user $A $AUTH "select request_decide('$D','decline',null)" | jget status)"
check "and the agent hears no" declined "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','op-2')" | jget status)"

echo "-- stale approvals"
S1=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-3\",\"operation\":\"task.update\",\"payload\":{\"task_id\":\"$TASK\",\"basis\":{\"text\":\"Review transcript\",\"due\":null,\"priority\":null,\"done\":false},\"change\":{\"due\":\"2026-12-23\"}}}')")
S1ID=$(echo "$S1" | jget id); S1H=$(echo "$S1" | jget payload_hash)
as_user $A $AUTH "select ruling_publish('{\"scope\":\"tasks\",\"title\":\"No moves this week\",\"words\":\"Do not move my tasks this week.\"}')" >/dev/null
check "the card says a ruling came after it" ruling "$(as_user $A $AUTH "select continuity_overview()" | python3 -c "import json,sys; print([r for r in json.load(sys.stdin)['requests'] if r['id']=='$S1ID'][0]['stale_reason'])")"
check "a ruling recorded after the ask makes the tap refuse" STALE_SCOPE "$(as_user $A $AUTH "select request_decide('$S1ID','approve','$S1H')" | jget error)"
check "and it is stale, not approved" "stale|ruling" "$(q -c "select status||'|'||stale_reason from work_request where id='$S1ID'")"
E1=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-4\",\"operation\":\"task.create\",\"payload\":{\"text\":\"Old ask\"}}')")
q -c "update work_request set expires_at = now() - interval '1 second', created_at = now() - interval '8 days' where request_id='op-4'" >/dev/null
check "a card past its seven days is refused" APPROVAL_EXPIRED "$(as_user $A $AUTH "select request_decide('$(echo "$E1" | jget id)','approve','$(echo "$E1" | jget payload_hash)')" | jget error)"
W=$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE',null,null,'{\"title\":\"Plan the quarter\",\"goal\":\"A plan he signs.\"}')" | jget work_id)
H1=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-5\",\"operation\":\"task.create\",\"work_item_id\":\"$W\",\"payload\":{\"text\":\"Book the room\"}}')")
as_user $A $AUTH "select hold_place('{\"work_item_id\":\"$W\",\"words\":\"Hold the quarter plan.\"}')" >/dev/null
check "a hold on its work refuses the tap" HELD "$(as_user $A $AUTH "select request_decide('$(echo "$H1" | jget id)','approve','$(echo "$H1" | jget payload_hash)')" | jget error)"
check "and held work takes no new requests" HELD "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-6\",\"operation\":\"task.create\",\"work_item_id\":\"$W\",\"payload\":{\"text\":\"x\"}}')" | jget error)"
C1=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-7\",\"operation\":\"task.update\",\"payload\":{\"task_id\":\"$TASK\",\"basis\":{\"text\":\"Review transcript\"},\"change\":{\"done\":true}}}')")
C1ID=$(echo "$C1" | jget id)
as_user $A $AUTH "select request_decide('$C1ID','approve','$(echo "$C1" | jget payload_hash)')" >/dev/null
check "the task changed under it: the app says so and nothing changes" "stale|changed" "$(as_user $A $AUTH "select request_settle('$C1ID','changed',null,'That task changed since this card was drawn')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['status']+'|'+d['stale_reason'])")"

echo "-- a crash after the tap"
K=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-8\",\"operation\":\"task.create\",\"payload\":{\"text\":\"Call the venue\"}}')")
KID=$(echo "$K" | jget id)
as_user $A $AUTH "select request_decide('$KID','approve','$(echo "$K" | jget payload_hash)')" >/dev/null
check "approved before any change is made" approved "$(q -c "select status from work_request where id='$KID'")"
q -c "update work_request set decided_at = now() - interval '5 minutes' where id='$KID'" >/dev/null
OV=$(as_user $A $AUTH "select continuity_overview()")
check "the app's next read reports it unsettled, to check, not to run" "$KID" "$(echo "$OV" | jget unsettled.0.id)"
check "it is not a card again" 0 "$(echo "$OV" | python3 -c "import json,sys; print(len([r for r in json.load(sys.stdin)['requests'] if r['id']=='$KID']))")"
check "the agent, timing out, reads approved and does not repeat" approved "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','op-8')" | jget status)"
check "the app found the change and settles it done" done "$(as_user $A $AUTH "select request_settle('$KID','done','{\"receipt\":\"Added: Call the venue\"}',null)" | jget status)"
check "and it leaves the unsettled list" 0 "$(as_user $A $AUTH "select continuity_overview()" | jget unsettled | jlen)"

echo "-- revocation in the middle of a job"
V1=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-9\",\"operation\":\"task.create\",\"payload\":{\"text\":\"Pending one\"}}')")
V2=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-10\",\"operation\":\"task.create\",\"payload\":{\"text\":\"Approved one\"}}')")
as_user $A $AUTH "select request_decide('$(echo "$V2" | jget id)','approve','$(echo "$V2" | jget payload_hash)')" >/dev/null
q -c "update agent_connection set status='revoked', revoked_at=now() where id='$CLAUDE'" >/dev/null
check "what was only asked is cancelled at once" cancelled "$(q -c "select status from work_request where request_id='op-9'")"
check "an approval he already gave finishes and is recorded" done "$(as_user $A $AUTH "select request_settle('$(echo "$V2" | jget id)','done','{\"receipt\":\"Added: Approved one\"}',null)" | jget status)"
check "a revoked agent cannot ask" CONNECTION_REVOKED "$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-11\",\"operation\":\"task.create\",\"payload\":{\"text\":\"x\"}}')" | jget error)"
q -c "update agent_connection set status='connected', revoked_at=null where id='$CLAUDE'" >/dev/null

echo "-- AI Off, another owner"
X=$(as_user $A $SVC "select continuity_request('$A','$CLAUDE','{\"request_id\":\"op-12\",\"operation\":\"task.create\",\"payload\":{\"text\":\"With AI off\"}}')")
q -c "insert into item (owner_id, entity_type, data) values ('$A','profile','{\"ai\":{\"level\":\"off\"}}')" >/dev/null
check "AI Off refuses the tap" AI_DISABLED "$(as_user $A $AUTH "select request_decide('$(echo "$X" | jget id)','approve','$(echo "$X" | jget payload_hash)')" | jget error)"
check "and it stays a card for later" pending "$(q -c "select status from work_request where request_id='op-12'")"
q -c "delete from item where owner_id='$A' and entity_type='profile'" >/dev/null
check "another person cannot approve A's card" NOT_FOUND "$(as_user $B $AUTH "select request_decide('$(echo "$X" | jget id)','approve','$(echo "$X" | jget payload_hash)')" | jget error)"
check "another person sees no requests" 0 "$(as_user $B $AUTH "select count(*) from work_request")"
check "the agent's inbox lists its requests" True "$(as_user $A $SVC "select continuity_inbox('$A','$CLAUDE',0)" | python3 -c "import json,sys; print(any(r['request_id']=='op-12' for r in json.load(sys.stdin)['my_requests']))")"

echo
if [ "$fail" = 0 ]; then echo "ALL OK"; else echo "SOME CHECKS FAILED"; exit 1; fi
