#!/usr/bin/env bash
# Real-Postgres proof for 0102 (a build says it is a build) and for ops/build_free_on.sql. No real project is touched.
#
# Usage: eval "$(./local_pg.sh start)"; ./buildtrack.sh
#
# Proves, first on the database as it was: the three holes are real (an unrelated ruling approves, a failed first stage is let through
# as done, a build with no stage is done on a link). Then with 0102: each is closed; a job says what it is once and keeps to it; the
# tracker's read carries a declared job before any stage; a job cannot say it is a build and be done in one call, nor after it is done
# (Dot's second review, four ways); citing a ruling approves nothing, on a build or on the calendar; his switch is Ask Me for everyone
# until he moves it, Free starts a build that assistant has and has not put to him, and says 'standing', Never records no build step,
# and none of it reaches the calendar track; his own hand and the order of the stages are
# as they were; only the signed-in owner sets his switch; the ops script changes one account and never a choice he made; the rollback
# puts 0088's functions back word for word and removes what 0102 added; and it is safe to run twice.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=buildtrack_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
stops() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -f "$1" 2>&1 | grep -o "$2" | head -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
UP="$here/../migrations/0102_build_track.sql"; DOWN="$here/../rollback/0102_build_track_down.sql"; OPS="$here/../ops/build_free_on.sql"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$1','manual','$2') returning id"; }
MK=$(add $A Maker); CK=$(add $A Checker); NV=$(add $A Never); BX=$(add $B Theirs)
for c in $MK $CK $NV; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
as_user $B authenticated "select connection_key_set('$BX', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null
shape() { q -c "select md5(string_agg(x, '|' order by x)) from (select proname || pg_get_function_identity_arguments(oid) || prosrc || provolatile::text || prosecdef::text || coalesce(proacl::text, '') x from pg_proc where pronamespace='public'::regnamespace and (proname ~ 'stage|track|checkpoint|build_|work_declare' or proname ~ '^(continuity|jarvis)_(overview|resume)')) z"; }
LINK='"artifacts":[{"kind":"doc","title":"Notes","location":"https://example.test/notes"}]'
# open <connection> <title> [more json]: a new job, its id.
open() { j work_id "$(q -c "select continuity_checkpoint('$A','$1',null,null,'{\"title\":\"$2\",\"goal\":\"Ship it\"${3:-}}'::jsonb)")"; }
cp() { q -c "select continuity_checkpoint('$A','$1','$2',(select revision from work_item where id='$2'),'{$3}'::jsonb)"; }
st() { q -c "select continuity_stage('$A','$1','$2','{\"track\":\"$3\",\"stage\":\"$4\",\"outcome\":\"${6:-reached}\",\"evidence\":\"seen\"${5:-}}'::jsonb)"; }
his() { as_user $A authenticated "select stage_record('$1','$2','$3','reached','Go')"; }
RD3=$(j ruling_id "$(as_user $A authenticated "select ruling_publish('{\"scope\":\"design.d3\",\"title\":\"The Page Head\",\"words\":\"Every page opens with its name.\"}')")")

echo "-- as it was, before 0102: the holes are real"
W0=$(open $MK "Not a page head")
check "any ruling of his approves any job" "" "$(j error "$(st $MK $W0 software approved ",\"evidence_ref\":\"$RD3\"")")"
W1=$(open $MK "A calendar change")
check "a first stage fails" "" "$(j error "$(st $MK $W1 schedule proposed "" failed)")"
check "and the job is still let through as done" "" "$(j error "$(cp $MK $W1 "\"status\":\"done\",$LINK")")"
before=$(shape)

echo "-- 0102"
q -f "$UP" >/dev/null; once=$(shape)
q -f "$UP" >/dev/null; check "running it twice is fine" "$once" "$(shape)"
check "nobody is given free by it" 0 "$(q -c "select count(*) from build_grant")"

