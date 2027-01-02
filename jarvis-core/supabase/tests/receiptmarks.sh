#!/usr/bin/env bash
# Real-Postgres proof for 0116 (W1's reviewed marks, the mail receipts and G2's grant, the same on every device): a mark made on one
# phone is read on the other, the first review stands, a phone's clock is not believed past its limits, a mail move is ids only and
# one row however often it is sent, the grant is one row for one assistant in one workspace for one action, its five are counted in
# one place, a use asked twice is one, nobody is given anything by the migration, who may call, what the clock clears, and the way
# back. No clock is waited on, and every time is built from the database's own clock. No real project, nobody's real record.
#
# Usage: eval "$(./local_pg.sh start)"; ./receiptmarks.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=receiptmarks_test
UP="$here/../migrations/0116_receipts_across_devices.sql"; DOWN="$here/../rollback/0116_receipts_across_devices_down.sql"
PURGE="$here/../migrations/0115_timed_purge.sql"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=error" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=error" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
as_user_state() { local out st
  if out=$(PGOPTIONS="-c client_min_messages=error" psql -qAt -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "set role $2" \
      -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 >/dev/null); then echo ok; return; fi
  st=$(echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1); echo "${st:-fail}"; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
len() { python3 -c "import json,sys;print(len(json.loads(sys.argv[2])[sys.argv[1]]))" "$1" "$2"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:400}]"; fail=$((fail+1)); fi; }

echo "-- the database: stub, every migration before the 01xx, fixtures"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
q -f "$UP" >/dev/null; q -f "$UP" >/dev/null
check "running it twice is fine: four tables" "4" "$(q -c "select count(*) from pg_class where relname in ('receipt_mark','mail_receipt','owner_grant','owner_grant_use') and relkind='r'")"
check "the migration gives nobody a grant, a mark or a receipt" "0|0|0" "$(q -c "select (select count(*) from owner_grant) || '|' || (select count(*) from receipt_mark) || '|' || (select count(*) from mail_receipt)")"
check "the numbers are his picks: five changes, thirty days, a year for a mark" "5|30|365" \
  "$(q -c "select (jarvis_receipt_limits()->>'grant_changes') || '|' || (jarvis_receipt_limits()->>'grant_days') || '|' || (jarvis_receipt_limits()->>'mark_days')")"
check "no column holds his words: the text ones are ids and short codes" "mail_receipt.key,mail_receipt.op,owner_grant.action,owner_grant.assistant,owner_grant.workspace,owner_grant_use.action,owner_grant_use.assistant,owner_grant_use.workspace,receipt_mark.how,receipt_mark.receipt_id" \
  "$(q -c "select string_agg(table_name || '.' || column_name, ',' order by table_name, column_name) from information_schema.columns where table_name in ('receipt_mark','mail_receipt','owner_grant','owner_grant_use') and data_type in ('text','character varying','jsonb','json')")"

