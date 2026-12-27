#!/usr/bin/env bash
# Real-Postgres proof for 0089 (a seat is a name you can call, its own door, and the one-use wake email). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./doors.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=doors_test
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

echo "-- a seat is a name you can call"
hear $CL Duet >/dev/null; hear $CL P1 >/dev/null; hear $DOT "" >/dev/null
check "a name nobody uses is refused, never sent to everyone" "NOT_FOUND" "$(j error "$(say $CL P1 "Hello?" "'Nobody'")")"
R=$(say $CL P1 "Duet, which wording?" "'duet'")
check "P1 can address Duet on its own connection" "agent|Duet|P1" "$(j to "$R")|$(j to_name "$R")|$(j author_seat "$R")"
check "Duet hears it" "Duet, which wording?" "$(j messages.0.body "$(hear $CL Duet)")"
check "P1 does not hear itself, nor does Dot hear it" "|" "$(j messages.0.body "$(hear $CL P1)")|$(j messages.0.body "$(hear $DOT "")")"
check "Dot can address Duet by name (the connection is called something else)" "agent" "$(q -c "update agent_connection set display_name='Claude' where id='$CL'" ; j to "$(say $DOT "" "Duet?" "'Duet'")")"
q -c "insert into agent_seat (connection_id, owner_id, seat) values ('$CL','$A','Dot')" >/dev/null
check "a seat called Dot never takes Dot's messages" "$DOT" "$(j to_connection "$(say $CL P1 "Dot?" "'Dot'")")"
q -c "insert into agent_seat (connection_id, owner_id, seat) values ('$DOT','$A','Duet')" >/dev/null
check "one name on two connections is refused" "NOT_FOUND" "$(j error "$(say $CL P1 "Duet?" "'Duet'")")"
clean

echo "-- the seat's own door"
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_duet','Duet on call','Duet','duet')" >/dev/null
hear $CL Duet >/dev/null; hear $CL P1 >/dev/null
M=$(j id "$(say $CL P1 "Duet, are you there?" "'Duet'")"); ackall $CL P1; pass 25; K=$(one "$(take)")
check "a question from another seat of the same connection knocks, with its own key" "trig_duet|duet|" "$(j address "$K")|$(j key "$K")|$(j wake "$K")"
KID=$(j id "$K"); settle $KID accepted 200
check "the woken session is handed the question" "Duet, are you there?" "$(j messages.0.body "$(hear $CL "Duet on call")")"
ackall $CL "Duet on call"
check "and that is its arrival" "arrived" "$(kstate $KID)"
say $CL "Duet on call" "Here" null information "'$M'" >/dev/null
check "and its reply is the answer" "answered" "$(kstate $KID)"
clean; hear $CL Duet >/dev/null; hear $CL P1 >/dev/null
say $CL P1 "Duet?" "'Duet'" >/dev/null; ackall $CL Duet; pass 25
check "Duet itself has it: no knock" "0" "$(n "$(take)")"
clean; hear $CL Duet >/dev/null; hear $CL P1 >/dev/null
say $CL Duet "P1, status?" "'P1'" >/dev/null; pass 400
check "a question to P1 does not wake Duet" "0" "$(n "$(take)")"
say $CL P1 "FYI Duet" "'Duet'" information >/dev/null; pass 400
check "information never knocks" "0" "$(n "$(take)")"
clean

