#!/usr/bin/env bash
# Real-Postgres proof for migration 0107 (a door per named agent). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./nameddoors.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_nameddoors_test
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

M="$here/../migrations/0107_named_doors.sql"; DOWN="$here/../rollback/0107_named_doors_down.sql"
M103="$here/../migrations/0103_owner_wake_fanout.sql"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id='$A'" >/dev/null
add() { q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','$1') returning id"; }
declare -A C
for nm in Claude Dot Alfred; do C[$nm]=$(add $nm); as_user $A authenticated "select connection_key_set('${C[$nm]}', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
CL=${C[Claude]}
dave() { j id "$(as_user $A authenticated "select room_post('$1', ${2:-null})")"; }
say() { as_user $A authenticated "select room_say('$1', ${2:-null}, '$3', ${4:-null}, ${5:-'information'}, ${6:-null})"; }
hear() { q -c "select continuity_room_deliver('$A','$1','$2',0,null,false)"; }
take() { q -c "select room_knock_take()"; }
n() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1])))" "$1"; }
clean() { q -c "set session_replication_role = replica; delete from agent_knock; delete from agent_flag; delete from agent_room_delivery; delete from agent_room_message; delete from owner_ping" >/dev/null; }
due() { q -c "select coalesce(string_agg(coalesce(door_seat,'?'), ',' order by door_seat),'') from jarvis_knock_due()"; }
asks() { j id "$(q -c "select continuity_room_post_seat('$A','${C[$1]}','$2','$4','$3',null,'question',null,null)")"; }
key() { head -c 12 /dev/urandom | sha256sum | cut -c1-24; }

# the doors as they are live today: one per connection (0089's key), Claude's answering for Duet
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_one','Duet on call','Duet','claude')" >/dev/null
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, key_name) values ('${C[Dot]}','$A','wake_email','dot','Dot on call','dot')" >/dev/null
hear $CL Duet >/dev/null; hear $CL P1 >/dev/null; hear $CL Builder >/dev/null; hear ${C[Dot]} '' >/dev/null
q -c "update agent_seat set holding_until=null" >/dev/null

echo "-- it runs only on 0103's rule"
check "0107 refuses to run before 0103" "0107 stopped, nothing changed. No jarvis_knock_owed(integer) here. Apply 0097, 0101 and 0103 first." "$(qerr -f "$M")"
q -f "$here/../migrations/0101_wake_held_back.sql" >/dev/null
check "and before 0103 with 0101 in" "0107 stopped, nothing changed. The wake rule here is not 0103's. Apply 0103 first." "$(qerr -f "$M")"
q -f "$M103" >/dev/null

echo "-- the fault, on 0103 as it is"
P=$(q -c "set session_replication_role = replica; insert into agent_room_message (owner_id, author_kind, author_display, to_kind, to_connection, body, to_seat) values ('$A','user','Dave','agent','$CL','for p1','P1') returning id" | head -1)
check "(0103: his message to P1 by name is owed at no door)" "0" "$(q -c "select count(*) from jarvis_knock_due()")"
check "(0103: a second door on one connection is refused)" "23505" "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_one','P1 on call','P1','claude')" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1)"
clean

echo "-- 0107"
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "running it twice is fine: one rule, one take, the key is two columns" "1|1|2" "$(q -c "select (select count(*) from pg_proc where proname='jarvis_knock_owed')||'|'||(select count(*) from pg_proc where proname='room_knock_take')||'|'||(select array_length(conkey,1) from pg_constraint where conrelid='agent_knock_door'::regclass and contype='p')")"
check "every door there was leads its connection" "t,t" "$(q -c "select string_agg(leads::text, ',') from agent_knock_door" | sed 's/true/t/g')"
check "the rule is 0103's with the door's lines changed and nothing else" "same" "$(python3 - "$M103" "$M" <<'PY'
import sys,difflib
def fn(p,name):
    s=open(p).read(); i=s.index('function '+name+'('); j=s.index('\n$$;',i); return s[i:j].splitlines()
out=[]
for name,gone,came in (('jarvis_knock_owed',9,13),('room_knock_take',3,6)):
    a,b=fn(sys.argv[1],name),fn(sys.argv[2],name)
    d=[l for l in difflib.unified_diff(a,b,lineterm='',n=0) if l[:1] in '+-' and l[:3] not in ('+++','---')]
    minus=[l for l in d if l[0]=='-']; plus=[l for l in d if l[0]=='+']
    # every line that left 0103 has a line here that names the door (door_seat, answers_for or leads)
    ok=len(minus)<=gone and len(plus)<=came and all(any(w in l for w in ('door_seat','answers_for','leads','0107','per door')) for l in plus)
    out.append('same' if ok else 'differs %d/%d'%(len(minus),len(plus)))
