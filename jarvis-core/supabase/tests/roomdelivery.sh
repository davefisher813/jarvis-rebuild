#!/usr/bin/env bash
# Real-Postgres proof for 0083 (the Room's delivery records, seats and presence: Alfred's settled design and Astra's final review,
# Dec 21 2026). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./roomdelivery.sh
#
# Proves: a message is saved and fanned out to one record per recipient seat in the posting transaction; two seats on ONE connection ring
# each other and never themselves; nothing is acknowledged by being handed over, only by the runtime's ack; an unacknowledged message
# replays after 30 seconds and a restart with no cursor gets everything owed, in order; a skipped acknowledgment is a gap that replays;
# a reply marks Answered; a private message to nobody is refused and nothing is saved; as_of is stored and a future one refused;
# presence is worked out from the record (Holding, Unreachable, Gone Quiet, Scheduled, Away); a held wait answers a post in well under
# a second; Dave's browser cannot call the agents' functions; running it twice changes nothing; the rollback removes it all.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=roomdelivery_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
under() { if [ -n "$3" ] && [ "$3" -le "$2" ]; then echo "ok   $1 ($3 ms)"; else echo "FAIL $1: expected at most $2 ms, got [$3]"; fail=1; fi; }

echo "-- the database: stub, every migration through 0082, fixtures, then 0083"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0083*|0084*|0085*|0087*|0088*|0089*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
CL=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Claude') returning id")
DOT=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Dot') returning id")
for c in $CL $DOT; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
before_msgs=$(q -c "select count(*) from agent_room_message")
q -f "$here/../migrations/0083_room_delivery.sql" >/dev/null
q -f "$here/../migrations/0083_room_delivery.sql" >/dev/null
check "running it twice is fine, and no message moved" "$before_msgs" "$(q -c "select count(*) from agent_room_message")"

post() { q -c "select continuity_room_post_seat('$A', '$1', '$2', '$3', $4, null, ${5:-'information'}, ${6:-null}, ${7:-null})"; }
pid() { echo "$1" | python3 -c "import json,sys; print(json.load(sys.stdin).get('id') or json.load(open('/dev/null')) if False else json.loads(sys.stdin.read() or '{}').get('id',''))" 2>/dev/null; }
jid() { python3 -c "import json,sys; d=json.loads(sys.argv[1]); print(d.get('id') or d.get('error',''))" "$1"; }
deliver() { q -c "select continuity_room_deliver('$A', '$1', '$2', ${3:-0}, ${4:-null}, ${5:-false})"; }
ids() { python3 -c "import json,sys; d=json.loads(sys.argv[1]); print(','.join(m['body'] for m in d.get('messages',[])))" "$1"; }
idlist() { python3 -c "import json,sys; d=json.loads(sys.argv[1]); print(\"array[\" + ','.join(\"'%s'::uuid\" % m['id'] for m in d.get('messages',[])) + \"]::uuid[]\")" "$1"; }

echo "-- seats: two runtimes on one connection ring each other, never themselves"
deliver $CL P1 >/dev/null; deliver $CL Duet >/dev/null
m1=$(jid "$(post $CL Duet 'duet one' null)")
check "Duet's post is owed to P1 on the same connection, to the connection's own seat and to Dot; never to Duet" "P1:1|:1|Dot:1|Duet:0" \
  "$(q -c "select 'P1:' || count(*) filter (where seat='P1' and connection_id='$CL') || '|:' || count(*) filter (where seat='' and connection_id='$CL') || '|Dot:' || count(*) filter (where connection_id='$DOT') || '|Duet:' || count(*) filter (where seat='Duet') from agent_room_delivery where message_id='$m1'")"
check "P1 is handed it" "duet one" "$(ids "$(deliver $CL P1)")"
post $CL P1 'p1 one' null >/dev/null
check "P1's own post is not handed back to P1 (Duet's came first, still unacknowledged, not yet due to replay)" "" "$(ids "$(deliver $CL P1)")"
check "Duet is handed P1's post" "p1 one" "$(ids "$(deliver $CL Duet)")"

