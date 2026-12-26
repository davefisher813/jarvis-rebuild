#!/usr/bin/env bash
# Real-Postgres proof for 0091 (a send that goes wrong is seen before he sees it). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./sendtrace.sh
#
# Astra's pass-when for item 05: force a hung request and a broken subscription, detect within two minutes, identify the failing step and
# verify recovery without reading a private message; a failed monitor raises its own signal. Time is driven by backdating rows, never by
# sleeping. The verify query is read out of the record, as Alfred will paste it.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=sendtrace_test
UP="$here/../migrations/0091_send_trace.sql"; DOWN="$here/../rollback/0091_send_trace_down.sql"
DOC="$here/../../../docs/catalog/SEND-TRACE.md"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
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
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:300}]"; fail=1; fi; }
stops() { q -f "$UP" 2>&1 | grep -o '0091 stopped, nothing changed' | head -1 || true; }

echo "-- the database: stub, every migration through 0089, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
q -c "do \$\$ begin if not exists (select 1 from pg_publication where pubname='supabase_realtime') then create publication supabase_realtime; end if; end \$\$" >/dev/null
q -c "do \$\$ begin if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='agent_room_message') then alter publication supabase_realtime add table agent_room_message; end if; end \$\$" >/dev/null
check "without 0090 it stops" "0091 stopped, nothing changed" "$(stops)"
check "and leaves no table behind" "" "$(q -c "select to_regclass('send_trace')")"
q -f "$here/../migrations/0090_room_long_messages.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
DOT=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Dot') returning id")
as_user $A authenticated "select connection_key_set('$DOT', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null
tickbody() { q -c "select md5(prosrc)||'|'||proowner::regrole||'|'||prosecdef||'|'||coalesce(proconfig::text,'')||'|'||coalesce(proacl::text,'') from pg_proc where oid='room_watchdog_tick()'::regprocedure"; }
kinds() { q -c "select pg_get_constraintdef(oid) from pg_constraint where conrelid='agent_flag'::regclass and conname='agent_flag_kind_check'"; }
T0="$(tickbody)"; K0="$(kinds)"; M0=$(q -c "select count(*) from agent_room_message")
verify() { q -c "$(awk '/^\*\*3\. Verify/{v=1} v&&/^```sql/{p=1;next} p&&/^```/{exit} p' "$DOC")"; }
check "the record holds the verify query" "select" "$(awk '/^\*\*3\. Verify/{v=1} v&&/^```sql/{p=1;next} p&&/^```/{exit} p' "$DOC" | head -1)"

echo "-- 0091, twice"
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "running it twice is fine: one table, one kept watchdog" "1|1" "$(q -c "select count(*) from pg_class where relname='send_trace' and relkind='r'")|$(q -c "select count(*) from pg_proc where proname='jarvis_watchdog_before_0091'")"
check "the watchdog that was in force is kept word for word" "$(echo "$T0" | cut -d'|' -f1)" "$(q -c "select md5(prosrc) from pg_proc where proname='jarvis_watchdog_before_0091'")"
check "every kind a flag could be still can be, and four more" "t" "$(q -c "select pg_get_constraintdef(oid) ~ 'knock_no_answer' and pg_get_constraintdef(oid) ~ 'send_stuck' and pg_get_constraintdef(oid) ~ 'send_watch_overdue' from pg_constraint where conname='agent_flag_kind_check'")"

put() { as_user "$1" authenticated "select send_trace_put('$2'::jsonb)"; }
watch() { q -c "select send_trace_watch()"; }
tick() { q -c "select room_watchdog_tick()"; }
flag() { q -c "select coalesce((select detail||'|'||times from agent_flag where owner_id='${3:-$A}' and kind='$1' and subject='$2' and resolved_at is null), '')"; }
open() { q -c "select count(*) from agent_flag where owner_id='${2:-$A}' and kind='$1' and resolved_at is null"; }
age() { q -c "update send_trace set tapped_at = now() - interval '$2 seconds' where id='$1'" >/dev/null; }
ID() { printf '%s-0000-4000-8000-000000000000' "$1"; }
H1=$(ID aaaa0001); H2=$(ID aaaa0002); S1=$(ID aaaa0003)

