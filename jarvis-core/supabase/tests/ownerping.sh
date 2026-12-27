#!/usr/bin/env bash
# Real-Postgres proof for 0092 (Dave's ping: what is owed one, no words in the ledger, take and settle, the phone's receipt, his devices,
# the rate guard, the board, who may call). No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./ownerping.sh
#
# Dave, 24 December 2026: "The ping system has to be flawless though. We really, really have to focus on that."
# The chain is laid as the live database has it (through 0087), then again under 0088 to 0090. Time is driven by backdating rows, never by
# sleeping. The ops script is run against stand-ins for pg_net, pg_cron and vault: that proves its text, not the real extensions.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=ownerping_test
UP="$here/../migrations/0092_owner_ping.sql"; DOWN="$here/../rollback/0092_owner_ping_down.sql"; OPS="$here/../ops/owner_ping_cron.sql"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
qs() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "$1" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
# the keys of an object, sorted, or the length of an array
keys() { python3 -c "import json,sys
d=json.loads(sys.argv[1]); print(','.join(sorted(d)) if isinstance(d,dict) else len(d))" "$1"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:400}]"; fail=$((fail+1)); fi; }
stops() { q -f "$1" 2>&1 | grep -o "$2" | head -1 || true; }

echo "-- the database: stub, every migration through 0086, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 008[7-9]*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
CL=50000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}'" >/dev/null
check "without 0087 it stops" "0092 stopped, nothing changed" "$(stops "$UP" '0092 stopped, nothing changed')"
check "and leaves no table behind" "|" "$(q -c "select coalesce(to_regclass('owner_ping')::text, '') || '|' || coalesce(to_regclass('push_device')::text, '')")"
q -f "$here/../migrations/0087_room_knock.sql" >/dev/null
q -c "alter table work_request rename column reason to why" >/dev/null
check "with a column it reads not there, it stops and names it" "0092 stopped, nothing changed. These columns are not as the migrations wrote them: work_request.reason.|" \
  "$(stops "$UP" '0092 stopped, nothing changed. These columns.*')|$(q -c "select to_regclass('owner_ping')")"
q -c "alter table work_request rename column why to reason" >/dev/null
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "running it twice is fine" "1|1|4" "$(q -c "select (select count(*) from pg_class where relname='owner_ping') || '|' || (select count(*) from pg_class where relname='push_device')
  || '|' || (select count(*) from pg_trigger where tgname like 'owner_ping_%' and not tgisinternal)")"
DOT=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Dot') returning id")
as_user $A authenticated "select connection_key_set('$DOT', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null

