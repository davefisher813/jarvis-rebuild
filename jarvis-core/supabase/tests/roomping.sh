#!/usr/bin/env bash
# Real-Postgres proof for the Room pings (Dave's order through Alfred, 20 December 2026: "Can you make it so agents receive messages
# immediately. Like it pings them. So they look."). Nothing here touches a real project. The REAL gateway and MCP door run against a
# local database with two TEST keys (Duet and Dot), set by their hashes as the key door does.
#
# Usage: eval "$(./local_pg.sh start)"; ./roomping.sh
#
# Proves, with measured times: a held room.wait answers the moment Dave posts and the moment another assistant posts, and never on its
# own post; an assistant holding nothing hears the Room first on its very next touch, once; the MCP events stream delivers the message
# as a notification the moment it lands, and events/poll reads from a cursor; Dave's Never on talk ends a wait and silences the wake.
# A separate named-door check runs the knock worker and the receiving gateway with a simulated provider and a scripted receiver.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$here/../../../jarvis-app"
DB=roomping_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
jget() { python3 -c "import json,sys; d=json.load(sys.stdin); v=d.get(sys.argv[1]) if isinstance(d,dict) else None; print('' if v is None else v)" "$1"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
under() { if [ -n "$3" ] && [ "$3" -le "$2" ]; then echo "ok   $1 ($3 ms)"; else echo "FAIL $1: expected at most $2 ms, got [$3]"; fail=1; fi; }
val() { echo "$1" | sed -n "s/^$2=//p" | head -1; }

echo "-- the database: stub, every migration through 0080, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0081*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null

A=00000000-0000-0000-0000-00000000000a
AUTH=authenticated
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
DUET=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Duet') returning id")
DOT=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Dot') returning id")
key() { echo "jarvis_agent_test-$(head -c 24 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=')"; }
KDUET=$(key); KDOT=$(key)
check "Dave keys Duet" connected "$(as_user $A $AUTH "select connection_key_set('$DUET','$(printf %s "$KDUET" | sha256sum | cut -c1-64)')" | jget status)"
check "Dave keys Dot" connected "$(as_user $A $AUTH "select connection_key_set('$DOT','$(printf %s "$KDOT" | sha256sum | cut -c1-64)')" | jget status)"
check "the server cannot call the held wait as Dave's browser" 42501 "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v VERBOSITY=sqlstate -c "set role authenticated" -c "select continuity_room_await('$A','$DUET',null,10)" 2>&1 | tail -1 | grep -o '42501' || true)"

echo "-- the gateway, bundled from the app's source"
out="$(mktemp -d)/roomping.mjs"
(cd "$app" && node node_modules/rolldown/bin/cli.mjs "$here/roomping.drive.ts" --platform node --format esm --file "$out" >/dev/null 2>&1)
drive() { ROOMPING_DB=$DB ROOMPING_DUET_KEY=$KDUET ROOMPING_DOT_KEY=$KDOT ROOMPING_DAVE=$A node "$out" "$1"; }

echo "-- one: a held wait answers the moment a message lands"
R=$(drive held); echo "$R" | sed 's/^/     /'
check "Dave's post rings Duet's held wait, every time, with his words" true "$(val "$R" dave_rang)"
under "from Dave's post landing to Duet's answer, median of five" 1300 "$(val "$R" dave_median_ms)"
under "and the slowest of the five" 2000 "$(val "$R" dave_max_ms)"
check "Dot's post rings Duet's held wait, every time" true "$(val "$R" agent_rang)"
under "from Dot's post landing to Duet's answer, median of five" 1300 "$(val "$R" agent_median_ms)"
check "Duet's own post never rings Duet" false "$(val "$R" own_rang)"

echo "-- two: an assistant holding nothing hears the Room first on its next touch"
R=$(drive wake)
check "the answer to an unrelated call leads with the Room" room "$(val "$R" wake_first_key)"
check "with Dave's message in it" true "$(val "$R" wake_has_it)"
check "and the call's own answer is still there" true "$(val "$R" wake_board_still_there)"
check "once: the next touch does not repeat it" false "$(val "$R" wake_second_room)"
check "through MCP it is the first thing the assistant reads" true "$(val "$R" mcp_lead_has_it)"

echo "-- three: the platform's own notification (MCP events)"
R=$(drive stream); echo "$R" | grep stream_ms | sed 's/^/     /'
check "events/stream answers as a stream" text/event-stream "$(val "$R" stream_type)"
check "it opens with notifications/events/active" notifications/events/active "$(val "$R" stream_first)"
check "a post arrives as notifications/events/event" notifications/events/event "$(val "$R" stream_event)"
check "with the message" "Through the stream." "$(val "$R" stream_body)"
check "naming its subscription" 7 "$(val "$R" stream_sub_id)"
under "from the post landing to the notification" 1500 "$(val "$R" stream_ms)"
check "events/poll from now delivers nothing old" 0 "$(val "$R" poll_start_events)"
check "and then what came after" "Polled." "$(val "$R" poll_next)"

echo "-- four: a named wake from his question through the worker, the receiving gateway and the proof"
for f in "$here"/../migrations/{0090,0092,0097,0101,0103,0104,0107}_*.sql; do q -f "$f" >/dev/null; done
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name)
  values ('$DUET','$A','claude_task','trig_one','P1 on call','P1','claude')" >/dev/null
msg=$(as_user "$A" "$AUTH" "select room_say('P1, are you there?', '$DUET', 'named-test', 'P1', 'question')" | jget id)
R=$(ROOMPING_MESSAGE="$msg" ROOMPING_PROOF="$here/../ops/wake_proof.sql" drive named)
check "the worker names the right seat and provider acceptance alone proves no arrival" true "$(val "$R" named_knock)"
check "the receiver acknowledges that question and a check-in alone proves no answer" true "$(val "$R" named_arrival)"
check "the linked reply from that seat completes all four times in the local proof" true "$(val "$R" named_reply)"

echo "-- Dave's tiers hold"
as_user $A $AUTH "select agent_hub_set('$DUET','{\"every\":\"none\"}','UTC','{\"talk\":\"never\"}')" >/dev/null
R=$(drive never)
check "Never on talk refuses the held wait" POLICY_NEVER "$(val "$R" never_wait)"
check "and the wake never hands the Room over" false "$(val "$R" never_wake_room)"

rm -f "$out"
[ $fail -eq 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