echo "-- the phone's report: times, a count and a code, and nothing else"
R=$(put $A "[{\"id\":\"$H1\",\"kind\":\"room\",\"age\":1000,\"steps\":{\"tap\":0,\"local\":4,\"try\":9},\"tries\":1,\"local\":4}]")
check "a row is taken" "1|[]" "$(j taken "$R")|$(j refused "$R")"
check "the tap is the server's clock less the age, not the phone's clock" "1" "$(q -c "select count(*) from send_trace where id='$H1' and tapped_at between now() - interval '10 seconds' and now()")"
check "a row with a body is refused" "0|[0]" "$(R=$(put $A "[{\"id\":\"$(ID bbbb0001)\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0},\"body\":\"call the bank\"}]"); echo "$(j taken "$R")|$(j refused "$R")")"
check "and one with any unknown key" "[0]" "$(j refused "$(put $A "[{\"id\":\"$(ID bbbb0002)\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0},\"to\":\"Dot\"}]")")"
check "a step can only be a number" "[0]" "$(j refused "$(put $A "[{\"id\":\"$(ID bbbb0003)\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0,\"failed\":\"the bank said no\"}}]")")"
check "and only a step it knows" "[0]" "$(j refused "$(put $A "[{\"id\":\"$(ID bbbb0004)\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0,\"note\":3}}]")")"
check "a reason is a code, never a sentence" "[0]" "$(j refused "$(put $A "[{\"id\":\"$(ID bbbb0005)\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0,\"failed\":5},\"reason\":\"The file Budget.pdf is too large\"}]")")"
check "an id is one opaque word" "[0]" "$(j refused "$(put $A "[{\"id\":\"call the bank today\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0}}]")")"
check "the message it became is an id or nothing" "[0]" "$(j refused "$(put $A "[{\"id\":\"$(ID bbbb0006)\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0},\"msg\":\"hello\"}]")")"
check "a good row beside a bad one is still taken" "1|[1]" "$(R=$(put $A "[{\"id\":\"$(ID bbbb0007)\",\"kind\":\"chat\",\"age\":0,\"steps\":{\"tap\":0,\"local\":2,\"try\":3,\"server\":80},\"tries\":1,\"network\":77,\"model\":900},{\"id\":\"$(ID bbbb0008)\",\"kind\":\"chat\",\"age\":0,\"steps\":{\"tap\":0},\"text\":\"x\"}]"); echo "$(j taken "$R")|$(j refused "$R")")"
check "none of the refused rows was stored, and no refused word is anywhere in the table" "2|0" "$(q -c "select count(*) from send_trace")|$(q -c "select count(*) from send_trace t where t::text ~* 'bank|budget|hello|dot'")"
check "the table has no column that could hold words" "id,kind,reason" "$(q -c "select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_name='send_trace' and data_type in ('text','character varying')")"
check "and each of those is held to a pattern or a list" "3" "$(q -c "select count(*) from pg_constraint where conrelid='send_trace'::regclass and contype='c' and pg_get_constraintdef(oid) ~ '\(\(?(id|kind|reason)[ )]'")"
check "the table itself refuses a sentence for a reason" 23514 "$(q -v VERBOSITY=verbose -c "insert into send_trace (owner_id,id,kind,steps,reason,tapped_at) values ('$A','$(ID bbbb0009)','room','{\"tap\":0}','he said no',now())" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p')"
check "51 rows in one call are refused" INVALID_PAYLOAD "$(j error "$(put $A "$(python3 -c "import json; print(json.dumps([{'id':'cccc%04d-0000-4000-8000-000000000000'%i,'kind':'room','age':0,'steps':{'tap':0}} for i in range(51)]))")")")"
check "50 are taken" 50 "$(j taken "$(put $A "$(python3 -c "import json; print(json.dumps([{'id':'cccc%04d-0000-4000-8000-000000000000'%i,'kind':'room','age':0,'steps':{'tap':0,'local':1,'try':2,'server':30}} for i in range(50)]))")")")"
q -c "delete from send_trace where id like 'cccc%' or id like 'bbbb%'" >/dev/null

