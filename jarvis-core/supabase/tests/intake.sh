#!/usr/bin/env bash
# Real-Postgres proof for 0093 (the intake: the rows an assistant is handed, the whitelist, private areas, one answer per finding,
# his digest, his switch for the day, his clock, who may call) and for ops/intake_day_on.sql (his day turned on for one account).
# No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./intake.sh
#
# Dave, 24 December 2026: "when an agent goes into HAiGEN there's a handful of things it automatically does initially, right away".
# The chain is laid as far as 0077, then 0078, then through 0087, so the guard is seen to stop at each step; at the end it is run again
# under 0088 to 0092. Time is driven by backdating rows, never by sleeping. Dates are read from the clock, never written down;
# they are laid once at the start, so a run that crosses midnight UTC can fail on the day edges.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=intake_test
UP="$here/../migrations/0093_intake.sql"; DOWN="$here/../rollback/0093_intake_down.sql"; OPS="$here/../ops/intake_day_on.sql"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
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
print('' if v is None else (json.dumps(v,sort_keys=True) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
# the keys of an object, sorted, or the length of an array
keys() { python3 -c "import json,sys
d=json.loads(sys.argv[1]); print(','.join(sorted(d)) if isinstance(d,dict) else len(d))" "$1"; }
# one row of a list in a snapshot, found by a field: a path into it, or "out" when it is not there
pick() { python3 -c "import json,sys
d=json.loads(sys.argv[1]); x=[i for i in d.get(sys.argv[2],[]) if i.get(sys.argv[3])==sys.argv[4]]
if not x: print('out'); sys.exit()
v=x[0]
for k in sys.argv[5].split('.'):
    v=v.get(k) if isinstance(v,dict) else None
print('' if v is None else (json.dumps(v,sort_keys=True) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2" "$3" "$4" "$5"; }
it() { pick "$1" items id "$2" "${3:-type}"; }
an() { pick "$1" answers key "$2" "${3:-disposition}"; }
wt() { pick "$1" waiting key "$2" "${3:-kind}"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:400}]"; fail=$((fail+1)); fi; }
stops() { q -f "$1" 2>&1 | grep -o "$2" | head -1 || true; }
made() { q -c "select (select count(*) from pg_class where relname in ('owner_clock','intake_section','intake_finding','intake_grant')) || '|' ||
  (select count(*) from pg_proc where proname like 'intake\_%' or proname = 'owner_clock_set')"; }

A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
CL=50000000-0000-0000-0000-00000000000a; BPASTE=50000000-0000-0000-0000-00000000000b
ASTRA=50000000-0000-0000-0000-0000000000a2; GEM=50000000-0000-0000-0000-0000000000a3; OFF=50000000-0000-0000-0000-0000000000a4
BOT=50000000-0000-0000-0000-0000000000b2; NEW=50000000-0000-0000-0000-0000000000a5; D4=50000000-0000-0000-0000-0000000000a6
LATE=50000000-0000-0000-0000-0000000000a7; A_MAIL=a@example.test
SVC=service_role; AUTH=authenticated
id() { printf 'aaaaaaaa-0000-0000-0000-%012d' "$1"; }
connect() { q -c "insert into agent_connection (id, owner_id, provider_key, display_name, status, transport, verified_capabilities, capability_verified_at, mode, remote_subject)
  values ('$1','$2','$3','$4','connected','https','{read_context,propose}',now(),'help_me','sub-$4')" >/dev/null; }

echo "-- the guard: it stops and names what is missing, and leaves nothing"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0078_*|0079_*|008*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}'" >/dev/null
check "without 0078 it stops and says so" "0093 stopped, nothing changed. Missing here: agent_checkin, agent_flag, jarvis_hub_agent(uuid,uuid,text), jarvis_hub_policy(uuid,uuid). It needs 0001, 0044, 0075, 0076, 0078 and 0084." \
  "$(stops "$UP" '0093 stopped, nothing changed.*')"
check "and leaves no table and no function behind" "0|0" "$(made)"
q -f "$here/../migrations/0078_agent_hub.sql" >/dev/null
check "with 0078 and without 0084 it stops on the flags" "0093 stopped, nothing changed. Missing here: agent_flag. It needs 0001, 0044, 0075, 0076, 0078 and 0084.|0|0" \
  "$(stops "$UP" '0093 stopped, nothing changed.*')|$(made)"
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0079_*|008[0-7]_*) q -f "$f" >/dev/null;; esac; done
q -c "alter table work_request rename column reason to why" >/dev/null
check "with a column it reads not there, it stops and names it" "0093 stopped, nothing changed. These columns are not as the migrations wrote them: work_request.reason.|0|0" \
  "$(stops "$UP" '0093 stopped, nothing changed. These columns.*')|$(made)"
q -c "alter table work_request rename column why to reason" >/dev/null

echo "-- forward, twice; none of 0088 to 0092 is here"
connect $ASTRA $A chatgpt Astra; connect $GEM $A gemini Gemini; connect $OFF $A manual Offline; connect $BOT $B chatgpt Bot
q -c "update agent_connection set status='revoked', revoked_at=now() where id='$GEM'" -c "update agent_connection set status='unavailable' where id='$OFF'" >/dev/null
q -f "$UP" >/dev/null
check "it applies with 0087 the newest" "4|18|0" "$(made)|$(q -c "select count(*) from pg_class where relname in ('owner_ping','push_device','send_trace','send_trace_monitor')")"
check "no assistant of anyone is given his day by the migration" "0|6|never|never|never" "$(q -c "select (select count(*) from intake_grant) || '|' || (select count(*) from agent_connection) || '|' ||
  intake_day_of('$A','$CL') || '|' || intake_day_of('$A','$ASTRA') || '|' || intake_day_of('$B','$BOT')")"
check "so every one of them is blocked, his and another person's" '{"blocked": "day"}|{"blocked": "day"}|{"blocked": "day"}' \
  "$(as_user $A $SVC "select intake_rows('$A','$CL')")|$(as_user $A $SVC "select intake_rows('$A','$ASTRA')")|$(as_user $B $SVC "select intake_rows('$B','$BOT')")"
q -f "$UP" >/dev/null
check "running it twice is fine, and still gives nothing" "4|18|0" "$(made)|$(q -c "select count(*) from intake_grant")"
VERIFY="select (select count(*) from pg_class where relname in ('owner_clock','intake_section','intake_finding','intake_grant') and relkind = 'r' and relrowsecurity) as tables,
       (select count(*) from pg_policies where tablename in ('owner_clock','intake_section','intake_finding','intake_grant')) as policies,
       (select count(*) from pg_proc where proname like 'intake\_%' or proname = 'owner_clock_set') as functions,
       has_function_privilege('service_role', 'intake_rows(uuid,uuid)', 'execute') as gateway_reads,
       has_function_privilege('authenticated', 'intake_rows(uuid,uuid)', 'execute') as browser_reads,
       has_function_privilege('authenticated', 'intake_digest()', 'execute') as owner_reads,
       has_table_privilege('authenticated', 'intake_finding', 'select') as browser_table,
       (select count(*) from intake_grant where day = 'free') as given_his_day,
       (select count(*) from agent_connection) as assistants"
check "the verify query in the record reads as the record says" "4|0|18|t|f|t|f|0|6" "$(q -c "$VERIFY")"

echo "-- his day, turned on for one account by the ops script"
# The script as Alfred runs it: the one marked place filled in, in a copy that never reaches the repo.
mkdir "$tmp/ops"
day_on() { sed "s/PUT-HIS-SIGN-IN-EMAIL-HERE/$1/" "$OPS" > "$tmp/ops/day_on.sql"; q -f "$tmp/ops/day_on.sql" 2>&1 | tr '\n' ',' | sed 's/,$//'; }
day_off() { sed "s/PUT-HIS-SIGN-IN-EMAIL-HERE/$1/" "$OPS" > "$tmp/ops/day_on.sql"; stops "$tmp/ops/day_on.sql" 'intake_day_on stopped, nothing changed.*'; }
ghash() { q -c "select md5(coalesce(string_agg(connection_id::text || owner_id::text || day || set_at::text, ',' order by connection_id), '')) from intake_grant"; }
days() { q -c "select string_agg(c.display_name || ':' || intake_day_of(c.owner_id, c.id), ',' order by c.display_name) from agent_connection c where c.owner_id = '$1'"; }
check "the email is asked for in one place, and no real one is in the file" "1|0" "$(grep -o 'PUT-HIS-SIGN-IN-EMAIL-HERE' "$OPS" | wc -l | tr -d ' ')|$(grep -v 'PUT-HIS-SIGN-IN-EMAIL-HERE' "$OPS" | grep -c '[A-Za-z0-9]@[A-Za-z0-9]' || true)"
check "run as it sits in the repo it stops, and says what to do" "intake_day_on stopped, nothing changed. Put his sign-in email in the marked place at the top first." "$(stops "$OPS" 'intake_day_on stopped, nothing changed.*')"
check "and changes nothing, and prints nobody, even where the editor would run on past the error" "0|" "$(q -c "select count(*) from intake_grant")|$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -f "$OPS" 2>/dev/null | tr '\n' ',')"
check "an email nobody signs in with stops it, and changes nothing" "intake_day_on stopped, nothing changed. No account signs in with that email.|0" \
  "$(day_off nobody@example.test)|$(q -c "select count(*) from intake_grant")"
check "words that are no email stop it" "intake_day_on stopped, nothing changed. Put his sign-in email in the marked place at the top first.|0" \
  "$(day_off Dave)|$(q -c "select count(*) from intake_grant")"
q -c "insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'A@Example.Test')" >/dev/null
check "an email two accounts sign in with stops it, and changes nothing" "intake_day_on stopped, nothing changed. 2 accounts sign in with that email, and it must be exactly one.|0" \
  "$(day_off $A_MAIL)|$(q -c "select count(*) from intake_grant")"
q -c "delete from auth.users where id = '00000000-0000-0000-0000-0000000000a9'" >/dev/null
check "with his email it prints each assistant he has, and its day" "Astra|free,Claude|free,Offline|free" "$(day_on $A_MAIL)"
check "his assistants have his day, and the one he removed has nothing" "Astra:free,Claude:free,Gemini:never,Offline:free|0" "$(days $A)|$(q -c "select count(*) from intake_grant where connection_id = '$GEM'")"
check "every row it wrote is his own" "3|3" "$(q -c "select count(*) || '|' || count(*) filter (where g.owner_id = '$A' and c.owner_id = '$A') from intake_grant g join agent_connection c on c.id = g.connection_id")"
check "another person's are all still never" "Bot:never,Pasted context:never|0" "$(days $B)|$(q -c "select count(*) from intake_grant where owner_id = '$B'")"
check "and still blocked, while his are handed his day" '{"blocked": "day"}|1|1' "$(as_user $B $SVC "select intake_rows('$B','$BOT')")|$(j version "$(as_user $A $SVC "select intake_rows('$A','$CL')")")|$(j version "$(as_user $A $SVC "select intake_rows('$A','$ASTRA')")")"
G1=$(ghash)
check "running it twice changes nothing, the time each was set included" "Astra|free,Claude|free,Offline|free|same" "$(day_on $A_MAIL)|$([ "$(ghash)" = "$G1" ] && echo same)"
check "the email is read whatever its capitals" "Astra|free,Claude|free,Offline|free|same" "$(day_on A@EXAMPLE.TEST)|$([ "$(ghash)" = "$G1" ] && echo same)"
as_user $A $AUTH "select intake_grant_set('$ASTRA','never')" >/dev/null
check "a never he set by hand stays never on a later run" "Astra|never,Claude|free,Offline|free|never" "$(day_on $A_MAIL)|$(q -c "select intake_day_of('$A','$ASTRA')")"
connect $LATE $A manual Latecomer
check "a later run does give it to one he added since, which is why it is run once" "Astra|never,Claude|free,Latecomer|free,Offline|free" "$(day_on $A_MAIL)"
q -c "delete from agent_connection where id = '$LATE'" >/dev/null
as_user $A $AUTH "select intake_grant_set('$ASTRA','free')" >/dev/null
check "another person turns theirs on with their own hand" '{"ok": true, "day": "free"}|Bot:free,Pasted context:never' "$(as_user $B $AUTH "select intake_grant_set('$BOT','free')")|$(days $B)"
connect $NEW $A claude Newcomer

echo "-- his things, laid down"
D() { q -c "select ((now() at time zone 'UTC')::date + ($1))::text"; }
AREA_P=$(id 1); AREA_O=$(id 2); AREA_S=$(id 3); PROJ_P=$(id 4); PROJ_O=$(id 5)
T_OPEN=$(id 10); T_DONE=$(id 11); T_BILL=$(id 12); T_BILLNULL=$(id 13); R_DONE=$(id 14); R_FAKE=$(id 15); R_OPEN=$(id 16)
E_FAR=$(id 20); E_NEAR=$(id 21); E_YEST=$(id 22); E_OLD=$(id 23); E_TWO=$(id 24); E_THREE=$(id 25); E_REC=$(id 26); E_REC_OVER=$(id 27)
E_REC_OPEN=$(id 28); E_REC_BADUNTIL=$(id 29); E_BAD=$(id 30); E_BAD2=$(id 31); E_BAD3=$(id 32); E_NODATE=$(id 33); E_RECNONE=$(id 34)
T_PRIV=$(id 40); E_PRIV=$(id 41); T_PROJ=$(id 42); T_EVT=$(id 43); T_EXTRA=$(id 44); T_TAGS=$(id 45); T_CATIDS=$(id 46); E_PPROJ=$(id 47)
T_EVT2=$(id 48); T_UP=$(id 49); T_STR=$(id 50); T_OPENAREA=$(id 51)
NOTE=$(id 60); GOAL=$(id 61); W_OPEN=$(id 70); W_NOSTAT=$(id 71); W_DONE=$(id 72)
FIX_TASK=20000000-0000-0000-0000-00000000000a; FIX_PROJ=10000000-0000-0000-0000-00000000000a; B_TASK=20000000-0000-0000-0000-00000000000b
UPPER_P=$(echo "$AREA_P" | tr a-f A-F)
q >/dev/null <<SQL
insert into item (id, owner_id, entity_type, data) values
  ('$AREA_P','$A','category','{"name":"ZZSECRET Private","private":true}'),
  ('$AREA_O','$A','category','{"name":"Open","private":false}'),
  ('$AREA_S','$A','category','{"name":"ZZSECRET Private In A String","private":"true"}'),
  ('$PROJ_P','$A','project','{"title":"ZZSECRET project","category":"$AREA_P"}'),
  ('$PROJ_O','$A','project','{"title":"ZZSECRET open project title","category":"$AREA_O"}'),
  ('$T_OPEN','$A','task','{"text":"Call the plumber","category":"$AREA_O","done":false,"due":"$(D 0)","priority":"high","projectId":"$PROJ_O","slips":2,
     "recurrence":"weekly","lastDone":"$(D -7)","secretNote":"ZZSECRET","notes":"ZZSECRET notes","steps":[{"text":"ZZSECRET step"}],"personId":"ZZSECRET-person",
     "blockedBy":{"what":"ZZSECRET what","since":"$(D -3)","taskId":"ZZSECRET-id"},"goalId":"ZZSECRET-goal","fromThread":"ZZSECRET-thread"}'),
  ('$T_DONE','$A','task','{"text":"Done already","category":"","done":true}'),
  ('$T_BILL','$A','task','{"text":"ZZSECRET rent","category":"","done":false,"bill":{"amountCents":120000}}'),
  ('$T_BILLNULL','$A','task','{"text":"Was once a bill","category":"","done":false,"bill":null}'),
  ('$R_DONE','$A','task','{"text":"Take the bins out","category":"$AREA_O","done":true,"due":"$(D 0)","notes":"ZZSECRET",
     "reminder":{"time":"07:30","days":[1,4],"lastDone":"$(D -4)","snoozedTo":"08:00","snoozeDate":"$(D 0)","scheduleKind":"timed","startDate":"$(D -30)",
       "repeat":{"every":"week"},"paused":false,"skippedDates":["$(D -1)"],"movedTimes":{"$(D 1)":"09:00"},"extraDates":["$(D 2)"],"tz":"America/New_York",
       "linkedItem":{"id":"ZZSECRET"},"followUp":{"text":"ZZSECRET"},"contextTrigger":{"where":"ZZSECRET"},"onMiss":"nag","doneCount":9}}'),
  ('$R_FAKE','$A','task','{"text":"Reminder is only a word here","category":"","done":true,"reminder":"yes"}'),
  ('$R_OPEN','$A','task','{"text":"Water the plants","category":"","done":false,"reminder":{"time":"18:00"}}'),
  ('$E_FAR','$A','event','{"title":"Two weeks out","date":"$(D 14)","start":"10:00","category":""}'),
  ('$E_NEAR','$A','event','{"title":"Dentist","date":"$(D 1)","start":"10:00","end":"11:00","category":"$AREA_O","location":"Main St","travelMin":20,"bufferMin":10,
     "zone":"America/New_York","notes":"ZZSECRET","attendees":[{"email":"ZZSECRET@example.test"}],"url":"https://ZZSECRET.example","personId":"ZZSECRET","gcalId":"ZZSECRET"}'),
  ('$E_YEST','$A','event','{"title":"Yesterday","date":"$(D -1)","start":"09:00","category":""}'),
  ('$E_OLD','$A','event','{"title":"Two days ago","date":"$(D -2)","start":"09:00","category":""}'),
  ('$E_TWO','$A','event','{"title":"In two days","date":"$(D 2)","start":"09:00","category":""}'),
  ('$E_THREE','$A','event','{"title":"In three days","date":"$(D 3)","start":"09:00","category":""}'),
  ('$E_REC','$A','event','{"title":"Practice","date":"$(D -400)","start":"17:00","category":"","recurrence":"weekly","days":[2,4],"interval":1,"exdates":["$(D -7)"]}'),
  ('$E_REC_OVER','$A','event','{"title":"A season that ended","date":"$(D -400)","start":"17:00","category":"","recurrence":"weekly","until":"$(D -10)"}'),
  ('$E_REC_OPEN','$A','event','{"title":"A season still on","date":"$(D -400)","start":"17:00","category":"","recurrence":"daily","until":"$(D 30)"}'),
  ('$E_REC_BADUNTIL','$A','event','{"title":"Until is not a day","date":"$(D -400)","start":"17:00","category":"","recurrence":"monthly","until":"soon"}'),
  ('$E_BAD','$A','event','{"title":"Date is a word","date":"tomorrow","start":"09:00","category":""}'),
  ('$E_BAD2','$A','event','{"title":"Date is not a real day","date":"2026-02-31","start":"09:00","category":""}'),
  ('$E_BAD3','$A','event','{"title":"Date is a number","date":5,"start":"09:00","category":""}'),
  ('$E_NODATE','$A','event','{"title":"No date at all","start":"09:00","category":""}'),
  ('$E_RECNONE','$A','event','{"title":"Repeats none, long ago","date":"$(D -90)","start":"09:00","category":"","recurrence":"none"}'),
  ('$T_PRIV','$A','task','{"text":"ZZSECRET in the private area","category":"$AREA_P","done":false}'),
  ('$E_PRIV','$A','event','{"title":"ZZSECRET private event","date":"$(D 0)","start":"09:00","category":"$AREA_P"}'),
  ('$T_PROJ','$A','task','{"text":"ZZSECRET on the private project","category":"","done":false,"projectId":"$PROJ_P"}'),
  ('$T_EVT','$A','task','{"text":"ZZSECRET for the private event","category":"","done":false,"eventId":"$E_PRIV"}'),
  ('$T_EXTRA','$A','task','{"text":"ZZSECRET by an extra area","category":"$AREA_O","done":false,"extraCategories":["$AREA_O","$AREA_P"]}'),
  ('$T_TAGS','$A','task','{"text":"ZZSECRET by a tag","category":"","done":false,"tags":["$AREA_P"]}'),
  ('$T_CATIDS','$A','task','{"text":"ZZSECRET by categoryIds","category":"","done":false,"categoryIds":["$AREA_P"]}'),
  ('$E_PPROJ','$A','event','{"title":"ZZSECRET event on the private project","date":"$(D -30)","start":"09:00","category":"","recurrence":"weekly","projectId":"$PROJ_P"}'),
  ('$T_EVT2','$A','task','{"text":"ZZSECRET for the event on the private project","category":"","done":false,"eventId":"$E_PPROJ"}'),
  ('$T_UP','$A','task','{"text":"ZZSECRET with the id in capitals","category":"$UPPER_P","done":false}'),
  ('$T_STR','$A','task','{"text":"ZZSECRET in the area marked with a string","category":"$AREA_S","done":false}'),
  ('$T_OPENAREA','$A','task','{"text":"In the open area","category":"$AREA_O","done":false,"extraCategories":["$AREA_O"],"tags":["home"]}'),
  ('$NOTE','$A','note','{"title":"ZZSECRET note","text":"ZZSECRET body"}'),
  ('$GOAL','$A','goal','{"title":"ZZSECRET goal","tags":["$AREA_O"]}'),
  ('$W_OPEN','$A','waiting','{"title":"Refund from the airline","waitingFor":"A refund","counterpartyDisplay":"Delta","status":"open","startedAt":"$(D -9)","followUpOn":"$(D 1)",
     "contactId":"ZZSECRET","sourceEvidenceId":"ZZSECRET","threadId":"ZZSECRET","account":"ZZSECRET@example.test","resolutionNote":"ZZSECRET"}'),
  ('$W_NOSTAT','$A','waiting','{"title":"No status written","waitingFor":"A reply","counterpartyDisplay":"Sam","startedAt":"$(D -2)"}'),
  ('$W_DONE','$A','waiting','{"title":"Came through","waitingFor":"A reply","counterpartyDisplay":"Sam","status":"resolved","startedAt":"$(D -20)"}');
SQL
rows() { as_user $A $SVC "select intake_rows('$A','${1:-$CL}')"; }
answer() { as_user ${7:-$A} $SVC "select intake_answer('${7:-$A}','$1','$2','$3','$4',${5:-null},${6:-null})"; }
frow() { q -c "select disposition || '|' || by_name || '|' || rev || '|' || coalesce(reason, '') from intake_finding where owner_id = '${2:-$A}' and key = '$1'"; }
digest() { as_user ${1:-$A} $AUTH "select intake_digest()"; }
raised() { python3 -c "import json,sys; print(','.join(r['key'][-3:] for r in json.loads(sys.argv[1])['raised']))" "$1"; }
# every row of item, whole; and the same without the three rows this script itself edits on the way
ihash() { q -c "select md5(coalesce(string_agg(i::text, '|' order by i.id), '')) from item i"; }
khash() { q -c "select md5(coalesce(string_agg(i::text, '|' order by i.id), '')) from item i where i.id not in ('$AREA_P','$T_OPEN','$FIX_TASK')"; }
same() { [ "$(ihash)" = "$1" ] && echo same || echo changed; }
whash() { q -c "select md5((select coalesce(string_agg(x::text, '|' order by x.id), '') from work_question x) || (select coalesce(string_agg(x::text, '|' order by x.id), '') from work_request x)
  || (select coalesce(string_agg(x::text, '|' order by x.id), '') from agent_flag x) || (select coalesce(string_agg(x::text, '|' order by x.id), '') from work_item x))"; }
K0=$(khash)

echo "-- who is refused, and how it is said"
check "an assistant nobody knows: the refusal, unchanged" '{"error": "SCOPE_DENIED"}' "$(rows 50000000-0000-0000-0000-0000000000ff)"
check "another person's assistant" '{"error": "SCOPE_DENIED"}' "$(rows $BOT)"
check "one that is not connected" '{"error": "SCOPE_DENIED"}' "$(rows $OFF)"
check "one he removed" '{"error": "CONNECTION_REVOKED"}' "$(rows $GEM)"
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":false}' where id = '$A'" >/dev/null
check "AI off by the admin" '{"error": "ADMIN_AI_DISABLED"}' "$(rows)"
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = '$A'" >/dev/null
as_user $A $AUTH "select agent_hub_set('$ASTRA','{\"every\":\"none\"}','UTC','{\"read\":\"never\"}')" >/dev/null
check "read is never: blocked, and no rows at all" '{"blocked": "read"}' "$(rows $ASTRA)"
check "a new assistant has not been given his day: blocked, and no rows" '{"blocked": "day"}' "$(rows $NEW)"
as_user $A $AUTH "select intake_grant_set('$ASTRA','never')" >/dev/null
check "read never and day never: read is said, it is checked first" '{"blocked": "read"}' "$(rows $ASTRA)"
as_user $A $AUTH "select intake_grant_set('$ASTRA','free')" >/dev/null
as_user $A $AUTH "select agent_hub_set('$ASTRA','{\"every\":\"none\"}','UTC','{}')" >/dev/null

echo "-- the rows: what is in and what is out"
R=$(rows)
check "the top of it" "answers,as_of,items,more,section,timezone,version,waiting,zone_from|1|false" "$(keys "$R")|$(j version "$R")|$(j more "$R")"
check "an open task is in, as a task" "task" "$(it "$R" $T_OPEN)"
check "each row is its id, type, revision, time and data" "data,id,rev,type,updated_at" "$(python3 -c "import json,sys; print(','.join(sorted(json.loads(sys.argv[1])['items'][0])))" "$R")"
check "the revision is the row's own updated_at, in microseconds" "$(q -c "select (extract(epoch from updated_at) * 1000000)::bigint from item where id = '$T_OPEN'")" "$(it "$R" $T_OPEN rev)"
check "a done task is out" "out" "$(it "$R" $T_DONE)"
check "a bill is out" "out" "$(it "$R" $T_BILL)"
check "a task whose bill is empty is a task" "task" "$(it "$R" $T_BILLNULL)"
check "a reminder comes as a reminder even when it is done" "reminder|true" "$(it "$R" $R_DONE)|$(it "$R" $R_DONE data.done)"
check "and an open one" "reminder" "$(it "$R" $R_OPEN)"
check "a done task that only says reminder in a word is out" "out" "$(it "$R" $R_FAKE)"
check "an event two weeks out is out" "out" "$(it "$R" $E_FAR)"
check "tomorrow's is in; yesterday's and the one in two days are the edges" "event|event|event" "$(it "$R" $E_NEAR)|$(it "$R" $E_YEST)|$(it "$R" $E_TWO)"
check "two days ago and three days out are out" "out|out" "$(it "$R" $E_OLD)|$(it "$R" $E_THREE)"
check "one that repeats is in however old its first day" "event" "$(it "$R" $E_REC)"
check "unless its last day has passed" "out" "$(it "$R" $E_REC_OVER)"
check "a last day still ahead is in, and one that cannot be read does not hide it" "event|event" "$(it "$R" $E_REC_OPEN)|$(it "$R" $E_REC_BADUNTIL)"
check "repeats none is one day like any other" "out" "$(it "$R" $E_RECNONE)"
check "a date that is a word, not a real day, a number, or missing: skipped, never an error" "out|out|out|out" "$(it "$R" $E_BAD)|$(it "$R" $E_BAD2)|$(it "$R" $E_BAD3)|$(it "$R" $E_NODATE)"
check "what he is waiting on: open, or no status written; not resolved" "waiting|waiting|out" "$(it "$R" $W_OPEN)|$(it "$R" $W_NOSTAT)|$(it "$R" $W_DONE)"
check "notes, goals, projects and areas are not rows" "out|out|out|out|out" "$(it "$R" $NOTE)|$(it "$R" $GOAL)|$(it "$R" $PROJ_O)|$(it "$R" $FIX_PROJ)|$(it "$R" $AREA_O)"
check "the fixture's own open task is in; another person's is not" "task|out" "$(it "$R" $FIX_TASK)|$(it "$R" $B_TASK)"
check "exactly these and no others" "14" "$(keys "$(j items "$R")")"
check "newest change first" "t" "$(python3 -c "import json,sys; u=[i['updated_at'] for i in json.loads(sys.argv[1])['items']]; print('t' if u==sorted(u,reverse=True) else 'f')" "$R")"

echo "-- private areas"
check "a task in a private area is hidden" "out" "$(it "$R" $T_PRIV)"
check "and an event in one" "out" "$(it "$R" $E_PRIV)"
check "and a task on a project in one" "out" "$(it "$R" $T_PROJ)"
check "and a task on a hidden event" "out" "$(it "$R" $T_EVT)"
check "an extra area counts" "out" "$(it "$R" $T_EXTRA)"
check "so do tags and categoryIds" "out|out" "$(it "$R" $T_TAGS)|$(it "$R" $T_CATIDS)"
check "an event on a private project, and the task that hangs off it" "out|out" "$(it "$R" $E_PPROJ)|$(it "$R" $T_EVT2)"
check "the id in capitals, and an area marked private with a string" "out|out" "$(it "$R" $T_UP)|$(it "$R" $T_STR)"
check "an open area, an extra open area and a tag that is a word hide nothing" "task" "$(it "$R" $T_OPENAREA)"
q -c "update item set data = data || '{\"private\":false}' where id = '$AREA_P'" >/dev/null
check "the switch turned off is the unlock: all seven of that area's come back" "task|event|task|task|task|event|task" \
  "$(R2=$(rows); echo "$(it "$R2" $T_PRIV)|$(it "$R2" $E_PRIV)|$(it "$R2" $T_PROJ)|$(it "$R2" $T_EVT)|$(it "$R2" $T_EXTRA)|$(it "$R2" $E_PPROJ)|$(it "$R2" $T_EVT2)")"
q -c "update item set data = data || '{\"private\":true}' where id = '$AREA_P'" >/dev/null
R=$(rows)

echo "-- the whitelist"
check "a task's fields, and nothing else" "blockedBy,category,due,lastDone,priority,projectId,recurrence,slips,text" "$(keys "$(it "$R" $T_OPEN data)")"
check "of what blocks it, only since when" "{\"since\": \"$(D -3)\"}" "$(it "$R" $T_OPEN data.blockedBy)"
check "a key that is not on the record is not made up" "category,text" "$(keys "$(it "$R" $FIX_TASK data)")"
check "a reminder's fields" "category,done,reminder,text" "$(keys "$(it "$R" $R_DONE data)")"
check "and its reminder's" "days,extraDates,lastDone,movedTimes,paused,repeat,scheduleKind,skippedDates,snoozeDate,snoozedTo,startDate,time,tz" "$(keys "$(it "$R" $R_DONE data.reminder)")"
check "an event's fields" "bufferMin,category,date,end,location,start,title,travelMin,zone" "$(keys "$(it "$R" $E_NEAR data)")"
check "a repeating event's" "category,date,days,exdates,interval,recurrence,start,title" "$(keys "$(it "$R" $E_REC data)")"
check "a waiting row's fields" "counterpartyDisplay,followUpOn,startedAt,title,waitingFor" "$(keys "$(it "$R" $W_OPEN data)")"
check "the values are his, untouched" "Call the plumber|high|2|Main St|20|Delta" "$(it "$R" $T_OPEN data.text)|$(it "$R" $T_OPEN data.priority)|$(it "$R" $T_OPEN data.slips)|$(it "$R" $E_NEAR data.location)|$(it "$R" $E_NEAR data.travelMin)|$(it "$R" $W_OPEN data.counterpartyDisplay)"
check "the planted secret, the note, the bill and every private word: 22 records carry the mark, and none of it is in what is handed over" "22|0" \
  "$(q -c "select count(*) from item where owner_id = '$A' and data::text like '%ZZSECRET%'")|$(echo "$R" | grep -o ZZSECRET | wc -l | tr -d ' ')"

echo "-- what waits on him"
ask() { j question_id "$(q -c "select continuity_ask('$A','$CL','{\"question\":\"$1\",\"decision_maker\":\"${2:-dave}\",\"alternatives\":[{\"key\":\"a\",\"label\":\"One\"},{\"key\":\"b\",\"label\":\"Two\"}]}')")"; }
req() { j id "$(q -c "select continuity_request('$A','$CL','{\"request_id\":\"$1\",\"operation\":\"${3:-task.create}\",\"payload\":$2,\"reason\":\"${4:-Because}\"}')")"; }
flag() { q -c "select jarvis_flag_raise('$A','$1','$2',null,'$CL','For agents only: ZZSECRET detail words.')"; }
LONG=$(python3 -c "print('Which of these   goes first, and why, ' + 'x' * 300)")
Q1=$(ask "$LONG"); Q2=$(ask "Which wording do the receipts use?" Astra)
R1=$(req in-1 '{"text":"Draft the Q1 plan"}'); R2=$(req in-2 '{"decision":"Cap the trip at 2400"}' decision.capture "Why this one")
R3=$(req in-3 '{"text":"Declined already"}'); q -c "update work_request set status = 'declined', decided_at = now() where id = '$R3'" >/dev/null
F1=$(flag stalled job-1); F2=$(flag unacknowledged "$CL/")
# 0091 is what names the send trace's kinds; here its flag is put in by lifting the list for one row, and the list is put back after
KINDS=$(q -c "select pg_get_constraintdef(oid) from pg_constraint where conname = 'agent_flag_kind_check'")
q -c "alter table agent_flag drop constraint agent_flag_kind_check" >/dev/null
F3=$(flag send_stuck trace-1); F4=$(flag stalled job-2); q -c "update agent_flag set resolved_at = now() where id = '$F4'" >/dev/null
R=$(rows)
check "a question that waits on him" "question|160" "$(wt "$R" question:$Q1)|$(wt "$R" question:$Q1 title | tr -d '\n' | wc -c | tr -d ' ')"
check "its title is one line, cut" "Which of these goes first, and why, xx" "$(wt "$R" question:$Q1 title | cut -c1-38)"
check "a question for somebody else is not his" "out" "$(wt "$R" question:$Q2)"
check "a request for his OK, by what is asked" "request|Draft the Q1 plan" "$(wt "$R" request:$R1)|$(wt "$R" request:$R1 title)"
check "a decision by its own words" "Cap the trip at 2400" "$(wt "$R" request:$R2 title)"
check "a request already decided is out" "out" "$(wt "$R" request:$R3)"
check "trouble, by its kind" "flag|stalled" "$(wt "$R" flag:$F1)|$(wt "$R" flag:$F1 title)"
check "an unconfirmed message, the send trace's flag and a flag that is cleared are out" "out|out|out" "$(wt "$R" flag:$F2)|$(wt "$R" flag:$F3)|$(wt "$R" flag:$F4)"
check "four in all, each with its key, kind, revision, time and title" "4|at,key,kind,rev,title" "$(keys "$(j waiting "$R")")|$(keys "$(j waiting.0 "$R")")"
check "the flag's words for agents are not handed over" "0" "$(echo "$R" | grep -o ZZSECRET | wc -l | tr -d ' ')"
q -c "delete from agent_flag where id = '$F3'" -c "alter table agent_flag add constraint agent_flag_kind_check $KINDS" >/dev/null

echo "-- his clock"
check "no zone anywhere: none is handed over" "|" "$(j timezone "$R")|$(j zone_from "$R")"
as_user $A $AUTH "select agent_hub_set('$CL','{\"every\":\"none\"}','UTC','{}')" >/dev/null
R=$(rows)
check "only the default UTC exists: still none, it is nobody's word" "UTC||" "$(q -c "select timezone from agent_checkin where connection_id = '$CL'")|$(j timezone "$R")|$(j zone_from "$R")"
as_user $A $AUTH "select agent_hub_set('$CL','{\"every\":\"none\"}','America/New_York','{}')" >/dev/null
R=$(rows)
check "the zone he set for this assistant is used, and said to be the assistant's" "America/New_York|assistant" "$(j timezone "$R")|$(j zone_from "$R")"
check "another assistant does not borrow it" "|" "$(R2=$(rows $ASTRA); echo "$(j timezone "$R2")|$(j zone_from "$R2")")"
check "a zone that does not exist is refused" '{"ok": false, "error": "INVALID_PAYLOAD"}' "$(as_user $A $AUTH "select owner_clock_set('Mars/Olympus')")"
check "so are none, an empty one, and the server's own stand-ins" "INVALID_PAYLOAD|INVALID_PAYLOAD|INVALID_PAYLOAD|INVALID_PAYLOAD" \
  "$(j error "$(as_user $A $AUTH "select owner_clock_set(null)")")|$(j error "$(as_user $A $AUTH "select owner_clock_set('')")")|$(j error "$(as_user $A $AUTH "select owner_clock_set('localtime')")")|$(j error "$(as_user $A $AUTH "select owner_clock_set('posix/Europe/London')")")"
check "nothing was kept from those" "0" "$(q -c "select count(*) from owner_clock")"
check "his own zone is kept" '{"ok": true}' "$(as_user $A $AUTH "select owner_clock_set('Europe/London')")"
R=$(rows)
check "and his wins over the assistant's" "Europe/London|owner" "$(j timezone "$R")|$(j zone_from "$R")"
check "for every assistant of his" "Europe/London|owner" "$(R2=$(rows $ASTRA); echo "$(j timezone "$R2")|$(j zone_from "$R2")")"
as_user $A $AUTH "select owner_clock_set('America/Chicago')" >/dev/null
check "setting it again replaces it: one row, his" "1|America/Chicago" "$(q -c "select count(*) || '|' || max(timezone) from owner_clock where owner_id = '$A'")"
as_user $B $AUTH "select owner_clock_set('Asia/Tokyo')" >/dev/null
check "another person's is their own" "America/Chicago|Asia/Tokyo|owner" "$(j timezone "$(rows)")|$(RB=$(as_user $B $SVC "select intake_rows('$B','$BOT')"); echo "$(j timezone "$RB")|$(j zone_from "$RB")")"

echo "-- the cap"
q -c "insert into item (owner_id, entity_type, data) select '$A', 'task', jsonb_build_object('text', 'Filler ' || g, 'category', '', 'done', false) from generate_series(1, 1490) g" >/dev/null
check "1504 rows fit the query, 1500 are handed over, and it says there is more" "1500|true" "$(as_user $A $SVC "select jsonb_array_length(r->'items') || '|' || (r->>'more') from (select intake_rows('$A','$CL') r) x")"
q -c "delete from item where owner_id = '$A' and data->>'text' like 'Filler %' and id in (select id from item where data->>'text' like 'Filler %' order by id limit 4)" >/dev/null
check "at exactly 1500 nothing is cut and it does not say more" "1500|false" "$(as_user $A $SVC "select jsonb_array_length(r->'items') || '|' || (r->>'more') from (select intake_rows('$A','$CL') r) x")"
q -c "delete from item where owner_id = '$A' and data->>'text' like 'Filler %'" >/dev/null
check "it reads only: it runs where nothing may be written" "14" "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $SVC" -c "select set_config('request.jwt.claims', '{\"sub\":\"$A\",\"role\":\"$SVC\"}', false)" \
  -c "begin transaction read only" -c "select jsonb_array_length(intake_rows('$A','$CL')->'items')" -c "commit" 2>&1 | tail -1)"

echo "-- his switch for the day"
I1=$(ihash); W1=$(whash)
check "after every read so far his things are as they were laid down, byte for byte" "$K0" "$(khash)"
check "his assistants have his day by his order, and another person's only the one they turned on" "free|free|free|never" "$(q -c "select intake_day_of('$A','$CL') || '|' || intake_day_of('$A','$ASTRA') || '|' || intake_day_of('$B','$BOT') || '|' || intake_day_of('$B','$BPASTE')")"
check "one added since has not, and cannot answer either" '{"blocked": "day"}|{"error": "POLICY_NEVER"}' "$(rows $NEW)|$(answer $NEW task:$T_OPEN 1 looking)"
check "but may still write its own lines: that reads nothing" '{"ok": true, "lines": 1}' "$(as_user $A $SVC "select intake_section_set('$A','$NEW',array['Nothing from me yet'])")"
G=$(digest)
check "his digest draws the switch for each assistant he has, never where there is no row" "Astra:free,Claude:free,Newcomer:never,Offline:free" \
  "$(python3 -c "import json,sys; print(','.join(g['name']+':'+g['day'] for g in json.loads(sys.argv[1])['grants']))" "$G")"
check "each with its connection" "connection,day,name|$NEW" "$(keys "$(j grants.2 "$G")")|$(j grants.2.connection "$G")"
check "another person cannot turn it on" '{"ok": false, "error": "NOT_FOUND"}|never' "$(as_user $B $AUTH "select intake_grant_set('$NEW','free')")|$(q -c "select intake_day_of('$A','$NEW')")"
check "a day that is not free or never is refused" "INVALID_PAYLOAD|INVALID_PAYLOAD|INVALID_PAYLOAD" \
  "$(j error "$(as_user $A $AUTH "select intake_grant_set('$NEW','ask')")")|$(j error "$(as_user $A $AUTH "select intake_grant_set('$NEW',null)")")|$(j error "$(as_user $A $AUTH "select intake_grant_set(null,'free')")")"
check "an assistant he removed cannot be given it" '{"ok": false, "error": "NOT_FOUND"}' "$(as_user $A $AUTH "select intake_grant_set('$GEM','free')")"
check "he turns it on" '{"ok": true, "day": "free"}' "$(as_user $A $AUTH "select intake_grant_set('$NEW','free')")"
check "and the rows come" "14" "$(keys "$(j items "$(rows $NEW)")")"
check "he turns it off, and it is blocked again" '{"ok": true, "day": "never"}|{"blocked": "day"}|{"error": "POLICY_NEVER"}' "$(as_user $A $AUTH "select intake_grant_set('$NEW','never')")|$(rows $NEW)|$(answer $NEW task:$T_OPEN 1 looking)"
check "one row for it, his" "1|$A" "$(q -c "select count(*) || '|' || max(owner_id::text) from intake_grant where connection_id = '$NEW'")"
as_user $A $AUTH "select intake_grant_set('$NEW','free')" >/dev/null
connect $D4 $A manual Fourth; as_user $A $AUTH "select intake_grant_set('$D4','free')" >/dev/null

echo "-- the answers: one assistant per finding"
K1=task:$T_OPEN; V1=$(it "$R" $T_OPEN rev); K2=reminder:$R_DONE; V2=$(it "$R" $R_DONE rev); K3=event:$E_NEAR; V3=$(it "$R" $E_NEAR rev)
check "the first answer wins" '{"ok": true, "key": "'$K1'", "disposition": "looking"}' "$(answer $CL $K1 $V1 looking)"
check "looking is held for thirty minutes" "t" "$(q -c "select (expires_at between now() + interval '29 minutes' and now() + interval '31 minutes')::text from intake_finding where key = '$K1'" | cut -c1)"
check "a second assistant on the same revision is refused and told who has it" '{"ok": false, "held_by": "Claude", "disposition": "looking"}' "$(answer $ASTRA $K1 $V1 raised "'Mine now'")"
check "and nothing changed" "looking|Claude|$V1|" "$(frow $K1)"
check "the same assistant may change its own answer" '{"ok": true, "key": "'$K1'", "disposition": "raised"}|raised|Claude|'$V1'|Due today and slipped twice' \
  "$(answer $CL $K1 $V1 raised "'Due today   and slipped
 twice '")|$(frow $K1)"
check "raised holds for good: nobody else raises it again" '{"ok": false, "held_by": "Claude", "disposition": "raised"}|{"ok": false, "held_by": "Claude", "disposition": "raised"}' \
  "$(answer $ASTRA $K1 $V1 raised)|$(answer $NEW $K1 $V1 handled)"
RA=$(rows $ASTRA); RC=$(rows)
check "every assistant sees the answer, and whose it is" "raised|Claude|false|true" "$(an "$RA" $K1)|$(an "$RA" $K1 by)|$(an "$RA" $K1 mine)|$(an "$RC" $K1 mine)"
check "an answer is its key, revision, what was said, by whom, and its times" "answered_at,by,disposition,expires_at,key,mine,rev,until" "$(keys "$(j answers.0 "$RA")")"
answer $CL $K2 $V2 looking >/dev/null
check "looking is held while its time runs" "false|looking" "$(j ok "$(answer $ASTRA $K2 $V2 handled)")|$(an "$(rows $ASTRA)" $K2)"
q -c "update intake_finding set expires_at = now() - interval '1 minute', answered_at = now() - interval '31 minutes' where key = '$K2'" >/dev/null
check "past its time it is no longer an answer" "out" "$(an "$(rows $ASTRA)" $K2)"
check "and another assistant can take it" '{"ok": true, "key": "'$K2'", "disposition": "handled"}|handled|Astra|'$V2'|' "$(answer $ASTRA $K2 $V2 handled)|$(frow $K2)"
check "handled completed nothing: the reminder is as it was" "true|$V2" "$(q -c "select data->>'done' from item where id = '$R_DONE'")|$(it "$(rows)" $R_DONE rev)"
UNTIL="now() + interval '1 hour'"
check "later needs its time" "until|until|until" "$(j detail "$(answer $CL $K3 $V3 later)")|$(j detail "$(answer $CL $K3 $V3 later null "now() - interval '1 minute'")")|$(j detail "$(answer $CL $K3 $V3 later null "now() + interval '31 days'")")"
check "thirty days out is the most" "true" "$(j ok "$(answer $CL $K3 $V3 later null "now() + interval '29 days 23 hours'")")"
check "later, with its time" "true|later" "$(j ok "$(answer $CL $K3 $V3 later "'After the weekend'" "$UNTIL")")|$(an "$(rows $ASTRA)" $K3)"
check "is held until then" '{"ok": false, "held_by": "Claude", "disposition": "later"}' "$(answer $ASTRA $K3 $V3 raised)"
q -c "update intake_finding set until = now() - interval '1 minute' where key = '$K3'" >/dev/null
check "a later whose time has passed is no longer an answer, and can be taken" "out|true|raised|Astra|$V3|" "$(an "$(rows $ASTRA)" $K3)|$(j ok "$(answer $ASTRA $K3 $V3 raised)")|$(frow $K3)"
check "a time given with any other answer is not kept" "|" "$(answer $ASTRA $K3 $V3 raised null "$UNTIL" >/dev/null; q -c "select coalesce(until::text, '') || '|' || coalesce(expires_at::text, '') from intake_finding where key = '$K3'")"
check "through every answer so far his things have not moved at all" "same" "$(same "$I1")"
q -c "update item set data = data || '{\"due\":\"$(D 1)\"}' where id = '$T_OPEN'" >/dev/null
V1B=$(it "$(rows)" $T_OPEN rev); I2=$(ihash)
check "the record changed, so its revision did" "t" "$([ "$V1B" != "$V1" ] && [ "$V1B" -gt "$V1" ] && echo t)"
check "a new revision is a new finding: it replaces, whoever held the old one" '{"ok": true, "key": "'$K1'", "disposition": "handled"}|handled|Astra|'$V1B'|' "$(answer $ASTRA $K1 $V1B handled)|$(frow $K1)"
check "any other revision replaces, an older one too: the revision is only compared, never ordered" "true|looking|Claude|$V1|" "$(j ok "$(answer $CL $K1 $V1 looking)")|$(frow $K1)"
answer $ASTRA $K1 $V1B handled >/dev/null
K4=waiting:$W_NOSTAT; V4=$(it "$R" $W_NOSTAT rev); K5=task:$T_OPENAREA; V5=$(it "$R" $T_OPENAREA rev); K6=event:$E_YEST; V6=$(it "$R" $E_YEST rev)
answer $CL $K4 $V4 not_mine >/dev/null; answer $CL $K5 $V5 unavailable "'Mail was down'" >/dev/null; answer $CL $K6 $V6 no_action "'It already happened'" >/dev/null
RA=$(rows $ASTRA)
check "not mine and unavailable are answers every assistant sees" "not_mine|false|unavailable|false" "$(an "$RA" $K4)|$(an "$RA" $K4 mine)|$(an "$RA" $K5)|$(an "$RA" $K5 mine)"
check "but they hold nobody: another assistant takes what one called not its own, or could not check" "true|handled|Astra|true|handled|Astra" \
  "$(j ok "$(answer $ASTRA $K4 $V4 handled)")|$(frow $K4 | cut -d'|' -f1,2)|$(j ok "$(answer $ASTRA $K5 $V5 handled)")|$(frow $K5 | cut -d'|' -f1,2)"
check "and once it is taken it is held like any other" '{"ok": false, "held_by": "Astra", "disposition": "handled"}' "$(answer $CL $K4 $V4 raised)"
check "no action and handled hold for good" '{"ok": false, "held_by": "Claude", "disposition": "no_action"}|{"ok": false, "held_by": "Astra", "disposition": "handled"}' "$(answer $ASTRA $K6 $V6 raised)|$(answer $NEW $K5 $V5 raised)"
check "one row per finding, always" "1|1|1" "$(q -c "select count(*) from intake_finding where key = '$K1'")|$(q -c "select count(*) from intake_finding where key = '$K2'")|$(q -c "select count(*) from intake_finding where key = '$K3'")"

echo "-- the answers: what is refused"
KW=waiting:$W_OPEN; VW=$(it "$R" $W_OPEN rev)
check "no action needs its reason" "reason|reason|reason" "$(j detail "$(answer $CL $KW $VW no_action)")|$(j detail "$(answer $CL $KW $VW no_action "'   '")")|$(j detail "$(answer $CL $KW $VW no_action "E' \n\t '")")"
check "so does unavailable" "reason" "$(j detail "$(answer $CL $KW $VW unavailable)")"
check "201 characters is too long" "reason" "$(j detail "$(answer $CL $KW $VW no_action "repeat('x', 201)")")"
check "200 is kept whole" "true|200" "$(j ok "$(answer $CL $KW $VW no_action "repeat('x', 200)")")|$(q -c "select length(reason) from intake_finding where key = '$KW'")"
check "the reason is one line, spaces closed up" "unavailable|Claude|$VW|Mail was down, could not check" "$(answer $CL $KW $VW unavailable "E'  Mail was down,\n\n could   not check  '" >/dev/null; frow $KW)"
check "the other answers need none" "true|true|true" "$(j ok "$(answer $CL $KW $VW not_mine)")|$(j ok "$(answer $CL $KW $VW handled)")|$(j ok "$(answer $CL $KW $VW raised)")"
U=$(id 99)
for bad in "task:xyz" "note:$U" "task:$(echo $U | tr a-f A-F)" "clash:$U" "clash:$U+" "task:$U " "$U" "task:$U+$U" ""; do
  check "a key like [$bad] is refused" '{"error": "INVALID_PAYLOAD", "detail": "key"}' "$(answer $CL "$bad" 1 looking)"
done
check "no key at all" "key" "$(j detail "$(as_user $A $SVC "select intake_answer('$A','$CL',null,'1','looking')")")"
for good in task reminder event waiting question request flag; do
  check "a $good key is taken" "true" "$(j ok "$(answer $CL "$good:$U" 1 looking)")"
done
check "and a clash of two" "true" "$(j ok "$(answer $CL "clash:$U+$(id 98)" "1+2" looking)")"
for bad in done Raised "" claimed; do
  check "an answer of [$bad] is refused" '{"error": "INVALID_PAYLOAD", "detail": "disposition"}' "$(answer $CL $KW $VW "$bad")"
done
check "no answer at all" "disposition" "$(j detail "$(as_user $A $SVC "select intake_answer('$A','$CL','$KW','$VW',null)")")"
check "a revision that is empty, has a space, or runs past 128" "rev|rev|rev|rev" "$(j detail "$(answer $CL $KW "" looking)")|$(j detail "$(answer $CL $KW "1 2" looking)")|$(j detail "$(answer $CL $KW "$(python3 -c "print('9'*129)")" looking)")|$(j detail "$(as_user $A $SVC "select intake_answer('$A','$CL','$KW',null,'looking')")")"
as_user $A $AUTH "select agent_hub_set('$ASTRA','{\"every\":\"none\"}','UTC','{\"read\":\"never\"}')" >/dev/null
check "read is never: no answer is taken" '{"error": "POLICY_NEVER"}' "$(answer $ASTRA task:$(id 97) 1 looking)"
as_user $A $AUTH "select agent_hub_set('$ASTRA','{\"every\":\"none\"}','UTC','{}')" >/dev/null
check "an assistant nobody knows, another person's, and one he removed" '{"error": "SCOPE_DENIED"}|{"error": "SCOPE_DENIED"}|{"error": "CONNECTION_REVOKED"}' \
  "$(answer 50000000-0000-0000-0000-0000000000ff task:$(id 97) 1 looking)|$(answer $BOT task:$(id 97) 1 looking)|$(answer $GEM task:$(id 97) 1 looking)"
check "none of those left a row" "0" "$(q -c "select count(*) from intake_finding where key = 'task:$(id 97)'")"
check "another person's answer on the same key is their own, and his is untouched" "true|handled|Bot|7||handled|Astra|$V1B|" "$(j ok "$(answer $BOT $K1 7 handled null null $B)")|$(frow $K1 $B)|$(frow $K1)"

echo "-- four at once"
for n in 1 2 3 4 5 6 7 8 9 10; do
  KR=task:$(id $((100 + n)))
  for c in $CL $ASTRA $NEW $D4; do (as_user $A $SVC "select intake_answer('$A','$c','$KR','1','raised','All four saw it')" > "$tmp/$n.$c") & done
  wait
done
check "ten findings, four assistants each at the same moment: each is raised once and refused three times" "10|10|30|0" \
  "$(q -c "select count(*) from intake_finding where reason = 'All four saw it'")|$(cat "$tmp"/*.* | grep -c '"ok": true')|$(cat "$tmp"/*.* | grep -c '"ok": false')|$(cat "$tmp"/*.* | grep -vc -e '"ok": true' -e '"ok": false' || true)"
check "and every one that lost was told the name of the one that won" "t" "$(python3 - "$tmp" "$DB" <<'PY'
import json, os, subprocess, sys
tmp, db = sys.argv[1], sys.argv[2]
names = {"50000000-0000-0000-0000-00000000000a": "Claude", "50000000-0000-0000-0000-0000000000a2": "Astra",
         "50000000-0000-0000-0000-0000000000a5": "Newcomer", "50000000-0000-0000-0000-0000000000a6": "Fourth"}
good = True
for n in range(1, 11):
    res = {c: json.loads(open(os.path.join(tmp, f"{n}.{c}")).read().strip()) for c in names}
    won = [names[c] for c, r in res.items() if r.get("ok") is True]
    lost = [r.get("held_by") for r in res.values() if r.get("ok") is False]
    kept = subprocess.run(["psql", "-qAt", "-d", db, "-c", f"select by_name from intake_finding where key = 'task:aaaaaaaa-0000-0000-0000-{100 + n:012d}'"],
                          capture_output=True, text=True).stdout.strip()
    good = good and len(won) == 1 and all(l == won[0] for l in lost) and kept == won[0]
print("t" if good else "f")
PY
)"

echo "-- his digest"
q -c "delete from intake_finding where reason = 'All four saw it' or key like '%:$U' or key like 'clash:%'" >/dev/null
check "not signed in as anyone: said, not empty" '{"error": "AUTH_REQUIRED"}' "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $AUTH" -c "select intake_digest()" 2>&1 | tail -1)"
G=$(digest)
check "it is what was raised, each assistant's lines, his switches, and whether it was cut" "grants,more,raised,sections|false" "$(keys "$G")|$(j more "$G")"
check "only what was raised: not handled, not looking, not unavailable" "2|event:$E_NEAR,waiting:$W_OPEN" "$(keys "$(j raised "$G")")|$(python3 -c "import json,sys; print(','.join(sorted(r['key'] for r in json.loads(sys.argv[1])['raised'])))" "$G")"
check "each line is its key, revision, who raised it, why, and when" "at,by,key,reason,rev" "$(keys "$(j raised.0 "$G")")"
check "another person sees none of his, and he none of theirs" "0|0" "$(keys "$(j raised "$(digest $B)")")|$(answer $BOT task:$B_TASK 3 raised "'For B only'" null $B >/dev/null; digest | grep -c 'For B only' || true)"
check "the other person's own is theirs" "1|Bot|For B only" "$(GB=$(digest $B); echo "$(keys "$(j raised "$GB")")|$(j raised.0.by "$GB")|$(j raised.0.reason "$GB")")"
answer $CL $K2 $V2 raised "'Done weeks ago and still on the list'" >/dev/null 2>&1 || true
check "Astra has that one, so Claude's raise was refused" "handled|Astra|$V2|" "$(frow $K2)"
KA=task:$FIX_TASK; VA=$(it "$R" $FIX_TASK rev); KB=task:$T_BILLNULL; VB=$(it "$R" $T_BILLNULL rev)
answer $CL $KA $VA raised "'No date and nobody on it'" >/dev/null; answer $ASTRA $KB $VB raised "'Sitting idle since it stopped being a bill'" >/dev/null
q -c "update intake_finding set answered_at = now() - interval '3 hours' where key = '$KB'" -c "update intake_finding set answered_at = now() - interval '2 hours' where key = '$KA'" \
  -c "update intake_finding set answered_at = now() - interval '1 hour' where key = '$K3'" >/dev/null
G=$(digest)
check "oldest first" "$KB|$KA|$K3|$KW" "$(j raised.0.key "$G")|$(j raised.1.key "$G")|$(j raised.2.key "$G")|$(j raised.3.key "$G")"
check "with who raised it and why" "Astra|Sitting idle since it stopped being a bill|$VB" "$(j raised.0.by "$G")|$(j raised.0.reason "$G")|$(j raised.0.rev "$G")"
check "reading it marks nothing, and it runs where nothing may be written" "0|4" "$(q -c "select count(*) from intake_finding where seen_at is not null or dismissed_at is not null")|$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $AUTH" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$A\",\"role\":\"$AUTH\"}', false)" -c "begin transaction read only" -c "select jsonb_array_length(intake_digest()->'raised')" -c "commit" 2>&1 | tail -1)"
IB=$(ihash)
check "he dismisses one" '{"ok": true}' "$(as_user $A $AUTH "select intake_digest_dismiss('$KA')")"
G=$(digest)
check "it is out of his digest" "3|$KB|$K3|$KW" "$(keys "$(j raised "$G")")|$(j raised.0.key "$G")|$(j raised.1.key "$G")|$(j raised.2.key "$G")"
check "and the task is exactly as it was: not done, not changed, not gone" "same|false|$VA" "$([ "$(ihash)" = "$IB" ] && echo same)|$(q -c "select data->>'done' from item where id = '$FIX_TASK'")|$(it "$(rows)" $FIX_TASK rev)"
check "the assistants still see it as raised, so nobody raises it a second time" "raised|false" "$(an "$(rows $ASTRA)" $KA)|$(j ok "$(answer $ASTRA $KA $VA raised)")"
check "the same raise sent again does not put it back, and keeps its first time" "true|3|t" "$(j ok "$(answer $CL $KA $VA raised "'No date and nobody on it'")")|$(keys "$(j raised "$(digest)")")|$(q -c "select (answered_at < now() - interval '1 hour')::text from intake_finding where key = '$KA'" | cut -c1)"
check "dismissing it twice is fine" '{"ok": true}' "$(as_user $A $AUTH "select intake_digest_dismiss('$KA')")"
check "an answer that becomes raised again brings it back" "true|true|4" "$(j ok "$(answer $CL $KA $VA handled)")|$(j ok "$(answer $CL $KA $VA raised "'Still nobody on it'")")|$(keys "$(j raised "$(digest)")")"
as_user $A $AUTH "select intake_digest_dismiss('$KA')" >/dev/null
check "through the refusals, the four at once, his digest and his dismissals, his things have not moved at all" "same" "$(same "$I2")"
q -c "update item set data = data || '{\"due\":\"$(D 0)\"}' where id = '$FIX_TASK'" >/dev/null
VA2=$(it "$(rows)" $FIX_TASK rev); I3=$(ihash)
check "and so does a raise on a new revision, from any assistant" "3|true|4|Astra" "$(keys "$(j raised "$(digest)")")|$(j ok "$(answer $ASTRA $KA $VA2 raised "'Due today now'")")|$(G=$(digest); echo "$(keys "$(j raised "$G")")|$(pick "$G" raised key $KA by)")"
check "what is not raised cannot be dismissed" '{"ok": false, "error": "NOT_FOUND"}|{"ok": false, "error": "NOT_FOUND"}' "$(as_user $A $AUTH "select intake_digest_dismiss('$K1')")|$(as_user $A $AUTH "select intake_digest_dismiss('task:$(id 97)')")"
check "nor another person's" '{"ok": false, "error": "NOT_FOUND"}|4' "$(as_user $B $AUTH "select intake_digest_dismiss('$KA')")|$(keys "$(j raised "$(digest)")")"
check "with the revision he was shown, a line that changed since stays up" '{"ok": false, "error": "NOT_FOUND"}|4|{"ok": true}|3' \
  "$(as_user $A $AUTH "select intake_digest_dismiss('$KA','$VA')")|$(keys "$(j raised "$(digest)")")|$(as_user $A $AUTH "select intake_digest_dismiss('$KA','$VA2')")|$(keys "$(j raised "$(digest)")")"
q -c "insert into intake_finding (owner_id, key, rev, connection_id, by_name, disposition, reason, answered_at)
  select '$A', 'event:' || gen_random_uuid(), '1', '$CL', 'Claude', 'raised', 'Bulk ' || g, now() - make_interval(mins => g) from generate_series(1, 48) g" >/dev/null
check "fifty at most, and it says when there are more" "50|true" "$(G=$(digest); echo "$(keys "$(j raised "$G")")|$(j more "$G")")"
q -c "delete from intake_finding where reason like 'Bulk %' and reason <> 'Bulk 1'" >/dev/null
check "fewer than that, and it does not" "4|false" "$(G=$(digest); echo "$(keys "$(j raised "$G")")|$(j more "$G")")"
q -c "delete from intake_finding where reason = 'Bulk 1'" >/dev/null

echo "-- each assistant's own lines"
sect() { as_user ${3:-$A} $SVC "select intake_section_set('${3:-$A}','$1',$2)"; }
check "six lines are kept" '{"ok": true, "lines": 6}' "$(sect $CL "array['One','Two','Three','Four','Five','Six']")"
check "seven are refused, and the six stand" '{"error": "INVALID_PAYLOAD", "detail": "lines"}|6' "$(sect $CL "array['1','2','3','4','5','6','7']")|$(q -c "select cardinality(lines) from intake_section where connection_id = '$CL'")"
check "a line of 161 is refused; 160 is kept" '{"error": "INVALID_PAYLOAD", "detail": "line"}|{"ok": true, "lines": 1}' "$(sect $CL "array[repeat('x', 161)]")|$(sect $CL "array[repeat('x', 160)]")"
check "an empty line, a missing one, two lines in one, no list, and a list of lists are refused" "line|line|line|lines|lines" \
  "$(j detail "$(sect $CL "array['Fine','   ']")")|$(j detail "$(sect $CL "array['Fine',null]")")|$(j detail "$(sect $CL "array[E'One\nTwo']")")|$(j detail "$(sect $CL "null")")|$(j detail "$(sect $CL "array[array['a'],array['b']]")")"
check "the whole list is replaced, each line trimmed" '{"ok": true, "lines": 2}|Bins are overdue since Monday;Nothing else from me' \
  "$(sect $CL "array['  Bins are overdue since Monday ','Nothing else from me']")|$(q -c "select array_to_string(lines, ';') from intake_section where connection_id = '$CL'")"
sect $ASTRA "array['Mail is quiet']" >/dev/null
check "an assistant is handed its own lines, and not another's" '["Bins are overdue since Monday", "Nothing else from me"]|["Mail is quiet"]' "$(j section "$(rows)")|$(j section "$(rows $ASTRA)")"
G=$(digest)
check "his digest has each assistant's lines, by name" "Astra:1,Claude:2,Newcomer:1" "$(python3 -c "import json,sys; print(','.join(s['name']+':'+str(len(s['lines'])) for s in json.loads(sys.argv[1])['sections']))" "$G")"
check "each with its connection" "connection,lines,name|$ASTRA|Mail is quiet" "$(keys "$(j sections.0 "$G")")|$(j sections.0.connection "$G")|$(j sections.0.lines.0 "$G")"
check "an empty list clears them" '{"ok": true, "lines": 0}|Astra:1,Claude:2' "$(sect $NEW "array[]::text[]")|$(python3 -c "import json,sys; print(','.join(s['name']+':'+str(len(s['lines'])) for s in json.loads(sys.argv[1])['sections']))" "$(digest)")"
check "another person's assistant cannot write into his, nor his into theirs" '{"error": "SCOPE_DENIED"}|{"error": "SCOPE_DENIED"}' "$(sect $BOT "array['x']")|$(sect $CL "array['x']" $B)"
check "nor one he removed" '{"error": "CONNECTION_REVOKED"}' "$(sect $GEM "array['x']")"
check "another person's digest has none of it" "0|1" "$(GB=$(digest $B); echo "$(keys "$(j sections "$GB")")|$(python3 -c "import json,sys; print(len([g for g in json.loads(sys.argv[1])['grants'] if g['name']=='Bot']))" "$GB")")"
q -c "update agent_connection set status = 'revoked', revoked_at = now() where id = '$D4'" >/dev/null
sect $ASTRA "array['Mail is quiet']" >/dev/null
sect $D4 "array['Still here']" >/dev/null 2>&1 || true
check "an assistant he removes goes from his digest, lines and switch" "0" "$(digest | grep -c Fourth || true)"

echo "-- nothing of his was touched"
check "through the rest, the lines and the switches too, his things have not moved at all" "same" "$(same "$I3")"
check "from first to last, every record but the three this script edited itself is byte for byte as it was laid down" "$K0" "$(khash)"
check "the questions, requests, flags and jobs are byte for byte the same" "$W1" "$(whash)"
check "nothing was completed, deleted or sent" "$(q -c "select count(*) from item") rows, 1 done task, 0 messages" \
  "$(q -c "select count(*) from item") rows, $(q -c "select count(*) from item where entity_type = 'task' and data->>'done' = 'true' and data->>'text' = 'Done already'") done task, $(q -c "select count(*) from agent_room_message") messages"

echo "-- who may call"
for fn in "intake_rows('$A','$CL')" "intake_answer('$A','$CL','task:$U','1','looking')" "intake_section_set('$A','$CL',array['x'])" \
          "intake_limits()" "intake_clean('x')" "intake_short('x', 3)" "intake_date('2026-01-01')" "intake_rev(now())" "intake_private('{}'::jsonb, '{}')" \
          "intake_pick('{}'::jsonb, '{}')" "intake_data('task', '{}'::jsonb)" "intake_live('raised', null, null)" "intake_holds('raised', null, null)" "intake_day_of('$A','$CL')"; do
  check "signed in cannot call $fn; nor can anyone not signed in" "42501|42501" "$(as_user_state $A $AUTH "select $fn")|$(as_user_state $A anon "select $fn")"
done
for t in owner_clock intake_section intake_finding intake_grant; do
  check "nor read or write $t" "42501|42501|42501|42501|42501" "$(as_user_state $A $AUTH "select * from $t")|$(as_user_state $A anon "select * from $t")|$(as_user_state $A $AUTH "delete from $t")|$(as_user_state $A $AUTH "update $t set owner_id = owner_id")|$(as_user_state $A anon "insert into $t default values")"
done
check "nor give an assistant his day by hand" "42501" "$(as_user_state $A $AUTH "insert into intake_grant (connection_id, owner_id, day) values ('$NEW','$A','free')")"
for fn in "owner_clock_set('Europe/London')" "intake_grant_set('$CL','free')" "intake_digest()" "intake_digest_dismiss('$KA')" "intake_digest_dismiss('$KA','1')"; do
  check "not signed in cannot call $fn, and neither can the server as him" "42501|42501" "$(as_user_state $A anon "select $fn")|$(as_user_state $A $SVC "select $fn")"
done
for fn in "intake_limits()" "intake_private('{}'::jsonb, '{}')" "intake_data('task', '{}'::jsonb)" "intake_day_of('$A','$CL')"; do
  check "the gateway has no use for $fn and cannot call it" "42501" "$(as_user_state $A $SVC "select $fn")"
done
for fn in "intake_rows('$A','$CL')" "intake_answer('$A','$CL','task:$U','1','looking')" "intake_section_set('$A','$CL',array['x'])"; do
  check "the gateway can call $fn" "ok" "$(as_user_state $A $SVC "select $fn")"
done
for fn in "owner_clock_set('Europe/London')" "intake_grant_set('$CL','free')" "intake_digest()" "intake_digest_dismiss('$KA')"; do
  check "he can call $fn" "ok" "$(as_user_state $A $AUTH "select $fn")"
done
check "the gateway reads the tables" "ok|ok|ok|ok" "$(as_user_state $A $SVC "select * from owner_clock")|$(as_user_state $A $SVC "select * from intake_section")|$(as_user_state $A $SVC "select * from intake_finding")|$(as_user_state $A $SVC "select * from intake_grant")"
check "row level security is on all four, with no policy" "4|0" "$(q -c "select (select count(*) from pg_class where relname in ('owner_clock','intake_section','intake_finding','intake_grant') and relrowsecurity) || '|' ||
  (select count(*) from pg_policies where tablename in ('owner_clock','intake_section','intake_finding','intake_grant'))")"
check "the rows and his digest are read-only by their own word" "s|s" "$(q -c "select (select provolatile::text from pg_proc where proname = 'intake_rows') || '|' || (select provolatile::text from pg_proc where proname = 'intake_digest')")"
check "the table itself refuses a key or an answer out of shape" "23514|23514|23514|23514" \
  "$(as_user_state $A $SVC "insert into intake_finding (owner_id, key, rev, by_name, disposition) values ('$A','note:$U','1','x','raised')")|$(as_user_state $A $SVC "insert into intake_finding (owner_id, key, rev, by_name, disposition) values ('$A','task:$U','1','x','done')")|$(as_user_state $A $SVC "insert into intake_finding (owner_id, key, rev, by_name, disposition, reason) values ('$A','task:$U','1','x','raised',repeat('x',201))")|$(as_user_state $A $SVC "insert into intake_section (connection_id, owner_id, lines) values ('$D4','$A',array['1','2','3','4','5','6','7'])")"

echo "-- when an account or an assistant goes"
C=00000000-0000-0000-0000-00000000000c
q -c "insert into auth.users (id, email) values ('$C', 'c@example.test')" -c "insert into owner_clock (owner_id, timezone) values ('$C', 'Asia/Tokyo')" \
  -c "insert into intake_finding (owner_id, key, rev, by_name, disposition, reason) values ('$C', 'task:$U', '1', 'Somebody', 'raised', 'Words of theirs')" >/dev/null
q -c "insert into intake_section (connection_id, owner_id, lines) values ('$D4', '$A', array['Words of its own'])" >/dev/null
check "there is something to lose" "1|1|1|1" "$(q -c "select (select count(*) from owner_clock where owner_id = '$C') || '|' || (select count(*) from intake_finding where owner_id = '$C') || '|' ||
  (select count(*) from intake_grant where connection_id = '$D4') || '|' || (select count(*) from intake_section where connection_id = '$D4')")"
q -c "delete from auth.users where id = '$C'" -c "delete from agent_connection where id = '$D4'" >/dev/null
check "an account's answers and clock go with it, and an assistant's lines and switch with the assistant" "0|0|0|0" "$(q -c "select (select count(*) from owner_clock where owner_id = '$C') || '|' || (select count(*) from intake_finding where owner_id = '$C') || '|' ||
  (select count(*) from intake_grant where connection_id = '$D4') || '|' || (select count(*) from intake_section where connection_id = '$D4')")"

echo "-- rollback, forward again, and under the later migrations"
IR=$(ihash)
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "the rollback leaves nothing, twice over" "0|0" "$(made)"
check "with 0093 gone the ops script stops and says so" "intake_day_on stopped, nothing changed. Migration 0093 is not here." "$(day_off $A_MAIL)"
check "0078's own still work: an assistant checks in, and its tiers are read" "ask|free" "$(j policy.request "$(as_user $A $SVC "select continuity_checkin('$A','$CL')")")|$(j tier "$(as_user $A $SVC "select agent_hub_tier('$A','$CL','read')")")"
check "and his Hub still opens, his things as they were" "Astra|same" "$(j agents.0.display_name "$(as_user $A $AUTH "select agent_hub_overview()")")|$([ "$(ihash)" = "$IR" ] && echo same)"
q -f "$UP" >/dev/null
check "forward again applies clean and gives his day to nobody: every assistant is blocked again" '4|18|0|{"blocked": "day"}|{"blocked": "day"}' \
  "$(made)|$(q -c "select count(*) from intake_grant")|$(rows)|$(as_user $B $SVC "select intake_rows('$B','$BOT')")"
check "the ops script turns his back on, and only his" "Astra|free,Claude|free,Newcomer|free,Offline|free|0" "$(day_on $A_MAIL)|$(q -c "select count(*) from intake_grant where owner_id <> '$A'")"
R=$(rows)
check "and the same rows are handed over, with no answer left from before" "14|0" "$(keys "$(j items "$R")")|$(keys "$(j answers "$R")")"
for f in 0088 0089 0090 0091 0092; do q -f "$(ls "$here"/../migrations/$f*.sql)" >/dev/null; done
q -f "$DOWN" >/dev/null; q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "under 0088 to 0092 it gives nothing either, until the ops script is run" '0|{"blocked": "day"}|Astra|free,Claude|free,Newcomer|free,Offline|free' "$(q -c "select count(*) from intake_grant")|$(rows)|$(day_on $A_MAIL)"
R=$(rows)
check "under 0088 to 0092 it rolls back, applies twice and hands over the same" "4|18|14|4" "$(made)|$(keys "$(j items "$R")")|$(keys "$(j waiting "$R")")"
check "and takes an answer the same" '{"ok": true, "key": "'$K2'", "disposition": "raised"}' "$(answer $CL $K2 $V2 raised "'Done weeks ago and still on the list'")"
F5=$(q -c "select send_trace_flag('$A','send_stuck','main','For agents only.')" 2>/dev/null || true)
check "the send trace's own flag, raised by 0091 itself, is still left out" "1|out|4" "$(q -c "select count(*) from agent_flag where kind = 'send_stuck' and resolved_at is null")|$(R=$(rows); echo "$(python3 -c "import json,sys; print('in' if [w for w in json.loads(sys.argv[1])['waiting'] if w['title'].startswith('send_')] else 'out')" "$R")|$(keys "$(j waiting "$R")")")"

echo
if [ $fail = 0 ]; then echo "ALL OK ($count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