echo "-- the wake email"
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, key_name) values ('$DOT','$A','wake_email','dot','Dot on call','dot')" >/dev/null
q -c "update agent_knock_door set enabled = false where connection_id='$CL'" >/dev/null
dave "Morning everyone" >/dev/null; pass 60
check "a message to everyone sends no email" "0" "$(n "$(take)")"
M=$(dave "Dot, one question" "'$DOT'"); pass 25; K=$(one "$(take)"); W=$(j wake "$K"); KID=$(j id "$K")
check "a message to Dot with nobody home does, with a 32 character ID" "wake_email|dot|32" "$(j kind "$K")|$(j key "$K")|$(printf %s "$W" | grep -xE '[0-9a-f]{32}' | awk '{print length}')"
check "the ID is stored nowhere" "0" "$(q -c "select count(*) from agent_knock where to_jsonb(agent_knock)::text like '%$W%'")"
settle $KID accepted 200
check "another assistant cannot open it" "false" "$(j opened "$(open_ $CL "$W")")"
check "nor a wrong ID" "false" "$(j opened "$(open_ $DOT "$(echo "$W" | tr '0-9a-f' '1-9a-f0')")")"
O=$(open_ $DOT "$W")
check "Dot opens it once and learns which message" "true|$M|arrived" "$(j opened "$O")|$(j message_id "$O")|$(kstate $KID)"
check "a second time is refused" "false" "$(j opened "$(open_ $DOT "$W")")"
say $DOT "" "Here is the answer" null information "'$M'" >/dev/null
check "answered" "answered" "$(kstate $KID)"
clean
dave "Dot?" "'$DOT'" >/dev/null; pass 25; K=$(one "$(take)"); W=$(j wake "$K"); settle "$(j id "$K")" accepted 200; pass 400; q -c "select room_knock_sweep()" >/dev/null
check "five minutes and nobody: Dave is told" "no_answer|1" "$(kstate "$(j id "$K")")|$(flagged)"
check "a slow mail inside ten minutes still opens, and clears it" "true|0" "$(j opened "$(open_ $DOT "$W")")|$(flagged)"
clean
dave "Dot?" "'$DOT'" >/dev/null; pass 25; K=$(one "$(take)"); W=$(j wake "$K"); pass 700
check "after ten minutes the ID is dead" "false" "$(j opened "$(open_ $DOT "$W")")"
clean
M=$(dave "Dot?" "'$DOT'"); pass 25; K=$(one "$(take)"); W=$(j wake "$K"); say $DOT "" "On my own schedule" null information "'$M'" >/dev/null
check "Dot answered first: the wake is overtaken and the ID dead" "overtaken|false|0" "$(kstate "$(j id "$K")")|$(j opened "$(open_ $DOT "$W")")|$(flagged)"
clean
dave "Dot?" "'$DOT'" >/dev/null; pass 25; W=$(j wake "$(one "$(take)")")
for i in 1 2 3 4 5 6; do open_ $DOT "$W" & done > /tmp/opens_$$; wait
check "six opens at once, one wins" "1" "$(grep -c true /tmp/opens_$$)"; rm -f /tmp/opens_$$
clean
dave "Dot?" "'$DOT'" >/dev/null; pass 25; KID=$(j id "$(one "$(take)")"); settle $KID unclear NO_ANSWER; pass 200
check "an unclear send is never sent again" "0" "$(n "$(take)")"
clean
q -c "update agent_knock_door set enabled = true, answers_for = 'Duet' where connection_id='$CL'" >/dev/null; hear $CL Duet >/dev/null; hear $CL P1 >/dev/null
say $CL P1 "Dot, one?" "'Dot'" >/dev/null; pass 25; W=$(j wake "$(one "$(take)")"); open_ $DOT "$W" >/dev/null
say $DOT "" "Duet, and you?" "'Duet'" >/dev/null; pass 60
check "what a woken Dot asks is charged to its wake: no chain" "0" "$(n "$(take)")"
check "signed in cannot open a wake" "42501" "$(as_user_state $A authenticated "select continuity_wake_open('$A','$DOT','x')")"
clean
echo "-- 0097 owner broadcast and immediate cold knock"
q -c "update agent_seat set holding_until=null" >/dev/null
q -f "$here/../migrations/0097_owner_room_wake.sql" >/dev/null
q -f "$here/../migrations/0097_owner_room_wake.sql" >/dev/null
M=$(dave "Owner broadcast"); K=$(take)
check "cold owner broadcast produces both doors immediately" "2" "$(n "$K")"
W=$(python3 -c 'import json,sys;print(next(x["wake"] for x in json.loads(sys.argv[1]) if x["kind"]=="wake_email"))' "$K")
check "broadcast email opens only for Dot and names that message" "false|true|$M" "$(j opened "$(open_ $CL "$W")")|$(open_ $DOT "$W" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(str(d["opened"]).lower()+"|"+d["message_id"])')"
check "one take per target" "0" "$(n "$(take)")"
clean
q -c "update agent_seat set holding_until=clock_timestamp()+interval '25 seconds' where connection_id='$DOT'" >/dev/null
M=$(dave "Owner broadcast while Dot holds")
K=$(take)
check "holding Dot gets grace; only cold Claude knocks" "1|claude_task" "$(n "$K")|$(j kind "$(one "$K")")"
ackall $DOT ""
pass 25
check "acknowledged broadcast does not knock Dot after grace" "0" "$(n "$(take)")"
clean
q -c "update agent_seat set holding_until=null" >/dev/null
say $CL P1 "General chatter" null information >/dev/null
check "agent broadcast information cannot wake anyone" "0" "$(n "$(take)")"
say $CL P1 "Dot, one?" "'Dot'" question >/dev/null
check "directed agent question wakes cold Dot immediately" "1" "$(n "$(take)")"
clean
echo "-- optional after-commit kick (stubbed vault and HTTP; never calls a real worker)"
q -c "create schema if not exists vault; create table vault.secrets_stub (name text, decrypted_secret text);
  create view vault.decrypted_secrets as select name, decrypted_secret from vault.secrets_stub;
  insert into vault.secrets_stub values ('knock_cron_secret','stub-secret-not-real');
  create schema if not exists net; create table net.sent (url text, headers jsonb, body jsonb);
  create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as \$f\$ insert into net.sent values (url,headers,body) returning 1::bigint \$f\$;
  create function public.knock_cron_ok(p_token text) returns boolean language sql as \$f\$ select true \$f\$;" >/dev/null
