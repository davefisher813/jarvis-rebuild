#!/usr/bin/env bash
# Real-Postgres proof for migration 0111 (the nightly proof): one ping a door a night by name, timed from landing to ANSWER, the ack kept
# apart, one flag per agent that missed the minute, No Door Yet for an agent without a door that can work. No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./wakeproof.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_wakeproof_test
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

M="$here/../migrations/0111_wake_proof.sql"; DOWN="$here/../rollback/0111_wake_proof_down.sql"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
for m in 0101_wake_held_back 0103_owner_wake_fanout 0107_named_doors; do q -f "$here/../migrations/$m.sql" >/dev/null; done
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('${2:-$A}','manual','$1') returning id"; }
declare -A C
for nm in Claude Dot Alfred Astra; do C[$nm]=$(add $nm); as_user $A authenticated "select connection_key_set('${C[$nm]}', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
CL=${C[Claude]}; AL=${C[Alfred]}; DT=${C[Dot]}; AS=${C[Astra]}
OTHER=$(add Helper $B)
# the fixtures' own connection has no door: a second assistant that reads No Door Yet
q -c "update agent_connection set display_name='Nodoor' where id='50000000-0000-0000-0000-00000000000a'" >/dev/null
take() { q -c "select room_knock_take()"; }
n() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1])))" "$1"; }
posts() { j id "$(q -c "select continuity_room_post_seat('$A','${C[$1]}','$2','$3',null,null,'information',null,${4:-null})")"; }
rows() { q -c "select coalesce(string_agg(name||':'||result, ',' order by name), '') from wake_proof where owner_id='$A'"; }
ping() { q -c "select message_id from wake_proof where owner_id='$A' and name='$1'"; }
back() { q -c "set session_replication_role = replica; update wake_proof set landed_at = landed_at - interval '$2' where name='$1'; update agent_room_message set created_at = created_at - interval '$2' where id = (select message_id from wake_proof where name='$1')" >/dev/null; }
flags() { q -c "select count(*) from agent_flag where kind='wake_proof_missed' and resolved_at is null"; }
board() { python3 -c "import json,sys; print(','.join(x['name']+':'+x['result']+':'+str(x.get('seconds')) for x in json.loads(sys.argv[1])['names']))" "$(as_user $A authenticated "select wake_proof_board()")"; }

echo "-- it runs only on 0110"
check "0111 refuses to run before 0110" "0111 stopped, nothing changed. Missing here: jarvis_door_ready(agent_knock_door). It needs 0084, 0089 and 0110." "$(qerr -f "$M")"
q -f "$here/../migrations/0110_knock_for_everyone.sql" >/dev/null
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "running it twice is fine: one table, one new kind of flag" "1|1" "$(q -c "select (select count(*) from pg_class where relname='wake_proof')||'|'||(select (length(pg_get_constraintdef(oid)) - length(replace(pg_get_constraintdef(oid), 'wake_proof_missed', ''))) / length('wake_proof_missed') from pg_constraint where conname='agent_flag_kind_check')")"
check "every kind of flag there was is still allowed" "t" "$(q -c "select pg_get_constraintdef(oid) like '%knock_held_back%' and pg_get_constraintdef(oid) like '%unacknowledged%' from pg_constraint where conname='agent_flag_kind_check'")"

echo "-- an account with no door at all is left alone"
check "no door anywhere: the run writes nothing and posts nothing" "0|0|0" "$(q -c "select wake_proof_run()")|$(q -c "select count(*) from wake_proof")|$(q -c "select count(*) from agent_room_message")"

q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads) values ('$CL','$A','claude_task','trig_one','Duet on call','Duet','claude', true)" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_one','P1 on call','P1','claude')" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads) values ('$DT','$A','wake_email','dot','Dot on call','Dot','dot', true)" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads, look_seconds) values ('$AL','$A','poll','alfred','Alfred on look','Alfred','alfred', true, 60)" >/dev/null
q -c "update agent_seat set holding_until=null" >/dev/null
# what the worker holds: Claude's key, no mail sender
q -c "select room_knock_setup('{claude}', '{}', false)" >/dev/null

