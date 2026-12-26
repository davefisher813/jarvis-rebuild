#!/usr/bin/env bash
# P1's own checks for PR 221 (0097 and ops/knock_kick.sql), 26 December 2026, updated for the amended head dee7a6ab. Not part of CI.
# The first lines are doors.sh's own harness. Usage: eval "$(<tests>/local_pg.sh start)"; ./p1_checks.sh <tests>
# Real-Postgres proof for 0089 (a seat is a name you can call, its own door, and the one-use wake email). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./doors.sh
set -euo pipefail
here="${1:?give the path of jarvis-core/supabase/tests in a tree that holds 0097 and ops/knock_kick.sql}"
DB=p1_probe_test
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

q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0089*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id='$A'" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
CL=$(add Duet); DOT=$(add Dot)
for c in $CL $DOT; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
q -f "$here/../migrations/0089_second_doors.sql" >/dev/null; q -f "$here/../migrations/0089_second_doors.sql" >/dev/null
check "running it twice is fine" "1" "$(q -c "select count(*) from pg_proc where proname='continuity_wake_open'")"

dave() { j id "$(as_user $A authenticated "select room_post('$1', ${2:-null})")"; }
post() { j id "$(q -c "select continuity_room_post_seat('$A','$1','$2','$3',${4:-null},null,'${5:-information}',null,${6:-null})")"; }
# time passes: everything in the Room and on the knocks gets older by n seconds (the append-only guard is a test's to lift, not a caller's)
pass() { q -c "set session_replication_role = replica; update agent_room_message set created_at = created_at - interval '$1 seconds';
  update agent_knock set asked_at = asked_at - interval '$1 seconds', message_at = message_at - interval '$1 seconds', accepted_at = accepted_at - interval '$1 seconds',
    arrived_at = arrived_at - interval '$1 seconds', settled_at = settled_at - interval '$1 seconds'; update agent_knock_door set created_at = created_at - interval '$1 seconds'" >/dev/null; }
take() { q -c "select room_knock_take()"; }
n() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1])))" "$1"; }
settle() { q -c "select room_knock_settle('$1','$2','$3','session_x')" >/dev/null; }
wake() { q -c "select continuity_room_deliver('$A','$CL','Duet on call',0,null,true)" >/dev/null; }
kstate() { q -c "select state from agent_knock where id='$1'"; }
flagged() { q -c "select count(*) from agent_flag where kind='knock_no_answer' and resolved_at is null"; }
clean() { q -c "set session_replication_role = replica; delete from agent_knock; delete from agent_flag; delete from agent_room_delivery; delete from agent_room_message; delete from agent_seat s where seat <> '' and not exists (select 1 from agent_knock_door d where d.connection_id = s.connection_id and d.seat = s.seat)" >/dev/null; }

# as the gateway does it: a seat, a purpose, a name
say() { q -c "select continuity_room_post_seat('$A','$1','$2','$3',${4:-null},null,'${5:-question}',null,${6:-null})"; }
hear() { q -c "select continuity_room_deliver('$A','$1','$2',0,null,false)"; }
ackall() { q -c "select continuity_room_ack('$A','$1','$2',(select array_agg(id) from agent_room_message))" >/dev/null; }
open_() { q -c "select continuity_wake_open('$A','$1','$2')"; }
one() { python3 -c "import json,sys;print(json.dumps((json.loads(sys.argv[1]) or [{}])[0]))" "$1"; }

tmp=$(mktemp -d)
echo "-- P1's own checks on 0097 and ops/knock_kick.sql (real Postgres, stubbed vault and pg_net)"
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_duet','Duet on call','Duet','duet')" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, key_name) values ('$DOT','$A','wake_email','dot','Dot on call','dot')" >/dev/null
hear $CL Duet >/dev/null; hear $CL P1 >/dev/null; hear $DOT "" >/dev/null
q -f "$here/../migrations/0097_owner_room_wake.sql" >/dev/null
q -c "update agent_seat set holding_until=null" >/dev/null

