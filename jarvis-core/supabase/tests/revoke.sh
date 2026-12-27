#!/usr/bin/env bash
# Real-Postgres proof for 0095 (10/10 item 16: a decision he revoked leaves an assistant's context). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./revoke.sh
#
# The chain is laid through 0094 first, so the gap is SEEN (a revoked decision still handed to an assistant), then 0095 twice, then its
# rollback and 0095 again. The decision, the project and the job are the fixtures gateway.sh uses.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=revoke_test
UP="$here/../migrations/0095_revoked_decisions.sql"; DOWN="$here/../rollback/0095_revoked_decisions_down.sql"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
jget() { python3 -c "import json,sys; d=json.load(sys.stdin); v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if isinstance(v,list) and len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else v))" "$1"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0095*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
JOB=a0000000-0000-0000-0000-00000000000a; PROJ=10000000-0000-0000-0000-00000000000a; DEC=40000000-0000-0000-0000-00000000000a
q -c "update item set data = data || '{\"links\":[{\"type\":\"project\",\"id\":\"$PROJ\",\"label\":\"Summer travel\"}]}' where id='$DEC'" >/dev/null
prev() { as_user $A authenticated "select context_preview('$JOB')"; }
has() { python3 -c "import json,sys; print(str(any(m.get('resource_id')==sys.argv[2] or m.get('id')==sys.argv[2] for m in json.loads(sys.argv[1]).get('manifest',[]))).lower())" "$1" "$2"; }

echo "-- before 0095: the gap"
P0=$(prev); H0=$(echo "$P0" | jget manifest_hash)
check "the project brief carries the decision attached to the project" "true" "$(has "$P0" $DEC)"
q -c "update item set data = data || jsonb_build_object('revokedAt', now()::text) where id='$DEC'" >/dev/null
check "revoked in the app, and an assistant is still handed it" "true" "$(has "$(prev)" $DEC)"

echo "-- 0095, twice"
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
P1=$(prev)
check "a revoked decision is no longer in the brief" "false" "$(has "$P1" $DEC)"
check "one record fewer, and the project itself is still there" "$(( $(echo "$P0" | jget record_count) - 1 ))|true" "$(echo "$P1" | jget record_count)|$(has "$P1" $PROJ)"
check "the brief's hash moved, so one approved before the revoke no longer matches" "true" "$([ "$(echo "$P1" | jget manifest_hash)" != "$H0" ] && echo true || echo false)"
check "naming the revoked decision outright does not bring it back" "false" "$(has "$(as_user $A authenticated "select context_preview('$JOB','{$DEC}')")" $DEC)"
check "the record itself is kept, with when it was revoked" "1" "$(q -c "select count(*) from item where id='$DEC' and data ? 'revokedAt'")"
q -c "update item set data = data - 'revokedAt' where id='$DEC'" >/dev/null
P2=$(prev)
check "put back in force, it is handed over again (under a new hash: the record's revision moved)" "true|true" "$(has "$P2" $DEC)|$([ "$(echo "$P2" | jget manifest_hash)" != "$H0" ] && echo true || echo false)"
q -c "update item set data = data || '{\"supersededById\":\"40000000-0000-0000-0000-0000000000ff\"}' where id='$DEC'" >/dev/null
check "a replaced decision is still left out, as 0045 had it" "false" "$(has "$(prev)" $DEC)"
q -c "update item set data = data - 'supersededById' where id='$DEC'" >/dev/null

echo "-- work already on its way when he revokes (Dot, the Room, 24 December 2026)"
CONN=50000000-0000-0000-0000-00000000000a; RECV=50000000-0000-0000-0000-0000000000b9; SVC=service_role
q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject) values ('$RECV','$A','gemini','Receiver','connected','https','{read_context}',now(),'read_only','sub-recv')" >/dev/null
QH=$(prev | jget manifest_hash)
pk() { q -c "select count(*) from context_package where owner_id='$A'"; }; PK0=$(pk)
check "he approves the exact brief, the decision in it" "true" "$([ -n "$(as_user $A authenticated "select scope_grant_create('$JOB','$QH','once')" | jget grant_id)" ] && echo true || echo false)"
W=$(as_user $A $SVC "select continuity_checkpoint('$A','$CONN',null,null,'{\"title\":\"Book the trip\",\"goal\":\"Booked\",\"proof_required\":\"A confirmation\"}')" | jget work_id)
HO=$(as_user $A $SVC "select continuity_handoff_offer('$A','$CONN','$W','$RECV','{\"objective\":\"Book the trip\"}')" | jget handoff_id)
check "and the work is handed on, waiting to be taken" "36" "${#HO}"
q -c "update item set data = data || jsonb_build_object('revokedAt', now()::text) where id='$DEC'" >/dev/null
check "revoked while it waits: the brief he approved can no longer be handed out" STALE_SCOPE "$(as_user $A $SVC "select context_issue('$JOB','$QH','{}','{}',null,'$A','$CONN')" | jget error)"
check "no package was written for it" "$PK0" "$(pk)"
AC=$(as_user $A $SVC "select continuity_handoff_accept('$A','$RECV','$HO',(select revision from work_item where id='$W'),true,'Read the brief again')")
check "the receiver can still take the work" accepted "$(echo "$AC" | jget status)"
check "and what it resumes from does not name the revoked decision" "false" "$(as_user $A $SVC "select continuity_resume('$A','$RECV','$W',0)" | grep -q "$DEC" && echo true || echo false)"
check "nor does the brief it reads next" "false" "$(has "$(prev)" $DEC)"
q -c "alter function jarvis_context_rows(uuid,uuid,uuid[],text[]) rename to jarvis_context_rows_away" >/dev/null
NOW=$(as_user $A $SVC "select context_issue('$JOB','$QH','{}','{}',null,'$A','$CONN')" || true)
check "if the decisions cannot be read at all, nothing is handed out" "refused|$PK0" "$(case "$NOW" in *package_id*) echo handed;; *) echo refused;; esac)|$(pk)"
q -c "alter function jarvis_context_rows_away(uuid,uuid,uuid[],text[]) rename to jarvis_context_rows" >/dev/null
q -c "update item set data = data - 'revokedAt' where id='$DEC'" >/dev/null

check "grants did not move: anon cannot call the reader" "false" "$(q -c "select has_function_privilege('anon', 'jarvis_context_rows(uuid,uuid,uuid[],text[])', 'execute')" | sed 's/^f$/false/; s/^t$/true/')"

echo "-- the rollback, then 0095 again"
q -c "update item set data = data || jsonb_build_object('revokedAt', now()::text) where id='$DEC'" >/dev/null
q -f "$DOWN" >/dev/null
check "rolled back: 0045's reader, which hands a revoked decision over" "true" "$(has "$(prev)" $DEC)"
q -f "$UP" >/dev/null
check "and 0095 applies again cleanly" "false" "$(has "$(prev)" $DEC)"

echo
if [ "$fail" = 0 ]; then echo "revoke: all $count checks passed"; else echo "revoke: FAILED"; exit 1; fi
