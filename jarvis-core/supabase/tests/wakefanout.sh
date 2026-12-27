#!/usr/bin/env bash
# Real-Postgres proof for migration 0103 (his own message wakes every assistant it is for). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./wakefanout.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_wakefanout_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
qerr() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@" 2>&1 | sed -n 's/.*ERROR:  //p' | head -1; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

M="$here/../migrations/0103_owner_wake_fanout.sql"; DOWN="$here/../rollback/0103_owner_wake_fanout_down.sql"
M101="$here/../migrations/0101_wake_held_back.sql"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id='$A'" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
NAMES="Duet Dot Astra Alfred Tyrion"
declare -A C
for nm in $NAMES; do C[$nm]=$(add $nm); as_user $A authenticated "select connection_key_set('${C[$nm]}', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
dave() { j id "$(as_user $A authenticated "select room_post('$1', ${2:-null})")"; }
hear() { q -c "select continuity_room_deliver('$A','$1','$2',0,null,false)"; }
take() { q -c "select room_knock_take()"; }
n() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1])))" "$1"; }
sweep() { q -c "select room_knock_sweep()"; }
arrive() { q -c "set session_replication_role = replica; update agent_knock set state='arrived', arrived_at=clock_timestamp()-interval '10 minutes', accepted_at=clock_timestamp()-interval '10 minutes' where state='asked'" >/dev/null; }
clean() { q -c "set session_replication_role = replica; delete from agent_knock; delete from agent_flag; delete from agent_room_delivery; delete from agent_room_message; delete from owner_ping" >/dev/null; }
due() { q -c "select count(*) from jarvis_knock_due()"; }
knocks() { q -c "select count(*) from agent_knock where state <> 'refused' ${1-}"; }
# an assistant's question to another, inside whatever chain $4 names
asks() { j id "$(q -c "select continuity_room_post_seat('$A','${C[$1]}','$1','$3','$2',null,'question',null,$(if [ -n "${4:-}" ]; then echo "'$4'"; else echo null; fi))")"; }
# his own reply inside a chain (the Room's reply, list line 4): the same row room_post writes, with what it answers
replies() { q -c "set session_replication_role = replica; insert into agent_room_message (owner_id, author_kind, author_display, to_kind, to_connection, body, reply_to)
  values ('$A','user','Dave','agent','${C[$1]}','$2','$3') returning id"; }

for nm in $NAMES; do
  q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('${C[$nm]}','$A','claude_task','trig_$nm','$nm on call','$nm','claude')" >/dev/null
  hear ${C[$nm]} $nm >/dev/null
done
q -c "update agent_seat set holding_until=null" >/dev/null

echo "-- the fault, on 0101 and 0089 as they are"
check "0103 refuses to run before 0101" "0103 stopped, nothing changed. No jarvis_knock_owed(integer) here. Apply 0097 and 0101 first." "$(qerr -f "$M")"
q -f "$M101" >/dev/null
dave "Everyone, before" >/dev/null
check "five cold doors, one message of his to everyone: five are due" "5" "$(due)"
check "but only three are woken" "3" "$(n "$(take)")"
check "and the other two are never asked, with 21 of the day's 24 unspent" "0|3" "$(n "$(take)")|$(knocks)"
arrive; clean
Q1=$(asks Duet Dot "Dot, a question")
check "(an assistant's question wakes the one it is for)" "1" "$(n "$(take)")"
arrive
R1=$(replies Dot "Dot, my answer to that" "$Q1")
check "his own reply inside that chain wakes nobody" "0" "$(n "$(take)")"
clean

echo "-- 0103"
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "running it twice is fine" "1|1" "$(q -c "select (select count(*) from pg_proc where proname='jarvis_knock_owed')||'|'||(select count(*) from pg_proc where proname='room_knock_take')")"
check "the rule is 0101's with one condition added, and the take is 0089's with the same" "same|same" "$(python3 - "$M101" "$here/../migrations/0089_second_doors.sql" "$M" <<'PY'
import re, sys
def fn(path, name):
    s = open(path).read()
    return list(re.finditer(r"create or replace function " + re.escape(name) + r"\(.*?\n\$\$;", s, re.S))[-1].group(0)
out = []
ADDED = (" join agent_room_message said on said.id = o.message_id", "said.author_kind = 'user' or ",
         "continue when not exists (select 1 from agent_room_message m where m.id = r.message_id and m.owner_id = r.owner_id and m.author_kind = 'user')\n      and (select", )
for name, src in (("jarvis_knock_owed", sys.argv[1]), ("room_knock_take", sys.argv[2])):
    a, b = fn(src, name), fn(sys.argv[3], name)
    # take out the one comment line and the one condition 0103 adds: what is left must be the older text, to the character
    b = "\n".join(l for l in b.splitlines() if "-- 0103:" not in l)
    b = b.replace(ADDED[0], "").replace(ADDED[1], "").replace(ADDED[2], "continue when (select")
    out.append("same" if a == b and a != fn(sys.argv[3], name) else "DIFFERENT")
print("|".join(out))
PY
)"
check "nobody from the app or an API key runs them" "f|f|f|f|f|t" "$(q -c "select has_function_privilege('anon','public.jarvis_knock_owed(integer)','execute')::text||'|'||has_function_privilege('authenticated','public.jarvis_knock_owed(integer)','execute')::text||'|'||has_function_privilege('service_role','public.jarvis_knock_owed(integer)','execute')::text||'|'||has_function_privilege('anon','public.room_knock_take()','execute')::text||'|'||has_function_privilege('authenticated','public.room_knock_take()','execute')::text||'|'||has_function_privilege('service_role','public.room_knock_take()','execute')::text" | sed 's/true/t/g;s/false/f/g')"

