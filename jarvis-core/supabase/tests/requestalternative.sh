#!/usr/bin/env bash
# Real-Postgres proof for migration 0108 (his pick M076, the alternative on an approval). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./requestalternative.sh
#
# An assistant's request may carry one line of words, the alternative: what it would do instead if he says no. It is read back with
# the request everywhere the request is read, it is never part of what his Approve runs, it is outside the payload's hash as the
# reason is, it cannot be changed after the ask, and a request without one is exactly what it was before 0108.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=requestalternative_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
jget() { python3 -c "import json,sys; d=json.load(sys.stdin); v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if isinstance(v,list) and len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else v))" "$1"; }
fail=0; n=0; ok=0
check() { n=$((n+1)); if [ "$2" = "$3" ]; then ok=$((ok+1)); echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

A=00000000-0000-0000-0000-00000000000a
CLAUDE=50000000-0000-0000-0000-00000000000a
SVC=service_role
AUTH=authenticated
UP="$here/../migrations/0108_request_alternative.sql"
DOWN="$here/../rollback/0108_request_alternative_down.sql"

echo "-- the guard: without 0076 it stops and changes nothing"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 007[6-9]_*|008*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
check "it stops and says what it needs" "0108 stopped, nothing changed. It needs 0076." \
  "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -f "$UP" 2>&1 | sed -n 's/.*ERROR:  \(0108 stopped.*\)/\1/p' | head -1)"

echo "-- before 0108: the extra key is ignored and nothing fails (the app ships first)"
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 007[6-9]_*|008*|009*) q -f "$f" >/dev/null;; esac; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
ask() { as_user $A $SVC "select continuity_request('$A','$CLAUDE','$1')"; }
R0=$(ask '{"request_id":"alt-0","operation":"task.create","payload":{"text":"Order the tiles"},"reason":"The quote ends Friday","alternative":"I will ask again next week"}')
check "a request with the key is taken as it always was" pending "$(echo "$R0" | jget status)"
check "and no column exists to hold it" 0 "$(q -c "select count(*) from information_schema.columns where table_name='work_request' and column_name='alternative'")"
OLD_JSON=$(q -c "select jarvis_request_json(r) from work_request r where request_id='alt-0'")

echo "-- forward, twice; rollback, twice; forward again"
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "the column is there" 1 "$(q -c "select count(*) from information_schema.columns where table_name='work_request' and column_name='alternative'")"
check "what was live is set aside whole, once" "1|1" "$(q -c "select (select count(*) from pg_proc where proname='jarvis_request_before_0108') || '|' || (select count(*) from pg_proc where proname='jarvis_request_json_before_0108')")"
check "the one set aside is 0076's own text, not a wrapper of a wrapper" t "$(q -c "select prosrc like '%IDEMPOTENCY_CONFLICT%' from pg_proc where proname='jarvis_request_before_0108'")"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "rollback takes the column out" 0 "$(q -c "select count(*) from information_schema.columns where table_name='work_request' and column_name='alternative'")"
check "rollback puts 0076's function back under its own name" "true|0" "$(q -c "select (select prosrc like '%IDEMPOTENCY_CONFLICT%' from pg_proc where proname='continuity_request') || '|' || (select count(*) from pg_proc where proname like '%before_0108')")"
check "after rollback a request reads exactly as before" "$OLD_JSON" "$(q -c "select jarvis_request_json(r) from work_request r where request_id='alt-0'")"
check "after rollback the server can still ask" pending "$(ask '{"request_id":"alt-back","operation":"task.create","payload":{"text":"Rolled back and still asking"}}' | jget status)"
q -f "$UP" >/dev/null
check "the server may still ask" t "$(q -c "select has_function_privilege('service_role','continuity_request(uuid,uuid,jsonb)','execute')")"
check "the browser still may not ask as an assistant" f "$(q -c "select has_function_privilege('authenticated','continuity_request(uuid,uuid,jsonb)','execute')")"
check "nobody calls around the new check" "false|false" "$(q -c "select has_function_privilege('service_role','jarvis_request_before_0108(uuid,uuid,jsonb)','execute') || '|' || has_function_privilege('authenticated','jarvis_request_before_0108(uuid,uuid,jsonb)','execute')")"
check "the browser still may not read a request's json directly" f "$(q -c "select has_function_privilege('authenticated','jarvis_request_json(work_request)','execute')")"

echo "-- a request asked before 0108 reads as it did, with an empty alternative"
check "the old request has none" "" "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','alt-0')" | jget alternative)"
check "and everything else about it is unchanged" "$OLD_JSON" "$(q -c "select jarvis_request_json(r) - 'alternative' from work_request r where request_id='alt-0'")"

echo "-- asked with an alternative"
R1=$(ask '{"request_id":"alt-1","operation":"task.create","payload":{"text":"Book the plumber"},"reason":"The leak is worse","alternative":"  I will leave it and remind you Monday  "}')
ID1=$(echo "$R1" | jget id); H1=$(echo "$R1" | jget payload_hash)
check "it waits as a card" pending "$(echo "$R1" | jget status)"
check "the words are kept, trimmed" "I will leave it and remind you Monday" "$(q -c "select alternative from work_request where id='$ID1'")"
check "the assistant reads them on its own request" "I will leave it and remind you Monday" "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','alt-1')" | jget alternative)"
check "he reads them on his Hub" "I will leave it and remind you Monday|The leak is worse" "$(as_user $A $AUTH "select continuity_overview()" | python3 -c "import json,sys; d=json.load(sys.stdin); r=[x for x in d['requests'] if x['request_id']=='alt-1'][0]; print(r['alternative']+'|'+r['reason'])")"

