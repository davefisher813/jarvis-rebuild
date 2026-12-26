#!/usr/bin/env bash
# Real-Postgres proof for migration 0079 (the key door, Dave's order of 20 December 2026). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./keydoor.sh
#
# The owner, signed in, keys one of his own assistants from its Hub page. Only the key's SHA-256 hash reaches the database.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=keydoor_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
jget() { python3 -c "import json,sys; d=json.load(sys.stdin); v=d.get(sys.argv[1]) if isinstance(d,dict) else None; print('' if v is None else v)" "$1"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

echo "-- forward: stub, chain to 0079, fixtures; rollback 0079; forward twice"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 008*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -f "$here/../rollback/0079_agent_key_door_down.sql" >/dev/null
check "rollback removes the door" 0 "$(q -c "select count(*) from pg_proc where proname='connection_key_set'")"
q -f "$here/../migrations/0079_agent_key_door.sql" >/dev/null
q -f "$here/../migrations/0079_agent_key_door.sql" >/dev/null
check "forward again is idempotent" 1 "$(q -c "select count(*) from pg_proc where proname='connection_key_set'")"

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
AUTH=authenticated
SVC=service_role
H1=$(printf %s "jarvis_agent_first-key-for-muse-000000000000000000000" | sha256sum | cut -c1-64)
H2=$(printf %s "jarvis_agent_second-key-for-muse-00000000000000000000" | sha256sum | cut -c1-64)
H3=$(printf %s "jarvis_agent_key-for-astra-00000000000000000000000000" | sha256sum | cut -c1-64)
MUSE=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Muse') returning id")
ASTRA=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Astra') returning id")
GONE=$(q -c "insert into agent_connection (owner_id, provider_key, display_name, status, revoked_at) values ('$A','manual','Old','revoked',now()) returning id")

echo "-- who may call it"
check "anon cannot" 42501 "$(as_user_state $A anon "select connection_key_set('$MUSE','$H1')")"
check "the server cannot: this is the person's door" 42501 "$(as_user_state $A $SVC "select connection_key_set('$MUSE','$H1')")"
check "another person cannot key his assistant" NOT_FOUND "$(as_user $B $AUTH "select connection_key_set('$MUSE','$H1')" | jget error)"
check "the browser still cannot read a credential" 42501 "$(as_user_state $A $AUTH "select token_hash from jarvis_private.agent_credential")"

echo "-- what it takes"
check "a key itself is refused: only a hash" INVALID_PAYLOAD "$(as_user $A $AUTH "select connection_key_set('$MUSE','jarvis_agent_plain-text-key')" | jget error)"
check "upper-case or short hex is refused" INVALID_PAYLOAD "$(as_user $A $AUTH "select connection_key_set('$MUSE','ABC')" | jget error)"
check "a revoked assistant cannot be keyed" CONNECTION_REVOKED "$(as_user $A $AUTH "select connection_key_set('$GONE','$H1')" | jget error)"

echo "-- keying"
check "his own assistant is connected" connected "$(as_user $A $AUTH "select connection_key_set('$MUSE','$H1')" | jget status)"
check "over https with the recommended two capabilities" "https|{read_context,propose}" "$(q -c "select transport||'|'||verified_capabilities::text from agent_connection where id='$MUSE'")"
check "the gateway now knows it by its hash, under its own name" Muse "$(as_user $A $SVC "select agent_resolve_token('$H1')" | jget display_name)"
check "the mode is untouched (still his to set)" read_only "$(q -c "select mode from agent_connection where id='$MUSE'")"
check "one receipt, in words, with no hash in them" "Connected Assistant · Muse" "$(q -c "select verb from action where kind='connection_key' and owner_id='$A' order by created_at desc limit 1")"
check "the receipt's words never carry the hash" 0 "$(q -c "select count(*) from action where verb like '%$H1%' or idempotency_key like '%$H1%'")"
check "a second assistant gets its own key" Astra "$( as_user $A $AUTH "select connection_key_set('$ASTRA','$H3')" >/dev/null; as_user $A $SVC "select agent_resolve_token('$H3')" | jget display_name)"
check "one hash cannot name two assistants" INVALID_PAYLOAD "$(as_user $A $AUTH "select connection_key_set('$MUSE','$H3')" | jget error)"

echo "-- rotation"
E1=$(q -c "select auth_epoch from agent_connection where id='$MUSE'")
check "keying again answers connected" connected "$(as_user $A $AUTH "select connection_key_set('$MUSE','$H2')" | jget status)"
check "the old key stops at once" "" "$(as_user $A $SVC "select agent_resolve_token('$H1')")"
check "the new key works" Muse "$(as_user $A $SVC "select agent_resolve_token('$H2')" | jget display_name)"
check "the epoch moves on a rotation" $((E1 + 1)) "$(q -c "select auth_epoch from agent_connection where id='$MUSE'")"

echo "-- revoke still wins"
as_user $A $AUTH "select connection_revoke('$MUSE')" >/dev/null
check "a revoked key no longer resolves (its credential is gone)" "" "$(as_user $A $SVC "select agent_resolve_token('$H2')")"
check "and cannot be keyed back" CONNECTION_REVOKED "$(as_user $A $AUTH "select connection_key_set('$MUSE','$H1')" | jget error)"

[ $fail -eq 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
