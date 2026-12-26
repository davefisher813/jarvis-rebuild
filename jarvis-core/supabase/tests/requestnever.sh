#!/usr/bin/env bash
# Real-Postgres proof for migration 0094 (10/10 item 08, 24 December 2026). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./requestnever.sh
#
# Astra, item 08: "Change recipient, amount, time, permissions or underlying version after approval. Stale approval fails." The
# permission half: an assistant asks while its tier is Ask Me; he sets that assistant's "ask to change" to Never; the card it filed
# before cannot be approved, is marked stale with the reason, and changes nothing. Another assistant's card is untouched, a card
# filed again after he turns it back on is a fresh one, and 0076's four older reasons still answer as they did.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=requestnever_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
jget() { python3 -c "import json,sys; d=json.load(sys.stdin); v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if isinstance(v,list) and len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else v))" "$1"; }
fail=0; n=0
check() { n=$((n+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

A=00000000-0000-0000-0000-00000000000a
CLAUDE=50000000-0000-0000-0000-00000000000a
ASTRA=50000000-0000-0000-0000-0000000000a2
SVC=service_role
AUTH=authenticated
UP="$here/../migrations/0094_request_never.sql"
DOWN="$here/../rollback/0094_request_never_down.sql"

echo "-- the guard: without 0078 it stops and changes nothing"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 007[8-9]_*|008*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
check "it stops and says what it needs" "0094 stopped, nothing changed. It needs 0076 and 0078." \
  "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -f "$UP" 2>&1 | sed -n 's/.*ERROR:  \(0094 stopped.*\)/\1/p' | head -1)"
check "and 0076's constraint is as it was" f "$(q -c "select pg_get_constraintdef(oid) like '%never%' from pg_constraint where conname='work_request_stale_reason_check'")"

echo "-- forward, twice; rollback; forward again"
q -f "$here/../migrations/0078_agent_hub.sql" >/dev/null
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "the reason is allowed" t "$(q -c "select pg_get_constraintdef(oid) like '%never%' from pg_constraint where conname='work_request_stale_reason_check'")"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "rollback takes it out again" f "$(q -c "select pg_get_constraintdef(oid) like '%never%' from pg_constraint where conname='work_request_stale_reason_check'")"
check "rollback's stale check no longer reads the tier" f "$(q -c "select prosrc like '%jarvis_hub_policy%' from pg_proc where proname='jarvis_request_stale'")"
q -f "$UP" >/dev/null
check "the browser still may not call the stale check" f "$(q -c "select has_function_privilege('authenticated','jarvis_request_stale(work_request)','execute')")"
check "the server still may not approve as the person" f "$(q -c "select has_function_privilege('service_role','request_decide(uuid,text,text)','execute')")"

q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject) values ('$ASTRA','$A','chatgpt','Astra','connected','https','{read_context,propose}',now(),'help_me','sub-astra')" >/dev/null
ask() { as_user $A $SVC "select continuity_request('$A','$1','{\"request_id\":\"$2\",\"operation\":\"task.create\",\"payload\":{\"text\":\"$3\"}}')"; }
tier() { as_user $A $AUTH "select agent_hub_set('$1','{\"every\":\"none\"}','UTC','{\"request\":\"$2\"}')" >/dev/null; }

echo "-- asked at Ask Me, then set to Never: the waiting card cannot be approved"
R1=$(ask $CLAUDE never-1 "Book the dentist"); ID1=$(echo "$R1" | jget id); H1=$(echo "$R1" | jget payload_hash)
R2=$(ask $ASTRA never-2 "Order tiles"); ID2=$(echo "$R2" | jget id); H2=$(echo "$R2" | jget payload_hash)
check "both wait as cards" "pending|pending" "$(echo "$R1" | jget status)|$(echo "$R2" | jget status)"
tier $CLAUDE never
check "the assistant reads why its own request went stale, before any tap" never "$(as_user $A $SVC "select continuity_request_status('$A','$CLAUDE','never-1')" | jget stale_reason)"
AP=$(as_user $A $AUTH "select request_decide('$ID1','approve','$H1')")
check "his tap is refused by name, with the reason" "POLICY_NEVER|never" "$(echo "$AP" | jget error)|$(echo "$AP" | jget stale_reason)"
check "the card is marked stale for that reason" "stale|never" "$(q -c "select status || '|' || stale_reason from work_request where id='$ID1'")"
check "nothing was written" 0 "$(q -c "select count(*) from item where data->>'text'='Book the dentist'")"
check "a second tap finds it already stale" VERSION_CONFLICT "$(as_user $A $AUTH "select request_decide('$ID1','approve','$H1')" | jget error)"
check "the other assistant's card still takes his tap" approved "$(as_user $A $AUTH "select request_decide('$ID2','approve','$H2')" | jget status)"

echo "-- a decline is always his; turning it back on does not revive the old card"
R3=$(ask $ASTRA never-3 "Renew the passport"); ID3=$(echo "$R3" | jget id)
tier $ASTRA never
check "he can still say no to a card under Never" declined "$(as_user $A $AUTH "select request_decide('$ID3','decline',null)" | jget status)"
tier $CLAUDE ask
check "the stale card stays stale after he turns it back on" "stale|never" "$(q -c "select status || '|' || stale_reason from work_request where id='$ID1'")"
R4=$(ask $CLAUDE never-4 "Book the dentist again"); ID4=$(echo "$R4" | jget id); H4=$(echo "$R4" | jget payload_hash)
check "a new ask after that is a fresh card he can approve" approved "$(as_user $A $AUTH "select request_decide('$ID4','approve','$H4')" | jget status)"

echo "-- 0076's older reasons still answer as they did"
R5=$(ask $CLAUDE never-5 "Call the plumber"); ID5=$(echo "$R5" | jget id); H5=$(echo "$R5" | jget payload_hash)
check "a wrong hash is still refused first" REVIEW_CHANGED "$(as_user $A $AUTH "select request_decide('$ID5','approve','not-the-hash')" | jget error)"
q -c "update work_request set expires_at = now() - interval '1 minute' where id='$ID5'" >/dev/null
tier $CLAUDE never
check "expired outranks never, as 0076 ordered it" "APPROVAL_EXPIRED|expired" "$(as_user $A $AUTH "select request_decide('$ID5','approve','$H5')" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['error']+'|'+d['stale_reason'])")"

echo "-- rollback with a 'never' row present keeps it stale and re-labels it"
q -f "$DOWN" >/dev/null
check "the row is kept, stale, under 0076's nearest reason" "stale|revoked" "$(q -c "select status || '|' || stale_reason from work_request where id='$ID1'")"
q -f "$UP" >/dev/null

echo "$n checks"
if [ "$fail" = 0 ]; then echo "ALL PASS"; else echo "FAILURES"; exit 1; fi