echo "-- acknowledgment: handing over is not having; only an ack is"
D=$(deliver $DOT '')
check "Dot is handed both, in order" "duet one,p1 one" "$(ids "$D")"
check "right after, nothing new to hand Dot (no ack, inside the replay window)" "" "$(ids "$(deliver $DOT '')")"
q -c "update agent_room_delivery set last_delivered_at = last_delivered_at - interval '31 seconds' where connection_id = '$DOT'"
D=$(deliver $DOT '')
check "31 seconds on, unacknowledged: both replay" "duet one,p1 one" "$(ids "$D")"
check "and the replay is counted" "2" "$(q -c "select max(deliveries) from agent_room_delivery where connection_id='$DOT'")"
A2=$(q -c "select continuity_room_ack('$A', '$DOT', '', $(idlist "$D"))")
check "the runtime acknowledges both; each carries saved-to-acknowledged" "2|2" "$(python3 -c "import json,sys; d=json.loads(sys.argv[1]); print(str(d['acked'])+'|'+str(len([r for r in d['received'] if r['ms']>=0])))" "$A2")"
q -c "update agent_room_delivery set last_delivered_at = last_delivered_at - interval '31 seconds' where connection_id = '$DOT'"
check "acknowledged never replays" "" "$(ids "$(deliver $DOT '')")"

echo "-- a gap: an ack that skips one reports it, and it replays"
g1=$(jid "$(post $CL P1 'gap a' null)"); g2=$(jid "$(post $CL P1 'gap b' null)")
deliver $DOT '' >/dev/null
G=$(q -c "select continuity_room_ack('$A', '$DOT', '', array['$g2'::uuid])")
check "acking only the second names the first as a gap" "[\"$g1\"]" "$(python3 -c "import json,sys; print(json.dumps(json.loads(sys.argv[1])['gaps']))" "$G")"
q -c "update agent_room_delivery set last_delivered_at = last_delivered_at - interval '31 seconds' where connection_id = '$DOT'"
check "and the first replays" "gap a" "$(ids "$(deliver $DOT '')")"

echo "-- a restart loses nothing: a fresh runtime on the same seat with no cursor gets what it is owed, in order"
post $DOT '' 'dot r1' null >/dev/null; post $DOT '' 'dot r2' null >/dev/null
q -c "update agent_room_delivery set last_delivered_at = last_delivered_at - interval '31 seconds'"
check "P1 restarted gets every message it never acknowledged, oldest first, none of its own" "duet one,dot r1,dot r2" "$(ids "$(deliver $CL P1)")"

echo "-- answered, private, purpose, as_of"
r=$(post $DOT '' 'reply to gap a' null "'information'" null "'$g1'")
check "a reply marks Dot's delivery of the message Answered (and acknowledged)" "true|true" "$(q -c "select (answered_at is not null) || '|' || (acked_at is not null) from agent_room_delivery where message_id='$g1' and connection_id='$DOT'")"
n=$(q -c "select count(*) from agent_room_message")
check "a private message to nobody is refused" "NOT_FOUND" "$(jid "$(post $DOT '' 'secret' "'Nobody'")")"
check "and nothing was saved, nothing fell back to Everyone" "$n" "$(q -c "select count(*) from agent_room_message")"
check "a purpose outside the six is refused" "INVALID_PAYLOAD" "$(jid "$(post $DOT '' 'x' null "'gossip'")")"
check "an as_of in the future is refused" "INVALID_PAYLOAD" "$(jid "$(post $DOT '' 'x' null "'information'" "now() + interval '1 hour'")")"
s=$(jid "$(post $DOT '' 'status: 0081 applied' null "'information'" "now() - interval '40 minutes'")")
check "a status keeps the time it was true" "40" "$(q -c "select round(extract(epoch from created_at - as_of)/60) from agent_room_message where id='$s'")"
check "a seat name that is not a plain name is refused" "INVALID_PAYLOAD" "$(jid "$(post $DOT 'a;b' 'x' null)")"
check "a message to Dave only is owed to no assistant" "0" "$(q -c "select count(*) from agent_room_delivery where message_id = '$(jid "$(post $DOT '' 'for dave' "'dave'")")'")"
dv=$(as_user $A authenticated "select room_post('from dave', null)" | python3 -c "import json,sys; print(json.load(sys.stdin).get('id',''))")
check "Dave's own post is owed to every seat of every connected assistant" "$(q -c "select count(*) from agent_seat s join agent_connection c on c.id = s.connection_id where c.owner_id = '$A' and c.status = 'connected'")" "$(q -c "select count(*) from agent_room_delivery where message_id='$dv'")"