echo "-- a job says what it is, once"
WB=$(open $MK "Build the tracker" ',"track":"software"')
check "a build says it is a build" "software|1" "$(q -c "select track || '|' || revision from work_item where id='$WB'")"
check "and is told its first step waits on him" ask "$(j build "$(q -c "select continuity_checkpoint('$A','$MK',null,null,'{\"title\":\"Another\",\"goal\":\"g\",\"track\":\"software\"}'::jsonb)")")"
check "his Hub sees it before any stage" "software|ask" "$(as_user $A authenticated "select (continuity_overview()->'tracks'->'$WB'->>'track') || '|' || (continuity_overview()->'tracks'->'$WB'->>'starts')")"
check "and it has no stage yet" "" "$(as_user $A authenticated "select continuity_overview()->'stages'->'$WB'")"
check "resume says the same to the assistant" "software|ask" "$(q -c "select (r->>'track') || '|' || (r->>'build') from continuity_resume('$A','$MK','$WB') r")"
check "the same word again is fine" "" "$(j error "$(cp $MK $WB '"track":"software"')")"
check "a different word is refused" TRACK_SET "$(j error "$(cp $MK $WB '"track":"schedule"')")"
check "a word that is no track is refused" INVALID_PAYLOAD "$(j error "$(cp $MK $WB '"track":"research"')")"
check "a scope that is no scope is refused" INVALID_PAYLOAD "$(j error "$(cp $MK $WB '"scope":"Not A Scope"')")"
check "a build takes no calendar stage" TRACK_MISMATCH "$(j error "$(st $MK $WB schedule proposed)")"
check "not from his hand either" TRACK_MISMATCH "$(j error "$(his $WB schedule approved)")"
WU=$(open $MK "Said nothing")
check "a job that says nothing is as it was" "" "$(q -c "select coalesce(track, '') from work_item where id='$WU'")"
check "the word is for one job: a stray setting names no other row" "" "$(q -c "begin; select set_config('jarvis.work_for', '$WB', true), set_config('jarvis.work_track', 'schedule', true); update work_item set waiting_on = 'x' where id = '$WU'; select coalesce(track, '') from work_item where id = '$WU'; rollback;" | tail -1)"
check "and a setting with no job named does nothing" "" "$(q -c "begin; select set_config('jarvis.work_track', 'schedule', true); update work_item set waiting_on = 'x' where id = '$WU'; select coalesce(track, '') from work_item where id = '$WU'; rollback;" | tail -1)"
check "and is done on its proof, as before" "" "$(j error "$(cp $MK $WU "\"status\":\"done\",$LINK")")"
check "a job with a stage cannot be renamed after" TRACK_SET "$(j error "$(cp $MK $W0 '"track":"schedule"')")"

echo "-- the done gate"
check "a build with no stage is not done on a link" "NOT_VERIFIED|software|verified" "$(python3 -c "import json,sys; d=json.loads(sys.argv[1]); print(d.get('error'),d.get('track'),d.get('needs'),sep='|')" "$(cp $MK $WB "\"status\":\"done\",$LINK")")"
W2=$(open $MK "Another calendar change")
check "a first stage fails" "" "$(j error "$(st $MK $W2 schedule proposed "" failed)")"
check "a failed first stage reads not complete" false "$(q -c "select jarvis_track_json('$W2','schedule')->>'complete'")"
check "and the job is not let through as done" NOT_VERIFIED "$(j error "$(cp $MK $W2 "\"status\":\"done\",$LINK")")"
check "a build can still be cancelled" "" "$(j error "$(cp $MK $W2 '"status":"cancelled"')")"

