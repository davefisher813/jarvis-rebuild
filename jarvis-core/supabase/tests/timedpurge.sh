#!/usr/bin/env bash
# Real-Postgres proof for 0115 (the timed purge, Dave's picks M5 and R2): a forget is marked in the statement that forgets, the mark is
# his alone and holds no word, his other phone can ask for it, Undo takes it off, the copies go at the purge mark and not before, a
# resolved receipt goes at 365 days and not before, an unresolved one never, every purge is a count and a time, who may call, and the
# way back. No clock is waited on: timed_purge is handed the moment it looks from, and every time is built from the database's own
# clock. No real project, and nothing in here is anybody's real record.
#
# Usage: eval "$(./local_pg.sh start)"; ./timedpurge.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=timedpurge_test
UP="$here/../migrations/0115_timed_purge.sql"; DOWN="$here/../rollback/0115_timed_purge_down.sql"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=error" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=error" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=error" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:400}]"; fail=$((fail+1)); fi; }

echo "-- the database: stub, every migration before the 01xx, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "running it twice is fine: one of each table and one trigger" "1|1|1|1" \
  "$(q -c "select (select count(*) from pg_class where relname='forgotten_item') || '|' || (select count(*) from pg_class where relname='purge_log') || '|' || (select count(*) from pg_class where relname='jarvis_purge_clock') || '|' || (select count(*) from pg_trigger where tgname='item_forget_mark')")"
check "no table of it can hold a word of his: the only text columns are two short codes" "forgotten_item.entity_type,purge_log.what" \
  "$(q -c "select string_agg(table_name || '.' || column_name, ',' order by table_name, column_name) from information_schema.columns where table_name in ('forgotten_item','purge_log','jarvis_purge_clock') and data_type in ('text','character varying','jsonb','json')")"
check "the numbers are his: copies inside 24 hours, receipts at 365 days, and the purge mark is under the 24" "24|365|t" \
  "$(q -c "select (jarvis_purge_limits()->>'forget_by_hours') || '|' || (jarvis_purge_limits()->>'receipt_days') || '|' || ((jarvis_purge_limits()->>'forget_hours')::int < (jarvis_purge_limits()->>'forget_by_hours')::int)" | sed 's/true/t/')"

# Signed in as him, through the doors the app uses: a row of `item`, written and deleted under his own role.
make() { as_user ${3:-$A} authenticated "insert into item (owner_id, entity_type, data) values ('${3:-$A}', '$1', '$2'::jsonb) returning id" | head -1; }
mk() { q -c "insert into item (owner_id, entity_type, data) values ('${3:-$A}', '$1', '$2'::jsonb) returning id"; }
forget() { as_user ${2:-$A} authenticated "delete from item where id = '$1'" >/dev/null; }
marks() { q -c "select count(*) from forgotten_item where owner_id='${1:-$A}'"; }
purge() { q -c "select timed_purge(now() + interval '$1')"; }
list() { as_user ${1:-$A} authenticated "select forgotten_list(${2:-})"; }

echo "-- M5: forgetting is marked in the statement that forgets"
S1=$(mk strand '{"text":"Likes the window seat","status":"active","source":"told"}')
M1=$(mk brain_memory '{"text":"Keeps the spare key in the blue jar"}')
R1=$(mk learned_rule '{"scope":"area","from":"errand","to":"home"}')
T1=$(mk task '{"text":"Water the plants"}')
q -c "update item set data = data || '{\"text\":\"Likes the aisle seat\"}' where id='$S1'" >/dev/null
check "while it is remembered its history holds its words" "t" "$(q -c "select bool_or(after::text like '%seat%') from item_change where item_id='$S1'" | sed 's/true/t/')"
forget "$S1"; forget "$M1"; forget "$R1"; forget "$T1"
check "each of the three kinds he can forget is marked; a task he deleted is not a forget" "3|brain_memory,learned_rule,strand" \
  "$(marks)|$(q -c "select string_agg(entity_type, ',' order by entity_type) from forgotten_item where owner_id='$A'")"
check "retrieval is blocked at once: the row is gone for him and for the server" "0|0" \
  "$(as_user $A authenticated "select count(*) from item where id in ('$S1','$M1','$R1')")|$(q -c "select count(*) from item where id in ('$S1','$M1','$R1')")"
check "and 0060 blanked every value of its history in the same statement" "0" \
  "$(q -c "select count(*) from item_change where item_id in ('$S1','$M1','$R1') and (before is not null or after is not null)")"