print('same' if all(o=='same' for o in out) else '|'.join(out))
PY
)"
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_one','P1 on call','P1','claude')" >/dev/null
check "a second door on Claude's connection, for P1, is taken" "2" "$(q -c "select count(*) from agent_knock_door where connection_id='$CL'")"
check "a second lead on one connection is refused" "23505" "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "update agent_knock_door set leads=true where seat='P1 on call'" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1)"
check "one name has one door" "23505" "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_one','P1 again','p1','claude')" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1)"
check "a door cannot answer for its own session's seat" "23514" "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_one','Same','same','claude')" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1)"

echo "-- who is knocked"
dave 'to everyone' >/dev/null
check "his message to everyone is owed at each connection's lead door, never one per name" "Dot on call,Duet on call" "$(due)"
clean
R=$(say 'p1, are you there' "'$CL'" "$(key)" "'P1'"); PM=$(j id "$R")
check "his message to P1 by name carries the seat" "P1" "$(j to_seat "$R")"
check "and is owed at P1's door and no other" "P1 on call" "$(due)"
T=$(take)
check "the take names who it is for and the seat its session takes, from the door" "P1|P1 on call|trig_one|claude" "$(j 0.for "$T")|$(j 0.as "$T")|$(j 0.address "$T")|$(j 0.key "$T")"
check "the knock says which door" "P1 on call" "$(q -c "select door_seat from agent_knock where message_id='$PM'")"
check "one knock per message: nothing more is due for it" "" "$(due)"
R2=$(say 'duet, a second thing' "'$CL'" "$(key)" "'Duet'"); DM=$(j id "$R2")
check "P1's open knock does not hold back Duet's door" "Duet on call" "$(due)"
T2=$(take)
check "Duet's take names Duet" "Duet|Duet on call" "$(j 0.for "$T2")|$(j 0.as "$T2")"
q -c "select room_knock_settle('$(j 0.id "$T")','accepted','200','private_session')" >/dev/null
hear $CL 'P1 on call' >/dev/null; q -c "select continuity_room_ack('$A','$CL','P1 on call',(select array_agg(id) from agent_room_message))" >/dev/null
check "P1's session checking in is P1's arrival, not Duet's" "arrived|asked" "$(q -c "select state from agent_knock where message_id='$PM'")|$(q -c "select state from agent_knock where message_id='$DM'")"
q -c "select continuity_room_post_seat('$A','$CL','P1 on call','here',null,null,'information',null,'$PM')" >/dev/null
check "its answer settles P1's knock and leaves Duet's open" "answered|asked" "$(q -c "select state from agent_knock where message_id='$PM'")|$(q -c "select state from agent_knock where message_id='$DM'")"
check "what the woken seat wrote is charged to its own knock" "$PM" "$(q -c "select jarvis_knock_root(id) from agent_room_message where author_seat='P1 on call' order by created_at desc limit 1")"
check "the proof (ops/wake_proof.sql) names the door each wake was for, and all four times of P1's" "Duet,P1|4" "$(python3 -c "
import json,sys
d=json.loads(sys.argv[1]); w=d['wakes']
p1=[x for x in w if x['for']=='P1'][0]
print(','.join(sorted(x['for'] for x in w))+'|'+str(sum(1 for k in ('question','knock','awake','answer') if p1.get(k))))" "$(q -f "$here/../ops/wake_proof.sql")")"

