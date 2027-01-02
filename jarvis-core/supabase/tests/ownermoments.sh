#!/usr/bin/env bash
# Real-Postgres proof for migration 0112 (the interrupt ping with the app shut): his phone leaves ids, times and a kind; the clock owes
# ONE ping at the moment through the ledger every ping uses; a moment taken off the list is never sent; the alert says the kind only.
#
# Usage: eval "$(./local_pg.sh start)"; ./ownermoments.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_ownermoments_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null 2>&1
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
qerr() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@" 2>&1 | sed -n 's/.*ERROR:  //p' | head -1; }
code() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" "$@" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=$((fail+1)); fi; }

M="$here/../migrations/0112_owner_moments.sql"; DOWN="$here/../rollback/0112_owner_moments_down.sql"
q -f "$here/stub_supabase.sql" >/dev/null 2>&1
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
Q1=11111111-2222-4333-8444-555555555555
# a moment n minutes ahead whose thing is m minutes ahead
mo() { echo "{\"kind\":\"$1\",\"ref\":\"$2\",\"at\":\"$(q -c "select to_char(now() + interval '$3 minutes', 'YYYY-MM-DD\"T\"HH24:MI:SSOF')")\",\"due\":\"$(q -c "select to_char(date_trunc('second', now()) + interval '$4 minutes', 'YYYY-MM-DD\"T\"HH24:MI:SSOF')")\"}"; }
setm() { as_user ${2:-$A} authenticated "select owner_moments_set('$1'::jsonb)"; }
come() { q -c "update owner_moment set at = now() - interval '1 second' where ref = '$1'" >/dev/null; }
n() { q -c "select count(*) from owner_moment ${1:+where $1}"; }
pings() { q -c "select count(*) from owner_ping ${1:+where $1}"; }
take() { q -c "select owner_ping_take()"; }
as_user $A authenticated "select push_device_set('https://push.example/abc', 'p256-key', 'auth-key')" >/dev/null

echo "-- it runs on 0092 alone, with or without 0101, and twice"
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "one table, and 'moment' is a kind of ping beside the five there were" "1|t" "$(q -c "select (select count(*) from pg_class where relname='owner_moment')||'|'||(pg_get_constraintdef(oid) like '%moment%' and pg_get_constraintdef(oid) like '%test%' and pg_get_constraintdef(oid) like '%message%') from pg_constraint where conname='owner_ping_kind_check'" | sed 's/true/t/')"
check "the table holds ids, times and a kind, and nowhere to put a word" "id:uuid,owner_id:uuid,kind:text,ref:text,due_at:timestamp with time zone,at:timestamp with time zone,created_at:timestamp with time zone,pinged_at:timestamp with time zone,owed:boolean" "$(q -c "select string_agg(column_name || ':' || data_type, ',' order by ordinal_position) from information_schema.columns where table_name='owner_moment'")"
check "a ref that is a sentence is refused by the table itself" "23514" "$(code -c "insert into owner_moment (owner_id, kind, ref, due_at, at) values ('$A','clash','Dinner with somebody at seven', now() + interval '1 hour', now())")"

echo "-- his phone's list"
M1=$(mo question $Q1 30 90); M2=$(mo clash clash:e1+e2 10 40)
check "his phone leaves two moments" "true|2" "$(j ok "$(setm "[$M1,$M2]")")|$(n)"
check "the same list again is the same two rows" "2|2" "$(j waiting "$(setm "[$M1,$M2]")")|$(n)"
check "signed out, it is refused" "42501" "$(code -c "set role anon" -c "select owner_moments_set('[]'::jsonb)")"
check "another account's list does not touch his" "1|2" "$(j waiting "$(setm "[$(mo clash clash:x+y 5 20)]" $B)")|$(n "owner_id='$A'")"
check "a kind that is not one, a ref with a space, a time past two days, and a time after the thing itself: each refused, nothing changed" "INVALID_INPUT|INVALID_INPUT|INVALID_INPUT|INVALID_INPUT|INVALID_INPUT|2" \
  "$(j error "$(setm "[$(mo task t1 5 20)]")")|$(j error "$(setm "[$(mo clash 'a b' 5 20)]")")|$(j error "$(setm "[$(mo clash c 3000 3100)]")")|$(j error "$(setm "[$(mo clash c 30 20)]")")|$(j error "$(setm '[{"kind":"clash","ref":"c","at":"soon","due":"later"}]')")|$(n "owner_id='$A'")"
check "more than fifty is refused" "INVALID_INPUT" "$(j error "$(setm "[$(for i in $(seq 1 51); do printf '%s,' "$(mo clash c$i 5 20)"; done | sed 's/,$//')]")")"
check "he cannot read or write the table himself, or run the clock" "42501|42501" "$(code -c "set role authenticated" -c "select * from owner_moment")|$(code -c "set role authenticated" -c "select owner_moment_sweep()")"