# what the tests do to the Room and the Hub, through the real doors
say() { j id "$(q -c "select continuity_room_post_seat('$A','${3:-$CL}','','$1',${2:-'dave'})")"; }
dave() { j id "$(as_user $A authenticated "select room_post('$1', ${2:-null})")"; }
ask() { j question_id "$(q -c "select continuity_ask('$A','$CL','{\"question\":\"$1\",\"decision_maker\":\"${2:-dave}\",\"alternatives\":[{\"key\":\"a\",\"label\":\"One\"},{\"key\":\"b\",\"label\":\"Two\"}]}')")"; }
RN=0
req() { RN=$((RN+1)); j id "$(q -c "select continuity_request('$A','$CL','{\"request_id\":\"${2:-op-$RN}\",\"operation\":\"task.create\",\"payload\":{\"text\":\"$1\"},\"reason\":\"Because\"}')")"; }
flag() { q -c "select jarvis_flag_raise('$A','$1','$2',null,${3:-'$CL'},'For agents only: detail words.')"; }
pings() { q -c "select count(*) from owner_ping ${1:+where $1}"; }
row() { q -c "select kind || '|' || state || '|' || coalesce(code, '') from owner_ping where source_id = '$1'"; }
pstate() { q -c "select state || '|' || coalesce(code, '') || '|' || tries from owner_ping where id = '$1'"; }
pid() { q -c "select id from owner_ping where source_id = '$1'"; }
take() { q -c "select owner_ping_take(${1:-})"; }
# time passes: every ping gets older by n seconds
pass() { q -c "update owner_ping set created_at = created_at - interval '$1 seconds', taken_at = taken_at - interval '$1 seconds',
  sent_at = sent_at - interval '$1 seconds', got_at = got_at - interval '$1 seconds', opened_at = opened_at - interval '$1 seconds'" >/dev/null; }
# the append-only guard and the foreign keys are a test's to lift, not a caller's
clean() { q -c "set session_replication_role = replica; delete from owner_ping; delete from agent_flag; delete from work_request; delete from work_question;
  delete from agent_knock; delete from agent_room_delivery; delete from agent_room_message" >/dev/null; }
device() { as_user ${2:-$A} authenticated "select push_device_set('$1', '${3:-p256-key}', '${4:-auth-key}')"; }

echo "-- no words: the ledger has nowhere to put them"
check "the columns, and nothing else" \
  "id:uuid,owner_id:uuid,kind:text,source_id:uuid,created_at:timestamp with time zone,state:text,tries:integer,taken_at:timestamp with time zone,sent_at:timestamp with time zone,got_at:timestamp with time zone,opened_at:timestamp with time zone,devices:integer,code:text" \
  "$(q -c "select string_agg(column_name || ':' || data_type, ',' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='owner_ping'")"
for col in kind state code; do
  check "a sentence cannot go in $col" "23514" "$(qs "insert into owner_ping (owner_id, kind, source_id, state, code) values ('$A',
    $([ $col = kind ] && echo "'Hello Dave, it is done'" || echo "'message'"), gen_random_uuid(),
    $([ $col = state ] && echo "'Hello Dave, it is done'" || echo "'due'"), $([ $col = code ] && echo "'Hello Dave, it is done'" || echo "null"))")"
done
check "nothing was written by those" "0" "$(pings)"

echo "-- what is owed a ping: each of the four, exactly once"
M=$(say "Hello Dave, the plan is ready")
check "an assistant writes to him: one message ping, due" "message|due|" "$(row $M)"
X1=$(say "For the whole room" "'everyone'"); X2=$(say "Dot, a word" "'Dot'"); X3=$(dave "Morning all"); X4=$(dave "Claude?" "'$CL'")
check "to everyone, to another assistant, and his own posts: none" "1" "$(pings)"
Q=$(ask "Which goes first on the sheet?")
check "a question that waits on him: one question ping" "question|due|" "$(row $Q)"
ask "Which goes first on the sheet?" >/dev/null
QO=$(ask "Which wording do the receipts use?" Astra)
check "the same question again, or one for somebody else: none" "2|" "$(pings)|$(row $QO)"
R=$(req "Draft the Q1 plan" op-a)
check "a request that waits on his OK: one request ping" "request|due|" "$(row $R)"
req "Draft the Q1 plan" op-a >/dev/null
check "the same request replayed: none" "3" "$(pings)"
F=$(flag stalled job-1)
check "a line under Needs a Look: one trouble ping" "trouble|due|" "$(row $F)"
flag stalled job-1 >/dev/null
FU=$(flag unacknowledged "$CL/")
check "the same flag raised again, or an unconfirmed message: none" "4|" "$(pings)|$(row $FU)"
q -c "alter table agent_flag drop constraint agent_flag_kind_check" >/dev/null
FS=$(flag send_stuck trace-1 null); FN=$(flag some_new_kind thing-1 null)
check "the send trace's flags never ping; a kind nobody has named yet does" "|trouble|due|" "$(row $FS)|$(row $FN)"
check "every ping names its owner and its source, and no ping holds a word of any of it" "5|0" \
  "$(pings "owner_id = '$A'")|$(q -c "select count(*) from owner_ping p where p::text ~* 'hello|plan|sheet|draft|detail|claude'")"

echo "-- never in the way: a ping that cannot be written stops nothing, and the sweep writes it after"
clean
q -c "alter table owner_ping add constraint test_broken check (false) not valid" >/dev/null
WL=$(mktemp)
M=$(say "Still here" 2>>"$WL"); Q=$(ask "Does a broken ping stop a question?" 2>>"$WL"); R=$(req "Does it stop a request" 2>>"$WL"); F=$(flag stalled job-2 2>>"$WL")
W=$(grep -o 'owner_ping: a [a-z]* ping was not written (23514)' "$WL" | sort | tr '\n' ',' | sed 's/owner_ping: a //g; s/ ping was not written (23514)//g'); rm -f "$WL"
check "the post, the question, the request and the flag all land" "1|1|1|1" \
  "$(q -c "select (select count(*) from agent_room_message where id='$M') || '|' || (select count(*) from work_question where id='$Q') || '|' || (select count(*) from work_request where id='$R') || '|' || (select count(*) from agent_flag where id='$F')")"
check "no ping was written, and the log says so four times" "0|message,question,request,trouble," "$(pings)|$W"
check "the sweep cannot write them either, and does not fail" "0" "$(q -c "select owner_ping_sweep()" 2>/dev/null)"
q -c "alter table owner_ping drop constraint test_broken" >/dev/null
check "mended: the sweep writes the four that were missed" "4|4" "$(q -c "select owner_ping_sweep()")|$(pings "state = 'due'")"
check "under the time each should have had" "t" "$(q -c "select p.created_at = m.created_at from owner_ping p join agent_room_message m on m.id = p.source_id where m.id = '$M'")"
check "and a second sweep adds nothing" "0|4" "$(q -c "select owner_ping_sweep()")|$(pings)"

echo "-- take: nothing without a device"
check "the board before any device" "0|4|0" "$(j phone.devices "$(as_user $A authenticated "select ping_board()")")|$(j phone.pings "$(as_user $A authenticated "select ping_board()")")|$(j phone.missed "$(as_user $A authenticated "select ping_board()")")"
check "a test alert with no device says so and writes nothing" "false|NO_DEVICE|4" \
  "$(j ok "$(as_user $A authenticated "select owner_ping_test()")")|$(j code "$(as_user $A authenticated "select owner_ping_test()")")|$(pings)"
check "four due, no device: nothing handed out" "0" "$(keys "$(take)")"
check "and each is skipped NO_DEVICE" "4" "$(pings "state = 'skipped' and code = 'NO_DEVICE' and tries = 0")"

echo "-- his devices"
clean
check "an address that is not https is refused" "false|INVALID_PAYLOAD" "$(j ok "$(device http://push.example/abc)")|$(j error "$(device http://push.example/abc)")"
check "nor one with a space, nor one too long, nor an empty key" "INVALID_PAYLOAD|INVALID_PAYLOAD|INVALID_PAYLOAD" \
  "$(j error "$(device 'https://push.example/a b')")|$(j error "$(device "https://push.example/$(head -c 2000 /dev/zero | tr '\0' a)")")|$(j error "$(as_user $A authenticated "select push_device_set('https://push.example/abc', '', 'x')")")"
check "the table refuses the same" "23514|23514" "$(qs "insert into push_device (owner_id, endpoint, p256dh, auth) values ('$A','http://x','k','a')")|$(qs "insert into push_device (owner_id, endpoint, p256dh, auth) values ('$A','https://x','$(head -c 201 /dev/zero | tr '\0' a)','a')")"
check "one of exactly 2000 characters is taken, and dropped again" "true|true" "$(L="https://push.example/$(head -c 1979 /dev/zero | tr '\0' a)"; echo "$(j ok "$(device "$L")")|$(j ok "$(as_user $A authenticated "select push_device_drop('$L')")")")"
check "his phone" "true|1" "$(j ok "$(device https://push.example/phone-1)")|$(j devices "$(device https://push.example/phone-1)")"
D1=$(q -c "select id from push_device where endpoint = 'https://push.example/phone-1'")
check "set again is the same device, with the new keys" "1|new-key" "$(j devices "$(device https://push.example/phone-1 $A new-key new-auth)")|$(q -c "select p256dh from push_device where id = '$D1'")"

echo "-- take: the words are read at that moment, and never kept"
M=$(say "Hello   Dave,
the plan    is ready. $(head -c 200 /dev/zero | tr '\0' x)")
T=$(take)
check "one ping, with everything the worker needs" "1|devices,id,kind,owner,tag,title,url,body" "$(keys "$T")|$(python3 -c "import json,sys; d=json.loads(sys.argv[1])[0]; print(','.join(sorted(k for k in d if k != 'body')) + ',body')" "$T")"
check "a message: who wrote it, its first 140 characters on one line, the Room" \
  "$(pid $M)|$A|message|Claude|Hello Dave, the plan is ready. $(head -c 109 /dev/zero | tr '\0' x)|message:$CL|/?open=room" \
  "$(j 0.id "$T")|$(j 0.owner "$T")|$(j 0.kind "$T")|$(j 0.title "$T")|$(j 0.body "$T")|$(j 0.tag "$T")|$(j 0.url "$T")"
check "its length is 140" "140" "$(j 0.body "$T" | tr -d '\n' | wc -c | tr -d ' ')"
check "and the device, keys and all" "$D1|https://push.example/phone-1|new-key|new-auth|1" \
  "$(j 0.devices.0.id "$T")|$(j 0.devices.0.endpoint "$T")|$(j 0.devices.0.p256dh "$T")|$(j 0.devices.0.auth "$T")|$(keys "$(j 0.devices "$T")")"
check "the try is counted, and the ledger still holds no word" "due||1|0" "$(pstate "$(pid $M)")|$(q -c "select count(*) from owner_ping p where p::text ~* 'hello|plan|ready|claude'")"
Q=$(ask "Which goes   first on the sheet?"); R=$(req "Draft the   Q1 plan"); F=$(flag stalled job-3); FK=$(flag knock_no_answer "$DOT" "'$DOT'"); FN=$(flag some_new_kind thing-2 null)
T=$(take)
el() { python3 -c "import json,sys; print(json.dumps([x for x in json.loads(sys.argv[1]) if x['id']==sys.argv[2]][0]))" "$T" "$(pid $1)"; }
check "a second take inside 30 seconds does not hand the message out again" "5" "$(keys "$T")"
check "a question" "A Question for You|Which goes first on the sheet?|question:$CL|/?open=hub" "$(j title "$(el $Q)")|$(j body "$(el $Q)")|$(j tag "$(el $Q)")|$(j url "$(el $Q)")"
check "a request: what is asked" "Waiting for Your OK|Draft the Q1 plan|request:$CL|/?open=hub" "$(j title "$(el $R)")|$(j body "$(el $R)")|$(j tag "$(el $R)")|$(j url "$(el $R)")"
check "trouble: the Hub's own words, never the flag's detail" "Something Needs You|Claude Stopped Making Progress|trouble:$CL|/?open=hub" "$(j title "$(el $F)")|$(j body "$(el $F)")|$(j tag "$(el $F)")|$(j url "$(el $F)")"
check "trouble by kind, and a fixed phrase for a kind with no words" "Dot Could Not Be Woken|Open HAiGEN|trouble:app" "$(j body "$(el $FK)")|$(j body "$(el $FN)")|$(j tag "$(el $FN)")"
check "a third take: nothing at all" "0" "$(keys "$(take)")"
check "nothing is due while they are out" "0" "$(q -c "select count(*) from owner_ping_due()")"

echo "-- three takes nobody settled"
clean; M=$(say "Anyone?"); P=$(pid $M)
take >/dev/null; pass 29; check "29 seconds: not yet" "0" "$(keys "$(take)")"
pass 2; check "after 30 it is due again, and handed out" "1|1" "$(q -c "select count(*) from owner_ping_due()")|$(keys "$(take)")"
pass 31; check "and a third time" "1|due||3" "$(keys "$(take)")|$(pstate $P)"
pass 31; check "three tries used: it is not due" "0" "$(q -c "select count(*) from owner_ping_due()")"
check "a fourth take hands nothing out and says failed NO_ANSWER" "0|failed|NO_ANSWER|3" "$(keys "$(take)")|$(pstate $P)"
M=$(say "Anyone at all?"); P=$(pid $M); take >/dev/null; pass 31; take >/dev/null; pass 31; take >/dev/null; pass 31
check "the sweep says the same without a take" "1|failed|NO_ANSWER|3" "$(q -c "select owner_ping_sweep()")|$(pstate $P)"

echo "-- settle, and the phone's own receipt"
clean; M=$(say "Settle me"); P=$(pid $M); take >/dev/null
check "sent: the push service took it" "true|sent||1|1|true" "$(j ok "$(q -c "select owner_ping_settle('$P','sent',null,1)")")|$(pstate $P)|$(q -c "select devices || '|' || (sent_at is not null and got_at is null) from owner_ping where id='$P'")"
pass 5
G=$(q -c "select owner_ping_got('$P')")
check "got: the phone said so, five seconds after it was owed" "true|t|got||1" "$(j ok "$G")|$(python3 -c "import sys; print('t' if 5000 <= int(sys.argv[1]) < 9000 else sys.argv[1])" "$(j ms "$G")")|$(pstate $P)"
G1=$(q -c "select got_at from owner_ping where id='$P'"); pass 5
G=$(q -c "select owner_ping_got('$P', true)")
check "a second receipt keeps the first time, and opened is its own time" "t|t|t" \
  "$(q -c "select got_at = '$G1'::timestamptz - interval '5 seconds' from owner_ping where id='$P'")|$(q -c "select opened_at > got_at from owner_ping where id='$P'")|$(python3 -c "import sys; print('t' if 5000 <= int(sys.argv[1]) < 9000 else sys.argv[1])" "$(j ms "$G")")"
check "a later failed does not move it back" "true|got||1" "$(j ok "$(q -c "select owner_ping_settle('$P','failed','HTTP_500',0)")")|$(pstate $P)"
check "nor a later sent" "got||1" "$(q -c "select owner_ping_settle('$P','sent',null,1)" >/dev/null; pstate $P)"
check "nor the sweep, however old" "0|got||1" "$(pass 4000; q -c "select owner_ping_sweep()")|$(pstate $P)"
clean; M=$(say "Fail me"); P=$(pid $M); take >/dev/null
check "failed: back to due at once, with a code that is a code" "true|due|PUSH_SAID__500_NOPE|1|t|1" \
  "$(j ok "$(q -c "select owner_ping_settle('$P','failed','Push said: 500 nope',0)")")|$(pstate $P)|$(q -c "select taken_at is null from owner_ping where id='$P'")|$(q -c "select count(*) from owner_ping_due()")"
take >/dev/null; q -c "select owner_ping_settle('$P','failed','HTTP_500',0)" >/dev/null; take >/dev/null
check "the third failure is final" "failed|HTTP_500|3|0" "$(q -c "select owner_ping_settle('$P','failed','HTTP_500',0)" >/dev/null; pstate $P)|$(keys "$(take)")"
check "sent told late is still the truth" "sent||3" "$(q -c "select owner_ping_settle('$P','sent',null,1)" >/dev/null; pstate $P)"
clean; M=$(say "Receipt first"); P=$(pid $M); take >/dev/null
check "a receipt before the worker settles: got" "true|got||1" "$(j ok "$(q -c "select owner_ping_got('$P')")")|$(pstate $P)"
check "and the worker's sent after it changes no state" "got||1|t" "$(q -c "select owner_ping_settle('$P','sent',null,1)" >/dev/null; pstate $P)|$(q -c "select sent_at is not null from owner_ping where id='$P'")"
check "an outcome that is not one, or a ping that is not there" "false|false|false" \
  "$(j ok "$(q -c "select owner_ping_settle('$P','maybe')")")|$(j ok "$(q -c "select owner_ping_settle(gen_random_uuid(),'sent')")")|$(j ok "$(q -c "select owner_ping_got(gen_random_uuid())")")"

echo "-- the source is gone, or no longer waits; old pings"
clean; M=$(say "Soon gone"); Q=$(ask "Answered before the take?"); R=$(req "Decided before the take"); F=$(flag stalled job-4); M2=$(say "Still here")
q -c "set session_replication_role = replica; delete from agent_room_message where id = '$M'; update work_question set status = 'withdrawn' where id = '$Q';
  update work_request set status = 'declined' where id = '$R'" >/dev/null
q -c "select jarvis_flag_resolve('$A','stalled','job-4')" >/dev/null
T=$(take)
check "only what still needs him is handed out" "1|$(pid $M2)" "$(keys "$T")|$(j 0.id "$T")"
check "gone is skipped GONE; answered, decided and cleared are skipped SETTLED" "message|skipped|GONE,question|skipped|SETTLED,request|skipped|SETTLED,trouble|skipped|SETTLED" \
  "$(row $M),$(row $Q),$(row $R),$(row $F)"
check "a receipt for a ping that was never handed out is refused" "false|skipped" "$(j ok "$(q -c "select owner_ping_got('$(pid $Q)')")")|$(q -c "select state from owner_ping where id='$(pid $Q)'")"
clean; M=$(say "Sent, phone off"); P=$(pid $M); take >/dev/null; q -c "select owner_ping_settle('$P','sent',null,1)" >/dev/null
M2=$(say "Nobody sent this"); P2=$(pid $M2); M3=$(say "Fresh"); pass 601
q -c "update owner_ping set created_at = clock_timestamp() where id = '$(pid $M3)'" >/dev/null
check "ten minutes still due is failed EXPIRED; sent with no receipt stays sent; fresh stays due" "1|sent||1|failed|EXPIRED|0|due||0" \
  "$(q -c "select owner_ping_sweep()")|$(pstate $P)|$(pstate $P2)|$(pstate "$(pid $M3)")"
clean; M=$(say "Old before any take"); P=$(pid $M); pass 601
check "a take never hands out a ping past ten minutes" "0|failed|EXPIRED|0" "$(keys "$(take)")|$(pstate $P)"

echo "-- how many, and two workers at once"
clean; say "One" >/dev/null; say "Two" >/dev/null; say "Three" >/dev/null
check "take(2) hands out the two oldest" "2|One|Two" "$(T=$(take 2); echo "$(keys "$T")|$(j 0.body "$T")|$(j 1.body "$T")")"
check "and the next take the third" "1|Three" "$(T=$(take); echo "$(keys "$T")|$(j 0.body "$T")")"
clean; say "Once only" >/dev/null
tmp=$(mktemp -d)
for i in 1 2 3 4 5 6; do take >"$tmp/$i" & done; wait
check "six workers, one ping, handed out once" "1|1" "$(cat "$tmp"/* | python3 -c "import json,sys; print(sum(len(json.loads(l)) for l in sys.stdin if l.strip()))")|$(q -c "select tries from owner_ping")"
rm -rf "$tmp"

echo "-- a device's own results"
clean
q -c "select push_device_result('$D1', true)" >/dev/null
check "ok: the time is kept" "true|0|true" "$(q -c "select (last_ok_at is not null) || '|' || failures || '|' || (gone_at is null) from push_device where id='$D1'")"
for i in 1 2 3 4; do q -c "select push_device_result('$D1', false)" >/dev/null; done
check "four failures: still sent to" "4|true" "$(q -c "select failures || '|' || (gone_at is null) from push_device where id='$D1'")"
q -c "select push_device_result('$D1', true)" >/dev/null; for i in 1 2 3 4; do q -c "select push_device_result('$D1', false)" >/dev/null; done
check "an ok in between starts the count again" "4|true" "$(q -c "select failures || '|' || (gone_at is null) from push_device where id='$D1'")"
q -c "select push_device_result('$D1', false)" >/dev/null
check "five in a row: gone" "5|false" "$(q -c "select failures || '|' || (gone_at is null) from push_device where id='$D1'")"
M=$(say "Nobody home"); check "a gone device is not sent to: skipped NO_DEVICE" "0|message|skipped|NO_DEVICE" "$(keys "$(take)")|$(row $M)"
check "the phone signs in again: the same device, live, count cleared" "1|0|true" "$(j devices "$(device https://push.example/phone-1)")|$(q -c "select failures || '|' || (gone_at is null) from push_device where id='$D1'")"
device https://push.example/tablet >/dev/null; D2=$(q -c "select id from push_device where endpoint = 'https://push.example/tablet'")
q -c "select push_device_result('$D2', false, true)" >/dev/null
M=$(say "Two devices, one gone"); T=$(take)
check "the push service says gone: only the live one is handed out" "1|$D1" "$(keys "$(j 0.devices "$T")")|$(j 0.devices.0.id "$T")"
check "dropping one he has" "true|0" "$(j ok "$(as_user $A authenticated "select push_device_drop('https://push.example/tablet')")")|$(q -c "select count(*) from push_device where id='$D2'")"
check "dropping one he does not have is no error" "true" "$(j ok "$(as_user $A authenticated "select push_device_drop('https://push.example/never')")")"
for i in 2 3 4 5 6 7 8 9 10; do device https://push.example/phone-$i >/dev/null; done
check "ten live devices" "10|10" "$(j devices "$(device https://push.example/phone-10)")|$(q -c "select count(*) from push_device where owner_id='$A' and gone_at is null")"
check "an eleventh retires the oldest" "10|f|10" "$(j devices "$(device https://push.example/phone-11)")|$(q -c "select gone_at is null from push_device where id='$D1'")|$(q -c "select count(*) from push_device where owner_id='$A' and gone_at is null")"
check "the oldest coming back is kept, and the next oldest goes" "10|t|f" "$(j devices "$(device https://push.example/phone-1)")|$(q -c "select gone_at is null from push_device where id='$D1'")|$(q -c "select gone_at is null from push_device where endpoint='https://push.example/phone-2'")"

echo "-- another user"
check "B has nothing: the board is zeros and nulls, never an error" \
  '{"hours": 24, "phone": {"got": 0, "sent": 0, "pings": 0, "failed": 0, "max_ms": null, "missed": 0, "p50_ms": null, "p95_ms": null, "devices": 0, "skipped": 0, "last_got_at": null}, "seats": [], "knocks": {"asked": 0, "arrived": 0, "refused": 0, "unclear": 0, "accepted": 0, "answered": 0, "no_answer": 0}}' \
  "$(as_user $B authenticated "select ping_board()")"
check "B cannot read the devices or the ledger" "42501|42501" "$(as_user_state $B authenticated "select * from push_device")|$(as_user_state $B authenticated "select * from owner_ping")"
check "B dropping A's address removes nothing of A's" "true|1" "$(j ok "$(as_user $B authenticated "select push_device_drop('https://push.example/phone-11')")")|$(q -c "select count(*) from push_device where owner_id='$A' and endpoint='https://push.example/phone-11'")"
check "B's own device is B's" "1|1|10" "$(j devices "$(device https://push.example/b-phone $B)")|$(j phone.devices "$(as_user $B authenticated "select ping_board()")")|$(j phone.devices "$(as_user $A authenticated "select ping_board()")")"
check "B signing in on A's phone: A's keys are untouched, and A's pings stop going to it" "1|p256-key|f|t" \
  "$(q -c "select count(*) from push_device where owner_id='$B' and endpoint='https://push.example/phone-11'" >/dev/null; j ok "$(device https://push.example/phone-11 $B b-key b-auth)" >/dev/null; q -c "select count(*) from push_device where owner_id='$B' and endpoint='https://push.example/phone-11'")|$(q -c "select p256dh from push_device where owner_id='$A' and endpoint='https://push.example/phone-11'")|$(q -c "select gone_at is null from push_device where owner_id='$A' and endpoint='https://push.example/phone-11'")|$(q -c "select gone_at is null from push_device where owner_id='$B' and endpoint='https://push.example/phone-11'")"
clean; M=$(say "For A only"); T=$(take)
check "A's ping goes to A's devices only" "0" "$(python3 -c "import json,sys; print(sum(1 for d in json.loads(sys.argv[1])[0]['devices'] if 'b-' in d['p256dh'] or d['endpoint'].endswith('b-phone')))" "$T")"
check "nobody signed in has no devices to set" "AUTH_REQUIRED" "$(PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "select push_device_set('https://push.example/x','k','a')->>'error'")"

echo "-- a test alert: the real path, measured"
clean
TP=$(as_user $A authenticated "select owner_ping_test()"); P=$(j id "$TP")
check "it is a real ping in the ledger" "true|test|due|" "$(j ok "$TP")|$(q -c "select kind || '|' || state || '|' || coalesce(code,'') from owner_ping where id='$P'")"
check "its state, for him" "due||" "$(S=$(as_user $A authenticated "select owner_ping_status('$P')"); echo "$(j state "$S")|$(j ms "$S")|$(j code "$S")")"
T=$(take)
check "the worker takes it like any other" "$P|test|HAiGEN|Test Alert|test|/|9" "$(j 0.id "$T")|$(j 0.kind "$T")|$(j 0.title "$T")|$(j 0.body "$T")|$(j 0.tag "$T")|$(j 0.url "$T")|$(keys "$(j 0.devices "$T")")"
q -c "select owner_ping_settle('$P','sent',null,9)" >/dev/null
check "sent is not got" "sent||" "$(S=$(as_user $A authenticated "select owner_ping_status('$P')"); echo "$(j state "$S")|$(j ms "$S")|$(j code "$S")")"
pass 2; q -c "select owner_ping_got('$P')" >/dev/null
S=$(as_user $A authenticated "select owner_ping_status('$P')")
check "got, with the time it took" "got|t||code,ms,state" "$(j state "$S")|$(python3 -c "import sys; print('t' if 2000 <= int(sys.argv[1]) < 6000 else sys.argv[1])" "$(j ms "$S")")|$(j code "$S")|$(keys "$S")"
check "anyone else's, or none, reads unknown" '{"ms": null, "code": null, "state": "unknown"}|{"ms": null, "code": null, "state": "unknown"}' \
  "$(as_user $B authenticated "select owner_ping_status('$P')")|$(as_user $A authenticated "select owner_ping_status(gen_random_uuid())")"
P2=$(j id "$(as_user $A authenticated "select owner_ping_test()")"); take >/dev/null; q -c "select owner_ping_settle('$P2','failed','HTTP_403',0)" >/dev/null
check "a failure shows its code" "due|HTTP_403" "$(S=$(as_user $A authenticated "select owner_ping_status('$P2')"); echo "$(j state "$S")|$(j code "$S")")"

echo "-- the rate guard"
clean
q -c "select owner_ping_owe('$A','test',gen_random_uuid()) from generate_series(1,29)" >/dev/null
M30=$(say "The thirtieth"); M31=$(say "The thirty first"); M32=$(say "The thirty second")
check "thirty in an hour are due; the thirty first and after are written, skipped RATE" "30|message|due|,message|skipped|RATE,message|skipped|RATE" \
  "$(pings "state = 'due'")|$(row $M30),$(row $M31),$(row $M32)"
check "a test alert under the same guard" "false|RATE|33" "$(TP=$(as_user $A authenticated "select owner_ping_test()"); echo "$(j ok "$TP")|$(j code "$TP")")|$(pings)"
check "skipped is never handed out" "30" "$(keys "$(take 100)")"
check "they are counted on the board" "33|3" "$(BD=$(as_user $A authenticated "select ping_board()"); echo "$(j phone.pings "$BD")|$(j phone.skipped "$BD")")"
check "B is not held back by A's burst" "true" "$(j ok "$(as_user $B authenticated "select owner_ping_test()")")"
pass 3601; M=$(say "An hour on")
check "an hour on, he is pinged again" "message|due|" "$(row $M)"

echo "-- the board, with numbers put there by hand"
clean
q -c "select continuity_room_deliver('$A','$CL','Duet on call',0,null,true)" >/dev/null
for i in 1 2 3 4 5; do dave "Claude, number $i" "'$CL'" >/dev/null; done
q -c "set session_replication_role = replica;
  with o as (select message_id, seat, row_number() over (partition by seat order by seq) n from agent_room_delivery where connection_id = '$CL')
  update agent_room_delivery v set
    acked_at = case when o.seat = '' and o.n <= 3 then v.queued_at + make_interval(secs => o.n * 0.1) end,
    queued_at = case when o.seat = '' and o.n = 4 then v.queued_at - interval '2 minutes' else v.queued_at end
  from o where o.message_id = v.message_id and o.seat = v.seat and v.connection_id = '$CL'" >/dev/null
q -c "with m as (select id, created_at, row_number() over (order by created_at) n from agent_room_message)
  insert into agent_knock (owner_id, connection_id, message_id, root_id, message_at, state, asked_at, accepted_at, arrived_at, answered_at)
  select '$A', '$CL', id, id, created_at, (array['answered','no_answer','refused','unclear','answered'])[n],
         case when n = 5 then now() - interval '30 hours' else now() end,
         case when n in (1,2,5) then now() end, case when n in (1,5) then now() end, case when n in (1,5) then now() end from m" >/dev/null
q -c "insert into owner_ping (owner_id, kind, source_id, created_at, state, sent_at, got_at, code)
  select '$A', 'test', gen_random_uuid(), t0, st, case when st in ('sent','got') then t0 + interval '200 milliseconds' end, t0 + make_interval(secs => ms / 1000.0), c
    from (values (now() - interval '1 minute', 'got', 1000, null), (now() - interval '2 minutes', 'got', 2000, null), (now() - interval '3 minutes', 'got', 3000, null),
                 (now() - interval '4 minutes', 'sent', null, null), (now() - interval '5 minutes', 'failed', null, 'EXPIRED'), (now() - interval '6 minutes', 'skipped', null, 'RATE'),
                 (now(), 'due', null, null), (now() - interval '30 hours', 'got', 9000, null)) v(t0, st, ms, c)" >/dev/null
BD=$(as_user $A authenticated "select ping_board()")
check "its shape" "hours,knocks,phone,seats|confirmed,connection,handed,max_ms,name,p50_ms,p95_ms,seat,unconfirmed|accepted,answered,arrived,asked,no_answer,refused,unclear|devices,failed,got,last_got_at,max_ms,missed,p50_ms,p95_ms,pings,sent,skipped" \
  "$(keys "$BD")|$(keys "$(j seats.0 "$BD")")|$(keys "$(j knocks "$BD")")|$(keys "$(j phone "$BD")")"
check "24 hours by default" "24" "$(j hours "$BD")"
check "a seat: handed 5, confirmed 3 at 100, 200 and 300 ms, one unconfirmed past a minute" "$CL|Claude||5|3|1|200|290|300" \
  "$(j seats.0.connection "$BD")|$(j seats.0.name "$BD")|$(j seats.0.seat "$BD")|$(j seats.0.handed "$BD")|$(j seats.0.confirmed "$BD")|$(j seats.0.unconfirmed "$BD")|$(j seats.0.p50_ms "$BD")|$(j seats.0.p95_ms "$BD")|$(j seats.0.max_ms "$BD")"
check "its second seat on its own line: handed 5, none confirmed, none late yet" "2|Duet on call|5|0|0|||" \
  "$(keys "$(j seats "$BD")")|$(j seats.1.seat "$BD")|$(j seats.1.handed "$BD")|$(j seats.1.confirmed "$BD")|$(j seats.1.unconfirmed "$BD")|$(j seats.1.p50_ms "$BD")|$(j seats.1.p95_ms "$BD")|$(j seats.1.max_ms "$BD")"
check "the knocks: 4 asked, 2 accepted, 1 arrived and answered, and where the rest stand" "4|2|1|1|1|1|1" \
  "$(j knocks.asked "$BD")|$(j knocks.accepted "$BD")|$(j knocks.arrived "$BD")|$(j knocks.answered "$BD")|$(j knocks.no_answer "$BD")|$(j knocks.refused "$BD")|$(j knocks.unclear "$BD")"
check "his phone: 9 devices, 7 pings, 4 sent, 3 got at 1, 2 and 3 seconds, 1 failed, 1 skipped" "9|7|4|3|1|1|2000|2900|3000|0" \
  "$(j phone.devices "$BD")|$(j phone.pings "$BD")|$(j phone.sent "$BD")|$(j phone.got "$BD")|$(j phone.failed "$BD")|$(j phone.skipped "$BD")|$(j phone.p50_ms "$BD")|$(j phone.p95_ms "$BD")|$(j phone.max_ms "$BD")|$(j phone.missed "$BD")"
check "the last receipt is the newest one" "t" "$(q -c "select '$(j phone.last_got_at "$BD")'::timestamptz = (select max(got_at) from owner_ping where owner_id = '$A')")"
BD=$(as_user $A authenticated "select ping_board(48)")
check "48 hours takes in the old knock and the old ping" "48|5|3|2|2|8|4|9000" \
  "$(j hours "$BD")|$(j knocks.asked "$BD")|$(j knocks.accepted "$BD")|$(j knocks.arrived "$BD")|$(j knocks.answered "$BD")|$(j phone.pings "$BD")|$(j phone.got "$BD")|$(j phone.max_ms "$BD")"
BD=$(as_user $A authenticated "select ping_board(1)")
check "one hour still has today's" "1|7|4" "$(j hours "$BD")|$(j phone.pings "$BD")|$(j knocks.asked "$BD")"
check "hours are kept inside 1 and 720, and none given is 24" "1|720|24" "$(j hours "$(as_user $A authenticated "select ping_board(0)")")|$(j hours "$(as_user $A authenticated "select ping_board(100000)")")|$(j hours "$(as_user $A authenticated "select ping_board(null)")")"
check "B still reads nothing of A's" "0|0|0" "$(BD=$(as_user $B authenticated "select ping_board()"); echo "$(keys "$(j seats "$BD")")|$(j knocks.asked "$BD")|$(j phone.got "$BD")")"
q -c "alter table owner_ping add constraint test_broken check (false) not valid" >/dev/null
say "Missed on purpose" >/dev/null 2>&1
check "a ping that was never written shows on the board as missed" "1" "$(j phone.missed "$(as_user $A authenticated "select ping_board()")")"
q -c "alter table owner_ping drop constraint test_broken" >/dev/null; q -c "select owner_ping_sweep()" >/dev/null
check "and is not missed once the sweep has written it" "0|message|due|" "$(j phone.missed "$(as_user $A authenticated "select ping_board()")")|$(row "$(q -c "select id from agent_room_message where body = 'Missed on purpose'")")"

echo "-- who may call"
for fn in "owner_ping_due()" "owner_ping_take()" "owner_ping_take(5)" "owner_ping_sweep()" "owner_ping_settle(gen_random_uuid(),'sent')" "owner_ping_got(gen_random_uuid())" \
          "push_device_result(gen_random_uuid(), true)" "owner_ping_owe('$A','test',gen_random_uuid())" "owner_ping_words('$A','test',gen_random_uuid())" \
          "owner_ping_owed('$A', now() - interval '1 day')" "owner_ping_limits()"; do
  check "signed in cannot call $fn; nor can anyone not signed in" "42501|42501" "$(as_user_state $A authenticated "select $fn")|$(as_user_state $A anon "select $fn")"
done
for t in owner_ping push_device; do
  check "nor read or write $t" "42501|42501|42501" "$(as_user_state $A authenticated "select * from $t")|$(as_user_state $A anon "select * from $t")|$(as_user_state $A authenticated "delete from $t")"
done
for fn in "push_device_set('https://push.example/x','k','a')" "push_device_drop('https://push.example/x')" "owner_ping_test()" "owner_ping_status(gen_random_uuid())" "ping_board()"; do
  check "not signed in cannot call $fn" "42501" "$(as_user_state $A anon "select $fn")"
done
for fn in "owner_ping_due()" "owner_ping_take(0)" "owner_ping_sweep()" "owner_ping_settle(gen_random_uuid(),'sent')" "owner_ping_got(gen_random_uuid())" "push_device_result(gen_random_uuid(), true)"; do
  check "the worker can call $fn" "ok" "$(as_user_state $A service_role "select $fn")"
done
check "the worker reads the tables" "ok|ok" "$(as_user_state $A service_role "select * from owner_ping")|$(as_user_state $A service_role "select * from push_device")"
# A tap opens the exact thing (27 December 2026): the take hands the worker a ping's id and not what it is about, so the worker reads
# that from the ledger by that id (api/_pingWorker.ts, `ledgerSources`). An id, never a word; and nobody else can read it.
XM=$(say "The exact one"); XT=$(take 100)
XP=$(python3 -c "import json,sys; print([x['id'] for x in json.loads(sys.argv[1]) if x['kind']=='message' and x['body'].startswith('The exact one')][0])" "$XT")
check "the take hands the worker the ping's id, and not which thing it is about" "$(pid $XM)|" "$XP|$(python3 -c "import json,sys; print([x.get('source_id','') for x in json.loads(sys.argv[1]) if x['id']==sys.argv[2]][0])" "$XT" "$XP")"
check "the worker reads which thing that ping is about, by that id" "message|$XM" "$(as_user $A service_role "select kind || '|' || source_id from owner_ping where id = '$XP'")"
check "and he, signed in, cannot read that of any ping" "42501" "$(as_user_state $A authenticated "select source_id from owner_ping where id = '$XP'")"
check "row level security is on, with no policy" "true|true|0" "$(q -c "select (select relrowsecurity from pg_class where relname='owner_ping') || '|' || (select relrowsecurity from pg_class where relname='push_device') || '|' || (select count(*) from pg_policies where tablename in ('owner_ping','push_device'))")"

echo "-- the ops script, against stand-ins for pg_net, pg_cron and vault"
clean
q -c "create schema net; create table net.calls (at timestamptz default clock_timestamp(), url text, headers jsonb, body jsonb);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
  returns bigint language plpgsql as \$\$ begin
    if current_setting('test.net_down', true) = '1' then raise exception 'the network is down'; end if;
    insert into net.calls (url, headers, body) values (url, headers, body); return 1; end \$\$;
  create schema cron; create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as \$\$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid \$\$;
  create function cron.unschedule(i bigint) returns boolean language sql as \$\$ delete from cron.job where jobid = i returning true \$\$;
  create schema vault; create table vault.secrets (name text, secret text);
  create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets" >/dev/null
ops() { grep -v '^create extension' "$OPS" | q -f - 2>&1 || true; }
check "without the knock's secret it stops" "owner_ping_cron stopped, nothing changed" "$(ops | grep -o 'owner_ping_cron stopped, nothing changed' | head -1)"
q -c "insert into vault.secrets values ('knock_cron_secret', 'the-secret')" >/dev/null
check "it runs: one kick, one clock, nothing due" "1|5 seconds|0" "$(ops | tail -1)"
check "twice is fine" "1|5 seconds|0|1" "$(ops | tail -1)|$(q -c "select count(*) from cron.job")"
M=$(say "Kick")
check "a ping owed calls the worker at once, as the knock's caller" "1|https://jarvis-rebuild.vercel.app/api/agent|ping|Bearer the-secret|{}" \
  "$(q -c "select count(*) from net.calls")|$(q -c "select url || '|' || (headers->>'x-jarvis-worker') || '|' || (headers->>'authorization') || '|' || body::text from net.calls")"
q -c "select owner_ping_owe('$A','test',gen_random_uuid()) from generate_series(1,29)" >/dev/null
q -c "truncate net.calls" >/dev/null; M=$(say "Over the rate")
check "a ping that is skipped calls nobody" "message|skipped|RATE|0" "$(row $M)|$(q -c "select count(*) from net.calls")"
clean; q -c "truncate net.calls" >/dev/null
M=$(j id "$(q -c "set test.net_down = '1'" -c "select continuity_room_post_seat('$A','$CL','','Net is down','dave')" 2>/dev/null)")
check "a kick that cannot be made stops neither the post nor the ping" "message|due||0" "$(row $M)|$(q -c "select count(*) from net.calls")"
JOB=$(q -c "select command from cron.job where jobname = 'jarvis-owner-ping'")
q -c "$JOB" >/dev/null
check "the clock calls the worker while something is due" "1|ping" "$(q -c "select count(*) from net.calls")|$(q -c "select headers->>'x-jarvis-worker' from net.calls")"
take >/dev/null; q -c "truncate net.calls" >/dev/null; q -c "$JOB" >/dev/null
check "and calls nobody when nothing is" "0" "$(q -c "select count(*) from net.calls")"

echo "-- rollback, forward again, and under the later migrations"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "the rollback leaves nothing, twice over" "0|0|0" "$(q -c "select (select count(*) from pg_proc where proname like 'owner_ping%' or proname like 'push_device%' or proname = 'ping_board') || '|' ||
  (select count(*) from pg_class where relname like 'owner_ping%' or relname like 'push_device%') || '|' || (select count(*) from pg_trigger where tgname like 'owner_ping%')")"
check "and the Room, the questions, the requests and the flags still work" "1|1|1|1" \
  "$([ -n "$(say "Still here after the rollback")" ] && echo 1)|$([ -n "$(ask "Still asking after the rollback?")" ] && echo 1)|$([ -n "$(req "Still requesting")" ] && echo 1)|$([ -n "$(flag stalled job-9)" ] && echo 1)"
check "the ops script will not run without 0092" "owner_ping_cron stopped, nothing changed" "$(ops | grep -o 'owner_ping_cron stopped, nothing changed' | head -1)"
q -f "$UP" >/dev/null
M=$(say "Forward again")
check "forward again applies clean and pings" "message|due|" "$(row $M)"
check "what waited while it was off, and the ten minutes before it, is written by the first sweep" "5|6" "$(q -c "select owner_ping_sweep()")|$(pings)"
for f in 0088 0089 0090; do q -f "$(ls "$here"/../migrations/$f*.sql)" >/dev/null; done
q -f "$DOWN" >/dev/null; q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
M=$(say "Under the later chain"); device https://push.example/later >/dev/null; T=$(take 100)
check "under 0088 to 0090 it rolls back, applies and pings the same" "message|due||Under the later chain" "$(row $M | sed 's/$/|/')$(python3 -c "import json,sys; print([x['body'] for x in json.loads(sys.argv[1]) if x['kind']=='message' and x['body'].startswith('Under')][0])" "$T")"
check "and exactly once" "1" "$(q -c "select count(*) from owner_ping where kind = 'message' and source_id = '$M'")"

echo
if [ $fail = 0 ]; then echo "ALL OK ($count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
