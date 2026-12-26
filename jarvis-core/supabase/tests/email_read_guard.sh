#!/usr/bin/env bash
# Real-Postgres proof for migration 0100 (one guarded door for everything a mailbox read writes).
#
# Usage: eval "$(./local_pg.sh start)"; ./email_read_guard.sh
#
# What it proves:
#   the version moves with everything a read depends on, and with nothing else (an error noted, a label changed, an ordinary upsert, a renewed access token)
#   a new grant from Google moves it even while the mailbox is connected, and forgets what was read
#   a write with an older version, on a paused or a disconnected mailbox, writes nothing at all, for every kind, a late error included
#   every accepted write moves the version, Load More and a search too: of two that began together only the first is kept
#   a part keeps its messages, its place and what was read past it together; "all" makes the mailbox current and forgets it
#   two real sessions at once: the second waits for the first, then finds the version moved
#   the browser cannot call it; forwards twice; rollback leaves 0065 as it was, and forward again
#   the app's own code, over these functions: api/email/sync.guard.test.ts with MAIL_PG
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=email_read_guard_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
svc() { q -c "set role service_role" -c "select set_config('request.jwt.claims', '{\"role\":\"service_role\"}', false)" -c "$1" | tail -1; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
M="$here/../migrations/0100_email_read_guard.sql"
check "forwards twice" ok "$(q -f "$M" >/dev/null && echo ok)"

A=00000000-0000-0000-0000-00000000000a
ACCT=60000000-0000-0000-0000-0000000000e1
q -c "insert into email_account (id, owner_id, provider_subject, address, cursor, sync_state, sync_epoch, verified_through_at, last_sync_at) values ('$ACCT','$A','g@x.test','g@x.test','4000','current',1,now(),now())" \
  -c "insert into google_tokens (user_id, email, token_enc) values ('$A','g@x.test','x')" >/dev/null
f() { q -c "select $1 from email_account where id='$ACCT'"; }
v() { f sync_version; }
moved() { local was; was=$(v); eval "$1" >/dev/null; echo $(( $(v) - was )); }
MSG='[{"provider_id":"m1","thread_id":"t1","labels":["INBOX"],"history_id":"4990"}]'
door() { svc "select email_sync_guarded('$A','$ACCT',$1,'$2','$MSG','{}',$3,$4,$5)"; }
err() { python3 -c "import json,sys; print(json.load(sys.stdin).get('error',''))"; }
row() { q -c "select count(*) from email_message where account_id='$ACCT' and provider_id='m1' and deleted_at is null"; }

echo "-- the version"
check "an ordinary upsert, a noted error and a label change move nothing" "0|0" "$(moved "svc \"select email_account_upsert('$A','g@x.test')\"")|$(moved "svc \"select email_sync_failed('$A','$ACCT','x',false)\"")"
check "a renewed access token is not a sign-in" 0 "$(moved "svc \"select google_refresh_record('$A','g@x.test','a',now(),null,null,null)\"")"
check "needing to sign in again, and signing in, each move it" "1|1" "$(moved "svc \"select email_account_state('$A','$ACCT','reauth')\"")|$(moved "svc \"select email_account_upsert('$A','g@x.test')\"")"
q -c "update email_account set sync_read = '{\"a\":\"5\"}' where id='$ACCT'" >/dev/null
check "a new grant while still connected moves it, keeps the state, and forgets what was read" "1|connected|t" "$(moved "svc \"select google_signin_keep('$A','g@x.test','r','a',now(),null,'s')\"")|$(f "state || '|' || (sync_read is null)::text" | sed 's/true/t/')"
check "a pause, a crawl, a cursor each move it" "1|1|1" "$(moved "q -c \"update email_account set sync_state='paused' where id='$ACCT'\"")|$(moved "q -c \"update email_account set sync_state='current' where id='$ACCT'\"")|$(moved "q -c \"update email_account set cursor='4001' where id='$ACCT'\"")"

echo "-- refused whole"
V=$(v); W=$(f "to_jsonb(email_account)")
for k in append begin page part all failed; do check "$k with an older version: MOVED" MOVED "$(door $((V-1)) $k "'9000'" "'{}'" "'{\"labels\":[\"INBOX\"],\"days\":90,\"epoch\":1,\"label\":\"INBOX\"}'" | err)"; done
check "nothing was written by any of them" "0|t" "$(row)|$(f "to_jsonb(email_account) = '$W'::jsonb")"
for s in "sync_state='paused'" "state='disconnected'"; do
  q -c "update email_account set state='connected', sync_state='current' where id='$ACCT'" -c "update email_account set $s where id='$ACCT'" >/dev/null
  check "$s with the right version: MOVED for every kind, no message" "MOVED MOVED MOVED MOVED MOVED MOVED |0" "$(for k in append begin page part all failed; do door "$(v)" $k "'9000'" "'{}'" "'{\"labels\":[\"INBOX\"],\"days\":90}'" | err | tr '\n' ' '; done)|$(row)"