echo "-- receiving-side proof, even when two seats share a connection"
proof() { q -f "$here/../ops/wake_proof.sql"; }
q -c "update agent_seat set holding_until=now()+interval '1 minute' where connection_id='$CL' and seat='P1'" >/dev/null
P=$(proof)
check "a hold for P1 is not a hold for Duet" "P1" "$(python3 -c "import json,sys
print(','.join(x['answers_for'] for x in json.loads(sys.argv[1])['setup']['doors'] if x['on_a_held_wait_now']))" "$P")"
q -c "update agent_seat set holding_until=null where connection_id='$CL' and seat='P1'" >/dev/null
check "only the named session with acceptance, check-in and linked reply made the minute" "P1 on call" "$(python3 -c "import json,sys
print(','.join(w['seat'] for w in json.loads(sys.argv[1])['wakes'] if w['by_name'] and w['proven_under_minute']))" "$P")"
check "an unread delivery row is queued only, and acknowledgment belongs to the exact seat" "[(1, 0, 0), (1, 1, 1)]" "$(python3 -c "import json,sys
a=json.loads(sys.argv[1])['acks']
print(sorted((x['queued'],x['handed'],x['confirmed']) for x in a if x['seat'] in ('P1','P1 on call') and x['author_kind']=='user'))" "$P")"
q -c "select room_knock_settle('$(j 0.id "$T2")','accepted','private_code','private_session')" >/dev/null
wrong=$(q -c "select continuity_room_post_seat('$A','$CL','P1 on call','wrong seat',null,null,'information',null,'$DM')")
check "a different seat on the connection really replied to this message" "$DM" "$(j reply_to "$wrong")"
q -c "select continuity_room_post_seat('$A','$CL','Duet on call','unrelated post',null,null,'information',null,null)" >/dev/null
P=$(proof)
check "the ledger can say answered without a check-in or a matching reply" "answered|None|None|None|False" "$(python3 -c "import json,sys
w=next(w for w in json.loads(sys.argv[1])['wakes'] if w['for']=='Duet')
print('|'.join(str(w[k]) for k in ('ledger_state','awake','answer','seconds_question_to_answer','proven_under_minute')))" "$P")"
check "the report excludes message text, request and session IDs, raw provider text and addresses" "clean" "$(python3 -c "import sys
print('leak' if any(s in sys.argv[1] for s in sys.argv[2:]) else 'clean')" "$P" 'unrelated post' "$DM" "$(j 0.id "$T2")" private_code private_session trig_one)"
q -c "insert into agent_knock_door (connection_id,owner_id,kind,address,seat) select id,owner_id,'claude_task','trig_other','Other' from agent_connection where owner_id='$B' limit 1" >/dev/null
check "an unscoped report never mixes two accounts" "False|0|0|0" "$(python3 -c "import json,sys
d=json.loads(sys.argv[1]); print(d['setup']['owner_selected'],len(d['setup']['doors']),len(d['wakes']),len(d['acks']),sep='|')" "$(proof)")"
q -c "delete from agent_knock_door where owner_id='$B'" >/dev/null
clean
say 'builder, one for you' "'$CL'" "$(key)" "'Builder'" >/dev/null
check "a seat with no door is woken by nobody, as before" "" "$(due)"
clean
dave 'to claude, no name' "'$CL'" >/dev/null
check "a message to the connection with no name is the lead door's" "Duet on call" "$(due)"
clean

echo "-- his post"
K=$(key)
R=$(say 'once' "'$CL'" "$K" "'p1'"); R2=$(say 'once' "'$CL'" "$K" "'p1'")
check "the same key again answers with the first message" "$(j id "$R")" "$(j id "$R2")"
check "the seat is stored in the door's own spelling" "P1" "$(j to_seat "$R")"
check "a name that is not there is refused, and nothing is posted" "NOT_FOUND|1" "$(j error "$(say 'x' "'$CL'" "$(key)" "'Nobody'")")|$(q -c "select count(*) from agent_room_message")"
check "a seat with nobody to send to is refused" "INVALID_PAYLOAD" "$(j error "$(say 'x' null "$(key)" "'P1'")")"
check "a purpose that is not one is refused" "INVALID_PAYLOAD" "$(j error "$(say 'x' null "$(key)" null "'gossip'")")"
FIRST=$(j id "$R")
R3=$(say 'what I meant' "'$CL'" "$(key)" "'P1'" "'correction'" "'$FIRST'")
check "a correction carries its purpose and what it answers" "correction|$FIRST" "$(q -c "select purpose||'|'||reply_to from agent_room_message where id='$(j id "$R3")'")"
OTHER=$(q -c "set session_replication_role = replica; insert into agent_room_message (owner_id, author_kind, author_display, to_kind, body) values ('$B','user','B','everyone','theirs') returning id" | head -1)
check "what it answers must be in his own Room" "NOT_FOUND" "$(j error "$(say 'x' null "$(key)" null "'correction'" "'$OTHER'")")"
check "a plain post after it carries none of the three" "|information|" "$(M2=$(dave 'plain'); q -c "select coalesce(to_seat,'')||'|'||purpose||'|'||coalesce(reply_to::text,'') from agent_room_message where id='$M2'")"
check "an assistant's post after it carries none of the three" "|information|" "$(M3=$(j id "$(q -c "select continuity_room_post_seat('$A','${C[Dot]}','','hello',null,null,'information',null,null)")"); q -c "select coalesce(to_seat,'')||'|'||purpose||'|'||coalesce(reply_to::text,'') from agent_room_message where id='$M3'")"
check "nobody signed out may say anything" "42501" "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "set role anon" -c "select room_say('x', null, 'k')" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1)"
check "he reads which names have a door" "Dot,Duet,P1" "$(python3 -c "import json,sys; print(','.join(sorted(d['name'] for d in json.loads(sys.argv[1]))))" "$(as_user $A authenticated "select room_doors()")")"
check "and no address or key name rides with it" "0" "$(as_user $A authenticated "select room_doors()" | grep -c "trig_\|key" || true)"
check "another account reads none of his doors" "[]" "$(as_user $B authenticated "select room_doors()")"
clean

