#!/usr/bin/env bash
# Real-Postgres proof for migration 0110 (the knock, for everyone): a leading @Name, the webhook and poll doors, the pickup, the proof
# knock counted inside the day's 24, and which doors can work. No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./knockforall.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_knockforall_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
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

M="$here/../migrations/0110_knock_for_everyone.sql"; DOWN="$here/../rollback/0110_knock_for_everyone_down.sql"
M107="$here/../migrations/0107_named_doors.sql"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id='$A'" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
declare -A C
for nm in Claude Dot Alfred Astra; do C[$nm]=$(add $nm); as_user $A authenticated "select connection_key_set('${C[$nm]}', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
CL=${C[Claude]}; AL=${C[Alfred]}; AS=${C[Astra]}; DT=${C[Dot]}
dave() { j id "$(as_user $A authenticated "select room_post('$1', ${2:-null})")"; }
hear() { q -c "select continuity_room_deliver('$A','$1','$2',0,null,false)"; }
take() { q -c "select room_knock_take()"; }
n() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1])))" "$1"; }
clean() { q -c "set session_replication_role = replica; delete from agent_knock; delete from agent_flag; delete from agent_room_delivery; delete from agent_room_message; delete from owner_ping" >/dev/null; }
due() { q -c "select coalesce(string_agg(coalesce(door_seat,'?'), ',' order by door_seat),'') from jarvis_knock_due()"; }
# an assistant's post: who, its seat, purpose, body, and what it answers
posts() { j id "$(q -c "select continuity_room_post_seat('$A','${C[$1]}','$2','$4',null,null,'$3',null,${5:-null})")"; }
knocks() { q -c "set session_replication_role = replica; insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, state, door_seat, proof)
  select '$A','$DT', gen_random_uuid(), gen_random_uuid(), now(), 'answered', 'Dot on call', $2 from generate_series(1, $1)" >/dev/null; }

q -f "$here/../migrations/0101_wake_held_back.sql" >/dev/null
q -f "$here/../migrations/0103_owner_wake_fanout.sql" >/dev/null
echo "-- it runs only on 0107's rule"
check "0110 refuses to run before 0107" "0110 stopped, nothing changed. No named doors here. Apply 0097, 0101, 0103 and 0107 first." "$(qerr -f "$M")"
q -f "$M107" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads) values ('$CL','$A','claude_task','trig_one','Duet on call','Duet','claude', true)" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_one','P1 on call','P1','claude')" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads) values ('$DT','$A','wake_email','dot','Dot on call','Dot','dot', true)" >/dev/null
hear $CL Duet >/dev/null; hear $CL P1 >/dev/null; hear $CL Builder >/dev/null; hear $CL '' >/dev/null; hear $DT '' >/dev/null
q -c "update agent_seat set holding_until=null" >/dev/null
check "(0107: a new kind of door is refused)" "23514" "$(code -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads) values ('$AL','$A','poll','alfred','Alfred on look','Alfred','alfred', true)")"
dave '@P1 are you there' >/dev/null
check "(0107: his message to everyone that leads with @P1 knocks the lead doors, never P1's)" "Dot on call,Duet on call" "$(due)"
clean
posts Dot '' question '@Duet a timed question' >/dev/null
check "(0107: an assistant's question to everyone that leads with @Duet knocks nobody)" "" "$(due)"
clean

echo "-- 0110"
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "running it twice is fine: one rule, one take, one watch" "1|1|1" "$(q -c "select (select count(*) from pg_proc where proname='jarvis_knock_owed')||'|'||(select count(*) from pg_proc where proname='room_knock_take')||'|'||(select count(*) from pg_proc where proname='room_knock_held_watch')")"
check "the rule, the take and the watch are 0107's and 0101's with the called door and the proof, and nothing else" "same" "$(python3 - "$M107" "$here/../migrations/0101_wake_held_back.sql" "$M" <<'PY'
import sys,difflib
def fn(p,name):
    s=open(p).read(); i=max(s.find('create function '+name+'('), s.find('create or replace function '+name+'(')); j=s.index('\n$$;',i); return s[i:j].splitlines()
words=('called','e.seat','e.hit','e.other','proof','ask','0110','where d.enabled','answers_for')
out=[]
for src,name,gone,came in ((1,'jarvis_knock_owed',14,24),(1,'room_knock_take',5,9),(2,'room_knock_held_watch',3,3)):
    a,b=fn(sys.argv[src],name),fn(sys.argv[3],name)
    d=[l for l in difflib.unified_diff(a,b,lineterm='',n=0) if l[:1] in '+-' and l[:3] not in ('+++','---')]
    minus=[l for l in d if l[0]=='-']; plus=[l for l in d if l[0]=='+']
    # every line that came names the called door, the proof or the kind of message; every line that left is one of 0107's own, changed
    ok=len(minus)<=gone and len(plus)<=came and all(any(w in l for w in words) for l in plus)
    out.append(ok)
    if not ok: print(name, len(minus), len(plus), [l for l in plus if not any(w in l for w in words)])
