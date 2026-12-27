#!/usr/bin/env bash
# Real-Postgres proof for migration 0074 (the agent layer, Phase 1: read-only continuity, 2026-12-19). Nothing here touches a
# real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./continuity.sh
#
# What it proves:
#   the chain applies, rolls back and applies again; the browser can call none of the agent's functions and the server none of
#   the person's; an agent records only relayed rulings, never direct, and a recommendation never supersedes a ruling; a stale
#   revision is refused with the live one; a hold stops In Progress and Done; one location at one version is one artifact;
#   AI Off and a revoked connection answer every agent call; another owner's records are invisible; the feed is append-only
#   and replayable by cursor; and Astra's handoff test: a second agent, given nothing but its own token, finds the goal, the
#   owner, the latest ruling, the last confirmed action, the open question, the safe next step and the uncertainty.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=continuity_test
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
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

echo "-- forward: stub, chain 0001..0074, fixtures; rollback 0074; forward twice"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 007[5-9]_*|00[89]*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -f "$here/../rollback/0074_agent_continuity_down.sql" >/dev/null
check "rollback removes every table" 0 "$(q -c "select count(*) from pg_class where relname in ('work_item','ruling','work_hold','work_artifact','work_checkpoint','work_event')")"
q -f "$here/../migrations/0074_agent_continuity.sql" >/dev/null
q -f "$here/../migrations/0074_agent_continuity.sql" >/dev/null
check "forward again is idempotent" 6 "$(q -c "select count(*) from pg_class where relname in ('work_item','ruling','work_hold','work_artifact','work_checkpoint','work_event') and relkind='r'")"

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
CLAUDE=50000000-0000-0000-0000-00000000000a
ASTRA=50000000-0000-0000-0000-0000000000a2
SVC=service_role
AUTH=authenticated
# New accounts start with AI off by the admin (0052); the admin allows it for both, as api/admin/users.ts does.
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject) values ('$ASTRA','$A','chatgpt','Astra','connected','https','{read_context}',now(),'read_only','sub-astra')" >/dev/null

echo "-- who may call what"
check "the browser cannot call an agent's function" 42501 "$(as_user_state $A $AUTH "select continuity_inbox('$A','$CLAUDE',0)")"
check "the browser cannot read through the private helper" 42501 "$(as_user_state $A $AUTH "select jarvis_continuity_agent('$A','$CLAUDE')")"
check "anon cannot read the overview" 42501 "$(as_user_state $A anon "select continuity_overview()")"
check "the browser cannot insert a work item directly" 42501 "$(as_user_state $A $AUTH "insert into work_item (owner_id,title,goal) values ('$A','x','y')")"
check "the browser cannot write the feed" 42501 "$(as_user_state $A $AUTH "insert into work_event (owner_id,kind,ref_id,summary) values ('$A','work','$A','x')")"

echo "-- Dave's ruling, direct; an agent's, relayed"
R1=$(as_user $A $AUTH "select ruling_publish('{\"scope\":\"remodel\",\"title\":\"Approval governs AI changes\",\"words\":\"The approval card governs changes an AI makes; Dave''s own hands are his approval.\",\"source_ref\":\"Alfred, Dec 19\"}')" | jget ruling_id)
check "the person records a direct ruling" direct "$(q -c "select source_kind from ruling where id='$R1'")"
check "an agent cannot record a direct ruling" SCOPE_DENIED "$(as_user $A $SVC "select continuity_ruling_record('$A','$CLAUDE','{\"source_kind\":\"direct\",\"scope\":\"remodel\",\"title\":\"x\",\"words\":\"y\"}')" | jget error)"
check "the table refuses one too" 23514 "$(as_user_state $A $SVC "insert into ruling (owner_id,scope,title,words,source_kind,recorded_by_kind) values ('$A','x','x','x','direct','agent')")"
check "a recommendation never supersedes a ruling" SCOPE_DENIED "$(as_user $A $SVC "select continuity_ruling_record('$A','$CLAUDE','{\"source_kind\":\"recommendation\",\"scope\":\"remodel\",\"title\":\"x\",\"words\":\"y\",\"supersedes_id\":\"$R1\"}')" | jget error)"
R2=$(as_user $A $SVC "select continuity_ruling_record('$A','$CLAUDE','{\"source_kind\":\"relayed\",\"relayed_by\":\"Alfred\",\"scope\":\"remodel.stage5\",\"title\":\"Schedule hand edits save directly\",\"words\":\"Edits Dave makes himself inside the Schedule save right away, no card.\",\"supersedes_id\":\"$R1\",\"replaces_part\":\"names the Schedule case\"}')" | jget ruling_id)
check "a relayed ruling supersedes, naming the part" "superseded|names the Schedule case" "$(q -c "select (select status from ruling where id='$R1')||'|'||replaces_part from ruling where id='$R2'")"
check "the earlier ruling stays as history" 1 "$(as_user $A $SVC "select continuity_rules('$A','$CLAUDE','remodel')" | jget history | python3 -c "import json,sys; print(len(json.load(sys.stdin)))")"
check "a ruling's words cannot be edited" 42501 "$(as_user_state $A $SVC "update ruling set words='changed' where id='$R2'")"