q -f "$here/../ops/knock_kick.sql" >/dev/null; q -f "$here/../ops/knock_kick.sql" >/dev/null
check "install twice leaves one trigger" "1" "$(q -c "select count(*) from pg_trigger where tgname='room_knock_kick'")"
q -c "update agent_seat set holding_until=null" >/dev/null
dave "cold owner post" >/dev/null
check "one empty worker call to the exact endpoint" "1|https://jarvis-rebuild.vercel.app/api/agent|knock|{}" "$(q -c "select count(*)||'|'||min(url)||'|'||min(headers->>'x-jarvis-worker')||'|'||min(body::text) from net.sent")"
q -c "truncate net.sent" >/dev/null
say $CL P1 "General chatter" null information >/dev/null
check "agent chatter does not kick" "0" "$(q -c "select count(*) from net.sent")"
take >/dev/null
dave "while knock open" >/dev/null
check "already open knocks do not kick" "0" "$(q -c "select count(*) from net.sent")"
clean; q -c "truncate net.sent; update agent_seat set holding_until=clock_timestamp()+interval '25 seconds'" >/dev/null
dave "all holding" >/dev/null
check "all holding gets grace, no kick" "0" "$(q -c "select count(*) from net.sent")"
clean; q -c "truncate net.sent; update agent_seat set holding_until=null; alter table agent_room_message disable trigger room_knock_kick" >/dev/null
M=$(dave "older still owed")
q -c "alter table agent_room_message enable trigger room_knock_kick" >/dev/null
dave "newer owner post" >/dev/null
check "new post kicks for the older still-owed message" "1" "$(q -c "select count(*) from net.sent")"
check "the older message remains the due one" "2" "$(q -c "select count(*) from jarvis_knock_due() where message_id='$M'")"
check "kick trigger function not callable by API roles" "false|false|false" "$(q -c "select has_function_privilege('anon','public.room_knock_kick()','execute')||'|'||has_function_privilege('authenticated','public.room_knock_kick()','execute')||'|'||has_function_privilege('service_role','public.room_knock_kick()','execute')")"
clean; q -c "truncate net.sent; create or replace function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language plpgsql as \$f\$ begin raise exception 'stub net down'; end \$f\$" >/dev/null
M=$(dave "sender down")
check "sender failure does not roll back a post" "1" "$(q -c "select count(*) from agent_room_message where id='$M'")"
check "periodic recovery still sees both doors" "2" "$(n "$(take)")"
clean
q -f "$here/../ops/knock_kick_down.sql" >/dev/null; q -f "$here/../ops/knock_kick_down.sql" >/dev/null
check "undo twice removes only optional trigger and function" "0|true" "$(q -c "select count(*)||'|'||(to_regprocedure('public.room_knock_kick()') is null) from pg_trigger where tgname='room_knock_kick'")"
dave "after kick undo" >/dev/null
check "0097 cold eligibility and fallback survive kick undo" "2" "$(n "$(take)")"
clean
q -f "$here/../rollback/0097_owner_room_wake_down.sql" >/dev/null
dave "Owner broadcast after rollback" >/dev/null; pass 25
K=$(take)
check "0097 rollback restores 0089 broadcast behavior" "1|claude_task" "$(n "$K")|$(j kind "$(one "$K")")"
clean
q -f "$here/../rollback/0089_second_doors_down.sql" >/dev/null
check "the rollback leaves 0087 as it was" "0" "$(q -c "select count(*) from pg_proc where proname='continuity_wake_open'")"
check "and the first door still knocks" "1" "$(q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat) values ('$CL','$A','claude_task','trig_x','Duet on call')" >/dev/null; dave "Claude?" "'$CL'" >/dev/null; pass 25; n "$(take)")"
[ $fail = 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
