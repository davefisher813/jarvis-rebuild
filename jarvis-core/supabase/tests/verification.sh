#!/usr/bin/env bash
# Real-Postgres proof for migration 0077 (the agent layer, Phase 4: verification, 2026-12-19). Nothing here touches a real project.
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
DB=verification_test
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

# Astra's step 4: approved, implemented, tested, merged, deployed, verified tracked separately; scheduling proposed, approved, written,
# read back. A stage needs the one before it; approval is Dave's; verification is never the maker's own word; a failure rides on the
# work until it is fixed; done waits for the last stage.

echo "-- forward: stub, chain, fixtures; rollback 0077 gives 0076 back; forward twice"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 007[8-9]_*|00[89]*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -f "$here/../rollback/0077_agent_verification_down.sql" >/dev/null
check "rollback removes the table" 0 "$(q -c "select count(*) from pg_class where relname='work_stage'")"
check "rollback gives 0076's overview its name back" t "$(q -c "select (to_regprocedure('continuity_overview()') is not null and to_regprocedure('jarvis_overview_0076()') is null)::text" | cut -c1)"
q -f "$here/../migrations/0077_agent_verification.sql" >/dev/null
q -f "$here/../migrations/0077_agent_verification.sql" >/dev/null
check "forward again is idempotent" 1 "$(q -c "select count(*) from pg_class where relname='work_stage' and relkind='r'")"

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
CLAUDE=50000000-0000-0000-0000-00000000000a
ASTRA=50000000-0000-0000-0000-0000000000a2
SVC=service_role
AUTH=authenticated
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject) values ('$ASTRA','$A','chatgpt','Astra','connected','https','{read_context,propose}',now(),'help_me','sub-astra')" >/dev/null
stage() { as_user $A $SVC "select continuity_stage('$A','$1','$2','{\"track\":\"$3\",\"stage\":\"$4\",\"outcome\":\"$5\",\"evidence\":\"$6\"${7:-}}')"; }
W=$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE',null,null,'{\"title\":\"Hub request card\",\"goal\":\"Agents ask, Dave decides\",\"proof_required\":\"Tests and a live check\"}')" | jget work_id)
R=$(as_user $A $AUTH "select ruling_publish('{\"scope\":\"agents\",\"title\":\"Build Phase 3\",\"words\":\"Build it.\",\"source_ref\":\"Dec 19\"}')" | jget ruling_id)

echo "-- who may call what"
check "the browser cannot record as an agent" 42501 "$(as_user_state $A $AUTH "select continuity_stage('$A','$CLAUDE','$W','{}')")"
check "the server cannot record as the person" 42501 "$(as_user_state $A $SVC "select stage_record('$W','software','approved','reached','x')")"
check "anon cannot record" 42501 "$(as_user_state $A anon "select stage_record('$W','software','approved','reached','x')")"
check "the browser cannot write a stage row" 42501 "$(as_user_state $A $AUTH "insert into work_stage (owner_id) values ('$A')")"

echo "-- approval is Dave's"
check "an agent cannot approve on its own word" APPROVAL_REQUIRED "$(stage $CLAUDE $W software approved reached "Looks good" | jget error)"
check "nor cite a ruling that is not one" APPROVAL_REQUIRED "$(stage $CLAUDE $W software approved reached "Per ruling" ",\"evidence_ref\":\"$W\"" | jget error)"
check "a stage cannot skip approval" "STAGE_SKIPPED|approved" "$(stage $CLAUDE $W software implemented reached "Built" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('error'),d.get('needs'),sep='|')")"
check "an agent approves by citing his ruling in force" "" "$(stage $CLAUDE $W software approved reached "Dave ordered it" ",\"evidence_ref\":\"$R\"" | jget error)"

echo "-- in order, each with its evidence"
check "a stage without evidence is refused" INVALID_PAYLOAD "$(stage $CLAUDE $W software implemented reached "" | jget error)"
check "a stage off the track is refused" INVALID_PAYLOAD "$(stage $CLAUDE $W software written reached "x" | jget error)"
check "a key off the shape is refused" INVALID_PAYLOAD "$(as_user $A $SVC "select continuity_stage('$A','$CLAUDE','$W','{\"track\":\"software\",\"stage\":\"implemented\",\"evidence\":\"x\",\"status\":\"done\"}')" | jget error)"
check "implemented" "" "$(stage $CLAUDE $W software implemented reached "Built RequestSheet" ",\"evidence_ref\":\"8def165\"" | jget error)"
check "merged before tested is refused" STAGE_SKIPPED "$(stage $CLAUDE $W software merged reached "Merged" | jget error)"
check "a failed test is recorded" "" "$(stage $CLAUDE $W software tested failed "2 tests fail on the stale card" | jget error)"
OV=$(as_user $A $AUTH "select continuity_overview()")
check "the failure rides on the work, on his screen" "tested|2 tests fail on the stale card" "$(echo "$OV" | python3 -c "import json,sys; d=json.load(sys.stdin); t=d['stages']['$W'][0]; print(t['failed']['stage'],t['failed']['evidence'],sep='|')")"
check "and the track stands at the last stage reached" implemented "$(echo "$OV" | jget stages.$W.0.reached)"
check "merged after a failed test is refused" STAGE_SKIPPED "$(stage $CLAUDE $W software merged reached "Merged" | jget error)"
check "done is refused while the track is unfinished" "NOT_VERIFIED|verified" "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$(q -c "select revision from work_item where id='$W'"),'{\"status\":\"done\"}')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('error'),d.get('needs'),sep='|')")"
check "the test passes on a second run" "" "$(stage $CLAUDE $W software tested reached "14202 tests pass" | jget error)"
check "the failure is gone once the stage is reached" "" "$(as_user $A $AUTH "select continuity_overview()" | jget stages.$W.0.failed)"
stage $CLAUDE $W software merged reached "On main" >/dev/null
stage $CLAUDE $W software deployed reached "version.json says 8def165" >/dev/null

