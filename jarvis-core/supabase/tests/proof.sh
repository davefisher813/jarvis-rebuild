#!/usr/bin/env bash
# Real-Postgres proof for 0086: done carries proof, on this repo's 0077 and on a live one that differs. Nothing here touches a real project.
# Usage: eval "$(./local_pg.sh start)"; ./proof.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=proof_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null 2>&1
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
j() { python3 -c "import json,sys; v=json.loads(sys.argv[2]).get(sys.argv[1]); print('' if v is None else v)" "$1" "$2"; }
q -f "$here/stub_supabase.sql" >/dev/null 2>&1
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0086*|0087*|0088*|0089*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
CL=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Claude') returning id")
q -c "set role authenticated" -c "select set_config('request.jwt.claims', '{\"sub\":\"$A\",\"role\":\"authenticated\"}', false)" -c "select connection_key_set('$CL', '$(printf k | sha256sum | cut -c1-64)')" >/dev/null
cp_() { q -c "select continuity_checkpoint('$A','$CL',$1,$2,'$3')"; }
new() { j work_id "$(cp_ null null "{\"title\":\"$1\",\"goal\":\"$1\"}")"; }
rev() { q -c "select revision from work_item where id='$1'"; }
done_() { j error "$(cp_ "'$1'" "$(rev "$1")" "${2:-{\"status\":\"done\"\}}")"; }

W0=$(new "Before"); check "before 0086, done with nothing to show was taken (the live finding)" "" "$(done_ $W0)"
q -f "$here/../migrations/0086_done_carries_proof.sql" >/dev/null; q -f "$here/../migrations/0086_done_carries_proof.sql" >/dev/null
W=$(new "Words only")
check "done with nothing is refused" NOT_VERIFIED "$(done_ $W)"
check "and the job did not move" in_progress "$(q -c "select status from work_item where id='$W'")"
check "words alone are not proof" NOT_VERIFIED "$(done_ $W '{"status":"done","verified_fact":"It works, trust me"}')"
check "a missing artifact is not proof" NOT_VERIFIED "$(done_ $W '{"status":"done","artifacts":[{"kind":"commit","title":"x","location":"abc","access":"missing"}]}')"
check "a new job cannot be born done without proof" NOT_VERIFIED "$(j error "$(cp_ null null '{"title":"Born","goal":"Born","status":"done"}')")"
check "an ordinary checkpoint is untouched" "" "$(done_ $W '{"status":"in_progress","verified_fact":"Started"}')"
check "a stale revision still answers as stale, not as unproved" "$(j error "$(cp_ "'$W'" 99 '{"status":"in_progress"}')")" "$(j error "$(cp_ "'$W'" 99 '{"status":"done"}')")"
check "with a readable artifact, done" "" "$(done_ $W '{"status":"done","artifacts":[{"kind":"commit","title":"The merge","location":"https://example.test/159c996"}]}')"
W2=$(new "Earlier proof"); done_ $W2 '{"artifacts":[{"kind":"doc","title":"Report","location":"docs/x.md"}]}' >/dev/null
check "an artifact recorded earlier counts" "" "$(done_ $W2)"
W3=$(new "An action"); q -c "select continuity_claim_v2('$A','$CL','$W3',0,'',false)" -c "select continuity_effect_begin('$A','$CL','$W3',1,'p1','git.push','main',true)" >/dev/null
check "an action only begun is not proof" NOT_VERIFIED "$(done_ $W3)"
q -c "select continuity_effect_settle('$A','$CL','p1','done','pushed as abc123')" >/dev/null
check "an action settled done with evidence is" "" "$(done_ $W3)"
W4=$(new "Stages"); check "a job with no track has no stages, and no blanks" "[]" "$(q -c "select continuity_resume('$A','$CL','$W4',0)->'stages'")"
q -c "insert into work_stage (owner_id, work_item_id, track, stage, outcome, evidence, recorded_by_kind, actor_display) values ('$A','$W4','software','approved','reached','Dave said yes','user','Dave')"
check "a track begun reads as one track" "1|software|approved" "$(q -c "select jsonb_array_length(s) || '|' || (s->0->>'track') || '|' || (s->0->>'reached') from (select jarvis_stages_json('$W4') s) x")"
check "and unfinished it still refuses done, even with an artifact" NOT_VERIFIED "$(done_ $W4 '{"status":"done","artifacts":[{"kind":"doc","title":"R","location":"docs/y.md"}]}')"
check "the browser cannot call it" 42501 "$(psql -qAt -d $DB -v VERBOSITY=sqlstate -c "set role authenticated" -c "select continuity_checkpoint('$A','$CL',null,null,'{}')" 2>&1 | grep -o 42501 || true)"
q -f "$here/../rollback/0086_done_carries_proof_down.sql" >/dev/null
W5=$(new "After"); check "rolled back, 0077 answers as it did" "" "$(done_ $W5)"
q -f "$here/../migrations/0086_done_carries_proof.sql" >/dev/null
W6=$(new "Again"); check "and it applies again" NOT_VERIFIED "$(done_ $W6)"
# The live database's 0077 is not this repo's (Alfred, 22 December). Stand in for it: no jarvis_stages_json(uuid), thirty six blanks, and a
# checkpoint that reaches the older one by another name. 0086 must hold there, and must leave those functions as it found them.
q -f "$here/../rollback/0086_done_carries_proof_down.sql" >/dev/null
q -c "drop function jarvis_stages_json(uuid)" -c "drop function jarvis_track_json(uuid, text)" \
  -c "create function jarvis_stages_json(p_owner uuid, p_work uuid, p_track text) returns jsonb language sql stable as 'select jsonb_agg(null::text) from generate_series(1,36)'" \
  -c "alter function jarvis_checkpoint_0075(uuid,uuid,uuid,integer,jsonb) rename to jarvis_checkpoint_0076" \
  -c "create or replace function continuity_checkpoint(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb) returns jsonb language sql security definer set search_path = public as 'select jarvis_checkpoint_0076(p_owner, p_connection, p_work, p_expected_revision, p_update)'"
W7=$(new "Drifted before"); check "on a drifted database, done with nothing is taken before 0086" "" "$(done_ $W7)"
before=$(q -c "select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid)) from pg_proc p where p.proname in ('jarvis_stages_json','jarvis_checkpoint_0076','jarvis_stage_order','jarvis_stage_latest')")
q -f "$here/../migrations/0086_done_carries_proof.sql" >/dev/null; q -f "$here/../migrations/0086_done_carries_proof.sql" >/dev/null
W8=$(new "Drifted")
check "after it, refused there too" NOT_VERIFIED "$(done_ $W8)"
check "an ordinary checkpoint works there" "" "$(done_ $W8 '{"status":"in_progress","verified_fact":"Started"}')"
check "and with an artifact, done" "" "$(done_ $W8 '{"status":"done","artifacts":[{"kind":"commit","title":"m","location":"https://example.test/a"}]}')"
check "the drifted functions are untouched" "$before" "$(q -c "select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid)) from pg_proc p where p.proname in ('jarvis_stages_json','jarvis_checkpoint_0076','jarvis_stage_order','jarvis_stage_latest')")"
q -f "$here/../rollback/0086_done_carries_proof_down.sql" >/dev/null
W9=$(new "Drifted after"); check "rolled back there, the live checkpoint answers as it did" "" "$(done_ $W9)"
q -c "alter table work_artifact rename column access to access_x"
check "a missing part stops it" 1 "$(psql -qAt -d $DB -v ON_ERROR_STOP=1 -f "$here/../migrations/0086_done_carries_proof.sql" 2>&1 | grep -c '0086 stopped, nothing changed. Missing here: work_artifact.access')"
check "with nothing changed" "" "$(q -c "select to_regprocedure('jarvis_checkpoint_0085(uuid,uuid,uuid,integer,jsonb)')")"
[ $fail = 0 ] && echo "ALL OK" || { echo FAILURES; exit 1; }