echo "-- Claude opens work and checkpoints"
W=$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE',null,null,'{\"title\":\"Apply the approved appearance\",\"goal\":\"Apply HAiGEN''s approved appearance across the app.\",\"safe_next\":\"Inspect how surfaces inherit styles\",\"stop_condition\":\"No conflicting rule changes without a ruling\",\"proof_required\":\"Passing tests, commit, deploy, observed result\",\"could_fool\":\"Original B meant Paired Rows\",\"verified_fact\":\"Champagne is default\",\"next_step\":\"Enumerate test coverage\",\"changed_files\":[\"styles/palettes.css\"],\"artifacts\":[{\"kind\":\"catalog\",\"title\":\"Signed-off catalog\",\"version\":\"3\",\"location\":\"drive:catalog-v3\"}]}')" | jget work_id)
check "a new item is the agent's, in progress" "in_progress|Claude|agent" "$(q -c "select status||'|'||next_owner||'|'||created_by_kind from work_item where id='$W'")"
REV=$(q -c "select revision from work_item where id='$W'")
check "a stale revision is refused with the live one" "VERSION_CONFLICT" "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$((REV+5)),'{\"next_step\":\"x\"}')" | jget error)"
as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$REV,'{\"status\":\"waiting\",\"next_owner\":\"dave\",\"waiting_on\":\"Which tests win when the catalog and the old colours disagree?\",\"verified_fact\":\"The approved design differs from the shipped code\",\"uncertain\":\"Three tests still require older colours\",\"failed_attempts\":[{\"what\":\"full suite\",\"error\":\"disk full\",\"retry_when\":\"space freed\"}],\"artifacts\":[{\"kind\":\"catalog\",\"title\":\"Signed-off catalog\",\"version\":\"3\",\"location\":\"drive:catalog-v3\"}]}')" >/dev/null
check "the same file at the same version is one artifact" 1 "$(q -c "select count(*) from work_artifact where location='drive:catalog-v3'")"
check "a checkpoint is append-only" 42501 "$(as_user_state $A $SVC "update work_checkpoint set next_step='x'")"
check "waiting needs the actual question" 23514 "$(as_user_state $A $SVC "update work_item set waiting_on=null where id='$W'")"

echo "-- holds"
H=$(as_user $A $AUTH "select hold_place('{\"work_item_id\":\"$W\",\"words\":\"Hold the colours until I look.\"}')" | jget hold_id)
REV=$(q -c "select revision from work_item where id='$W'")
check "a held item cannot move to In Progress" HELD "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$REV,'{\"status\":\"in_progress\"}')" | jget error)"
check "a held item cannot move to Done" HELD "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$REV,'{\"status\":\"done\"}')" | jget error)"
check "a checkpoint is still allowed while held" "" "$(as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$REV,'{\"next_step\":\"wait for the look\"}')" | jget error)"
HR=$(as_user $A $SVC "select continuity_hold_record('$A','$CLAUDE','{\"scope\":\"email\",\"words\":\"No sends this week.\",\"relayed_by\":\"Alfred\"}')" | jget hold_id)
check "an agent's hold is relayed, never direct" "relayed|Alfred" "$(q -c "select source_kind||'|'||relayed_by from work_hold where id='$HR'")"
check "a ruling cannot be superseded twice" 42501 "$(as_user_state $A $SVC "update ruling set status='withdrawn' where id='$R1'")"