done
q -c "update email_account set state='connected', sync_state='current', cursor='4000' where id='$ACCT'" >/dev/null

echo "-- two that began together, and a late error (Dot, 26 December 2026)"
V=$(v)
app() { svc "select email_sync_guarded('$A','$ACCT',$V,'append','[{\"provider_id\":\"two\",\"thread_id\":\"two\",\"labels\":$1,\"history_id\":\"$2\"}]')" | err; }
check "the newer one is kept, the older one after it is MOVED, and its labels never land" "|MOVED|{}|1" "$(app '[]' 102)|$(app '["INBOX","UNREAD"]' 101)|$(q -c "select provider_labels from email_message where account_id='$ACCT' and provider_id='two'")|$(( $(v) - V ))"
fails() { svc "select email_sync_guarded('$A','$ACCT',$1,'failed','[]','{}',null,'{}','{\"error\":\"no\",\"reauth\":true}')" | err; }
check "a late error changes nothing" "MOVED|connected|t" "$(fails $V)|$(f "state || '|' || (sync_error is null)::text" | sed 's/true/t/')"
check "an error from a read that is still the latest is noted, and moves the version" "|reauth|no" "$(fails "$(v)")|$(f "state || '|' || sync_error")"
q -c "update email_account set state='connected', sync_error=null where id='$ACCT'" -c "delete from email_message where account_id='$ACCT' and provider_id='two'" >/dev/null

echo "-- a part, then all of it"
LAST=$(f last_sync_at)
door "$(v)" part "'5000'" "'{\"m1\":\"5010\"}'" "'{}'" >/dev/null
check "a part: the message, the place and what was read are kept together; the freshness waits" "1|5000|catching_up|5010|t" "$(row)|$(f "cursor || '|' || sync_state || '|' || (sync_read->>'m1') || '|' || (last_sync_at = '$LAST')::text" | sed 's/true/t/')"
door "$(v)" all "'9000'" "'{}'" "'{}'" >/dev/null
check "all: current, the new cursor, fresh, nothing left to remember" "9000|current|t|t" "$(f "cursor || '|' || sync_state || '|' || (last_sync_at > '$LAST')::text || '|' || (sync_read is null)::text" | sed 's/true/t/g')"

echo "-- two sessions at once"
V=$(v)
( q -c "set role service_role" -c "select set_config('request.jwt.claims', '{\"role\":\"service_role\"}', false)" -c "begin" -c "select email_sync_guarded('$A','$ACCT',$V,'all','[]','{m1}','9100')" -c "select pg_sleep(1.5)" -c "commit" >/dev/null ) &
sleep 0.7
T0=$(date +%s%N); R=$(door "$V" all "'9050'" "'{}'" "'{}'" | err); T1=$(date +%s%N); wait
check "the older one waits, then writes nothing: the removed message stays removed" "MOVED|0|9100|waited" "$R|$(row)|$(f cursor)|$([ $(( (T1-T0)/1000000 )) -gt 400 ] && echo waited || echo "did not wait")"

echo "-- who may call it"
no() { q -c "set role authenticated" -c "select set_config('request.jwt.claims', '{\"sub\":\"$A\",\"role\":\"authenticated\"}', false)" -c "$1" 2>&1 | grep -c "permission denied" || true; }
check "the browser cannot" 1 "$(no "select email_sync_guarded('$A','$ACCT',1,'append')")"
check "another owner's account is not found" NOT_FOUND "$(svc "select email_sync_guarded('00000000-0000-0000-0000-00000000000b','$ACCT',1,'append')" | err)"

echo "-- the app's own code over these functions"
if [ -d "$here/../../../jarvis-app/node_modules" ]; then
  if out=$(cd "$here/../../../jarvis-app" && MAIL_PG=$DB npx vitest run api/email/sync.guard.test.ts 2>&1); then echo "ok   $(echo "$out" | grep -E "^ +Tests" | sed 's/^ *//')"; else echo "$out" | grep -E "×|Error|Tests" | head -40; echo "FAIL the app over the real functions"; fail=1; fi
else echo "FAIL jarvis-app has no node_modules: npm ci there first"; fail=1; fi

echo "-- rollback, then forward again"
q -f "$here/../rollback/0100_email_read_guard_down.sql" >/dev/null
check "rollback leaves no function, trigger or column, and 0065's answer" "0|0|0|f" "$(q -c "select count(*) from pg_proc where proname in ('email_sync_guarded','jarvis_email_account_version','jarvis_email_signin_version')")|$(q -c "select count(*) from pg_trigger where tgname in ('email_account_version','google_tokens_signin_version')")|$(q -c "select count(*) from information_schema.columns where table_name='email_account' and column_name in ('sync_version','sync_read')")|$(svc "select email_coverage_state('$A','$ACCT') ? 'sync_version'")"
q -f "$M" >/dev/null
check "forward again" t "$(svc "select email_coverage_state('$A','$ACCT') ? 'sync_version'")"
[ $fail = 0 ] && echo "ALL OK" || { echo "SOME FAILED"; exit 1; }