check "the mark is not yet purged" "3" "$(q -c "select count(*) from forgotten_item where owner_id='$A' and purged_at is null")"

echo "-- what his other phone asks"
L=$(list)
check "he is handed the ids he forgot, newest first, and how long the copies may stand" "true|3|24" "$(j ok "$L")|$(python3 -c "import json,sys;print(len(json.loads(sys.argv[1])['ids']))" "$L")|$(j by_hours "$L")"
check "every id of it is one he forgot" "t" "$(python3 -c "import json,sys;print('t' if sorted(json.loads(sys.argv[1])['ids'])==sorted(sys.argv[2:]) else 'f')" "$L" "$S1" "$M1" "$R1")"
check "asked since a moment from now, there is nothing new" "0" "$(python3 -c "import json,sys;print(len(json.loads(sys.argv[1])['ids']))" "$(list $A "now() + interval '1 second'")")"
check "somebody else is handed none of his" "0" "$(python3 -c "import json,sys;print(len(json.loads(sys.argv[1])['ids']))" "$(list $B)")"
check "nobody signed out is answered" "42501" "$(as_user_state $A anon "select forgotten_list()")"
check "his own role cannot read or write the marks, the log or the clock" "42501|42501|42501|42501" \
  "$(as_user_state $A authenticated "select * from forgotten_item")|$(as_user_state $A authenticated "delete from forgotten_item")|$(as_user_state $A authenticated "select * from purge_log")|$(as_user_state $A authenticated "update jarvis_purge_clock set ticks = 0")"
check "and cannot run the purge" "42501" "$(as_user_state $A authenticated "select timed_purge()")"

echo "-- a forget taken back is not forgotten"
as_user $A authenticated "insert into item (id, owner_id, entity_type, data) values ('$M1', '$A', 'brain_memory', '{\"text\":\"Keeps the spare key in the blue jar\"}'::jsonb)" >/dev/null
check "Undo writes it again under its own id, and the mark goes with it" "2|1" "$(marks)|$(q -c "select count(*) from item where id='$M1'")"