echo "-- the clock"
check "before its time nothing is owed" "0|0" "$(q -c "select owner_moment_sweep()")|$(pings)"
come clash:e1+e2
check "at its time the clash owes ONE ping, of the kind moment" "1|1|1" "$(q -c "select owner_moment_sweep()")|$(pings "kind='moment' and state='due' and owner_id='$A'")|$(pings)"
check "the clock again owes nothing more" "0|1" "$(q -c "select owner_moment_sweep()")|$(pings)"
T=$(take)
check "the alert says the kind and nothing of his, and opens Needs You" "Two Events Overlap Soon|Open HAiGEN to See It|/?open=needs|moment" "$(j 0.title "$T")|$(j 0.body "$T")|$(j 0.url "$T")|$(j 0.kind "$T")"
check "its tag says it is a moment, which is what a locked screen reads" "moment:$(q -c "select id from owner_moment where ref='clash:e1+e2'")" "$(j 0.tag "$T")"
check "his phone's next list still names it: it is kept as sent and never sent twice" "1|1" "$(j waiting "$(setm "[$M1,$M2]")")|$(q -c "select owner_moment_sweep()" >/dev/null; pings)"

echo "-- taken off the list, it is never sent"
check "the question was answered: his phone's next list leaves it out and it is gone" "0|0" "$(j waiting "$(setm "[]")")|$(n "ref='$Q1'")"
q -c "select owner_moment_sweep()" >/dev/null
check "and no ping was ever owed for it" "1" "$(pings)"
setm "[$M1]" >/dev/null; come $Q1
q -c "select owner_moment_sweep()" >/dev/null
T=$(take)
check "a question's alert opens that question's own sheet" "A Question Is Due Soon|/?open=hub&what=question&id=$Q1" "$(j 0.title "$T")|$(j 0.url "$T")"

echo "-- never late, and never through quiet or the rate"
setm "[$(mo clash clash:late 1 2)]" >/dev/null
q -c "update owner_moment set at = now() - interval '10 minutes', due_at = now() - interval '5 minutes' where ref='clash:late'" >/dev/null
check "a moment whose thing has already happened is written off, not sent late" "0|f" "$(q -c "select owner_moment_sweep()")|$(q -c "select owed from owner_moment where ref='clash:late'")"
setm "[$(mo clash clash:gone 1 30)]" >/dev/null; come clash:gone
q -c "select owner_moment_sweep()" >/dev/null
q -c "set session_replication_role = replica; delete from owner_moment where ref='clash:gone'" >/dev/null
take >/dev/null
check "a ping whose moment is gone by the time it is sent is skipped with a code, and says nothing" "skipped|GONE" "$(q -c "select state||'|'||code from owner_ping where kind='moment' order by created_at desc limit 1")"
check "every other ping's words are as they were" "GONE" "$(q -c "select owner_ping_words('$A','question',gen_random_uuid())->>'code'")"
q -c "insert into owner_ping_rule (owner_id, quiet_from, quiet_to, tz) values ('$A', '00:00', '23:59:59', 'UTC') on conflict (owner_id) do update set quiet_from = '00:00', quiet_to = '23:59:59'" >/dev/null
setm "[$(mo clash clash:quiet 1 30)]" >/dev/null; come clash:quiet
q -c "select owner_moment_sweep()" >/dev/null; take >/dev/null
check "inside his quiet hours a moment's ping is held like any other, and is not sent later" "skipped|QUIET" "$(q -c "select state||'|'||code from owner_ping where kind='moment' order by created_at desc limit 1")"
q -c "delete from owner_ping_rule" >/dev/null

echo "-- with 0101 on top, and the undo"
for m in 0101_wake_held_back; do q -f "$here/../migrations/$m.sql" >/dev/null; done
check "0101 run after it wraps it: a moment still reads its own words" "GONE|GONE" "$(q -c "select owner_ping_words('$A','moment',gen_random_uuid())->>'code'")|$(q -c "select owner_ping_words('$A','trouble',gen_random_uuid())->>'code'")"
q -f "$M" >/dev/null
check "and run again over 0101 it still does" "GONE" "$(q -c "select owner_ping_words('$A','moment',gen_random_uuid())->>'code'")"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "undone twice: the moments and their functions gone, nothing left due" "0|0|0" "$(q -c "select (select count(*) from pg_class where relname='owner_moment')||'|'||(select count(*) from pg_proc where proname like 'owner_moment%')||'|'||(select count(*) from owner_ping where kind='moment' and state='due')")"
q -f "$M" >/dev/null
check "and it applies again after its undo" "1" "$(q -c "select count(*) from pg_class where relname='owner_moment'")"

echo
if [ "$fail" = 0 ]; then echo "ALL OK ($count of $count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