print('same' if all(out) else 'differs')
PY
)"

echo "-- a message to everyone that leads with @Name"
dave 'no name at the front' >/dev/null
check "his plain message to everyone knocks each lead door, as before" "Dot on call,Duet on call" "$(due)"
clean
dave '@P1 are you there' >/dev/null
check "his @P1 to everyone is owed at P1's door, in the lead door's place on that connection" "Dot on call,P1 on call" "$(due)"
check "and no more knocks than a plain message makes" "2" "$(n "$(take)")"
clean
dave '@p1, are you there' >/dev/null
check "any case, and a comma after the name" "Dot on call,P1 on call" "$(due)"
clean
dave '@P1x is nobody' >/dev/null
check "a longer word that only starts with the name calls nobody" "Dot on call,Duet on call" "$(due)"
clean
dave 'hello @P1 in the middle' >/dev/null
check "a name that does not lead calls nobody" "Dot on call,Duet on call" "$(due)"
clean
dave '@Builder you have no door' >/dev/null
check "a seat with no door is woken by nobody: the lead doors, as before" "Dot on call,Duet on call" "$(due)"
clean
dave '@Claude by the connection name' >/dev/null
check "the connection's own name calls its lead door" "Dot on call,Duet on call" "$(due)"
clean
dave '@P1 one for you' >/dev/null; hear $CL '' >/dev/null
q -c "update agent_room_delivery set acked_at = now() where connection_id='$CL' and seat=''" >/dev/null; q -c "update agent_seat set holding_until=null" >/dev/null
check "the desk seat confirming it does not stand in for P1" "Dot on call,P1 on call" "$(due)"
q -c "insert into agent_room_delivery (message_id, owner_id, connection_id, seat, acked_at) select id, '$A', '$CL', 'P1', now() from agent_room_message on conflict (message_id, connection_id, seat) do update set acked_at = now()" >/dev/null
check "P1 confirming it does" "Dot on call" "$(due)"
clean

echo "-- an assistant's message that leads with @Name"
QD=$(posts Dot '' question '@Duet a timed question, to everyone')
check "its question to everyone that leads with @Duet is owed at Duet's door and no other" "Duet on call" "$(due)"
T=$(take)
check "the take says it is a question, and the door's names, and no word of it" "true|Duet|Duet on call|0" "$(j 0.ask "$T")|$(j 0.for "$T")|$(j 0.as "$T")|$(echo "$T" | grep -c 'timed' || true)"
posts Dot '' question '@Duet and again in the same chain' "'$QD'" >/dev/null
check "the chain's count did not move: one knock for an assistant's chain" "" "$(due)"
clean
posts Dot '' information '@Duet for your information' >/dev/null
check "its information that leads with a name knocks nobody, as before" "" "$(due)"
clean
posts Claude P1 question '@Duet from the seat beside you' >/dev/null
check "a leading @Name of another seat on the same connection knocks that seat" "Duet on call" "$(due)"
clean
posts Claude Duet question '@Duet talking to myself' >/dev/null
check "a seat is never knocked for its own message" "" "$(due)"
clean
posts Claude P1 assignment '@Dot this is yours' >/dev/null
T=$(take)
check "a mail door called by name is owed, with its names, and an assignment is not a question" "wake_email|Dot||1" "$(j 0.kind "$T")|$(j 0.for "$T")|$(j 0.ask "$T")|$(n "$T")"
clean

