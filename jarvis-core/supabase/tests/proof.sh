#!/usr/bin/env bash
# Real-Postgres proof for 0086: done carries proof, and the stages read never hands over a blank. Nothing here touches a real project.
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
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0086*) continue;; esac; q -f "$f" >/dev/null; done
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
q -c "create or replace function jarvis_track_json(p_work uuid, p_track text) returns jsonb language sql as 'select ''null''::jsonb'"
check "even a broken track read cannot hand over a blank" "[]" "$(q -c "select jarvis_stages_json('$W4')")"
q -f "$here/../migrations/0086_done_carries_proof.sql" >/dev/null
check "the browser cannot call it" 42501 "$(psql -qAt -d $DB -v VERBOSITY=sqlstate -c "set role authenticated" -c "select continuity_checkpoint('$A','$CL',null,null,'{}')" 2>&1 | grep -o 42501 || true)"
q -f "$here/../rollback/0086_done_carries_proof_down.sql" >/dev/null
W5=$(new "After"); check "rolled back, 0077 answers as it did" "" "$(done_ $W5)"
q -f "$here/../migrations/0086_done_carries_proof.sql" >/dev/null
W6=$(new "Again"); check "and it applies again" NOT_VERIFIED "$(done_ $W6)"
[ $fail = 0 ] && echo "ALL OK" || { echo FAILURES; exit 1; }