# 1. two workers at the very same moment (the new kick and the 5 second clock)
dave "Everyone, one" >/dev/null
( q -c "select room_knock_take()" > "$tmp/a" ) & ( q -c "select room_knock_take()" > "$tmp/b" ) & wait
check "two takes at once: each door is knocked once in all" "2|2" "$(( $(n "$(cat "$tmp/a")") + $(n "$(cat "$tmp/b")") ))|$(q -c "select count(*) from agent_knock")"
# 2. three posts in a row while the knocks are still out: nothing more is sent
dave "Everyone, two" >/dev/null; dave "Everyone, three" >/dev/null
check "three posts in a row send no more while a knock is out" "0|2" "$(n "$(take)")|$(q -c "select count(*) from agent_knock")"
clean
# 3. awake and working, not on a held wait: is that cold?
q -c "update agent_seat set holding_until=clock_timestamp()-interval '1 second', last_wait_at=clock_timestamp()-interval '26 seconds'" >/dev/null
dave "Everyone, while they work" >/dev/null
check "a seat whose hold lapsed one second ago is knocked at once (it gets no 20 seconds to confirm)" "2" "$(n "$(take)")"
clean
# 4. his message to one seat; another seat of that connection is on a held wait
q -c "update agent_seat set holding_until=null" >/dev/null
hear $CL P1 >/dev/null
q -c "update agent_seat set holding_until=clock_timestamp()+interval '25 seconds' where connection_id='$CL' and seat='P1'" >/dev/null
check "(P1 is on a held wait)" "1" "$(q -c "select count(*) from agent_seat where connection_id='$CL' and seat='P1' and holding_until > now()")"
dave "Duet, yours" "'$CL'" >/dev/null
K=$(take); check "a message to the connection while P1 holds: the connection is not cold, grace applies" "0" "$(n "$K")"
clean
# 5. the day's ceiling with both doors cold
q -c "update agent_seat set holding_until=null" >/dev/null
sent=0; for i in $(seq 1 16); do dave "Everyone $i" >/dev/null; K=$(take); sent=$((sent + $(n "$K")));
  q -c "set session_replication_role = replica; update agent_knock set state='arrived', arrived_at=clock_timestamp()-interval '10 minutes', accepted_at=clock_timestamp()-interval '10 minutes' where state='asked'" >/dev/null; done
check "sixteen cold broadcasts in a day with two doors: the ceiling of 24 stops the rest" "24" "$sent"
dave "Everyone, after the ceiling" >/dev/null
check "after the ceiling nothing is sent" "0" "$(n "$(take)")"
check "and with 0097 alone nothing tells him a wake was held back (0101 adds the flag: tests/wakeheld.sh)" "0" "$(q -c "select count(*) from agent_flag where resolved_at is null")"
clean

echo "-- ops/knock_kick.sql"
q -c "create schema if not exists vault; create table if not exists vault.secrets_stub (name text, decrypted_secret text);
  create or replace view vault.decrypted_secrets as select name, decrypted_secret from vault.secrets_stub;
  insert into vault.secrets_stub values ('knock_cron_secret','stub-secret-not-real');
  create schema if not exists net; create table if not exists net.sent (at timestamptz default clock_timestamp(), url text, headers jsonb, body jsonb);
  create or replace function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as \$f\$ insert into net.sent (url, headers, body) values (url, headers, body) returning 1::bigint \$f\$;
  create or replace function public.knock_cron_ok(p_token text) returns boolean language sql as \$f\$ select true \$f\$;" >/dev/null