echo "-- a hung request: seen inside two minutes, by the step that never happened"
check "at 30 seconds nothing is flagged" "0|0" "$(age $H1 30; j stuck "$(watch)")|$(open send_stuck)"
age $H1 61
check "at 61 seconds the next watch flags it (the watch runs each minute: two minutes at the most)" "1" "$(j stuck "$(watch)")"
check "the flag names the step, the code, the lane and the id, and nothing else" "step=server code=NONE lane=room id=$H1 tries=1 open=1|1" "$(flag send_stuck room)"
watch >/dev/null; watch >/dev/null
check "watching again does not raise it again or count it again" "1|1" "$(open send_stuck)|$(flag send_stuck room | cut -d'|' -f2)"
put $A "[{\"id\":\"$H1\",\"kind\":\"room\",\"age\":70000,\"steps\":{\"tap\":0,\"try\":10100,\"failed\":20200},\"tries\":2,\"reason\":\"UNAVAILABLE\"}]" >/dev/null
check "the phone gave up on it: the same flag now carries the code" "step=server code=UNAVAILABLE lane=room id=$H1 tries=2 open=1|2" "$(watch >/dev/null; flag send_stuck room)"
check "a later report never moves the tap" "1" "$(q -c "select count(*) from send_trace where id='$H1' and tapped_at < now() - interval '60 seconds' and steps ? 'local'")"
put $A "[{\"id\":\"$H2\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0}}]" >/dev/null; age $H2 90
check "a second one stuck behind it is the same incident, counted" "1|open=2" "$(watch >/dev/null; open send_stuck)|$(flag send_stuck room | grep -o 'open=2')"
check "a tap the phone never wrote down is named local, one never tried is named try" "local|try" "$(q -c "select send_trace_step('{\"tap\":0}','room')||'|'||send_trace_step('{\"tap\":0,\"local\":3}','chat')")"
ST=$(as_user $A authenticated "select room_state()")
check "the one state carries it, as a flag of his own" "send_stuck" "$(python3 -c "import json,sys; print(','.join(f['kind'] for f in json.loads(sys.argv[1])['flags']))" "$ST")"

echo "-- recovery"
put $A "[{\"id\":\"$S1\",\"kind\":\"chat\",\"age\":0,\"steps\":{\"tap\":0,\"local\":2,\"try\":3,\"server\":90},\"tries\":1}]" >/dev/null
check "a save in another lane says nothing about this one" "1" "$(watch >/dev/null; open send_stuck)"
put $A "[{\"id\":\"$(ID aaaa0004)\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0,\"local\":2,\"shown\":9,\"try\":3,\"server\":140,\"drawn\":300},\"tries\":1,\"msg\":\"$(ID dddd0001)\",\"network\":137}]" >/dev/null
check "a later Room send is saved: the flag clears" "1|0" "$(j cleared "$(watch)")|$(open send_stuck)"
check "the flag is kept as a record, resolved" "1" "$(q -c "select count(*) from agent_flag where owner_id='$A' and kind='send_stuck' and resolved_at is not null")"
check "the trail meets the Room by id, with its network time" "$(ID dddd0001)|137" "$(q -c "select msg||'|'||network_ms from send_trace where id='$(ID aaaa0004)'")"
q -c "delete from send_trace" >/dev/null
put $A "[{\"id\":\"$H1\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0,\"local\":3,\"try\":5},\"tries\":1}]" >/dev/null; age $H1 100
check "stuck again is a new flag" "1" "$(watch >/dev/null; open send_stuck)"
put $A "[{\"id\":\"$H1\",\"kind\":\"room\",\"age\":100000,\"steps\":{\"tap\":0,\"server\":99000},\"tries\":2}]" >/dev/null
check "the hung send itself lands late: settled, and the flag clears" "t|0" "$(q -c "select settled from send_trace where id='$H1'")|$(watch >/dev/null; open send_stuck)"
q -c "delete from send_trace" >/dev/null
put $A "[{\"id\":\"$H1\",\"kind\":\"chat\",\"age\":0,\"steps\":{\"tap\":0,\"local\":3,\"gone\":900}}]" >/dev/null; age $H1 100
check "words he took back before anything failed are nobody's failure" "t|0" "$(q -c "select settled from send_trace where id='$H1'")|$(watch >/dev/null; open send_stuck)"
put $A "[{\"id\":\"$H2\",\"kind\":\"chat\",\"age\":0,\"steps\":{\"tap\":0,\"local\":3,\"try\":4,\"failed\":800,\"gone\":900},\"tries\":1,\"reason\":\"SAVE_REFUSED\"}]" >/dev/null; age $H2 100
check "words that failed and went back to him are still unsent" "f|step=server code=SAVE_REFUSED lane=chat id=$H2 tries=1 open=1|1" "$(q -c "select settled from send_trace where id='$H2'")|$(watch >/dev/null; flag send_stuck chat)"
q -c "delete from send_trace" >/dev/null; watch >/dev/null