echo "-- the run: one question a door, by name"
check "it pings each door that can work: Duet, P1 and Alfred" "3" "$(q -c "select wake_proof_run()")"
check "Dot's mail door has no sender and Astra has no door: No Door Yet, never a pass, and nothing sent to either" "Alfred:waiting,Astra:no_door,Dot:no_door,Duet:waiting,Nodoor:no_door,P1:waiting" "$(rows)"
check "each ping is a question to that name, written by the proof, marked as the proof" "3|3|3|3" "$(q -c "select count(*)||'|'||count(*) filter (where purpose='question' and proof)||'|'||count(*) filter (where author_kind='agent' and author_connection is null and author_display='HAiGEN Wake Proof')||'|'||count(*) filter (where to_kind='agent' and to_seat is not null and body like '@'||to_seat||' %') from agent_room_message")"
check "no ping of his phone is owed for any of it" "0" "$(q -c "select count(*) from owner_ping")"
check "a second run the same night writes and sends nothing" "0|3" "$(q -c "select wake_proof_run()")|$(q -c "select count(*) from agent_room_message")"
check "another account's assistants were not touched" "0" "$(q -c "select count(*) from wake_proof where owner_id='$B'")"
check "each is owed a knock at its own door, at once, by the one rule" "Alfred on look,Duet on call,P1 on call" "$(q -c "select string_agg(door_seat, ',' order by door_seat) from jarvis_knock_due()")"
T=$(take)
check "the take marks all three as the proof and as questions" "3|3|3" "$(n "$T")|$(echo "$T" | grep -o '"proof": true' | wc -l | tr -d ' ')|$(echo "$T" | grep -o '"ask": true' | wc -l | tr -d ' ')"
check "each is one of the day's 24, counted like any knock: three of them" "3|3" "$(q -c "select count(*) from agent_knock where proof")|$(q -c "select count(*) from agent_knock where asked_at > now() - interval '1 day' and state <> 'refused'")"

echo "-- the measure: landing to ANSWER, the ack kept apart"
check "nothing has answered: all three still wait, no flag" "0|0" "$(q -c "select wake_proof_measure()")|$(flags)"
# Duet: its seat confirms the message, which is not an answer
q -c "select continuity_room_deliver('$A','$CL','Duet on call',0,null,true)" >/dev/null
q -c "select continuity_room_ack('$A','$CL','Duet on call', array['$(ping Duet)']::uuid[])" >/dev/null
q -c "select wake_proof_measure()" >/dev/null
check "a confirmation is written down, and is not an answer" "waiting|t|t" "$(q -c "select result||'|'||(acked_at is not null)||'|'||(answered_at is null) from wake_proof where name='Duet'" | sed 's/true/t/g')"
posts Claude 'Duet on call' 'here, in one line' "'$(ping Duet)'" >/dev/null
check "its reply to the ping is the answer: a pass, with all four times and the ack" "1" "$(q -c "select wake_proof_measure()")"
check "Duet passed inside the minute, by its reply" "pass|reply|t|t" "$(q -c "select result||'|'||answer_by||'|'||(seconds <= 60)||'|'||(landed_at <= knock_at and came_at is not null and acked_at is not null and answered_at >= landed_at) from wake_proof where name='Duet'" | sed 's/true/t/g')"
# P1 answers with no reply_to, from its door's seat, 90 seconds on
posts Claude 'P1 on call' 'p1 here, without the link' >/dev/null
back P1 '90 seconds'
q -c "select wake_proof_measure()" >/dev/null
check "P1's own next message counts as its answer, and 90 seconds is slow, never a pass" "slow|next|t" "$(q -c "select result||'|'||answer_by||'|'||(seconds between 89 and 92) from wake_proof where name='P1'" | sed 's/true/t/g')"
check "another seat's message on the same connection was never P1's answer" "0" "$(q -c "select count(*) from wake_proof w join agent_room_message m on m.id = w.answer_id where w.name='P1' and m.author_seat <> 'P1 on call'")"
check "ONE flag for P1" "1" "$(flags)"
# Alfred never answers
back Alfred '6 minutes'
q -c "select wake_proof_measure()" >/dev/null
check "Alfred did not answer in five minutes" "no_answer" "$(q -c "select result from wake_proof where name='Alfred'")"
check "one flag per agent that missed: two now, each on its own assistant" "2|2" "$(flags)|$(q -c "select count(distinct connection_id) from agent_flag where kind='wake_proof_missed' and resolved_at is null")"
check "a missed proof never buzzes his phone: the ping each flag owed is written off, and the sweep does not owe it again" "0|2" "$(q -c "select owner_ping_sweep()" >/dev/null; q -c "select count(*) filter (where state='due')||'|'||count(*) filter (where state='skipped' and code='PROOF') from owner_ping")"
check "measured again, nothing moves and no flag is raised twice" "0|2|1,1" "$(q -c "select wake_proof_measure()")|$(flags)|$(q -c "select string_agg(times::text, ',') from agent_flag where kind='wake_proof_missed'")"
posts Alfred '' 'late, but here' "'$(ping Alfred)'" >/dev/null
q -c "select wake_proof_measure()" >/dev/null
check "a late answer inside the hour is written down as slow, never lost and never a pass" "slow|t" "$(q -c "select result||'|'||(seconds > 300) from wake_proof where name='Alfred'" | sed 's/true/t/g')"
check "he reads the flags with every other, and the detail names no word of a message" "2|0" "$(python3 -c "import json,sys; f=[x for x in json.loads(sys.argv[1])['flags'] if x['kind']=='wake_proof_missed']; print(str(len(f))+'|'+str(sum('here' in (x.get('detail') or '') for x in f)))" "$(as_user $A authenticated "select room_state()")")"