echo "-- said and done in one breath (Dot's second review)"
check "a new job is not opened as a build already done" "NOT_VERIFIED|software|verified" "$(python3 -c "import json,sys; d=json.loads(sys.argv[1]); print(d.get('error'),d.get('track'),d.get('needs'),sep='|')" "$(q -c "select continuity_checkpoint('$A','$MK',null,null,'{\"title\":\"Born done\",\"goal\":\"g\",\"track\":\"software\",\"status\":\"done\",$LINK}'::jsonb)")")"
check "and nothing was written" 0 "$(q -c "select count(*) from work_item where title = 'Born done'")"
check "nor as a calendar job already done" NOT_VERIFIED "$(j error "$(q -c "select continuity_checkpoint('$A','$MK',null,null,'{\"title\":\"Born done\",\"goal\":\"g\",\"track\":\"schedule\",\"status\":\"done\",$LINK}'::jsonb)")")"
WX=$(open $MK "Plain, then both at once")
check "a plain job cannot say it is a build and be done in one call" NOT_VERIFIED "$(j error "$(cp $MK $WX "\"track\":\"software\",\"status\":\"done\",$LINK")")"
check "and it is as it was: in hand, no track, same revision" "in_progress||1" "$(q -c "select status || '|' || coalesce(track, '') || '|' || revision from work_item where id = '$WX'")"
WY=$(open $MK "Done before it said anything"); cp $MK $WY "\"status\":\"done\",$LINK" >/dev/null
check "a job already done is not called a build after" NOT_VERIFIED "$(j error "$(cp $MK $WY '"track":"software"')")"
check "and it stays as it was: done, no track" "done|" "$(q -c "select status || '|' || coalesce(track, '') from work_item where id = '$WY'")"
check "opened again and named in one call, it is a build in hand" "" "$(j error "$(cp $MK $WY '"track":"software","status":"in_progress"')")"
check "with its word on it" "in_progress|software" "$(q -c "select status || '|' || coalesce(track, '') from work_item where id = '$WY'")"
check "and then done waits for its track" NOT_VERIFIED "$(j error "$(cp $MK $WY "\"status\":\"done\",$LINK")")"
check "a wrong id is still not found" NOT_FOUND "$(j error "$(q -c "select continuity_checkpoint('$A','$MK','00000000-0000-0000-0000-0000000000ff',1,'{\"track\":\"software\",\"status\":\"done\"}'::jsonb)")")"

echo "-- citing a ruling approves nothing: the scope a job is opened under is the assistant's own word"
check "Ask Me: an assistant cannot approve on its own word" APPROVAL_REQUIRED "$(j error "$(st $MK $WB software approved)")"
check "nor by citing a ruling of his" APPROVAL_REQUIRED "$(j error "$(st $MK $WB software approved ",\"evidence_ref\":\"$RD3\"")")"
WD3=$(open $MK "Page heads" ',"track":"software","scope":"design.d3"')
check "a job keeps the scope it was opened under, for the record" design.d3 "$(q -c "select scope from work_item where id = '$WD3'")"
check "nor on a job it opened under that ruling's own scope" APPROVAL_REQUIRED "$(j error "$(st $MK $WD3 software approved ",\"evidence_ref\":\"$RD3\"")")"
check "a scope is said once" TRACK_SET "$(j error "$(cp $MK $WD3 '"scope":"design.d4"')")"
WS=$(open $MK "A calendar job under a scope" ',"track":"schedule","scope":"design.d3"')
check "a calendar job is proposed" "" "$(j error "$(st $MK $WS schedule proposed)")"
check "the calendar's approval is his hand alone, ruling or no ruling" APPROVAL_REQUIRED "$(j error "$(st $MK $WS schedule approved ",\"evidence_ref\":\"$RD3\"")")"
check "and no approval was written by any of it" 0 "$(q -c "select count(*) from work_stage where stage = 'approved' and work_item_id in ('$WB','$WD3','$WS')")"
check "his own hand approves any job of his" "" "$(j error "$(his $WB software approved)")"
check "the calendar one too" "" "$(j error "$(his $WS schedule approved)")"