echo "-- three failures inside ten minutes: one flag, not three"
fails() { put $A "[{\"id\":\"$1\",\"kind\":\"room\",\"age\":$2,\"steps\":{\"tap\":0,\"local\":2,\"try\":3,\"failed\":10000},\"tries\":2,\"reason\":\"${3:-UNAVAILABLE}\"}]" >/dev/null; }
fails $(ID eeee0001) 30000; fails $(ID eeee0002) 20000
check "two failures raise nothing" "0|0" "$(j failing "$(watch)")|$(open send_failing)"
fails $(ID eeee0003) 12000 NOT_FOUND
check "the third raises one" "1|1" "$(j failing "$(watch)")|$(open send_failing)"
check "named by the latest: its step and its code" "failed=3 step=server code=NOT_FOUND lane=room id=$(ID eeee0003)|1" "$(flag send_failing sends)"
fails $(ID eeee0004) 11000; watch >/dev/null; watch >/dev/null
check "a fourth counts on the same flag" "1|failed=4 step=server code=UNAVAILABLE lane=room id=$(ID eeee0004)|2" "$(open send_failing)|$(flag send_failing sends)"
check "they are young, so nothing is called stuck yet" "0" "$(open send_stuck)"
put $A "[{\"id\":\"$(ID eeee0005)\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0,\"local\":2,\"try\":3,\"server\":120},\"tries\":1}]" >/dev/null
check "a later send is saved: it clears" "0" "$(watch >/dev/null; open send_failing)"
q -c "delete from send_trace" >/dev/null
for i in 1 2 3; do put $B "[{\"id\":\"$(ID ffff000$i)\",\"kind\":\"chat\",\"age\":700000,\"steps\":{\"tap\":0,\"failed\":1000},\"reason\":\"SAVE_REFUSED\"}]" >/dev/null; done
check "three failures older than ten minutes are not a burst, though each is still unsent" "0|1" "$(watch >/dev/null; open send_failing $B)|$(open send_stuck $B)"
q -c "delete from send_trace" >/dev/null; watch >/dev/null

