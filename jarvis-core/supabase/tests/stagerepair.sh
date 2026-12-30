#!/usr/bin/env bash
# Real-Postgres proof for 0088: 0077 put back over the stage tracking the live database really had. No real project is touched.
#
# Usage: eval "$(./local_pg.sh start)"; ./stagerepair.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=stagerepair_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
qs() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "$1" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
load() {
  q -d "$DB" -f "$here/stub_supabase.sql" >/dev/null
  for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0088*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
  q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
}
fix="$here/../migrations/0088_stage_repair.sql"
A=00000000-0000-0000-0000-00000000000a
shape() { q -c "select md5(string_agg(x, '|' order by x)) from (select proname || pg_get_function_identity_arguments(oid) || prosrc || provolatile::text || prosecdef::text || coalesce(proacl::text, '') x from pg_proc where pronamespace='public'::regnamespace and (proname ~ 'stage|track|checkpoint' or proname in ('continuity_overview','continuity_resume'))
   union all select attname || format_type(atttypid, atttypmod) || attnotnull::text from pg_attribute where attrelid='work_stage'::regclass and attnum > 0 and not attisdropped
   union all select conname || pg_get_constraintdef(oid) from pg_constraint where conrelid='work_stage'::regclass union all select tgname from pg_trigger where tgrelid='work_stage'::regclass and not tgisinternal
   union all select polname from pg_policy where polrelid='work_stage'::regclass) z"; }
load
good=$(shape)
q -f "$fix" >/dev/null; check "on a database that is right, it changes nothing" "$good" "$(shape)"
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id='$A'" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
MK=$(add Maker); CK=$(add Checker)
for c in $MK $CK; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
W=$(q -c "insert into work_item (owner_id, title, goal, created_by_kind) values ('$A','Job','Ship it','user') returning id")
st() { q -c "select continuity_stage('$A','$1','$W','{\"track\":\"software\",\"stage\":\"$2\",\"evidence\":\"seen\"${3:-}}'::jsonb)"; }

echo "-- the live version, as it was"
q -f "$here/fixtures/live_stage_drift.sql" >/dev/null
check "the app's own call does not exist there" 1 "$(psql -qAt -d $DB -c "select continuity_stage('$A','$MK','$W','{}'::jsonb)" 2>&1 | grep -c 'does not exist')"
check "since 0084 it cannot even take a row" 42703 "$(qs "insert into work_stage (owner_id, work_item_id, stage, proof, status, source, judge_display) values ('$A','$W','code','x','passed','agent','Maker')")"
# So a row it holds is from before 0084: written here without the trigger.
q -c "alter table work_stage disable trigger work_stage_progress" -c "insert into work_stage (owner_id, work_item_id, stage, proof, status, source, judge_display) values ('$A','$W','code','x','passed','agent','Maker')" >/dev/null
q -f "$fix" >/dev/null
check "repaired: exactly what the repo says" "$good" "$(shape)"
check "the row it held is kept" 1 "$(q -c "select count(*) from work_stage_before_0088")"
check "and nobody signed in can read it" 42501 "$(as_user_state $A authenticated "select * from work_stage_before_0088")"
q -f "$fix" >/dev/null; check "running it twice is fine" "$good|1" "$(shape)|$(q -c "select count(*) from work_stage_before_0088")"

echo "-- and it works"
check "a stage cannot be skipped" STAGE_SKIPPED "$(j error "$(st $MK implemented)")"
check "approval is his" APPROVAL_REQUIRED "$(j error "$(st $MK approved)")"
check "he approves" "" "$(j error "$(as_user $A authenticated "select stage_record('$W','software','approved','reached','Go')")")"
for s in implemented tested merged deployed; do check "$s" "" "$(j error "$(st $MK $s)")"; done
check "nobody verifies their own work" SELF_VERIFY "$(j error "$(st $MK verified)")"
done_() { j error "$(q -c "select continuity_checkpoint('$A','$MK','$W',(select revision from work_item where id='$W'),'{\"status\":\"done\"}'::jsonb)")"; }
check "done is refused until it is verified" NOT_VERIFIED "$(done_)"
check "another assistant verifies" "" "$(j error "$(st $CK verified)")"
check "then done is taken, the finished track its proof" "" "$(done_)"
check "his Hub sees the track, keyed by job" "$W" "$(as_user $A authenticated "select jsonb_object_keys(continuity_overview()->'stages')")"
check "and the proof" 1 "$(as_user $A authenticated "select jsonb_array_length(continuity_overview()->'verified')")"

echo "-- an empty live table, and one nobody described"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null 2>&1; load
q -f "$here/fixtures/live_stage_drift.sql" >/dev/null; q -f "$fix" >/dev/null
check "empty: replaced, nothing left behind" "$good|" "$(shape)|$(q -c "select to_regclass('work_stage_before_0088')")"
q -f "$here/fixtures/live_stage_drift.sql" >/dev/null; q -c "alter table work_stage rename column verdict_at to other_at" >/dev/null
was=$(shape); psql -qAt -d $DB -v ON_ERROR_STOP=1 -f "$fix" >/dev/null 2>&1 || true
check "unknown shape: stopped, nothing changed" "$was" "$(shape)"
[ $fail = 0 ] && echo "ALL OK" || { echo FAILURES; exit 1; }
