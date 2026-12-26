#!/usr/bin/env bash
# Real-Postgres proof for 0090 (a Room message goes whole, and once). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./longroom.sh
#
# Delivery is not 0090's: the checks here hold continuity_room_deliver to the text it had. 0089 and its rollback paste the assistants'
# post back at 4000, so both are laid on top and 0090 is run again. The verify query is read out of the record, as Alfred will paste it.
# Ends by running hub.sh, roomdelivery.sh and onestate.sh with every later migration through 0090 laid over what each one built.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=longroom_test
UP="$here/../migrations/0090_room_long_messages.sql"; DOWN="$here/../rollback/0090_room_long_messages_down.sql"
UP89="$here/../migrations/0089_second_doors.sql"; DOWN89="$here/../rollback/0089_second_doors_down.sql"
DOC="$here/../../../docs/catalog/AGENT-ROOM-LONG.md"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
j() { python3 -c "import json,sys
v=json.load(sys.stdin)
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else v))" "$1"; }
count() { python3 -c "import json,sys; print(len(json.load(sys.stdin)['messages']))"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:300}]"; fail=1; fi; }
stops() { q -f "$UP" 2>&1 | grep -o '0090 stopped, nothing changed' | head -1 || true; }

echo "-- the database: stub, every migration through 0089, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0085*|0086*|0087*|0088*|0089*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
check "without 0085 it stops" "0090 stopped, nothing changed" "$(stops)"
check "and leaves no column behind" 0 "$(q -c "select count(*) from information_schema.columns where table_name='agent_room_message' and column_name='client_key'")"
for f in 0085 0086 0087 0088 0089; do q -f "$(ls "$here"/../migrations/$f*.sql)" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$1','manual','$2') returning id"; }
CL=$(add $A Claude); DOT=$(add $A Dot); BOT=$(add $B Bot)
key() { as_user $1 authenticated "select connection_key_set('$2', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; }
key $A $CL; key $A $DOT; key $B $BOT
ALL=$(q -c "select count(*) from agent_connection where owner_id='$A' and status='connected'") # the fixtures bring one of their own
dave() { as_user $A authenticated "select room_post($1, ${2:-null})"; }
once() { as_user "$1" authenticated "select room_post_once($2, ${4:-null}, '$3')"; }
seat() { q -c "select continuity_room_post_seat('$A','$CL','',$1,${2:-null})"; }
plain() { q -c "select continuity_room_post('$A','$CL',$1)"; }
deliver() { q -c "select continuity_room_deliver('$A','$1','',0,${2:-null},false)"; }
msgs() { q -c "select count(*) from agent_room_message where owner_id='${1:-$A}'"; }
owed() { q -c "select count(*) from agent_room_delivery where message_id='$1'"; }
faces() { q -c "select p.oid::regprocedure||'|'||p.proowner::regrole||'|'||p.prosecdef||'|'||coalesce(p.proconfig::text,'')||'|'||coalesce(p.proacl::text,'')||'|'||p.provolatile::text
  from pg_proc p where p.proname in ('room_post','continuity_room_post','continuity_room_post_seat','jarvis_room_post_0083','continuity_room_deliver') order by 1"; }
bodies() { q -c "select p.oid::regprocedure||md5(regexp_replace(p.prosrc,'\s+',' ','g')) from pg_proc p where p.proname in ('room_post','continuity_room_post','continuity_room_post_seat','jarvis_room_post_0083','continuity_room_deliver') order by 1"; }
check "before it, 4001 is refused for him" INVALID_PAYLOAD "$(dave "repeat('x',4001)" | j error)"
check "and for an assistant" INVALID_PAYLOAD "$(seat "repeat('x',4001)" | j error)"
dave "'An old message'" >/dev/null
F0="$(faces)"; B0="$(bodies)"; N0=$(msgs)
handover() { q -c "select md5(pg_get_functiondef('continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)'::regprocedure))||'|'||(select count(*) from pg_proc where proname in ('jarvis_room_fit','jarvis_room_more'))"; }
H0="$(handover)"
# Alfred's verify query, word for word as the record prints it.
verify() { q -c "$(awk '/^\*\*2\. Verify/{v=1} v&&/^```sql/{p=1;next} p&&/^```/{exit} p' "$DOC")"; }
check "the record holds the verify query" "select" "$(awk '/^\*\*2\. Verify/{v=1} v&&/^```sql/{p=1;next} p&&/^```/{exit} p' "$DOC" | head -1)"

echo "-- a check that is not the one it knows stops it whole"
q -c "do \$x\$ begin execute replace(pg_get_functiondef('room_post(text,uuid,uuid)'::regprocedure), '4000', '4096'); end \$x\$" >/dev/null
check "a different length check in room_post stops it" "0090 stopped, nothing changed" "$(stops)"
check "the table's check did not move" 1 "$(q -c "select count(*) from pg_constraint where conrelid='agent_room_message'::regclass and pg_get_constraintdef(oid) ~ '4000'")"
q -c "do \$x\$ begin execute replace(pg_get_functiondef('room_post(text,uuid,uuid)'::regprocedure), '4096', '4000'); end \$x\$" >/dev/null

echo "-- 0090, twice"
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "owner, grants, security definer and search path are as they were" "$F0" "$(faces)"
check "room_post has no overload" 1 "$(q -c "select count(*) from pg_proc where proname='room_post'")"
check "no message moved, and an old one has no key" "$N0|0" "$(msgs)|$(q -c "select count(client_key) from agent_room_message")"

echo "-- 50000 goes whole, 50001 is refused"
M=$(dave "repeat('x',50000)" | j id)
check "his 50000 is saved whole" 50000 "$(q -c "select length(body) from agent_room_message where id='$M'")"
check "one delivery record per assistant" "$ALL|$ALL" "$(owed $M)|$(q -c "select count(distinct connection_id) from agent_room_delivery where message_id='$M'")"
check "his 50001 is refused" INVALID_PAYLOAD "$(dave "repeat('x',50001)" | j error)"
check "blank is still refused" INVALID_PAYLOAD "$(dave "'   '" | j error)"
M=$(seat "repeat('y',50000)" "'Dot'" | j id)
check "an assistant's 50000 is saved whole, and owed once, to Dot" "50000|1" "$(q -c "select length(body) from agent_room_message where id='$M'")|$(owed $M)"
check "an assistant's 50001 is refused" INVALID_PAYLOAD "$(seat "repeat('y',50001)" | j error)"
check "the older post holds the same" "50000|INVALID_PAYLOAD" "$(q -c "select length(continuity_room_post('$A','$CL',repeat('z',50000))->>'body')")|$(plain "repeat('z',50001)" | j error)"
check "the table refuses 50001 by itself" 23514 "$(q -v VERBOSITY=verbose -c "insert into agent_room_message (owner_id, author_kind, author_display, to_kind, body) values ('$A','user','Dave','everyone',repeat('x',50001))" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p')"
check "characters are counted, not bytes" 50000 "$(dave "repeat('é',50000)" >/dev/null; q -c "select length(body) from agent_room_message where body like 'é%'")"

echo "-- delivery is as it was before 0090"
check "continuity_room_deliver is word for word what it was, and no batch helper exists" "$H0" "$(handover)"
OWED=$(q -c "select count(*) from agent_room_delivery where connection_id='$DOT' and acked_at is null")
D=$(deliver $DOT)
check "everything owed to Dot comes in one hand-over, long or not, and nothing is counted as waiting" "5|5|" "$OWED|$(echo "$D" | count)|$(echo "$D" | j more)"
check "the long ones arrive whole" "$(q -c "select sum(length(m.body)) from agent_room_delivery d join agent_room_message m on m.id = d.message_id where d.connection_id='$DOT'")" \
  "$(echo "$D" | python3 -c "import json,sys; print(sum(len(m['body']) for m in json.load(sys.stdin)['messages']))")"
check "each is recorded as delivered, once" "0|1" "$(q -c "select count(*) from agent_room_delivery where connection_id='$DOT' and delivered_at is null")|$(q -c "select max(deliveries) from agent_room_delivery where connection_id='$DOT'")"
check "and not handed over again before its 30 seconds" 0 "$(deliver $DOT | count)"
q -c "select continuity_room_ack('$A','$DOT','',(select array_agg(id) from agent_room_message))" >/dev/null
for i in 1 2 3 4 5; do dave "'short $i'" >/dev/null; done
D=$(deliver $DOT); check "short messages come together, in order" "5|short 1" "$(echo "$D" | count)|$(echo "$D" | j messages.0.body)"

echo "-- the same key twice is one message"
N=$(msgs); R1=$(once $A "'Once'" k1); R2=$(once $A "'Once'" k1)
check "the repeat answers with the first message, word for word" "$R1" "$R2"
check "the answer is room_post's own shape" "$(dave "'Shape'" | python3 -c 'import json,sys; print(sorted(json.load(sys.stdin)))')" "$(echo "$R1" | python3 -c 'import json,sys; print(sorted(json.load(sys.stdin)))')"
check "one row, one record per assistant" "$((N+2))|$ALL" "$(msgs)|$(owed "$(echo "$R1" | j id)")"
deliver $DOT "array['$(echo "$R1" | j id)']::uuid[]" >/dev/null; once $A "'Once'" k1 >/dev/null
check "a repeat after it was acknowledged rings nobody" "0" "$(deliver $DOT | count)"
check "another key is another message" "$((N+3))" "$(once $A "'Once'" k2 >/dev/null; msgs)"
check "a plain post after it carries no key" "" "$(q -c "select client_key from agent_room_message where id='$(dave "'Plain'" | j id)'")"
check "in one transaction too, the key does not leak to the next post" "" "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d $DB <<SQL | tail -1
begin; set local role authenticated; set local request.jwt.claims = '{"sub":"$A","role":"authenticated"}';
select room_post_once('a', null, 'leak1'); select client_key from agent_room_message where id = (room_post('b')->>'id')::uuid; commit;
select client_key from agent_room_message where body = 'b';
SQL
)"
R=$(once $A "'To Dot'" k3 "'$DOT'"); check "it goes to the one it names, and only there" "agent|$DOT|1" "$(echo "$R" | j to)|$(echo "$R" | j to_connection)|$(owed "$(echo "$R" | j id)")"
check "50000 goes under a key and 50001 does not" "50000|INVALID_PAYLOAD" "$(q -c "select length(body) from agent_room_message where id='$(once $A "repeat('k',50000)" k4 | j id)'")|$(once $A "repeat('k',50001)" k5 | j error)"
check "a refused key is free to use again" "Shorter" "$(once $A "'Shorter'" k5 | j body)"
check "someone else's assistant is not found" NOT_FOUND "$(once $A "'x'" k6 "'$BOT'" | j error)"
check "a key is 1 to 80 long" "INVALID_PAYLOAD|INVALID_PAYLOAD|ok" "$(once $A "'x'" "" | j error)|$(once $A "'x'" "$(printf 'k%.0s' $(seq 81))" | j error)|$(once $A "'ok'" "$(printf 'k%.0s' $(seq 80))" | j body)"
RB=$(once $B "'Mine'" k1)
check "another owner's same key is his own message" "Mine|1|2" "$(echo "$RB" | j body)|$(msgs $B)|$(q -c "select count(*) from agent_room_message where client_key='k1'")"

echo "-- two calls at once are one message"
( PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" >"$tmp/first" <<SQL
begin; set local role authenticated; set local request.jwt.claims = '{"sub":"$A","role":"authenticated"}';
select room_post_once('Race', null, 'race'); select pg_sleep(1.5); commit;
SQL
) & sleep 0.5
S=$(date +%s%N); R2=$(once $A "'Race'" race); MS=$(( ($(date +%s%N)-S)/1000000 )); wait
check "the second waited for the first, and answers with its message" "yes|$(head -1 "$tmp/first" | j id)" "$([ $MS -gt 500 ] && echo yes || echo "no, $MS ms")|$(echo "$R2" | j id)"
for i in 1 2 3 4 5 6 7 8; do once $A "'Crowd'" crowd >"$tmp/c$i" & done; wait
check "eight at once: one row, one id, one record per assistant" "1|1|$ALL" "$(q -c "select count(*) from agent_room_message where client_key='crowd'")|$(for i in 1 2 3 4 5 6 7 8; do j id <"$tmp/c$i"; done | sort -u | wc -l)|$(owed "$(j id <"$tmp/c1")")"

echo "-- doors"
check "anon is refused" 42501 "$(as_user_state $A anon "select room_post_once('x',null,'d1')")"
check "the server is refused" 42501 "$(as_user_state $A service_role "select room_post_once('x',null,'d1')")"
check "nobody signed in is told so" AUTH_REQUIRED "$(as_user '' authenticated "select room_post_once('x',null,'d1')" | j error)"
check "the browser still cannot write the table" 42501 "$(as_user_state $A authenticated "insert into agent_room_message (owner_id, author_kind, author_display, to_kind, body, client_key) values ('$A','user','Dave','everyone','x','d2')")"

echo "-- 0089 or its rollback after it pastes the assistants' post back at 4000; 0090 again mends it"
ALLTRUE="t|t|t|t|t"
long() { echo "$(q -c "select length(body) from agent_room_message where id='$(dave "repeat('x',50000)" | j id)'")|$(q -c "select length(body) from agent_room_message where id='$(seat "repeat('y',50000)" | j id)'")|$(dave "repeat('x',50001)" | j error)|$(seat "repeat('y',50001)" | j error)"; }
WHOLE="50000|50000|INVALID_PAYLOAD|INVALID_PAYLOAD"
q -c "select continuity_room_ack('$A','$DOT','',(select array_agg(id) from agent_room_message))" >/dev/null
check "as applied, the verify query is all true" "$ALLTRUE" "$(verify)"
q -f "$UP89" >/dev/null
check "0089 on top: an assistant is held to 4000 again, he is not, and the verify query says so" "INVALID_PAYLOAD|50000|t|f|t|t|t" \
  "$(seat "repeat('y',4001)" | j error)|$(q -c "select length(body) from agent_room_message where id='$(dave "repeat('x',50000)" | j id)'")|$(verify)"
q -f "$UP" >/dev/null
check "0090 again: 50000 for both, and the verify query is all true" "$WHOLE|$ALLTRUE" "$(long)|$(verify)"
check "with every function's owner, grants and settings as they were" "$F0" "$(faces)"
q -f "$DOWN89" >/dev/null
check "0089's rollback on top: an assistant is held to 4000 again" "INVALID_PAYLOAD|t|f|t|t|t" "$(seat "repeat('y',4001)" | j error)|$(verify)"
q -f "$UP" >/dev/null
check "0090 again, on a database without 0089: 50000 for both" "$WHOLE|$ALLTRUE" "$(long)|$(verify)"
check "a key still makes one message there" "1" "$(once $A "'No 0089'" n89 >/dev/null; once $A "'No 0089'" n89 >/dev/null; q -c "select count(*) from agent_room_message where client_key='n89'")"
q -f "$UP89" >/dev/null; q -f "$UP" >/dev/null
check "0089 back, 0090 after it: 50000 for both, all true, delivery untouched throughout" "$WHOLE|$ALLTRUE|$H0" "$(long)|$(verify)|$(handover)"
D=$(deliver $DOT); check "and the long ones just posted reach Dot in one hand-over" "$(q -c "select count(*) from agent_room_delivery where connection_id='$DOT' and acked_at is null")|" "$(echo "$D" | count)|$(echo "$D" | j more)"

echo "-- the rollback"
N=$(msgs); L=$(q -c "select sum(length(body)) from agent_room_message")
q -f "$DOWN" >/dev/null
check "every word stays" "$N|$L" "$(msgs)|$(q -c "select sum(length(body)) from agent_room_message")"
check "every function is as it was, word for word" "$B0" "$(bodies)"
check "with the same faces" "$F0" "$(faces)"
check "4001 is refused again, 4000 is not" "INVALID_PAYLOAD|4000|INVALID_PAYLOAD" "$(dave "repeat('x',4001)" | j error)|$(q -c "select length(body) from agent_room_message where id='$(dave "repeat('x',4000)" | j id)'")|$(seat "repeat('x',4001)" | j error)"
check "the key and its door are gone, and delivery was never touched" "0|0|$H0" "$(q -c "select count(*) from pg_proc where proname='room_post_once'")|$(q -c "select count(*) from information_schema.columns where table_name='agent_room_message' and column_name='client_key'")|$(handover)"
q -f "$DOWN" >/dev/null
check "running the rollback twice is fine" "$B0" "$(bodies)"
q -f "$UP" >/dev/null
check "and 0090 applies again cleanly" 50000 "$(q -c "select length(body) from agent_room_message where id='$(once $A "repeat('a',50000)" again | j id)'")"
q -c "set session_replication_role = replica; delete from agent_room_message where length(body) > 4000" >/dev/null
q -f "$DOWN" >/dev/null
check "with no long message left, the table's check goes back to 4000 too" 1 "$(q -c "select count(*) from pg_constraint where conrelid='agent_room_message'::regclass and pg_get_constraintdef(oid) ~ '\m4000\M'")"

echo "-- the neighbours, as they are and with 0090 on top"
# Each neighbour builds the Room at its own age. After its setup the copy lays every later migration over it, 0090 last, and runs the same checks.
over() { python3 - "$here/$1" "$tmp/$1" "$2" "$3" <<'PY'
import sys
src, out, mark, first = sys.argv[1:]
s = open(src).read()
assert s.count(mark) == 1, mark
lay = f'for f in $(ls "$here"/../migrations/*.sql | sort); do [ "$(basename "$f" | cut -c1-4)" -ge {first} ] 2>/dev/null && q -f "$f" >/dev/null || true; done\ncheck "0090 is on" 1 "$(q -c "select count(*) from pg_proc where proname=\'room_post_once\'")"\n'
s = s.replace('here="$(cd "$(dirname "$0")" && pwd)"', 'here="$LONGROOM_HERE"')
open(out, 'w').write(s.replace(mark, lay + mark))
PY
}
over hub.sh 'echo "-- the tiers"' 0079
over roomdelivery.sh 'echo "-- seats: two runtimes' 0084
over onestate.sh 'echo "-- the urgent offer' 0086
for t in hub roomdelivery onestate; do
  if "$here/$t.sh" >"$tmp/$t.out" 2>&1; then echo "ok   $t.sh as it is ($(grep -c '^ok' "$tmp/$t.out") checks)"; else echo "FAIL $t.sh"; grep -v '^ok' "$tmp/$t.out" | head; fail=1; fi
  if LONGROOM_HERE="$here" bash "$tmp/$t.sh" >"$tmp/$t.over" 2>&1; then echo "ok   $t.sh with 0090 on top ($(grep -c '^ok' "$tmp/$t.over") checks)"; else echo "FAIL $t.sh with 0090 on top"; grep -v '^ok' "$tmp/$t.over" | head -20; fail=1; fi
done

[ $fail -eq 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