echo "-- Astra's handoff test: a second agent, its own token, nothing else"
B1=$(as_user $A $SVC "select continuity_inbox('$A','$ASTRA',0)")
check "every agent sees every hold" 2 "$(echo "$B1" | jget holds | python3 -c "import json,sys; print(len(json.load(sys.stdin)))")"
R=$(as_user $A $SVC "select continuity_resume('$A','$ASTRA','$W',0)")
check "the goal" "Apply HAiGEN's approved appearance across the app." "$(echo "$R" | jget goal)"
check "the owner of the next step" dave "$(echo "$R" | jget owner)"
check "the outstanding question" "Which tests win when the catalog and the old colours disagree?" "$(echo "$R" | jget waiting_on)"
check "the last confirmed action" "wait for the look" "$(echo "$R" | jget last_checkpoint.next_step)"
check "the safe next step" "Inspect how surfaces inherit styles" "$(echo "$R" | jget safe_next)"
check "the stop condition" "No conflicting rule changes without a ruling" "$(echo "$R" | jget stop_condition)"
check "what could fool it" "Original B meant Paired Rows" "$(echo "$R" | jget could_fool)"
check "the hold on it" "Hold the colours until I look." "$(echo "$R" | jget holds.0.words)"
check "the evidence, once" 1 "$(echo "$R" | jget evidence | python3 -c "import json,sys; print(len(json.load(sys.stdin)))")"
check "the failed attempt and its condition" "space freed" "$(echo "$R" | jget failed_attempts.0.retry_when)"
check "the latest ruling in scope" "Schedule hand edits save directly" "$(as_user $A $SVC "select continuity_rules('$A','$ASTRA','remodel')" | jget active.0.title)"
check "the board tags it by owner" dave "$(as_user $A $SVC "select continuity_board('$A','$ASTRA')" | jget items.0.next_owner)"

echo "-- the uncertainty is never buried"
OV=$(as_user $A $AUTH "select continuity_overview()")
check "the person's overview carries it" "" "$(echo "$OV" | jget items.0.uncertain)"
REV=$(q -c "select revision from work_item where id='$W'")
as_user $A $SVC "select continuity_checkpoint('$A','$CLAUDE','$W',$REV,'{\"uncertain\":\"Three tests still require older colours\"}')" >/dev/null
check "the latest checkpoint's uncertainty rides on the item" "Three tests still require older colours" "$(as_user $A $AUTH "select continuity_overview()" | jget items.0.uncertain)"

echo "-- the feed"
CUR=$(echo "$B1" | jget cursor)
as_user $A $AUTH "select hold_lift('$H','Go ahead.')" >/dev/null
B2=$(as_user $A $SVC "select continuity_inbox('$A','$ASTRA',$CUR)")
check "since the cursor: only what changed" "checkpoint lift" "$(echo "$B2" | jget changes | python3 -c "import json,sys; print(' '.join(sorted({c['kind'] for c in json.load(sys.stdin)})))")"
check "the agent's name is on what it did" "Claude" "$(q -c "select actor_display from work_event where kind='checkpoint' order by seq desc limit 1")"
check "the person's name is on what he did" "Dave" "$(q -c "select actor_display from work_event where kind='lift'")"
check "the feed is append-only" 42501 "$(as_user_state $A $SVC "update work_event set summary='x'")"
check "a lifted hold is not active" 1 "$(as_user $A $SVC "select continuity_inbox('$A','$ASTRA',0)" | jget holds | python3 -c "import json,sys; print(len(json.load(sys.stdin)))")"

echo "-- AI Off, revocation, and another owner"
q -c "insert into item (owner_id, entity_type, data) values ('$A','profile','{\"ai\":{\"level\":\"off\"}}')" >/dev/null
check "AI Off answers every agent call" AI_DISABLED "$(as_user $A $SVC "select continuity_inbox('$A','$ASTRA',0)" | jget error)"
q -c "delete from item where owner_id='$A' and entity_type='profile'" >/dev/null
q -c "update agent_connection set status='revoked', revoked_at=now() where id='$ASTRA'" >/dev/null
check "a revoked agent is refused" CONNECTION_REVOKED "$(as_user $A $SVC "select continuity_resume('$A','$ASTRA','$W',0)" | jget error)"
check "another owner's connection sees nothing of A's" SCOPE_DENIED "$(as_user $B $SVC "select continuity_inbox('$B','$CLAUDE',0)" | jget error)"
check "another person's overview is empty" "[]" "$(as_user $B $AUTH "select continuity_overview()" | jget items)"
check "another person's select sees no rows" 0 "$(as_user $B $AUTH "select count(*) from work_item")"

echo
if [ "$fail" = 0 ]; then echo "ALL OK"; else echo "SOME CHECKS FAILED"; exit 1; fi
