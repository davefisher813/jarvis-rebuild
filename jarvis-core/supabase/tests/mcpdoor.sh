#!/usr/bin/env bash
# Real-Postgres proof for the connector door (MCP, Dave's order through Alfred, 21 December 2026). Nothing here touches a real
# project. The REAL door (jarvis-app/src/substrate/gateway/mcp.ts and oauth.ts) runs against a local database holding every
# migration through 0079, with a TEST key that Dave's side sets by its hash exactly as the Hub's key door does.
#
# Usage: eval "$(./local_pg.sh start)"; ./mcpdoor.sh
#
# Proves: the platform's whole sign-in (register, consent with a live key, code, PKCE exchange) hands back the key; with it, a
# checkin and a Room post go through the MCP door and the post is a real row by that assistant; Dave's Never on talk refuses the
# post through MCP with no row; a key that is not his answers 401.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$here/../../../jarvis-app"
DB=mcpdoor_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
jget() { python3 -c "import json,sys; d=json.load(sys.stdin); v=d.get(sys.argv[1]) if isinstance(d,dict) else None; print('' if v is None else v)" "$1"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
val() { echo "$1" | sed -n "s/^$2=//p" | head -1; }

echo "-- the database: stub, every migration through 0079, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 008*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null

A=00000000-0000-0000-0000-00000000000a
AUTH=authenticated
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
DUET=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Duet') returning id")
# A TEST key, made here for this run only. Dave's side sets its hash, as the consent page does through the key door.
KEY="jarvis_agent_test-$(head -c 24 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=')"
HASH=$(printf %s "$KEY" | sha256sum | cut -c1-64)
check "Dave keys Duet (the consent page's step)" connected "$(as_user $A $AUTH "select connection_key_set('$DUET','$HASH')" | jget status)"

echo "-- the door, bundled from the app's source"
out="$(mktemp -d)/mcpdoor.mjs"
(cd "$app" && node node_modules/rolldown/bin/cli.mjs "$here/mcpdoor.drive.ts" --platform node --format esm --file "$out" >/dev/null 2>&1)
drive() { MCPDOOR_DB=$DB MCPDOOR_KEY=$KEY node "$out" "$1"; }

echo "-- connect through the platform's sign-in, then checkin and a Room post through MCP"
R=$(drive connect)
check "the consent page's code is issued for a live key" 200 "$(val "$R" code_status)"
check "the PKCE exchange answers" 200 "$(val "$R" token_status)"
check "the access token is Duet's key" true "$(val "$R" token_is_key)"
check "MCP initialize with it" 200 "$(val "$R" init_status)"
check "every gateway method but two is a tool (42: the three intake methods joined the 37, 0093; one more was on main unpinned while this driver could not run; knock.wait, 0110)" 42 "$(val "$R" tools)"
check "checkin through MCP" false "$(val "$R" checkin_error)"
check "the Room post through MCP" false "$(val "$R" post_error)"
check "room_read through MCP sees it" true "$(val "$R" read_has_it)"
check "the post is a real row, by Duet, to everyone" "agent|Duet|everyone|Hello from the MCP door." \
  "$(q -c "select author_kind||'|'||author_display||'|'||to_kind||'|'||body from agent_room_message where author_connection='$DUET'")"
check "the checkin was recorded against Duet" 1 "$(q -c "select count(*) from agent_checkin where connection_id='$DUET' and last_checkin_at is not null")"

echo "-- Dave's tiers hold through MCP"
as_user $A $AUTH "select agent_hub_set('$DUET','{\"every\":\"none\"}','UTC','{\"talk\":\"never\"}')" >/dev/null
check "talk set to Never refuses the post" POLICY_NEVER "$(val "$(drive never)" never_code)"
check "and no row lands" 1 "$(q -c "select count(*) from agent_room_message where author_connection='$DUET'")"

echo "-- a key that is not his"
check "answers 401, so the platform signs in again" 401 "$(val "$(drive bogus)" bogus_status)"

rm -f "$out"
[ $fail -eq 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