q -f "$here/../ops/knock_kick.sql" >/dev/null; q -f "$here/../ops/knock_kick.sql" >/dev/null
check "running it twice leaves one trigger" "1" "$(q -c "select count(*) from pg_trigger where tgname='room_knock_kick'")"
q -c "update agent_seat set holding_until=null" >/dev/null
dave "Everyone, kick" >/dev/null
check "his post to cold doors queues one call, to the worker, with an empty body" "1|https://jarvis-rebuild.vercel.app/api/agent|knock|{}" "$(q -c "select count(*)||'|'||min(url)||'|'||min(headers->>'x-jarvis-worker')||'|'||min(body::text) from net.sent")"
check "the call carries no words of his" "0" "$(q -c "select count(*) from net.sent where headers::text ilike '%kick%' or body::text ilike '%kick%'")"
q -c "truncate net.sent" >/dev/null
say $CL P1 "General chatter" null information >/dev/null
check "an assistant's talk to everyone queues no call" "0" "$(q -c "select count(*) from net.sent")"
take >/dev/null
dave "Everyone, while a knock is out" >/dev/null
check "a post while a knock is already out queues no call" "0" "$(q -c "select count(*) from net.sent")"
clean; q -c "truncate net.sent" >/dev/null
q -c "update agent_seat set holding_until=clock_timestamp()+interval '25 seconds'" >/dev/null
dave "Everyone, all holding" >/dev/null
check "a post while everyone holds queues no call" "0" "$(q -c "select count(*) from net.sent")"
clean; q -c "update agent_seat set holding_until=null" >/dev/null
# an older message still owed: is the new one's kick skipped?
q -c "alter table agent_room_message disable trigger room_knock_kick" >/dev/null; dave "Older, owed" >/dev/null
q -c "alter table agent_room_message enable trigger room_knock_kick; truncate net.sent" >/dev/null
dave "Newer" >/dev/null
check "with an older message still owed, the newer post queues the call all the same (finding 2, fixed at dee7a6ab; it was 0 at 5587f7c0)" "1" "$(q -c "select count(*) from net.sent")"
clean; q -c "truncate net.sent" >/dev/null
# the sender breaks: his post must still land
q -c "create or replace function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language plpgsql as \$f\$ begin raise exception 'net down'; end \$f\$" >/dev/null
M=$(dave "Everyone, net is down")
check "the sender failing never stops his message" "1" "$(q -c "select count(*) from agent_room_message where id='$M'")"
check "and the 5 second clock still finds it" "2" "$(n "$(take)")"
check "nobody but the owner of the function can run the kick" "false|false|false" "$(q -c "select has_function_privilege('anon','public.room_knock_kick()','execute')||'|'||has_function_privilege('authenticated','public.room_knock_kick()','execute')||'|'||has_function_privilege('service_role','public.room_knock_kick()','execute')")"
# how long his post takes with and without the kick
q -c "create or replace function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as \$f\$ insert into net.sent (url, headers, body) values (url, headers, body) returning 1::bigint \$f\$" >/dev/null
clean
q -c "set session_replication_role = replica; insert into agent_room_message (owner_id, author_kind, to_kind, body, created_at) select '$A','user','everyone','old '||g, now() - interval '20 minutes' from generate_series(1,300) g" >/dev/null 2>&1 || echo "(could not seed 300 older messages)"
t() { python3 - "$@" <<'PY'
import subprocess,sys,time,statistics
db,a=sys.argv[1],sys.argv[2]; xs=[]
for i in range(15):
    t0=time.time()
    subprocess.run(["psql","-qAt","-d",db,"-c","set role authenticated","-c","select set_config('request.jwt.claims', '{\"sub\":\"%s\",\"role\":\"authenticated\"}', false)"%a,"-c","select room_post('timing %d', null)"%i],capture_output=True)
    xs.append((time.time()-t0)*1000)
print("%d ms median, %d ms worst of %d" % (statistics.median(xs), max(xs), len(xs)))
PY
}
echo "his post with the kick on: $(t $DB $A)"
q -c "alter table agent_room_message disable trigger room_knock_kick" >/dev/null
echo "his post with the kick off: $(t $DB $A)"
[ $fail = 0 ] && echo "ALL OK" || echo "SOME FAILED"