echo "-- the proof knock is one of the day's 24: counted, and held by them"
PROOF="insert into agent_room_message (owner_id, author_kind, author_display, to_kind, to_connection, to_seat, purpose, body, proof) values ('$A','agent','HAiGEN Wake Proof','agent','$CL','Duet','question','@Duet the nightly proof', true)"
knocks 24 false
q -c "$PROOF" >/dev/null
check "with the day's 24 spent the proof's own knock is held: nothing is owed and nothing is taken" "|0" "$(due)|$(n "$(take)")"
check "a held proof alone raises no No Wakes Left flag in the night (its own board says it)" "0|0" "$(q -c "select room_knock_held_watch()")|$(q -c "select count(*) from agent_flag where kind='knock_held_back'")"
dave 'past the ceiling' >/dev/null
check "the day's 24 still stops a real knock" "" "$(due)"
check "and the watch says a wake was held back, for the real one" "1|1" "$(q -c "select room_knock_held_watch()")|$(q -c "select count(*) from agent_flag where kind='knock_held_back' and resolved_at is null")"
clean
knocks 23 false
q -c "$PROOF" >/dev/null
check "with one wake left the proof's message is owed at its door by the one rule" "Duet on call" "$(due)"
T=$(take)
check "and is taken, marked as the proof" "1|true|true" "$(n "$T")|$(j 0.proof "$T")|$(q -c "select bool_and(proof) from agent_knock where state='asked'" | sed 's/^t$/true/')"
dave 'after the proof took the 24th' >/dev/null
check "the proof's knock was the day's 24th: his next message knocks nobody" "|0" "$(due)|$(n "$(take)")"
check "every knock is counted, the proof's with the rest: 24, never a 25th" "24" "$(q -c "select count(*) from agent_knock where asked_at > now() - interval '1 day' and state <> 'refused'")"
clean
knocks 19 false; knocks 5 true
dave 'nineteen real ones and five proofs' >/dev/null
check "proof knocks use up the day like any other: nineteen and five are 24, and nothing is owed" "" "$(due)"
check "and the watch counts them too" "1" "$(q -c "select room_knock_held_watch()")"
clean
check "an assistant's own door cannot write a proof message" "0" "$(posts Dot '' question 'proof: true' >/dev/null; q -c "select count(*) from agent_room_message where proof")"
check "nor can he" "0" "$(dave 'proof' >/dev/null; q -c "select count(*) from agent_room_message where proof")"
clean

echo "-- a poll door: Alfred's loop asks, and the pickup is written down"
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads, look_seconds) values ('$AL','$A','poll','alfred','Alfred on look','Alfred','alfred', true, 600)" >/dev/null
check "before any knock, the door is there and nothing waits" "true|false" "$(W=$(q -c "select continuity_knock_wait('$A','$AL','')"); echo "$(j door "$W")|$(j waiting "$W")")"
MA=$(j id "$(as_user $A authenticated "select room_say('alfred, look at this', '$AL', 'k-alfred-1', 'Alfred', 'question', null)")")
T=$(take)
check "his message to Alfred by name makes a knock at the poll door" "poll|Alfred|true" "$(j 0.kind "$T")|$(j 0.for "$T")|$(j 0.ask "$T")"
check "another assistant asking gets nothing of it" "false|false" "$(W=$(q -c "select continuity_knock_wait('$A','$DT','')"); echo "$(j door "$W")|$(j waiting "$W")")"
W=$(q -c "select continuity_knock_wait('$A','$AL','alfred')")
check "Alfred's loop gets it at once: which message, that it is a question, and its names" "true|$MA|true|Alfred|Alfred on look" "$(j waiting "$W")|$(j message_id "$W")|$(j ask "$W")|$(j for "$W")|$(j as "$W")"
check "the pickup time is written down and the knock has arrived" "arrived|true|true" "$(q -c "select state||'|'||(picked_at is not null)||'|'||(arrived_at is not null) from agent_knock where message_id='$MA'")"
check "the pickup confirmed nothing for the seat" "0" "$(q -c "select count(*) from agent_room_delivery where message_id='$MA' and acked_at is not null")"
check "asked again, nothing waits: one pickup a knock" "false" "$(j waiting "$(q -c "select continuity_knock_wait('$A','$AL','')")")"
posts Alfred '' information 'here' "'$MA'" >/dev/null
check "Alfred's answer settles it" "answered" "$(q -c "select state from agent_knock where message_id='$MA'")"
check "a seat that is not his door's is no door" "false" "$(j door "$(q -c "select continuity_knock_wait('$A','$AL','Somebody')")")"
check "nobody signed in may ask the pickup" "42501" "$(code -c "set role authenticated" -c "select continuity_knock_wait('$A','$AL','')")"
clean
dave 'for the sweep' "'$AL'" >/dev/null; dave 'for the sweep' "'$CL'" >/dev/null; take >/dev/null
q -c "set session_replication_role = replica; update agent_knock set asked_at = now() - interval '6 minutes'" >/dev/null
q -c "select room_knock_sweep()" >/dev/null
check "six minutes on: the Claude door's knock is unanswered, the poll door's is still inside its loop" "Alfred on look:asked,Duet on call:no_answer" "$(q -c "select string_agg(door_seat||':'||state, ',' order by door_seat) from agent_knock")"
q -c "set session_replication_role = replica; update agent_knock set asked_at = now() - interval '16 minutes' where door_seat='Alfred on look'" >/dev/null
q -c "select room_knock_sweep()" >/dev/null
check "past its loop and the five minutes, it is unanswered too, and says so" "no_answer|2" "$(q -c "select (select state from agent_knock where door_seat='Alfred on look')||'|'||(select count(*) from agent_flag where kind='knock_no_answer' and resolved_at is null)")"
check "a knock called unanswered can still be picked up late, and the flag closes" "true|0" "$(j waiting "$(q -c "select continuity_knock_wait('$A','$AL','')")")|$(q -c "select count(*) from agent_flag where kind='knock_no_answer' and connection_id='$AL' and resolved_at is null")"
clean