echo "-- verification is never the maker's own word"
check "the maker cannot verify" SELF_VERIFY "$(stage $CLAUDE $W software verified reached "I checked it" | jget error)"
check "the maker can report a failed check" "" "$(stage $CLAUDE $W software verified failed "The card did not open on the phone" | jget error)"
check "another agent verifies" "" "$(stage $ASTRA $W software verified reached "Opened the card on the live build" | jget error)"
check "the track is complete" True "$(as_user $A $AUTH "select continuity_overview()" | jget stages.$W.0.complete)"
check "it is proof for While You Were Away" "Hub request card|Astra" "$(as_user $A $AUTH "select continuity_overview()" | python3 -c "import json,sys; v=json.load(sys.stdin)['verified']; print(v[0]['title'],v[0]['by'],sep='|') if len(v)==1 else print(len(v))")"
check "now done is taken" "" "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$(q -c "select revision from work_item where id='$W'"),'{\"status\":\"done\"}')" | jget error)"
check "the resume carries the tracks" verified "$(as_user $A $SVC "select continuity_resume('$A','$ASTRA','$W')" | jget stages.0.reached)"
check "each stage is an event" 8 "$(q -c "select count(*) from work_event where kind='stage' and work_item_id='$W'")"
check "a stage record is history: it cannot be edited" 42501 "$(as_user_state $A postgres "update work_stage set evidence='x' where work_item_id='$W'")"

echo "-- scheduling: proposed, approved, written, read back"
S=$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE',null,null,'{\"title\":\"Henry session\",\"goal\":\"Move to Friday\"}')" | jget work_id)
check "proposed" "" "$(stage $CLAUDE $S schedule proposed reached "Friday 4 PM is open" | jget error)"
check "written before approval is refused" STAGE_SKIPPED "$(stage $CLAUDE $S schedule written reached "Saved" | jget error)"
check "Dave approves on the Hub" "" "$(as_user $A $AUTH "select stage_record('$S','schedule','approved','reached','Yes, Friday')" | jget error)"
check "Dave cannot record a maker's stage" INVALID_PAYLOAD "$(as_user $A $AUTH "select stage_record('$S','schedule','written','reached','x')" | jget error)"
check "written" "" "$(stage $CLAUDE $S schedule written reached "Event saved" | jget error)"
check "the writer cannot read it back" SELF_VERIFY "$(stage $CLAUDE $S schedule read_back reached "It is there" | jget error)"
check "Dave reads it back himself" "" "$(as_user $A $AUTH "select stage_record('$S','schedule','read_back','reached','On my calendar')" | jget error)"
check "the schedule track is complete" True "$(as_user $A $AUTH "select continuity_overview()" | python3 -c "import json,sys; print(json.load(sys.stdin)['stages']['$S'][0]['complete'])")"
check "an item with no track is done as before" "" "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE',null,null,'{\"title\":\"Plain\",\"goal\":\"No track\",\"status\":\"done\"}')" | jget error)"

echo "-- holds, leases, owners, the switch"
H=$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE',null,null,'{\"title\":\"Held work\",\"goal\":\"Wait\"}')" | jget work_id)
as_user $A $AUTH "select hold_place('{\"work_item_id\":\"$H\",\"words\":\"Wait for me.\"}')" >/dev/null
check "a held item takes no stage" HELD "$(as_user $A $AUTH "select stage_record('$H','software','approved','reached','Go')" | jget error)"
C=$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE',null,null,'{\"title\":\"Claimed work\",\"goal\":\"Mine\"}')" | jget work_id)
as_user $A $SVC "select continuity_claim('$A','$CLAUDE','$C',0)" >/dev/null
as_user $A $AUTH "select stage_record('$C','software','approved','reached','Go')" >/dev/null
check "another agent's live lease refuses a stage" CLAIMED "$(stage $ASTRA $C software implemented reached "Built" | jget error)"
check "the holder records it" "" "$(stage $CLAUDE $C software implemented reached "Built" | jget error)"
check "another owner's work is not found" NOT_FOUND "$(as_user $B $AUTH "select stage_record('$W','software','approved','reached','x')" | jget error)"
check "another person sees no stages" 0 "$(as_user $B $AUTH "select count(*) from work_stage")"
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":false}' where id = '$A'" >/dev/null
check "the admin switch refuses his record" ADMIN_AI_DISABLED "$(as_user $A $AUTH "select stage_record('$C','software','approved','reached','x')" | jget error)"

echo
if [ "$fail" = 0 ]; then echo "ALL OK"; else echo "SOME FAILED"; exit 1; fi