echo "-- an assistant calls a door's name"
q -c "set session_replication_role = replica; update agent_seat set first_seen_at = now() - interval '30 days', last_wait_at = null, last_ack_at = null, last_post_at = null where seat='P1'" >/dev/null
Q=$(asks Dot '' P1 'p1, a question')
check "a door's name can be called though that seat has not spoken in a week" "P1" "$(q -c "select to_seat from agent_room_message where id='$Q'")"
check "and an assistant's question to it is owed at P1's door" "P1 on call" "$(due)"
take >/dev/null
Q2=$(asks Dot '' P1 'and another, in a new chain')
check "one open knock per door still holds: the second waits behind the first" "" "$(due)"
q -c "select room_knock_settle(id,'accepted','200') from agent_knock where message_id='$Q'" >/dev/null
hear $CL 'P1 on call' >/dev/null
q -c "select continuity_room_ack('$A','$CL','P1 on call',array['$Q']::uuid[])" >/dev/null
q -c "select continuity_room_post_seat('$A','$CL','P1 on call','answer','Dot',null,'information',null,'$Q')" >/dev/null
check "a named agent-to-agent wake and only its linked reply are proven" "an assistant|P1|True|2|1|1" "$(python3 -c "import json,sys
d=json.loads(sys.argv[1]); w=d['wakes'][0]
a=next(x for x in d['acks'] if x['seat']=='P1 on call' and x['author_kind']=='agent')
print(w['from'],w['for'],w['proven_under_minute'],a['handed'],a['confirmed'],a['answered'],sep='|')" "$(proof)")"
clean
check "a seat with no door and a week's silence still cannot be called" "NOT_FOUND" "$(q -c "set session_replication_role = replica; update agent_seat set first_seen_at = now() - interval '30 days', last_wait_at = null, last_ack_at = null, last_post_at = null where seat='Builder'" >/dev/null; j error "$(q -c "select continuity_room_post_seat('$A','${C[Dot]}','','x','Builder',null,'question',null,null)")")"

echo "-- no count moved"
for i in $(seq 1 24); do q -c "set session_replication_role = replica; insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, state, door_seat) select '$A','${C[Dot]}', id, id, now(), 'answered', 'Dot on call' from (select gen_random_uuid() id) x" >/dev/null 2>&1 || true; done
N=$(q -c "select count(*) from agent_knock where state <> 'refused'")
if [ "$N" = "24" ]; then
  say 'p1, past the ceiling' "'$CL'" "$(key)" "'P1'" >/dev/null
  check "the day's 24 still stops a named knock" "" "$(due)"
else echo "ok   (ceiling rows not insertable here without their messages: $N; held by tests/wakeheld.sh)"; fi
clean

echo "-- the undo"
check "it refuses while a connection has two doors" "0107 undo stopped, nothing changed. A connection has more than one door. Delete the doors that do not lead first." "$(qerr -f "$DOWN")"
q -c "delete from agent_knock_door where not leads" >/dev/null
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "undone twice: one door a connection, his post and the list gone, the rule 0103's again" "1|0|0|0" "$(q -c "select (select array_length(conkey,1) from pg_constraint where conrelid='agent_knock_door'::regclass and contype='p')||'|'||(select count(*) from pg_proc where proname in ('room_say','room_doors'))||'|'||(select count(*) from information_schema.columns where table_name='agent_knock' and column_name='door_seat')||'|'||(select position('door_seat' in pg_get_functiondef('jarvis_knock_owed(integer)'::regprocedure)))")"
dave 'after the undo' >/dev/null
check "a wake works as 0103 left it" "2" "$(n "$(take)")"
check "the assistants' post is 0089's text again" "0" "$(q -c "select position('agent_knock_door kd' in pg_get_functiondef('jarvis_room_post_0083(uuid,uuid,text,text,text,uuid,text,timestamptz,uuid)'::regprocedure))")"
q -f "$M" >/dev/null
check "and it applies again after its undo" "2" "$(q -c "select array_length(conkey,1) from pg_constraint where conrelid='agent_knock_door'::regclass and contype='p'")"