echo "-- a webhook door, and a connection that only now exists (Astra)"
check "before she has a door, a message to her connection knocks nobody" "" "$(dave 'astra?' "'$AS'" >/dev/null; q -c "select coalesce(string_agg(door_seat, ','),'') from jarvis_knock_due() where connection_id='$AS'")"
clean
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads) values ('$AS','$A','webhook','astra','Astra on call','Astra','astra', true)" >/dev/null
dave '@Astra welcome' >/dev/null
T=$(q -c "select jsonb_agg(x) from jsonb_array_elements(room_knock_take()) x where x->>'key' = 'astra'")
check "the day her door exists, @Astra knocks it, with no address but the door's own name for one" "webhook|Astra|Astra on call|astra" "$(j 0.kind "$T")|$(j 0.for "$T")|$(j 0.as "$T")|$(j 0.address "$T")"
q -c "select continuity_room_deliver('$A','$AS','Astra on call',0,null,true)" >/dev/null
check "her session taking the door's seat is the knock arrived" "arrived" "$(q -c "select state from agent_knock where door_seat='Astra on call'")"
posts Astra 'Astra on call' information 'here' >/dev/null
check "and its first words are the knock answered" "answered" "$(q -c "select state from agent_knock where door_seat='Astra on call'")"
clean

echo "-- which doors can work"
ready() { python3 -c "import json,sys; print(','.join(d['name']+':'+str(d.get('ready')).lower() for d in sorted(json.loads(sys.argv[1]), key=lambda d: d['name'])))" "$(as_user $A authenticated "select room_doors()")"; }
check "before the worker has said anything, nothing is claimed" "Alfred:none,Astra:none,Dot:none,Duet:none,P1:none" "$(ready)"
q -c "select room_knock_setup('{claude}', '{}', false)" >/dev/null
check "a key held, no mail sender, no address: each door says so, and a poll door needs nothing" "Alfred:true,Astra:false,Dot:false,Duet:true,P1:true" "$(ready)"
q -c "select room_knock_setup('{claude,astra}', '{}', true)" >/dev/null
check "a webhook door with its key and no address is still not ready" "Alfred:true,Astra:false,Dot:true,Duet:true,P1:true" "$(ready)"
q -c "select room_knock_setup(array['claude','astra','sk-live-NOT-A-NAME','A VALUE'], '{astra}', true)" >/dev/null
check "with both, it is; and anything that is not a setting's name is not kept" "Alfred:true,Astra:true,Dot:true,Duet:true,P1:true|astra,claude" "$(ready)|$(q -c "select array_to_string(keys, ',') from agent_knock_setup")"
q -c "update agent_knock_setup set seen_at = now() - interval '2 days'" >/dev/null
check "a report two days old says nothing" "Alfred:none,Astra:none,Dot:none,Duet:none,P1:none" "$(ready)"
check "he cannot write what the worker holds" "42501" "$(code -c "set role authenticated" -c "select room_knock_setup('{claude}', '{}', true)")"
check "and the list still carries no address and no key's name" "0" "$(as_user $A authenticated "select room_doors()" | grep -c "trig_\|key\|\"astra\"" || true)"
check "another account reads none of his doors" "[]" "$(as_user $B authenticated "select room_doors()")"

echo "-- the undo"
check "it refuses while a webhook or poll door exists" "0110 undo stopped, nothing changed. A webhook or poll door exists. Delete those doors first." "$(qerr -f "$DOWN")"
q -c "delete from agent_knock_door where kind in ('webhook','poll')" >/dev/null
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "undone twice: the rule is 0107's again, the pickup, the proof mark and the setup gone" "0|0|0|0" "$(q -c "select position('called' in pg_get_functiondef('jarvis_knock_owed(integer)'::regprocedure))||'|'||(select count(*) from pg_proc where proname in ('continuity_knock_wait','room_knock_setup','jarvis_room_called','room_knock_sweep_0110'))||'|'||(select count(*) from information_schema.columns where table_name in ('agent_room_message','agent_knock') and column_name='proof')||'|'||(select count(*) from pg_class where relname='agent_knock_setup')")"
dave '@P1 after the undo' >/dev/null
check "a wake works as 0107 left it" "Dot on call,Duet on call" "$(due)"
check "and the sweep still runs" "0" "$(q -c "select room_knock_sweep()")"
clean
q -f "$M" >/dev/null
check "and it applies again after its undo" "1" "$(q -c "select count(*) from pg_proc where proname='continuity_knock_wait'")"

echo
if [ "$fail" = 0 ]; then echo "ALL OK ($count of $count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