echo "-- his own read"
check "the board: last night for each name" "Alfred:slow,Astra:no_door,Dot:no_door,Duet:pass,Nodoor:no_door,P1:slow" "$(board | sed 's/:[0-9.]*\(,\|$\)/\1/g; s/:None//g')"
check "another account reads nothing of his" "[]" "$(j names "$(as_user $B authenticated "select wake_proof_board()")")"
check "signed out reads nothing" "42501" "$(code -c "set role anon" -c "select wake_proof_board()")"
check "he cannot run or measure the proof, or read the table" "42501|42501|42501" "$(code -c "set role authenticated" -c "select wake_proof_run()")|$(code -c "set role authenticated" -c "select wake_proof_measure()")|$(code -c "set role authenticated" -c "select * from wake_proof")"

echo "-- the next night"
q -c "set session_replication_role = replica; update wake_proof set night = night - 1" >/dev/null
q -c "select room_knock_setup('{claude}', '{}', true)" >/dev/null
check "with the mail sender set, Dot is pinged too; Astra still has no door" "4" "$(q -c "select wake_proof_run()")"
posts Claude 'P1 on call' 'quick tonight' "'$(q -c "select message_id from wake_proof where name='P1' order by night desc limit 1")'" >/dev/null
q -c "select wake_proof_measure()" >/dev/null
check "P1 passing tonight closes P1's flag, and Alfred's stays" "1|$AL" "$(flags)|$(q -c "select connection_id from agent_flag where kind='wake_proof_missed' and resolved_at is null")"
check "the board shows tonight's, one line a name" "6|pass" "$(python3 -c "import json,sys; n=json.loads(sys.argv[1])['names']; print(str(len(n))+'|'+[x['result'] for x in n if x['name']=='P1'][0])" "$(as_user $A authenticated "select wake_proof_board()")")"

echo "-- a night the day's 24 were spent: held, its own word"
# the nights before are closed and their pings gone, so nothing older is owed at a door
q -c "set session_replication_role = replica; update wake_proof set night = night - 1, landed_at = landed_at - interval '3 hours', result = case when result = 'waiting' then 'no_answer' else result end; delete from agent_room_delivery; delete from agent_room_message; delete from agent_knock; delete from owner_ping" >/dev/null
q -c "set session_replication_role = replica; insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, state, door_seat) select '$A','$DT', gen_random_uuid(), gen_random_uuid(), now(), 'answered', 'Dot on call' from generate_series(1, 23)" >/dev/null
F0=$(flags)
check "the run still asks every door that can work" "4" "$(q -c "select wake_proof_run()")"
T=$(take)
check "one wake was left, so one ping is knocked and three are held by the day's 24" "1|24|0" "$(n "$T")|$(q -c "select count(*) from agent_knock where asked_at > now() - interval '1 day' and state <> 'refused'")|$(n "$(take)")"
KN=$(q -c "select w.name from wake_proof w join agent_knock k on k.message_id = w.message_id where w.night = (select max(night) from wake_proof)")
check "inside the first minute nothing is called held" "0|0" "$(q -c "select wake_proof_measure()")|$(q -c "select count(*) from wake_proof where result='held'")"
q -c "set session_replication_role = replica; update wake_proof set landed_at = landed_at - interval '2 minutes' where night = (select max(night) from wake_proof); update agent_room_message set created_at = created_at - interval '2 minutes' where proof; update agent_knock set asked_at = asked_at - interval '2 minutes' where proof" >/dev/null
q -c "select wake_proof_measure()" >/dev/null
check "past the minute the three read held, by the day, and the one that was knocked still waits" "3|3|waiting" "$(q -c "select count(*) from wake_proof where result='held'")|$(q -c "select count(*) from wake_proof where result='held' and held_by='day'")|$(q -c "select result from wake_proof where name='$KN' and night = (select max(night) from wake_proof)")"
check "a held proof raises no flag, closes none, and owes his phone nothing" "$F0|0" "$(flags)|$(q -c "select count(*) from owner_ping where state='due'")"
FB=$(q -c "select count(*) from agent_flag where kind='wake_proof_missed' and resolved_at is null and subject not like '%:$KN'")
HN=$(q -c "select name from wake_proof where result='held' and connection_id <> '$DT' order by name limit 1")
HS=$(q -c "select door_seat from wake_proof where result='held' and name='$HN'")
HC=$(q -c "select (select display_name from agent_connection c where c.id = w.connection_id) from wake_proof w where w.result='held' and w.name='$HN'")
posts "$HC" "$HS" 'late, after the hold' "'$(q -c "select message_id from wake_proof where result='held' and name='$HN'")'" >/dev/null
q -c "set session_replication_role = replica; update wake_proof set landed_at = landed_at - interval '6 minutes' where night = (select max(night) from wake_proof)" >/dev/null
q -c "select wake_proof_measure()" >/dev/null
check "held stays held: never slow for a late answer, never no answer when the window ends, never a pass" "3|$FB" "$(q -c "select count(*) from wake_proof where result='held'")|$(q -c "select count(*) from agent_flag where kind='wake_proof_missed' and resolved_at is null and subject not like '%:$KN'")"
check "the one that WAS knocked and never answered is a real miss: no answer, with its flag" "no_answer|1" "$(q -c "select result from wake_proof where name='$KN' and night = (select max(night) from wake_proof)")|$(q -c "select count(*) from agent_flag where kind='wake_proof_missed' and resolved_at is null and subject like '%:$KN'")"
check "the board says held and by what" "3" "$(python3 -c "import json,sys; print(sum(1 for x in json.loads(sys.argv[1])['names'] if x['result']=='held' and x.get('held_by')=='day'))" "$(as_user $A authenticated "select wake_proof_board()")")"