echo "-- his switch for builds"
check "every assistant starts at Ask Me" "ask,ask,ask,ask" "$(as_user $A authenticated "select string_agg(g->>'build', ',' order by g->>'name') from jsonb_array_elements(build_grants()->'grants') g")"
check "he sets one free" true "$(j ok "$(as_user $A authenticated "select build_grant_set('$MK','free')")")"
check "a word that is no tier is refused" INVALID_PAYLOAD "$(j error "$(as_user $A authenticated "select build_grant_set('$MK','always')")")"
check "nobody else sets his" NOT_FOUND "$(j error "$(as_user $B authenticated "select build_grant_set('$MK','free')")")"
check "the server cannot set it" 42501 "$(as_user_state $A service_role "select build_grant_set('$CK','free')")"
check "anon cannot set it" 42501 "$(as_user_state $A anon "select build_grant_set('$CK','free')")"
check "the browser cannot write the table" 42501 "$(as_user_state $A authenticated "insert into build_grant (connection_id, owner_id, build) values ('$CK','$A','free')")"
WF=$(open $MK "A free build" ',"track":"software"')
check "free: its build is told so" free "$(q -c "select continuity_resume('$A','$MK','$WF')->>'build'")"
check "free: his Hub is told the first step is the assistant's" free "$(as_user $A authenticated "select continuity_overview()->'tracks'->'$WF'->>'starts'")"
check "free: its own first step is approved" "" "$(j error "$(st $MK $WF software approved ",\"evidence_ref\":\"$RD3\"")")"
check "and the record says standing, whatever it cited" standing "$(q -c "select evidence_ref from work_stage where work_item_id='$WF' and stage='approved'")"
check "free is that assistant's, not the next one's" APPROVAL_REQUIRED "$(j error "$(st $CK $WB software approved)")"
WH=$(open $CK "Opened by one who asks" ',"track":"software"')
check "a job an asking assistant opened waits on him" ask "$(as_user $A authenticated "select continuity_overview()->'tracks'->'$WH'->>'starts'")"
check "and a free assistant does not start a job another one has" APPROVAL_REQUIRED "$(j error "$(st $MK $WH software approved)")"
q -c "update work_item set owner_connection_id = '$MK' where id = '$WH'" >/dev/null
check "handed to a free one, its first step is that one's" free "$(as_user $A authenticated "select continuity_overview()->'tracks'->'$WH'->>'starts'")"
check "and that one starts it" standing "$(j error "$(st $MK $WH software approved)")$(q -c "select evidence_ref from work_stage where work_item_id = '$WH' and stage = 'approved'")"
WN=$(open $MK "Put to him" ',"track":"software","next_owner":"Dave"')
check "a job a free assistant put to him waits on him" ask "$(as_user $A authenticated "select continuity_overview()->'tracks'->'$WN'->>'starts'")"
check "and the assistant does not start it" APPROVAL_REQUIRED "$(j error "$(st $MK $WN software approved)")"
check "his hand does" "" "$(j error "$(his $WN software approved)")"
q -c "update work_item set owner_connection_id = '$CK' where id = '$WF'" >/dev/null
check "and a free one's job handed to one who asks waits on him" ask "$(as_user $A authenticated "select continuity_overview()->'tracks'->'$WF'->>'starts'")"
q -c "update work_item set owner_connection_id = '$MK' where id = '$WF'" >/dev/null
WC=$(open $MK "A calendar job")
check "free does not reach the calendar: proposed" "" "$(j error "$(st $MK $WC schedule proposed)")"
check "free does not reach the calendar: approval is his" APPROVAL_REQUIRED "$(j error "$(st $MK $WC schedule approved)")"
check "he sets one to never" true "$(j ok "$(as_user $A authenticated "select build_grant_set('$NV','never')")")"
check "never: it opens no build" POLICY_NEVER "$(j error "$(q -c "select continuity_checkpoint('$A','$NV',null,null,'{\"title\":\"x\",\"goal\":\"g\",\"track\":\"software\"}'::jsonb)")")"
check "never: it records no build step" POLICY_NEVER "$(j error "$(st $NV $WF software implemented)")"
check "never: other work is still its own" "" "$(j error "$(q -c "select continuity_checkpoint('$A','$NV',null,null,'{\"title\":\"Notes\",\"goal\":\"g\"}'::jsonb)")")"