me() { as_user ${2:-$A} authenticated "select $1"; }
iso() { q -c "select to_char((now() + interval '$1') at time zone 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"')"; }

echo "-- W1: reviewed on one phone, reviewed on the other"
R1=11111111-1111-4111-8111-111111111111; R2=22222222-2222-4222-8222-222222222222; R3=33333333-3333-4333-8333-333333333333
T1=$(iso "-2 hours"); T2=$(iso "-1 hour")
P=$(me "receipt_marks_put('[{\"id\":\"$R1\",\"at\":\"$T1\",\"how\":\"opened\"},{\"id\":\"$R2\",\"at\":\"$T2\",\"how\":\"marked\"}]'::jsonb)")
check "phone one sends two marks, and both are taken" "true|2" "$(j ok "$P")|$(j taken "$P")"
G=$(me "receipt_marks_read()")
check "phone two reads them, each with when and how" "2|opened|marked" "$(len marks "$G")|$(q -c "select how from receipt_mark where receipt_id='$R1'")|$(q -c "select how from receipt_mark where receipt_id='$R2'")"
check "the time is the phone's own, as sent" "t" "$(q -c "select reviewed_at = '$T1'::timestamptz from receipt_mark where receipt_id='$R1'" | sed 's/true/t/')"
me "receipt_marks_put('[{\"id\":\"$R1\",\"at\":\"$(iso "-1 minute")\",\"how\":\"marked\"}]'::jsonb)" >/dev/null
check "the first review stands: a later one from another phone changes neither the time nor the how" "t|opened|2" \
  "$(q -c "select reviewed_at = '$T1'::timestamptz from receipt_mark where receipt_id='$R1'" | sed 's/true/t/')|$(q -c "select how from receipt_mark where receipt_id='$R1'")|$(q -c "select count(*) from receipt_mark where owner_id='$A'")"
me "receipt_marks_put('[{\"id\":\"$R2\",\"at\":\"$(iso "-3 hours")\",\"how\":\"opened\"}]'::jsonb)" >/dev/null
check "an earlier review that arrives late (a phone that was offline) moves the time back, and the how stays the first one saved" "t|marked" \
  "$(q -c "select reviewed_at < '$T2'::timestamptz from receipt_mark where receipt_id='$R2'" | sed 's/true/t/')|$(q -c "select how from receipt_mark where receipt_id='$R2'")"
SINCE=$(j at "$(me "receipt_marks_read()")")
me "receipt_marks_put('[{\"id\":\"$R3\",\"how\":\"marked\"}]'::jsonb)" >/dev/null
check "read since the last answer, only the new mark comes; a mark with no time is now" "1|$R3|t" \
  "$(len marks "$(me "receipt_marks_read('$SINCE')")")|$(j marks.0.id "$(me "receipt_marks_read('$SINCE')")")|$(q -c "select reviewed_at > now() - interval '1 minute' from receipt_mark where receipt_id='$R3'" | sed 's/true/t/')"
me "receipt_marks_put('[{\"id\":\"far-ahead\",\"at\":\"$(iso "3 days")\"},{\"id\":\"too-old\",\"at\":\"$(iso "-400 days")\"},{\"id\":\"bad id with spaces\"},{\"id\":\"odd-time\",\"at\":\"yesterday-ish\"},7]'::jsonb)" >/dev/null
check "a phone's clock is not believed: far ahead is held to five minutes, past the year is not kept, a bad id is not kept, an unreadable time is now" "t||0|t" \
  "$(q -c "select reviewed_at <= now() + interval '6 minutes' from receipt_mark where receipt_id='far-ahead'" | sed 's/true/t/')|$(q -c "select receipt_id from receipt_mark where receipt_id='too-old'")|$(q -c "select count(*) from receipt_mark where receipt_id like 'bad%'")|$(q -c "select reviewed_at > now() - interval '1 minute' from receipt_mark where receipt_id='odd-time'" | sed 's/true/t/')"
check "something that is not a list, or is too long, is refused whole" "BAD_MARKS|BAD_MARKS" \
  "$(j code "$(me "receipt_marks_put('{\"id\":\"x\"}'::jsonb)")")|$(j code "$(me "receipt_marks_put((select jsonb_agg(jsonb_build_object('id', 'm' || g)) from generate_series(1, 201) g))")")"
check "somebody else reads none of his, and writes only their own" "0|1" "$(len marks "$(me "receipt_marks_read()" $B)")|$(me "receipt_marks_put('[{\"id\":\"$R1\"}]'::jsonb)" $B >/dev/null; q -c "select count(*) from receipt_mark where owner_id='$B'")"
check "nobody signed out is answered, and the server's own role is not the owner" "42501|42501|42501" \
  "$(as_user_state $A anon "select receipt_marks_read()")|$(as_user_state $A anon "select receipt_marks_put('[]'::jsonb)")|$(as_user_state $A service_role "select receipt_marks_read()")"
check "his own role cannot read or write the tables" "42501|42501|42501|42501" \
  "$(as_user_state $A authenticated "select * from receipt_mark")|$(as_user_state $A authenticated "insert into mail_receipt (owner_id, key, op, message_ids, at) values ('$A','1700000000000:trash','trash','{x}',now())")|$(as_user_state $A authenticated "update owner_grant set uses = 0")|$(as_user_state $A authenticated "select * from owner_grant_use")"
q -c "insert into receipt_mark (owner_id, receipt_id, reviewed_at, how) values ('$A', 'year-old', now() - interval '366 days', 'marked')" >/dev/null
check "a mark past its year is not read, and goes the next time he writes, clock or no clock (R2)" "0|0" \
  "$(python3 -c "import json,sys;print(sum(1 for m in json.loads(sys.argv[1])['marks'] if m['id']=='year-old'))" "$(me "receipt_marks_read()")")|$(me "receipt_marks_put('[]'::jsonb)" >/dev/null; q -c "select count(*) from receipt_mark where receipt_id='year-old'")"

echo "-- the mail receipts: ids only, one row for one move"
MS=$(q -c "select (extract(epoch from now() - interval '10 minutes') * 1000)::bigint")
AT=$(q -c "select to_timestamp($MS / 1000.0)")
put() { me "mail_receipts_put('$1', '$2', '$3'::text[], '$4'::timestamptz)" ${5:-$A}; }
check "a move is saved" "true" "$(j ok "$(put "$MS:archive" archive '{m1,m2,m3}' "$AT")")"
put "$MS:archive" archive '{m1,m9}' "$AT" >/dev/null
check "the same move sent again, by the tab or by the other phone, is still one row, as first sent" "1|3" "$(q -c "select count(*) from mail_receipt where owner_id='$A'")|$(q -c "select cardinality(message_ids) from mail_receipt where owner_id='$A'")"
J=$(me "mail_receipts_read()")
check "the other phone reads it: what move, when, which messages" "1|archive|3|$MS:archive" "$(len jobs "$J")|$(j jobs.0.op "$J")|$(python3 -c "import json,sys;print(len(json.loads(sys.argv[1])['jobs'][0]['ids']))" "$J")|$(j jobs.0.key "$J")"
check "one message taken back leaves the move; the rest stay" "2" "$(me "mail_receipts_drop('{m2}'::text[])" >/dev/null; q -c "select cardinality(message_ids) from mail_receipt where owner_id='$A'")"
check "the last ones taken back, the move is gone" "0" "$(me "mail_receipts_drop('{m1,m3,m7}'::text[])" >/dev/null; q -c "select count(*) from mail_receipt where owner_id='$A'")"
check "a move that is not one is refused: a key that is not a time and a move, a move that does not match its key, no ids, a time past the day, a time ahead" "BAD_RECEIPT|BAD_RECEIPT|BAD_RECEIPT|BAD_RECEIPT|BAD_RECEIPT" \
  "$(j code "$(put "soon:archive" archive '{m1}' "$AT")")|$(j code "$(put "$MS:archive" trash '{m1}' "$AT")")|$(j code "$(put "$MS:trash" trash '{}' "$AT")")|$(j code "$(me "mail_receipts_put('$MS:trash', 'trash', '{m1}'::text[], now() - interval '25 hours')")")|$(j code "$(me "mail_receipts_put('$MS:trash', 'trash', '{m1}'::text[], now() + interval '1 hour')")")"
put "$MS:trash" trash '{m4}' "$AT" >/dev/null; put "$MS:trash" trash '{m4,m5}' "$AT" $B >/dev/null
check "somebody else's move is theirs: he reads one, they read one, and his drop leaves theirs" "1|1|1" \
  "$(len jobs "$(me "mail_receipts_read()")")|$(len jobs "$(me "mail_receipts_read()" $B)")|$(me "mail_receipts_drop('{m4,m5}'::text[])" >/dev/null; q -c "select count(*) from mail_receipt where owner_id='$B'")"
q -c "insert into mail_receipt (owner_id, key, op, message_ids, at) values ('$A', '1700000000000:trash', 'trash', '{m6}', now() - interval '25 hours')" >/dev/null
check "a move past its day is not read, and goes the next time he saves one" "0|0" \
  "$(len jobs "$(me "mail_receipts_read()")")|$(put "$MS:archive" archive '{m8}' "$AT" >/dev/null; q -c "select count(*) from mail_receipt where owner_id='$A' and key like '1700000000000%'")"

echo "-- G2: one assistant, one workspace, one action, of one account"
give() { me "grant_give('${1:-haigen}', '${2:-personal}', '${3:-inbox_task}')" ${4:-$A}; }
use() { me "grant_use('${2:-haigen}', '${3:-personal}', 'inbox_task', '$1')" ${4:-$A}; }
u() { printf '%08d-0000-4000-8000-000000000000' "$1"; }
check "with no grant the answer is no, and that is all it says" "true|false|none" "$(R=$(use $(u 1)); echo "$(j ok "$R")|$(j allowed "$R")|$(j why "$R")")"
GV=$(give)
check "he gives it: thirty days from now, five left" "true|true|5|0|t" \
  "$(j ok "$GV")|$(j grant.live "$GV")|$(j grant.left "$GV")|$(j grant.uses "$GV")|$(q -c "select until_at between now() + interval '29 days 23 hours' and now() + interval '30 days 1 minute' from owner_grant where owner_id='$A'" | sed 's/true/t/')"
check "a grant for something his ruling does not list is refused, and so is a name that is not one" "BAD_GRANT|BAD_GRANT|BAD_GRANT" \
  "$(j code "$(give haigen personal send_mail)")|$(j code "$(give 'Not A Code' personal inbox_task)")|$(j code "$(give haigen 'Has Space' inbox_task)")"
check "phone one spends two, phone two spends three: five in all, counted in one place" "true|true|true|true|true|0" \
  "$(j allowed "$(use $(u 1))")|$(j allowed "$(use $(u 2))")|$(j allowed "$(use $(u 3))")|$(j allowed "$(use $(u 4))")|$(R=$(use $(u 5)); echo "$(j allowed "$R")|$(j grant.left "$R")")"
check "G5: the sixth is no, whichever phone asks" "false|spent|5" "$(R=$(use $(u 6)); echo "$(j allowed "$R")|$(j why "$R")|$(j grant.uses "$R")")"
check "a use asked twice (a reply that was lost) is one use, and still yes" "true|again|5" "$(R=$(use $(u 3)); echo "$(j allowed "$R")|$(j why "$R")|$(q -c "select uses from owner_grant where owner_id='$A' and workspace='personal'")")"
check "a new workspace needs its own grant: the same assistant there has none" "false|none" "$(R=$(use $(u 7) haigen work); echo "$(j allowed "$R")|$(j why "$R")")"
check "and so does another assistant in the same workspace" "false|none" "$(R=$(use $(u 7) other personal); echo "$(j allowed "$R")|$(j why "$R")")"
give haigen work >/dev/null
check "given there, it has its own five and leaves the first one's count alone" "true|4|5" "$(R=$(use $(u 7) haigen work); echo "$(j allowed "$R")|$(j grant.left "$R")")|$(q -c "select uses from owner_grant where owner_id='$A' and workspace='personal'")"
check "somebody else's account has none of it" "false|none|0" "$(R=$(use $(u 8) haigen personal $B); echo "$(j allowed "$R")|$(j why "$R")")|$(len grants "$(me "grant_read()" $B)")"
RD=$(me "grant_read()")
check "every phone reads the same two grants, with what is left of each" "2|0|4|5|30" "$(len grants "$RD")|$(j grants.0.left "$RD")|$(j grants.1.left "$RD")|$(j changes "$RD")|$(j days "$RD")"
check "he takes one back: no use is allowed after, on any phone, and a use that was allowed before is not allowed again" "true|false|ended|false" \
  "$(j grant.ended "$(me "grant_end('haigen', 'work', 'inbox_task')")")|$(R=$(use $(u 9) haigen work); echo "$(j allowed "$R")|$(j why "$R")")|$(j allowed "$(use $(u 7) haigen work)")"
check "taking back what is not there is not an error" "true" "$(j ok "$(me "grant_end('haigen', 'nowhere', 'inbox_task')")")"
check "given again it is a new grant: five, and a use from the old one does not count as one of the new" "5|false|true|4" \
  "$(j grant.left "$(give)")|$(j allowed "$(use $(u 1))")|$(R=$(use $(u 10)); echo "$(j allowed "$R")|$(j grant.left "$R")")"
q -c "update owner_grant set until_at = now() - interval '1 minute' where owner_id='$A' and workspace='personal'" >/dev/null
check "G4: past its thirty days it allows nothing and reads as not live" "false|expired|false|0" "$(R=$(use $(u 11)); echo "$(j allowed "$R")|$(j why "$R")|$(j grant.live "$R")|$(j grant.left "$R")")"
check "nobody signed out can read, give, end or use; the server's own role cannot give" "42501|42501|42501|42501|42501" \
  "$(as_user_state $A anon "select grant_read()")|$(as_user_state $A anon "select grant_give('haigen','personal','inbox_task')")|$(as_user_state $A anon "select grant_end('haigen','personal','inbox_task')")|$(as_user_state $A anon "select grant_use('haigen','personal','inbox_task', gen_random_uuid())")|$(as_user_state $A service_role "select grant_give('haigen','personal','inbox_task')")"

echo "-- what the clock clears"
check "his own role cannot run the clearing" "42501" "$(as_user_state $A authenticated "select jarvis_receipts_expire()")"
q -c "insert into receipt_mark (owner_id, receipt_id, reviewed_at, how) values ('$A', 'year-old', now() - interval '366 days', 'marked'), ('$B', 'year-old', now() - interval '366 days', 'opened')" >/dev/null
q -c "insert into mail_receipt (owner_id, key, op, message_ids, at) values ('$B', '1700000000000:trash', 'trash', '{m6}', now() - interval '25 hours')" >/dev/null
E=$(q -c "select jarvis_receipts_expire()")
check "marks past the year and moves past the day go, counted; the rest stay" "2|1|t|t" "$(j reviewed_mark "$E")|$(j mail_receipt "$E")|$(q -c "select count(*) >= 3 from receipt_mark where owner_id='$A'" | sed 's/true/t/')|$(q -c "select count(*) = 1 from mail_receipt where owner_id='$B'" | sed 's/true/t/')"
check "a year on, everything here has gone: marks, moves, and grants that ended long ago with their uses" "0|0|0|0" \
  "$(q -c "select jarvis_receipts_expire(now() + interval '400 days')" >/dev/null; q -c "select (select count(*) from receipt_mark) || '|' || (select count(*) from mail_receipt) || '|' || (select count(*) from owner_grant) || '|' || (select count(*) from owner_grant_use)")"
q -f "$PURGE" >/dev/null
q -c "insert into receipt_mark (owner_id, receipt_id, reviewed_at, how) values ('$A', 'year-old', now() - interval '366 days', 'marked')" >/dev/null
TP=$(q -c "select timed_purge()")
check "with 0115 here its clock does the clearing, and the count is in its log" "1|reviewed_mark:1" "$(j store "$TP")|$(q -c "select string_agg(what || ':' || n, ',') from purge_log where owner_id='$A'")"

echo "-- the way back, and forward again"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "rolled back twice: no table and no function of it, and 0115's clock goes on without it" "0|0|true|0" \
  "$(q -c "select (select count(*) from pg_class where relname in ('receipt_mark','mail_receipt','owner_grant','owner_grant_use')) || '|' || (select count(*) from pg_proc where proname in ('receipt_marks_put','receipt_marks_read','mail_receipts_put','mail_receipts_drop','mail_receipts_read','grant_read','grant_give','grant_end','grant_use','jarvis_receipts_expire','jarvis_grant_json','jarvis_receipt_owner','jarvis_receipt_limits','jarvis_grant_actions'))")|$(TP=$(q -c "select timed_purge()"); echo "$(j ok "$TP")|$(j store "$TP")")"
q -f "$UP" >/dev/null
check "applied again it takes a mark" "1" "$(j taken "$(me "receipt_marks_put('[{\"id\":\"$R1\"}]'::jsonb)")")"

echo
if [ "$fail" -eq 0 ]; then echo "ALL OK ($count checks)"; else echo "$fail FAILED of $count"; exit 1; fi