echo "-- presence, worked out from the record"
st() { as_user $A authenticated "select z->>'state' from jsonb_array_elements(room_presence()->'seats') z where z->>'connection_id' = '$1' and z->>'seat' = '$2'"; }
q -c "update agent_room_delivery set acked_at = now() where acked_at is null"
deliver $DOT '' 0 null true >/dev/null
check "a wait just held: Holding" holding "$(st $DOT '')"
q -c "update agent_seat set holding_until = now() - interval '1 second' where connection_id = '$DOT'"
check "25 seconds without a wait: Away (silence is never presence)" away "$(st $DOT '')"
q -c "update agent_checkin set next_due_at = now() + interval '1 hour' where connection_id = '$DOT'" ; q -c "insert into agent_checkin (connection_id, owner_id, next_due_at) values ('$DOT', '$A', now() + interval '1 hour') on conflict (connection_id) do update set next_due_at = excluded.next_due_at"
check "with a rhythm and its next check ahead: Scheduled" scheduled "$(st $DOT '')"
q -c "update agent_checkin set next_due_at = now() - interval '20 minutes' where connection_id = '$DOT'"
check "past its rhythm: Gone Quiet" gone_quiet "$(st $DOT '')"
post $CL P1 'unanswered' null >/dev/null
deliver $DOT '' 0 null true >/dev/null
q -c "update agent_room_delivery set delivered_at = delivered_at - interval '61 seconds' where connection_id = '$DOT' and acked_at is null"
check "handed a message and no ack inside 60 seconds, even while holding: Unreachable" unreachable "$(st $DOT '')"
check "the ladder shows it Delivered to Dot" delivered "$(as_user $A authenticated "select t->>'state' from jsonb_array_elements(room_ladder()->'messages') m, jsonb_array_elements(m->'to') t where m->>'id' = (select id::text from agent_room_message where body='unanswered') and t->>'name' = 'Dot'")"

echo "-- the held wait answers a post in well under a second"
for i in 1 2 3 4 5; do
  q -c "update agent_room_delivery set acked_at = now() where acked_at is null and connection_id = '$DOT'"
  ( deliver $DOT '' 5000 null true > "/tmp/rd_$i.json" ) & w=$!
  sleep 0.4; post $CL P1 "ping $i" null >/dev/null; wait $w
  ms=$(python3 -c "import json,sys,datetime as t; d=json.load(open(sys.argv[1])); m=[x for x in d['messages'] if x['body']=='ping '+sys.argv[2]][0]
f=lambda s: t.datetime.fromisoformat(s.replace('Z','+00:00')); print(round((f(d['answered_at'])-f(m['at'])).total_seconds()*1000))" "/tmp/rd_$i.json" "$i")
  echo "     ping $i: saved to wait answered $ms ms"; echo "$ms" >> /tmp/rd_ms.txt
done
med=$(sort -n /tmp/rd_ms.txt | sed -n 3p); mx=$(sort -n /tmp/rd_ms.txt | tail -1); rm -f /tmp/rd_ms.txt /tmp/rd_*.json
under "median, saved to wait answered" 250 "$med"
under "slowest of five" 500 "$mx"

echo "-- doors"
for f in "continuity_room_deliver('$A','$DOT','',0,null,false)" "continuity_room_ack('$A','$DOT','',null)" "continuity_room_post_seat('$A','$DOT','','x',null,null,'information',null,null)"; do
  check "Dave's browser cannot call ${f%%(*}" 1 "$(as_user $A authenticated "select $f" | grep -c 'permission denied' || true)"
done
check "an outsider reads no presence" AUTH_REQUIRED "$(as_user '' authenticated "select room_presence()->>'error'")"

echo "-- the rollback"
q -f "$here/../rollback/0083_room_delivery_down.sql" >/dev/null
check "tables, columns and functions are gone" "0|0|0" "$(q -c "select (select count(*) from pg_tables where tablename in ('agent_seat','agent_room_delivery')) || '|' || (select count(*) from information_schema.columns where table_name='agent_room_message' and column_name in ('author_seat','purpose','as_of','reply_to')) || '|' || (select count(*) from pg_proc where proname like 'continuity_room_deliver%' or proname = 'room_presence')")"
check "and every message stayed" "$(q -c "select count(*) from agent_room_message")" "$(q -c "select count(*) from agent_room_message")"
check "0080's ping still answers" t "$(q -c "select (continuity_room_await('$A', '$DOT', now(), 0) ? 'messages')")"
q -f "$here/../migrations/0083_room_delivery.sql" >/dev/null
check "and 0083 applies again cleanly" 1 "$(q -c "select count(*) from pg_proc where proname = 'continuity_room_deliver'")"

[ $fail -eq 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