echo "-- and the rest is as it was"
check "a stage cannot be skipped" STAGE_SKIPPED "$(j error "$(st $MK $WF software tested)")"
for s in implemented tested merged deployed; do check "$s" "" "$(j error "$(st $MK $WF software $s)")"; done
check "nobody verifies their own work" SELF_VERIFY "$(j error "$(st $MK $WF software verified)")"
check "done is refused until it is verified" NOT_VERIFIED "$(j error "$(cp $MK $WF '"status":"done"')")"
check "another assistant verifies" "" "$(j error "$(st $CK $WF software verified)")"
check "then done is taken, the finished track its proof" "" "$(j error "$(cp $MK $WF '"status":"done"')")"
check "a finished job leaves the tracker's read" "" "$(as_user $A authenticated "select continuity_overview()->'tracks'->'$WF'")"
check "the browser cannot call the agent's door" 42501 "$(as_user_state $A authenticated "select continuity_checkpoint('$A','$MK',null,null,'{}')")"
check "the doors under it are closed to everyone" "42501|42501" "$(as_user_state $A authenticated "select jarvis_overview_0101()")|$(as_user_state $A service_role "select jarvis_checkpoint_0101('$A','$MK',null,null,'{}')")"

echo "-- the ops script: one account, by his order"
free_on() { sed "s/PUT-HIS-SIGN-IN-EMAIL-HERE/$1/" "$OPS" > "$tmp/on.sql"; q -f "$tmp/on.sql" 2>&1 | tr '\n' ',' | sed 's/,$//'; }
check "as it sits in the repo it stops, and says what to do" "build_free_on stopped, nothing changed. Put his sign-in email in the marked place at the top first." "$(stops "$OPS" 'build_free_on stopped, nothing changed.*')"
sed "s/PUT-HIS-SIGN-IN-EMAIL-HERE/nobody@example.test/" "$OPS" > "$tmp/no.sql"
check "an email nobody signs in with stops it" "build_free_on stopped, nothing changed. No account signs in with that email." "$(stops "$tmp/no.sql" 'build_free_on stopped, nothing changed.*')"
check "his assistants are set free, and a choice he made is left alone" "Checker|free,Claude|free,Maker|free,Never|never" "$(free_on a@example.test)"
check "nobody else's is touched" 0 "$(q -c "select count(*) from build_grant where owner_id = '$B'")"
check "a second run changes nothing" "Checker|free,Claude|free,Maker|free,Never|never" "$(free_on a@example.test)"

echo "-- rollback"
sed "s/PUT-HIS-SIGN-IN-EMAIL-HERE/a@example.test/" "$OPS" > "$tmp/gone.sql"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "the rollback puts the old functions back, word for word" "$before" "$(shape)"
check "and takes what 0102 added with it" "0|0" "$(q -c "select (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'build_grant') || '|' || (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'work_item' and column_name in ('track', 'scope'))")"
check "a stage already recorded stays" approved "$(q -c "select stage from work_stage where work_item_id = '$WB' and stage = 'approved'")"
check "with 0102 gone the ops script stops and says so" "build_free_on stopped, nothing changed. Migration 0102 is not here." "$(stops "$tmp/gone.sql" 'build_free_on stopped, nothing changed.*')"
q -f "$UP" >/dev/null
check "and forward again is what it was" "$once" "$(shape)"

if [ "$fail" = 0 ]; then echo "ALL OK"; else echo "FAILED"; exit 1; fi
