#!/usr/bin/env bash
# Real-Postgres proof for 0087 (the knock: what is owed one, the counting, never twice on a maybe, arrival from the seat itself). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./knock.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=knock_test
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
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 008[7-9]*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id='$A'" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
CL=$(add Duet); DOT=$(add Dot)
for c in $CL $DOT; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
q -f "$here/../migrations/0087_room_knock.sql" >/dev/null; q -f "$here/../migrations/0087_room_knock.sql" >/dev/null
check "running it twice is fine" "1" "$(q -c "select count(*) from pg_class where relname='agent_knock'")"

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
clean() { q -c "set session_replication_role = replica; delete from agent_knock; delete from agent_flag; delete from agent_room_delivery; delete from agent_room_message; delete from agent_seat where seat <> ''" >/dev/null; }

echo "-- with no door, nothing is ever knocked"
dave "Hello Claude" "'$CL'" >/dev/null; pass 60
check "no door, no knock" "0" "$(n "$(take)")"
clean
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat) values ('$CL','$A','claude_task','trig_test','Duet on call')" >/dev/null

echo "-- what is owed a knock"
M=$(dave "Claude, are you there?" "'$CL'")
check "not in the first seconds" "0" "$(n "$(take)")"
pass 25; K=$(take)
check "after 20 seconds with nobody home, one knock" "1|trig_test" "$(n "$K")|$(j address "$(python3 -c "import json,sys;print(json.dumps(json.loads(sys.argv[1])[0]))" "$K")")"
KID=$(q -c "select id from agent_knock")
check "the same message is never knocked twice" "0" "$(n "$(take)")"
settle "$KID" accepted 200
check "accepted is not arrived" "accepted" "$(kstate $KID)"
wake
check "arrived when the woken seat uses its own key" "arrived" "$(kstate $KID)"
R=$(post $CL "Duet on call" "Duet on call here." null information "'$M'")
check "answered when it posts" "answered" "$(kstate $KID)"
clean
dave "Morning all" >/dev/null; pass 25
check "Dave to everyone knocks" "1" "$(n "$(take)")"
clean
post $DOT "" "FYI, done" "'Duet'" information >/dev/null; post $DOT "" "Anyone know?" null question >/dev/null; pass 400
check "information, or a question to nobody by name, never knocks" "0" "$(n "$(take)")"
post $DOT "" "Claude, which file?" "'Duet'" question >/dev/null; pass 25
check "a question by name does" "1" "$(n "$(take)")"
clean
M=$(dave "Claude?" "'$CL'"); q -c "select continuity_room_ack('$A','$CL','',array['$M']::uuid[])" >/dev/null; pass 25
check "somebody has it: no knock yet" "0" "$(n "$(take)")"
pass 170
check "had it three minutes and said nothing: a knock" "1" "$(n "$(take)")"
clean
M=$(dave "Claude?" "'$CL'"); q -c "select continuity_room_ack('$A','$CL','',array['$M']::uuid[])" >/dev/null; post $CL "" "On it" >/dev/null; pass 400
check "answered: no knock" "0" "$(n "$(take)")"
clean
dave "Claude?" "'$CL'" >/dev/null; pass 2000
check "an old message does not wake anyone" "0" "$(n "$(take)")"
clean

echo "-- counted against loops"
M=$(dave "Work it out between you" "'$CL'"); pass 25; take >/dev/null; wake
post $CL "Duet on call" "Dot, thoughts?" "'Dot'" question "'$M'" >/dev/null
for i in 1 2 3 4 5; do
  post $DOT "" "Claude, and you? $i" "'Duet'" question "(select id from agent_room_message where author_connection='$CL' order by created_at desc limit 1)" >/dev/null
  pass 240; if [ "$(n "$(take)")" = 1 ]; then wake; post $CL "Duet on call" "Back to you $i" "'Dot'" question >/dev/null; fi
done
check "two assistants on Dave's one message: three knocks, then none" "3" "$(q -c "select count(*) from agent_knock")"
check "all charged to his message, threaded or not" "$M" "$(q -c "select distinct root_id from agent_knock")"
clean
post $DOT "" "Claude, one?" "'Duet'" question >/dev/null; pass 25; take >/dev/null; wake; X=$(post $CL "Duet on call" "Yes")
post $DOT "" "Claude, two?" "'Duet'" question "'$X'" >/dev/null; pass 400
check "an assistant's own chain gets one" "0" "$(n "$(take)")"
clean
dave "One" "'$CL'" >/dev/null; dave "Two" "'$CL'" >/dev/null; pass 25; take >/dev/null
check "one open knock per assistant" "0|1" "$(n "$(take)")|$(q -c "select count(*) from agent_knock")"
clean
M=$(dave "Busy day" "'$CL'"); q -c "insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, state, asked_at, answered_at)
  select '$A','$DOT',(select id from agent_room_message limit 1), gen_random_uuid(), now(), 'answered', now() - interval '2 hours', now() from generate_series(1,1)" >/dev/null
q -c "drop index agent_knock_once_idx; insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, state, asked_at) select owner_id, connection_id, message_id, gen_random_uuid(), now(), 'answered', now() - interval '2 hours' from agent_knock, generate_series(1,23)" >/dev/null
pass 25
check "the daily ceiling holds" "0" "$(n "$(take)")"
clean; q -c "create unique index agent_knock_once_idx on agent_knock (message_id, connection_id) where state <> 'refused'" >/dev/null

echo "-- never twice on a maybe; a plain no once more"
dave "Claude?" "'$CL'" >/dev/null; pass 25; take >/dev/null; KID=$(q -c "select id from agent_knock"); settle $KID unclear NO_ANSWER; pass 200
check "an unclear answer is never asked again" "0" "$(n "$(take)")"
pass 150; q -c "select room_knock_sweep()" >/dev/null
check "nobody came in five minutes: one line for Dave" "no_answer|1" "$(kstate $KID)|$(flagged)"
check "and still not asked again" "0" "$(n "$(take)")"
wake
check "a late arrival is said, and clears it" "arrived|0" "$(kstate $KID)|$(flagged)"
clean
dave "Claude?" "'$CL'" >/dev/null; pass 25; take >/dev/null; settle "$(q -c "select id from agent_knock")" refused 429
check "a refusal waits a minute" "0|0" "$(n "$(take)")|$(flagged)"
pass 65; check "then is asked once more" "1" "$(n "$(take)")"
settle "$(q -c "select id from agent_knock where state='asked'")" refused 429; pass 65
check "and no third time; Dave is told" "0|1" "$(n "$(take)")|$(flagged)"
clean

echo "-- two callers at once, and who may call"
dave "Claude?" "'$CL'" >/dev/null; pass 25
for i in 1 2 3 4 5 6; do take >/dev/null & done; wait
check "six callers, one knock" "1" "$(q -c "select count(*) from agent_knock")"
for fn in "room_knock_take()" "room_knock_sweep()" "room_knock_settle(gen_random_uuid(),'accepted')"; do
  check "signed in cannot call $fn" "42501" "$(as_user_state $A authenticated "select $fn")"; done
check "nor read the knocks" "42501" "$(as_user_state $A authenticated "select * from agent_knock")"
q -f "$here/../rollback/0087_room_knock_down.sql" >/dev/null
check "the rollback leaves nothing" "0" "$(q -c "select count(*) from pg_proc where proname like '%knock%'")"
check "and posting still works" "1" "$([ -n "$(dave "Still here")" ] && echo 1)"
[ $fail = 0 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