echo "-- a broken subscription"
L1=$(ID 11110001)
put $A "[{\"id\":\"$L1\",\"kind\":\"live\",\"age\":0,\"steps\":{\"tap\":0,\"failed\":0},\"reason\":\"CHANNEL_ERROR\"}]" >/dev/null
check "just dropped: not yet" "0" "$(watch >/dev/null; open send_stuck)"
age $L1 61
check "down for a minute: flagged, by its own step and the channel's code" "step=subscribe code=CHANNEL_ERROR lane=live id=$L1 tries=0 open=1|1" "$(watch >/dev/null; flag send_stuck live)"
check "a flapping channel is not three failed sends" "0" "$(open send_failing)"
put $A "[{\"id\":\"$L1\",\"kind\":\"live\",\"age\":90000,\"steps\":{\"tap\":0,\"server\":88000}}]" >/dev/null
check "the channel is up again: it clears" "t|0" "$(q -c "select settled from send_trace where id='$L1'")|$(watch >/dev/null; open send_stuck)"
L2=$(ID 11110002)
put $A "[{\"id\":\"$L2\",\"kind\":\"live\",\"age\":0,\"steps\":{\"tap\":0,\"failed\":0},\"reason\":\"TIMED_OUT\"}]" >/dev/null; age $L2 61; watch >/dev/null
q -c "update send_trace set updated_at = now() - interval '121 seconds' where id='$L2'" >/dev/null
check "a phone that stops reporting the drop is not held against the channel, and the row still says it never came back" "0|f" "$(watch >/dev/null; open send_stuck)|$(q -c "select settled from send_trace where id='$L2'")"
q -c "delete from send_trace" >/dev/null

echo "-- the probe: a post that is always undone"
P=$(q -c "select send_trace_synthetic()")
check "it goes" "true|" "$(j ok "$P")|$(j code "$P")"
check "and wrote no Room: no message, no delivery record, nothing of the probe's" "$M0|0" "$(q -c "select count(*) from agent_room_message")|$(q -c "select count(*) from agent_room_message where owner_id = send_trace_probe_owner()")"
check "the probe owner is nobody" "0" "$(q -c "select count(*) from auth.users where id = send_trace_probe_owner()")"
q -c "revoke execute on function room_post_once(text,uuid,text) from authenticated" >/dev/null
P=$(q -c "select send_trace_synthetic()")
check "his phone loses the right to post: the probe says which step" "false|grants|NOT_GRANTED" "$(j ok "$P")|$(j step "$P")|$(j code "$P")"
check "one flag for him, for an owner with an assistant" "step=grants code=NOT_GRANTED|1" "$(flag send_probe_failed probe)"
q -c "select send_trace_synthetic()" >/dev/null
check "failing again is the same flag" "1|step=grants code=NOT_GRANTED|1" "$(open send_probe_failed)|$(flag send_probe_failed probe)"
q -c "grant execute on function room_post_once(text,uuid,text) to authenticated" >/dev/null
q -c "alter table agent_room_message add constraint probe_break check (body <> 'Probe')" >/dev/null
P=$(q -c "select send_trace_synthetic()")
check "the Room's table refuses the post: the probe says so, and the flag says the new cause" "false|post|POST_RAISED_23514|step=post code=POST_RAISED_23514|2" "$(j ok "$P")|$(j step "$P")|$(j code "$P")|$(flag send_probe_failed probe)"
q -c "alter table agent_room_message drop constraint probe_break" >/dev/null
q -c "alter publication supabase_realtime drop table agent_room_message" >/dev/null
check "the Room is no longer published to his phone: named" "publish|ROOM_NOT_PUBLISHED" "$(P=$(q -c "select send_trace_synthetic()"); echo "$(j step "$P")|$(j code "$P")")"
q -c "alter publication supabase_realtime add table agent_room_message" >/dev/null
check "mended: the probe goes and the flag clears" "true|0" "$(j ok "$(q -c "select send_trace_synthetic()")")|$(open send_probe_failed)"
check "still no Room written" "$M0" "$(q -c "select count(*) from agent_room_message")"

