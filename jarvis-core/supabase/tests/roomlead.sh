#!/usr/bin/env bash
# Real-Postgres proof for migration 0104 (a seat with a backlog hears the newest first, a page at a time). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./roomlead.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_roomlead_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null 2>&1
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
qerr() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@" 2>&1 | sed -n 's/.*ERROR:  //p' | head -1; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }
py() { python3 -c "import json,sys
d=json.loads(sys.argv[1])
$2" "$1"; }

M="$here/../migrations/0104_room_lead_newest.sql"; DOWN="$here/../rollback/0104_room_lead_newest_down.sql"
q -f "$here/stub_supabase.sql" >/dev/null 2>&1
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id='$A'" >/dev/null
CL=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Duet') returning id")
as_user $A authenticated "select connection_key_set('$CL', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null
hear() { q -c "select continuity_room_deliver('$A','$CL','Duet',0,${1:-null},false)"; }
fresh() { q -c "set session_replication_role = replica; update agent_room_delivery set last_delivered_at = null" >/dev/null; }
hear >/dev/null
for i in $(seq 1 230); do as_user $A authenticated "select room_post('Message $i', null)" >/dev/null; done
check "(230 messages wait for one seat)" "230" "$(q -c "select count(*) from agent_room_delivery where connection_id='$CL' and seat='Duet' and acked_at is null")"

echo "-- the fault, on 0083 as it is"
B=$(hear)
check "a seat that fell behind is handed 200, oldest first" "200|Message 1|Message 200" "$(py "$B" "m=d['messages']; print(str(len(m))+'|'+m[0]['body']+'|'+m[-1]['body'])")"
check "and the newest message is not among them" "False" "$(py "$B" "print(any(x['body']=='Message 230' for x in d['messages']))")"
check "nor is it said that more wait" "False" "$(py "$B" "print('waiting' in d)")"
fresh

echo "-- 0104"
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "running it twice is fine" "1" "$(q -c "select count(*) from pg_proc where proname='continuity_room_deliver'")"
check "the function is 0083's with its page changed and the count added" "same" "$(python3 - "$here/../migrations/0083_room_delivery.sql" "$M" <<'PY'
import re, sys
def fn(path):
    s = open(path).read()
    return list(re.finditer(r"create or replace function continuity_room_deliver\(.*?\n\$\$;", s, re.S))[-1].group(0)
a, b = fn(sys.argv[1]), fn(sys.argv[2])
b = "\n".join(l for l in b.splitlines() if "-- 0104:" not in l)
b = b.replace("""  with newest as (
    select d.message_id from agent_room_delivery d
     where d.connection_id = p_connection and d.seat = s and d.acked_at is null
     order by d.seq desc limit 20
  ), picked as (""", "  with picked as (")
b = b.replace("""       and d.message_id in (select n.message_id from newest n)
       and (d.last_delivered_at is null or d.last_delivered_at < clock_timestamp() - replay)
""", """       and (d.last_delivered_at is null or d.last_delivered_at < clock_timestamp() - replay)
     order by d.seq limit (jarvis_room_limits()->>'batch')::int
""")
b = re.sub(r",\n    'waiting', greatest\(0, \(select count\(\*\) from agent_room_delivery d\n\s+where d\.connection_id = p_connection and d\.seat = s and d\.acked_at is null\) - jsonb_array_length\(out\)\)\);", ");", b)
print("same" if a == b and a != fn(sys.argv[2]) else "DIFFERENT")
PY
)"
check "nobody from the app runs it, and the gateway still does" "f|f|t" "$(q -c "select has_function_privilege('anon','public.continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)','execute')::text||'|'||has_function_privilege('authenticated','public.continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)','execute')::text||'|'||has_function_privilege('service_role','public.continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)','execute')::text" | sed 's/true/t/g;s/false/f/g')"
P1=$(hear)
check "the same seat is handed the newest 20, in the order they were said" "20|Message 211|Message 230" "$(py "$P1" "m=d['messages']; print(str(len(m))+'|'+m[0]['body']+'|'+m[-1]['body'])")"
check "and told how many more wait" "210" "$(py "$P1" "print(d['waiting'])")"
check "asked again inside 30 seconds it is handed nothing twice, and the backlog is not walked at it" "0|230" "$(py "$(hear)" "print(str(len(d['messages']))+'|'+str(d['waiting']))")"
check "nothing was confirmed for the seat" "230" "$(q -c "select count(*) from agent_room_delivery where connection_id='$CL' and seat='Duet' and acked_at is null")"
fresh
IDS=$(py "$P1" "print('array['+','.join(\"'\"+x['id']+\"'\" for x in d['messages'])+']::uuid[]')")
P2=$(hear "$IDS")
check "confirming a page brings the page before it" "20|20|Message 191|Message 210|190" "$(py "$P2" "m=d['messages']; print(str(d['acked']['acked'])+'|'+str(len(m))+'|'+m[0]['body']+'|'+m[-1]['body']+'|'+str(d['waiting']))")"
as_user $A authenticated "select room_post('The one that woke it', null)" >/dev/null
check "a new message is in the very next answer, with the backlog still behind it" "1|The one that woke it|210" "$(py "$(hear)" "m=d['messages']; print(str(len(m))+'|'+m[-1]['body']+'|'+str(d['waiting']))")"
fresh
check "a message not confirmed is handed over again after its 30 seconds, as 0083 settled" "The one that woke it" "$(py "$(hear)" "print(d['messages'][-1]['body'])")"
q -c "select continuity_room_ack('$A','$CL','Duet',(select array_agg(message_id) from agent_room_delivery where connection_id='$CL' and seat='Duet'))" >/dev/null
check "a seat that has confirmed everything is handed nothing, and nothing waits" "0|0" "$(py "$(hear)" "print(str(len(d['messages']))+'|'+str(d['waiting']))")"
as_user $A authenticated "select room_post('One more', null)" >/dev/null
check "a seat that is level hears one message and no count behind it" "1|0" "$(py "$(hear)" "print(str(len(d['messages']))+'|'+str(d['waiting']))")"

echo "-- undo"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "undone twice, it is 0083's text again" "t" "$(q -c "select (position('newest' in pg_get_functiondef('public.continuity_room_deliver(uuid,uuid,text,integer,uuid[],boolean)'::regprocedure)) = 0)::text" | sed 's/true/t/')"
fresh
check "and it answers as 0083 did" "False" "$(py "$(hear)" "print('waiting' in d)")"
q -f "$M" >/dev/null
check "and it goes back on" "True" "$(fresh; py "$(hear)" "print('waiting' in d)")"

psql -qAt -d postgres -c "drop database if exists $DB" >/dev/null
if [ "$fail" = 0 ]; then echo "ALL OK"; else echo "FAILED"; exit 1; fi