echo "-- a knock owed and never taken is the clock failing, never a hold; a door the rule holds another way is held"
q -c "set session_replication_role = replica; update wake_proof set night = night - 1, landed_at = landed_at - interval '3 hours', result = case when result = 'waiting' then 'no_answer' else result end; delete from agent_room_delivery; delete from agent_room_message; delete from agent_knock; delete from agent_flag; delete from owner_ping" >/dev/null
# (the doors here were made seconds ago: they are older than the pings this part moves back in time)
q -c "set session_replication_role = replica; update agent_knock_door set created_at = created_at - interval '1 hour'" >/dev/null
# P1's door already has an open knock from another message: the one rule holds the next one at that door
q -c "set session_replication_role = replica; insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, state, door_seat) values ('$A','$CL', gen_random_uuid(), gen_random_uuid(), now(), 'asked', 'P1 on call')" >/dev/null
q -c "select wake_proof_run()" >/dev/null
q -c "set session_replication_role = replica; update wake_proof set landed_at = landed_at - interval '2 minutes' where night = (select max(night) from wake_proof); update agent_room_message set created_at = created_at - interval '2 minutes' where id in (select message_id from wake_proof where night = (select max(night) from wake_proof))" >/dev/null
q -c "select wake_proof_measure()" >/dev/null
check "nobody took the knocks: the three owed ones still wait (a miss when the window ends), and P1's, held by the rule, reads held" "Alfred:waiting,Dot:waiting,Duet:waiting,P1:held:rule" "$(q -c "select string_agg(name||':'||result||coalesce(':'||held_by,''), ',' order by name) from wake_proof where night = (select max(night) from wake_proof) and result <> 'no_door'")"
q -c "set session_replication_role = replica; update wake_proof set landed_at = landed_at - interval '6 minutes' where night = (select max(night) from wake_proof)" >/dev/null
q -c "select wake_proof_measure()" >/dev/null
check "and at the window's end the untaken three are no answer, each with its flag, and P1 has none" "3|3|0" "$(q -c "select count(*) from wake_proof where result='no_answer' and night = (select max(night) from wake_proof)")|$(flags)|$(q -c "select count(*) from agent_flag where kind='wake_proof_missed' and subject like '%:P1'")"

echo "-- the undo"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "undone twice: the record and its functions gone, its open flags closed, the Room's record untouched" "0|0|0|4" "$(q -c "select (select count(*) from pg_class where relname='wake_proof')||'|'||(select count(*) from pg_proc where proname like 'wake_proof%')||'|'||(select count(*) from agent_flag where kind='wake_proof_missed' and resolved_at is null)||'|'||(select count(*) from agent_room_message where proof)")"
q -f "$M" >/dev/null
check "and it applies again after its undo" "1" "$(q -c "select count(*) from pg_class where relname='wake_proof'")"

echo
if [ "$fail" = 0 ]; then echo "ALL OK ($count of $count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