echo "-- a monitor that has not run raises its own signal"
watch >/dev/null
H=$(as_user $A authenticated "select send_trace_health()")
check "running: healthy" "false|false|true|0" "$(j watch.overdue "$H")|$(j probe.overdue "$H")|$(j probe.ok "$H")|$(j open_flags "$H")"
check "the watchdog's own tick reads it" "false|false" "$(T=$(tick); echo "$(j send_trace.watch_overdue "$T")|$(j send_trace.probe_overdue "$T")")"
check "and still does everything it did" "0|1" "$(j urgent_unclaimed "$(tick)")|$(q -c "select (last_tick_at > now() - interval '5 seconds')::int from jarvis_watchdog")"
q -c "update send_trace_monitor set last_watch_at = now() - interval '179 seconds'" >/dev/null
check "quiet for under 3 minutes: nothing" "false|0" "$(j send_trace.watch_overdue "$(tick)")|$(open send_watch_overdue)"
q -c "update send_trace_monitor set last_watch_at = now() - interval '181 seconds'" >/dev/null
check "quiet for 3 minutes: the watchdog raises it" "true|step=watch code=NOT_RUNNING|1" "$(j send_trace.watch_overdue "$(tick)")|$(flag send_watch_overdue watch)"
tick >/dev/null; tick >/dev/null
check "every 5 seconds after that it is still one flag, raised once" "1|1" "$(open send_watch_overdue)|$(flag send_watch_overdue watch | cut -d'|' -f2)"
check "health says so to anyone who asks, and his one state carries the flag" "true|1|send_watch_overdue" "$(H=$(as_user $A authenticated "select send_trace_health()"); echo "$(j watch.overdue "$H")|$(j open_flags "$H")")|$(python3 -c "import json,sys; print(','.join(f['kind'] for f in json.loads(sys.argv[1])['flags']))" "$(as_user $A authenticated "select room_state()")")"
check "the watch runs again: cleared" "0|false" "$(watch >/dev/null; open send_watch_overdue)|$(j send_trace.watch_overdue "$(tick)")"
q -c "update send_trace_monitor set last_probe_at = now() - interval '901 seconds'" >/dev/null
check "the probe quiet for 15 minutes is raised the same way, and cleared when it runs" "step=probe code=NOT_RUNNING|1|0" "$(tick >/dev/null; flag send_watch_overdue probe)|$(q -c "select send_trace_synthetic()" >/dev/null; open send_watch_overdue)"
q -c "update send_trace_monitor set last_watch_at = null, last_probe_at = null, created_at = now() - interval '2 minutes'" >/dev/null
check "applied two minutes ago and never run: not yet" "false" "$(j send_trace.watch_overdue "$(tick)")"
q -c "update send_trace_monitor set created_at = now() - interval '4 minutes'" >/dev/null
check "applied and the clock never started: raised" "true|1" "$(j send_trace.watch_overdue "$(tick)")|$(open send_watch_overdue)"
q -c "create or replace function send_trace_guard() returns jsonb language plpgsql as \$f\$ begin raise exception 'broken'; end \$f\$" >/dev/null
check "a guard that breaks cannot stop the watchdog" "P0001|1" "$(T=$(tick); echo "$(j send_trace.error "$T")|$(q -c "select (last_tick_at > now() - interval '5 seconds')::int from jarvis_watchdog")")"
q -f "$UP" >/dev/null; watch >/dev/null; q -c "select send_trace_synthetic()" >/dev/null