echo "-- the hash is the payload's alone"
R2=$(ask '{"request_id":"alt-2","operation":"task.create","payload":{"text":"Book the plumber"}}')
check "the same payload without an alternative has the same hash" "$H1" "$(echo "$R2" | jget payload_hash)"
check "a request without one holds none" "" "$(q -c "select coalesce(alternative,'') from work_request where request_id='alt-2'")"

echo "-- written once: a replay never changes it"
RP=$(ask '{"request_id":"alt-1","operation":"task.create","payload":{"text":"Book the plumber"},"alternative":"Something else entirely"}')
check "the same operation id again is a replay" True "$(echo "$RP" | jget replay)"
check "the replay answers with the first words" "I will leave it and remind you Monday" "$(echo "$RP" | jget alternative)"
check "and the row still holds the first words" "I will leave it and remind you Monday" "$(q -c "select alternative from work_request where id='$ID1'")"
ask '{"request_id":"alt-2","operation":"task.create","payload":{"text":"Book the plumber"},"alternative":"Added afterwards"}' >/dev/null
check "one asked without an alternative cannot be given one later" "" "$(q -c "select coalesce(alternative,'') from work_request where request_id='alt-2'")"
check "a different payload under the same id is still refused" IDEMPOTENCY_CONFLICT "$(ask '{"request_id":"alt-1","operation":"task.create","payload":{"text":"Something different"},"alternative":"x"}' | jget error)"

echo "-- refused whole, nothing saved"
LONG=$(python3 -c "print('a'*501)")
check "over 500 characters is refused" INVALID_PAYLOAD "$(ask "{\"request_id\":\"alt-long\",\"operation\":\"task.create\",\"payload\":{\"text\":\"Too long\"},\"alternative\":\"$LONG\"}" | jget error)"
check "and no request was made for it" 0 "$(q -c "select count(*) from work_request where request_id='alt-long'")"
check "an alternative that is not words is refused" INVALID_PAYLOAD "$(ask '{"request_id":"alt-obj","operation":"task.create","payload":{"text":"Not words"},"alternative":{"operation":"task.create"}}' | jget error)"
check "and no request was made for it" 0 "$(q -c "select count(*) from work_request where request_id='alt-obj'")"
check "exactly 500 is taken" 500 "$(ask "{\"request_id\":\"alt-500\",\"operation\":\"task.create\",\"payload\":{\"text\":\"Just fits\"},\"alternative\":\"$(python3 -c "print('b'*500)")\"}" >/dev/null; q -c "select length(alternative) from work_request where request_id='alt-500'")"
check "an empty one is no alternative, and the request stands" "pending|" "$(ask '{"request_id":"alt-empty","operation":"task.create","payload":{"text":"Empty words"},"alternative":"   "}' | jget status)|$(q -c "select coalesce(alternative,'') from work_request where request_id='alt-empty'")"
check "an alternative inside the payload is still refused by 0076's shape" INVALID_PAYLOAD "$(ask '{"request_id":"alt-in","operation":"task.create","payload":{"text":"Smuggled","alternative":"x"}}' | jget error)"
check "0076's own refusals still come first: an operation not offered" SCOPE_DENIED "$(ask '{"request_id":"alt-op","operation":"task.delete","payload":{"text":"x"},"alternative":"x"}' | jget error)"
check "and a refused request never keeps its alternative anywhere" 0 "$(q -c "select count(*) from work_request where request_id in ('alt-in','alt-op')")"

echo "-- approving never runs the alternative"
AP=$(as_user $A $AUTH "select request_decide('$ID1','approve','$H1')")
check "his tap approves under the payload's hash" approved "$(echo "$AP" | jget status)"
check "what he approved is the payload" "Book the plumber" "$(echo "$AP" | jget payload.text)"
check "the approval made no second request" 1 "$(q -c "select count(*) from work_request where request_id='alt-1'")"
check "and wrote nothing of his by itself" 0 "$(q -c "select count(*) from item where data->>'text' ilike '%remind you Monday%'")"
check "the words did not move on approval" "I will leave it and remind you Monday" "$(q -c "select alternative from work_request where id='$ID1'")"
check "a wrong hash is still refused, alternative or not" REVIEW_CHANGED "$(as_user $A $AUTH "select request_decide('$(ask '{"request_id":"alt-3","operation":"task.create","payload":{"text":"Hash check"},"alternative":"Nothing"}' | jget id)','approve','not-the-hash')" | jget error)"

echo "-- a decline runs nothing"
R4=$(ask '{"request_id":"alt-4","operation":"decision.capture","payload":{"decision":"Use the blue tiles"},"alternative":"Keep the grey ones"}'); ID4=$(echo "$R4" | jget id)
check "he declines" declined "$(as_user $A $AUTH "select request_decide('$ID4','decline',null)" | jget status)"
check "the declined request still says what the alternative was" "Keep the grey ones" "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','alt-4')" | jget alternative)"
check "and nothing of his was written for it" 0 "$(q -c "select count(*) from item where data::text ilike '%grey ones%'")"

echo "$ok of $n"
if [ "$fail" = 0 ]; then echo "ALL PASS"; else echo "FAILURES"; exit 1; fi