echo "-- the copies that outlive the row"
# The way back kept on a line of his conversation: the whole record, as text inside the line (chat/asks.ts keeps it as JSON text).
UNDO=$(python3 -c "import json,sys;print(json.dumps(json.dumps({'kind':'steps','steps':[{'act':'restore','of':'strand','id':sys.argv[1],'name':'Likes the aisle seat','data':{'text':'Likes the aisle seat'}}]})))" "$S1")
OTHER=$(python3 -c "import json;print(json.dumps(json.dumps({'kind':'steps','steps':[{'act':'drop','of':'task','id':'11111111-1111-4111-8111-111111111111','name':'Water the plants'}]})))")
C1=$(mk chat_message "{\"role\":\"jarvis\",\"text\":\"Forgotten\",\"ts\":\"$(q -c "select to_char(now() at time zone 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')")\",\"provenance\":{\"kind\":\"action\",\"ask\":{\"kind\":\"approval\",\"state\":\"done\",\"at\":1,\"title\":\"Forgotten\",\"back\":\"Undone\",\"undo\":$UNDO}}}")
C2=$(mk chat_message "{\"role\":\"jarvis\",\"text\":\"Added\",\"provenance\":{\"kind\":\"action\",\"ask\":{\"kind\":\"approval\",\"state\":\"done\",\"at\":1,\"title\":\"Added\",\"undo\":$OTHER}}}")
CB=$(mk chat_message "{\"role\":\"jarvis\",\"text\":\"Forgotten\",\"provenance\":{\"kind\":\"action\",\"ask\":{\"kind\":\"approval\",\"state\":\"done\",\"at\":1,\"title\":\"Forgotten\",\"undo\":$UNDO}}}" "$B")
# What was packed for an assistant, naming it.
q -c "insert into context_package (id, owner_id, job_id, agent_id, manifest, expires_at, auth_epoch, package_hash, record_count) values ('c0000000-0000-0000-0000-0000000000f1', '$A', 'a0000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-00000000000a', '[{\"resource_id\":\"$S1\",\"revision\":1,\"fields\":[\"text\"],\"redactions\":[],\"evidence_refs\":[]}]', now() + interval '2 days', 1, 'pkh-f1', 1)" >/dev/null
q -c "insert into jarvis_private.context_snapshot (package_id, owner_id, snapshot_enc, purge_after) values ('c0000000-0000-0000-0000-0000000000f1', '$A', 'enc', now() + interval '2 days')" >/dev/null
# A value put back into its history by a road 0060 did not see.
q -c "update item_change set after = '{\"text\":\"Likes the aisle seat\"}'::jsonb, erased_at = now() where id = (select id from item_change where item_id='$S1' and op='insert' limit 1)" >/dev/null

P=$(purge "11 hours")
check "before the purge mark nothing is purged" "0|0|0|0|2" "$(j forgotten "$P")|$(j history "$P")|$(j undo "$P")|$(j package "$P")|$(q -c "select count(*) from forgotten_item where owner_id='$A' and purged_at is null")"
check "and the way back still stands on the line" "t" "$(q -c "select data #>> '{provenance,ask,undo}' like '%$S1%' from item where id='$C1'" | sed 's/true/t/')"
P=$(purge "12 hours 1 minute")
check "at the purge mark both forgotten things are purged, inside his 24 hours" "2|1|1|1|0" "$(j forgotten "$P")|$(j history "$P")|$(j undo "$P")|$(j package "$P")|$(j failed "$P")"
check "its history holds no value, and the fact that it was deleted stays" "0|1" \
  "$(q -c "select count(*) from item_change where item_id='$S1' and (before is not null or after is not null)")|$(q -c "select count(*) from item_change where item_id='$S1' and op='delete'")"
check "the line of his conversation stays, with no way back on it and no copy of the record" "Forgotten|done|Undone|f|f" \
  "$(q -c "select (data->>'text') || '|' || (data #>> '{provenance,ask,state}') || '|' || (data #>> '{provenance,ask,back}') || '|' || (data #> '{provenance,ask}' ? 'undo') || '|' || (data::text like '%aisle%') from item where id='$C1'" | sed 's/true/t/g; s/false/f/g')"
check "a line about something else keeps its way back" "t" "$(q -c "select data #> '{provenance,ask}' ? 'undo' from item where id='$C2'" | sed 's/true/t/')"
check "somebody else's line that names the same id is not touched" "t" "$(q -c "select data #> '{provenance,ask}' ? 'undo' from item where id='$CB'" | sed 's/true/t/')"
check "what was packed for an assistant is revoked and its kept copy is gone; another package is as it was" "revoked|t|0|active|1" \
  "$(q -c "select status || '|' || (purged_at is not null) from context_package where id='c0000000-0000-0000-0000-0000000000f1'" | sed 's/true/t/')|$(q -c "select count(*) from jarvis_private.context_snapshot where package_id='c0000000-0000-0000-0000-0000000000f1'")|$(q -c "select status from context_package where id='c0000000-0000-0000-0000-00000000000a'")|$(q -c "select count(*) from jarvis_private.context_snapshot where package_id='c0000000-0000-0000-0000-00000000000a'")"
check "the marks say purged, and stay for his other phone" "2|0" "$(q -c "select count(*) from forgotten_item where owner_id='$A' and purged_at is not null")|$(q -c "select count(*) from forgotten_item where owner_id='$A' and purged_at is null")"
check "the purge is recorded as what, how many and when, for him alone" "history:1,package:1,undo:1" \
  "$(q -c "select string_agg(what || ':' || n, ',' order by what) from purge_log where owner_id='$A'")"
check "a second look purges nothing twice" "0|0|0|3" "$(P=$(purge "13 hours"); echo "$(j forgotten "$P")|$(j undo "$P")|$(j history "$P")")|$(q -c "select count(*) from purge_log")"
S=$(as_user $A authenticated "select purge_summary()")
check "he can read what was purged for him, as counts" "true|0|1|1|1" "$(j ok "$S")|$(j waiting "$S")|$(j purged.history "$S")|$(j purged.undo "$S")|$(j purged.package "$S")"
check "somebody else reads nothing of it" "{}" "$(j purged "$(as_user $B authenticated "select purge_summary()")")"

echo "-- a record put back by a road the trigger did not see is not purged"
S2=$(mk strand '{"text":"Takes the early train","status":"active","source":"told"}')
forget "$S2"
q -c "alter table item disable trigger item_forget_mark" >/dev/null
q -c "insert into item (id, owner_id, entity_type, data) values ('$S2', '$A', 'strand', '{\"text\":\"Takes the early train\"}'::jsonb)" >/dev/null
q -c "alter table item enable trigger item_forget_mark" >/dev/null
P=$(purge "13 hours")
check "it is back, so the mark goes and nothing of it is purged" "0|0|t" "$(j forgotten "$P")|$(q -c "select count(*) from forgotten_item where item_id='$S2'")|$(q -c "select bool_or(after is not null) from item_change where item_id='$S2'" | sed 's/true/t/')"

echo "-- a long-purged mark is let go, and a gone account leaves none"
check "a mark is kept for a year after its purge, then goes" "2|0" "$(purge "360 days" >/dev/null; marks)|$(purge "380 days" >/dev/null; marks)"
G=00000000-0000-0000-0000-0000000000f9
q -c "insert into forgotten_item (owner_id, item_id, entity_type) values ('$G', gen_random_uuid(), 'strand')" -c "insert into purge_log (owner_id, what, n) values ('$G', 'undo', 1)" >/dev/null
purge "1 minute" >/dev/null
check "marks and counts of an account that is not there are taken out" "0|0" "$(marks $G)|$(q -c "select count(*) from purge_log where owner_id='$G'")"

echo "-- R2: a resolved receipt, 365 days on"
ts() { q -c "select to_char((now() - interval '$1') at time zone 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"')"; }
BARE_OLD=$(mk chat_message "{\"role\":\"jarvis\",\"receipt\":true,\"text\":\"Task Added\",\"ts\":\"$(ts '366 days')\",\"provenance\":{\"kind\":\"action\",\"operation\":{\"id\":\"op-1\",\"tool\":\"own\",\"state\":\"saved\"}}}")
BARE_NEW=$(mk chat_message "{\"role\":\"jarvis\",\"receipt\":true,\"text\":\"Task Changed\",\"ts\":\"$(ts '364 days')\",\"provenance\":{\"kind\":\"action\",\"operation\":{\"id\":\"op-2\",\"tool\":\"own\",\"state\":\"saved\"}}}")
BARE_ODD=$(mk chat_message '{"role":"jarvis","receipt":true,"text":"Change Saved","ts":"not a time"}')
LINE_OLD=$(mk chat_message "{\"role\":\"jarvis\",\"text\":\"Added to your list\",\"ts\":\"$(ts '500 days')\",\"provenance\":{\"kind\":\"action\",\"operation\":{\"id\":\"op-3\",\"tool\":\"own\",\"state\":\"saved\"}}}")
BARE_B=$(mk chat_message "{\"role\":\"jarvis\",\"receipt\":true,\"text\":\"Task Added\",\"ts\":\"$(ts '400 days')\"}" "$B")
# The fixtures' two actions are confirmed. A's one receipt row is past the year, B's is ten days old; one more action of A's is not resolved.
q -c "alter table receipt_event disable trigger receipt_event_append_only" >/dev/null
q -c "delete from receipt_event" >/dev/null
q -c "insert into receipt_event (owner_id, action_id, sequence, state, exact_verb, actor_kind, initiated_by_user_id, assurance, occurred_at) values ('$A', 'e0000000-0000-0000-0000-00000000000a', 1, 'confirmed', 'Added a thing', 'user', '$A', 'verified_jarvis', now() - interval '366 days'), ('$B', 'e0000000-0000-0000-0000-00000000000b', 1, 'confirmed', 'Added a thing', 'user', '$B', 'verified_jarvis', now() - interval '10 days')" >/dev/null
q -c "insert into action (id, owner_id, kind, actor_kind, initiated_by_user_id, verb, surface, state, payload_hash, idempotency_key) values ('e0000000-0000-0000-0000-0000000000f2', '$A', 'capture_task', 'user', '$A', 'Added a thing', 'email', 'outcome_unknown', 'ph-f2', 'idem-f2')" >/dev/null
q -c "insert into receipt_event (owner_id, action_id, sequence, state, exact_verb, actor_kind, initiated_by_user_id, assurance, occurred_at) values ('$A', 'e0000000-0000-0000-0000-0000000000f2', 1, 'outcome_unknown', 'Added a thing', 'user', '$A', 'verified_jarvis', now() - interval '400 days')" >/dev/null
q -c "alter table receipt_event enable trigger receipt_event_append_only" >/dev/null
q -c "delete from purge_log" >/dev/null
P=$(purge "0 seconds")
check "a bare receipt past its 365 days is deleted; one at 364 days, and one whose time cannot be read, stay" "2|1|0|1|1" \
  "$(j bare_receipt "$P")|$(j action_receipt "$P")|$(q -c "select count(*) from item where id in ('$BARE_OLD','$BARE_B')")|$(q -c "select count(*) from item where id='$BARE_NEW'")|$(q -c "select count(*) from item where id='$BARE_ODD'")"
check "a line still standing in his conversation is not a bare receipt, however old" "1" "$(q -c "select count(*) from item where id='$LINE_OLD'")"
check "the receipt rows of an action that ended are gone; the action stays; an action with no known outcome keeps its rows; another account's newer rows stay" "0|1|1|1" \
  "$(q -c "select count(*) from receipt_event where action_id='e0000000-0000-0000-0000-00000000000a'")|$(q -c "select count(*) from action where id='e0000000-0000-0000-0000-00000000000a'")|$(q -c "select count(*) from receipt_event where action_id='e0000000-0000-0000-0000-0000000000f2'")|$(q -c "select count(*) from receipt_event where owner_id='$B'")"
check "each is recorded as a count, per account" "$A:action_receipt:1,$A:bare_receipt:1,$B:bare_receipt:1" \
  "$(q -c "select string_agg(owner_id || ':' || what || ':' || n, ',' order by owner_id, what) from purge_log")"
check "two days on, the one at 364 days has gone too; the unreadable one goes by the row's own age, a year from now" "1|0|1|0" \
  "$(j bare_receipt "$(purge "2 days")")|$(q -c "select count(*) from item where id='$BARE_NEW'")|$(q -c "select count(*) from item where id='$BARE_ODD'")|$(purge "366 days" >/dev/null; q -c "select count(*) from item where id='$BARE_ODD'")"
check "the Trash is not this clock's: a copy kept there is as it was" "1" \
  "$(q -c "insert into scalar_setting (owner_id, key, value) values ('$A', 'trash.11111111-1111-4111-8111-111111111111', '{\"id\":\"11111111-1111-4111-8111-111111111111\"}'::jsonb)" >/dev/null; purge "400 days" >/dev/null; q -c "select count(*) from scalar_setting where owner_id='$A' and key like 'trash.%'")"

echo "-- the clock, and 0116's store when it is here"
check "the clock says when it last looked, and his read says it is running" "t|true" \
  "$(q -c "select last_tick_at > now() - interval '1 minute' and ticks > 5 from jarvis_purge_clock" | sed 's/true/t/')|$(j live "$(list)")"
q -c "update jarvis_purge_clock set last_tick_at = now() - interval '2 hours'" >/dev/null
check "a clock that stopped is said as not running" "false" "$(j live "$(list)")"
q -c "create function jarvis_receipts_expire(p_now timestamptz) returns jsonb language sql as \$\$ select jsonb_build_object('reviewed_mark', 4, 'mail_receipt', 3) \$\$" >/dev/null
check "a store with its own expiry is asked, and its counts come back" "7" "$(j store "$(purge "0 seconds")")"
q -c "drop function jarvis_receipts_expire(timestamptz)" >/dev/null
check "and with none here the purge runs the same" "true|0" "$(P=$(purge "0 seconds"); echo "$(j ok "$P")|$(j store "$P")")"

echo "-- the way back, and forward again"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "rolled back twice: no table, no trigger, no function of it" "0|0|0" \
  "$(q -c "select (select count(*) from pg_class where relname in ('forgotten_item','purge_log','jarvis_purge_clock')) || '|' || (select count(*) from pg_trigger where tgname='item_forget_mark') || '|' || (select count(*) from pg_proc where proname in ('timed_purge','forgotten_list','purge_summary','jarvis_forget_mark','jarvis_purge_limits','jarvis_forget_kinds','jarvis_purge_when','jarvis_purge_note'))")"
S3=$(mk strand '{"text":"Reads before bed","status":"active","source":"told"}')
check "forgetting works as before 0115: the row goes and its history is blanked" "ok|0|0" \
  "$(as_user_state $A authenticated "delete from item where id = '$S3'")|$(q -c "select count(*) from item where id='$S3'")|$(q -c "select count(*) from item_change where item_id='$S3' and (before is not null or after is not null)")"
q -f "$UP" >/dev/null
S4=$(mk strand '{"text":"Walks on Sundays","status":"active","source":"told"}'); forget "$S4"
check "applied again it marks the next forget" "1" "$(marks)"

echo
if [ "$fail" -eq 0 ]; then echo "ALL OK ($count checks)"; else echo "$fail FAILED of $count"; exit 1; fi