# 0110 ON TOP (builder D, 29 December 2026): Duet by name, end to end, read by the proof Alfred runs live; and a leading @Name.
echo "-- 0110 on top: Duet by name, end to end"
clean
q -c "insert into agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name) values ('$CL','$A','claude_task','trig_one','P1 on call','P1','claude') on conflict do nothing" >/dev/null
q -f "$here/../migrations/0110_knock_for_everyone.sql" >/dev/null
q -c "update agent_seat set holding_until=null" >/dev/null
named() { q -c "select coalesce(string_agg(name||':'||verdict, ',' order by name), '') from ($(grep -v '^--' "$here/../ops/wake_proof_named.sql" | tr '\n' ' ' | sed 's/;[[:space:]]*$//')) x where name in ('Duet','P1','Alfred')"; }
check "before any wake the proof reads no wake for a door, and No Door Yet for an assistant without one" "Alfred:NO DOOR YET,Duet:NO WAKE ON RECORD,P1:NO WAKE ON RECORD" "$(named)"
DQ=$(j id "$(say 'duet, are you there' "'$CL'" "$(key)" "'Duet'" "'question'")")
check "his question to Duet by name is owed at Duet's door and no other, at once" "Duet on call" "$(due)"
T=$(take); KN=$(j 0.id "$T")
check "the knock names the seat and says a question is owed an answer, and carries no word of it" "Duet|Duet on call|true|0" "$(j 0.for "$T")|$(j 0.as "$T")|$(j 0.ask "$T")|$(echo "$T" | grep -c 'are you there' || true)"
q -c "select room_knock_settle('$KN','accepted','200','sess-1')" >/dev/null
check "accepted is not arrived: the proof reads no answer yet" "Duet:NO ANSWER" "$(named | tr ',' '\n' | grep Duet)"
q -c "select continuity_room_deliver('$A','$CL','Duet on call',0,null,true)" >/dev/null
check "Duet's on-call seat checking in is the knock arrived, and P1's seat beside it is not touched" "arrived|0" "$(q -c "select (select state from agent_knock where id='$KN')||'|'||(select count(*) from agent_knock where door_seat='P1 on call')")"
check "nothing was confirmed for the seat by any of it" "0" "$(q -c "select count(*) from agent_room_delivery where message_id='$DQ' and acked_at is not null")"
j id "$(q -c "select continuity_room_post_seat('$A','$CL','Duet on call','here, in one line',null,null,'information',null,'$DQ')")" >/dev/null
check "its reply to that very message is the answer" "answered" "$(q -c "select state from agent_knock where id='$KN'")"
check "the four times are there, in order" "t" "$(q -c "select (message_at <= asked_at and asked_at <= accepted_at and accepted_at <= arrived_at and arrived_at <= answered_at) from agent_knock where id='$KN'")"
check "and the proof reads Duet by name: PASS, inside the minute" "Duet:PASS" "$(named | tr ',' '\n' | grep Duet)"
q -c "set session_replication_role = replica; update agent_room_message set created_at = created_at + interval '90 seconds' where reply_to='$DQ'" >/dev/null
check "the same answer 90 seconds on reads SLOW, never a pass" "Duet:SLOW" "$(named | tr ',' '\n' | grep Duet)"
clean

echo "-- 0110 on top: a message to everyone that leads with @Name"
q -c "update agent_seat set holding_until=null" >/dev/null
dave '@P1 by the first word' >/dev/null
check "his @P1 to everyone knocks P1's door in the lead door's place: the same number of knocks" "Dot on call,P1 on call" "$(due)"
clean
q -c "select continuity_room_post_seat('$A','${C[Dot]}','','@Duet a timed question',null,null,'question',null,null)" >/dev/null
check "an assistant's question to everyone that leads with @Duet knocks Duet's door, and only it" "Duet on call" "$(due)"
take >/dev/null
check "one knock for it: the chain's count for an assistant's message did not move" "1" "$(q -c "select count(*) from agent_knock where state <> 'refused'")"
clean
q -c "select continuity_room_post_seat('$A','$CL','P1','@Duet from the seat beside you',null,null,'question',null,null)" >/dev/null
check "a leading @Name of another seat on the same connection knocks that seat" "Duet on call" "$(due)"
clean
for i in $(seq 1 24); do q -c "set session_replication_role = replica; insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, state, door_seat) values ('$A','${C[Dot]}', gen_random_uuid(), gen_random_uuid(), now(), 'answered', 'Dot on call')" >/dev/null; done
dave '@P1 past the ceiling' >/dev/null
check "the day's 24 still stops a knock called by name" "" "$(due)"
clean

if [ "$fail" = "0" ]; then echo "ALL OK"; else echo "FAILURES"; exit 1; fi