echo "-- his message to everyone"
M1=$(dave "Everyone, after")
K=$(take)
check "five cold doors, one message: all five are woken, in one take" "5" "$(n "$K")"
check "each assistant once" "5" "$(q -c "select count(distinct connection_id) from agent_knock where message_id='$M1'")"
check "a second take makes no second knock" "0|5" "$(n "$(take)")|$(knocks)"
arrive
check "and none after they have arrived" "0" "$(n "$(take)")"

echo "-- an assistant's message is counted exactly as before"
Q2=$(asks Duet Dot "Dot, under his message" "$M1")
check "under a message of his that already woke five, an assistant's question wakes nobody (three was the count, five are spent)" "0" "$(n "$(take)")"
clean
Q3=$(asks Duet Dot "Dot, a question")
check "an assistant's own chain: one wake" "1" "$(n "$(take)")"
arrive
Q4=$(asks Astra Dot "Dot, another in the same chain" "$Q3")
check "and no second wake in that chain for an assistant" "0" "$(n "$(take)")"
R2=$(replies Dot "Dot, my answer to that" "$Q3")
check "his own reply inside that chain wakes the one it is for" "1" "$(n "$(take)")"
check "and only that one" "${C[Dot]}" "$(q -c "select connection_id from agent_knock where message_id='$R2'")"
arrive; clean

echo "-- what did not move"
q -c "update agent_seat set holding_until = clock_timestamp() + interval '60 seconds' where connection_id='${C[Duet]}'" >/dev/null
M3=$(dave "Everyone, with one seat listening")
check "a seat that is listening is given its grace: four are woken, not five" "4" "$(n "$(take)")"
check "and the listening one is not among them" "0" "$(q -c "select count(*) from agent_knock where message_id='$M3' and connection_id='${C[Duet]}'")"
q -c "update agent_seat set holding_until=null" >/dev/null
arrive; clean
sent=0; for i in 1 2 3 4 5 6; do dave "Everyone $i" >/dev/null; sent=$((sent + $(n "$(take)"))); arrive; done
check "six messages to five doors: 24 wakes, not 30 (the day's ceiling did not move)" "24" "$sent"
q -c "set session_replication_role = replica; update agent_room_message set created_at = created_at - interval '40 minutes'" >/dev/null
dave "Everyone, past the ceiling" >/dev/null
check "past it nothing is sent" "0" "$(n "$(take)")"
sweep >/dev/null
check "and 0101's flag still says a wake was held back, counting all five" "1|5 assistant(s) were not woken" "$(q -c "select count(*)||'|'||min(substring(detail from '[0-9]+ assistant\(s\) were not woken')) from agent_flag where kind='knock_held_back' and resolved_at is null")"
clean

echo "-- undo"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "undone twice, the rule is 0101's text again and the take is 0089's" "t|t" "$(q -c "select (position('said.author_kind' in pg_get_functiondef('public.jarvis_knock_owed(integer)'::regprocedure)) = 0)::text||'|'||(position('m.author_kind = ''user''' in pg_get_functiondef('public.room_knock_take()'::regprocedure)) = 0)::text" | sed 's/true/t/g')"
dave "Everyone, undone" >/dev/null
check "and three are woken, as before it" "3" "$(n "$(take)")"
arrive; clean
check "0101's own undo still applies after it" "ok" "$(q -f "$here/../rollback/0101_wake_held_back_down.sql" >/dev/null && echo ok)"
q -f "$M101" >/dev/null; q -f "$M" >/dev/null
dave "Everyone, back on" >/dev/null
check "and both go back on" "5" "$(n "$(take)")"

psql -qAt -d postgres -c "drop database if exists $DB" >/dev/null
if [ "$fail" = 0 ]; then echo "ALL OK"; else echo "FAILED"; exit 1; fi