echo "-- the doors"
put $A "[{\"id\":\"$H1\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0}}]" >/dev/null
put $B "[{\"id\":\"$H1\",\"kind\":\"chat\",\"age\":0,\"steps\":{\"tap\":0}}]" >/dev/null
check "he reads his own trails and nobody else's" "1|1|room|chat" "$(as_user $A authenticated "select count(*) from send_trace")|$(as_user $B authenticated "select count(*) from send_trace")|$(as_user $A authenticated "select kind from send_trace")|$(as_user $B authenticated "select kind from send_trace")"
check "the same id under two owners is two trails, and one owner cannot move the other's" "2|[0]" "$(q -c "select count(*) from send_trace where id='$H1'")|$(j refused "$(put $B "[{\"id\":\"$H1\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0,\"server\":5}}]")")"
check "the browser cannot write the table" "42501|42501|42501" "$(as_user_state $A authenticated "insert into send_trace (owner_id,id,kind,steps,tapped_at) values ('$A','$(ID bbbb0010)','room','{\"tap\":0}',now())")|$(as_user_state $A authenticated "update send_trace set reason='X'")|$(as_user_state $A authenticated "delete from send_trace")"
check "anon reads nothing and reports nothing" "42501|42501" "$(as_user_state $A anon "select * from send_trace")|$(as_user_state $A anon "select send_trace_put('[]'::jsonb)")"
check "nobody signed in is told so" AUTH_REQUIRED "$(j error "$(as_user '' authenticated "select send_trace_put('[]'::jsonb)")")"
check "the browser cannot run the watch, the probe or the guard, or raise a flag" "42501|42501|42501|42501" "$(as_user_state $A authenticated "select send_trace_watch()")|$(as_user_state $A authenticated "select send_trace_synthetic()")|$(as_user_state $A authenticated "select send_trace_guard()")|$(as_user_state $A authenticated "select send_trace_flag('$A','send_stuck','room','x')")"
check "the browser cannot read the monitor's table or tick the watchdog" "42501|42501" "$(as_user_state $A authenticated "select * from send_trace_monitor")|$(as_user_state $A authenticated "select room_watchdog_tick()")"
check "the server can run the watch and the probe" "ok|ok" "$(as_user_state $A service_role "select send_trace_watch()")|$(as_user_state $A service_role "select send_trace_synthetic()")"
check "old trails go after 30 days" "0" "$(q -c "update send_trace set tapped_at = now() - interval '31 days' where owner_id='$B'" >/dev/null; watch >/dev/null; q -c "select count(*) from send_trace where owner_id='$B'")"
check "as applied, the verify query is all true" "t|t|t|t|t|t|t" "$(verify)"

echo "-- rollback, and forward again"
put $A "[{\"id\":\"$H2\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0}}]" >/dev/null; age $H2 100; watch >/dev/null
q -c "select jarvis_flag_raise('$A','stalled','keep-me',null,null,'not 0091''s')" >/dev/null
q -f "$DOWN" >/dev/null
check "the watchdog is the function it was, word for word, with the same owner and grants" "$T0" "$(tickbody)"
check "the kinds are what they were" "$K0" "$(kinds)"
check "0091's flags are gone, every other flag stays, and no message moved" "0|1|$M0" "$(q -c "select count(*) from agent_flag where kind like 'send_%'")|$(q -c "select count(*) from agent_flag where subject='keep-me'")|$(q -c "select count(*) from agent_room_message")"
check "nothing of 0091 is left" "0|0" "$(q -c "select count(*) from pg_proc where proname like 'send_trace%' or proname = 'jarvis_watchdog_before_0091'")|$(q -c "select count(*) from pg_class where relname like 'send_trace%'")"
check "the watchdog ticks" "0" "$(j urgent_unclaimed "$(tick)")"
q -f "$DOWN" >/dev/null
check "running the rollback twice is fine" "$T0" "$(tickbody)"
q -f "$UP" >/dev/null
check "and 0091 applies again cleanly" "1|t|t|t|t|t|t|t" "$(j taken "$(put $A "[{\"id\":\"$H1\",\"kind\":\"room\",\"age\":0,\"steps\":{\"tap\":0}}]")")|$(verify)"

echo "-- another migration puts its own watchdog back over 0091's (as 0085's rollback would)"
other() { q -c "drop function room_watchdog_tick(); create function room_watchdog_tick() returns jsonb language sql security definer set search_path = public as \$f\$ select jsonb_build_object('other', $1) \$f\$" >/dev/null; }
other 1
check "the guard is no longer asked, and the verify query says so" "|f" "$(j send_trace "$(tick)")|$(verify | cut -d'|' -f6)"
q -f "$UP" >/dev/null
check "0091 again: the tick in force is kept and called, and the guard is asked after it" "1|false|t" "$(T=$(tick); echo "$(j other "$T")|$(j send_trace.watch_overdue "$T")")|$(verify | cut -d'|' -f6)"
other 2
q -f "$DOWN" >/dev/null
check "rolled back from there: the tick in force is left alone and the kept copy is gone" "2|0" "$(j other "$(tick)")|$(q -c "select count(*) from pg_proc where proname='jarvis_watchdog_before_0091'")"

if [ $fail -ne 0 ]; then echo "SOME FAILED"; exit 1; fi
echo "ALL OK"
