#!/usr/bin/env bash
# Real-Postgres proof for migration 0113 (his marks on Room messages, on every phone of his): his alone, the newer change wins, a mark
# taken off is learned by the other phone, the Room's record is never touched and no assistant can read a mark.
#
# Usage: eval "$(./local_pg.sh start)"; ./roommarks.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_roommarks_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null 2>&1
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
code() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" "$@" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v, ensure_ascii=False) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=$((fail+1)); fi; }

M="$here/../migrations/0113_room_marks.sql"; DOWN="$here/../rollback/0113_room_marks_down.sql"
q -f "$here/stub_supabase.sql" >/dev/null 2>&1
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b; CL=50000000-0000-0000-0000-00000000000a
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
q -f "$M" >/dev/null; q -f "$M" >/dev/null
M1=$(j id "$(q -c "select continuity_room_post_seat('$A','$CL','Duet','The wake proof passed.',null,null,'information',null,null)")")
M2=$(j id "$(q -c "select continuity_room_post_seat('$A','$CL','P1','A second line.',null,null,'information',null,null)")")
BEFORE=$(q -c "select md5(string_agg(m::text, '' order by id)) from agent_room_message m")
put() { as_user ${2:-$A} authenticated "select room_marks_put('$1'::jsonb)"; }
marks() { as_user ${1:-$A} authenticated "select room_marks()"; }
ago() { q -c "select to_char(now() - interval '$1', 'YYYY-MM-DD\"T\"HH24:MI:SS.MSOF')"; }

echo "-- it runs on the Room alone, and twice"
check "one table, his alone: no policy and nothing granted to a signed-in role" "1|0|0" "$(q -c "select (select count(*) from pg_class where relname='room_mark')||'|'||(select count(*) from pg_policies where tablename='room_mark')||'|'||(select count(*) from information_schema.role_table_grants where table_name='room_mark' and grantee in ('authenticated','anon','public'))")"
check "the table holds marks and times, and no column for a word of the message" "owner_id,message_id,star,pin,react,changed_at,saved_at" "$(q -c "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_name='room_mark'")"

echo "-- one phone marks, the other reads"
check "a star and a reaction from his phone are taken" "true|1|0" "$(R=$(put "[{\"id\":\"$M1\",\"star\":\"s1\",\"react\":[\"+1\"],\"at\":\"$(ago '10 minutes')\"}]"); echo "$(j ok "$R")|$(j took "$R")|$(j skipped "$R")")"
R=$(marks)
check "his other phone reads it, with who said the message and its words from the Room's own record" "$M1|s1|[\"+1\"]|Duet|The wake proof passed." "$(j marks.0.id "$R")|$(j marks.0.star "$R")|$(j marks.0.react "$R")|$(j marks.0.who "$R")|$(j marks.0.text "$R")"
check "a pin made later on the other phone wins, and the star it sent along is kept" "1|s1|p1" "$(j took "$(put "[{\"id\":\"$M1\",\"star\":\"s1\",\"pin\":\"p1\",\"react\":[\"+1\"],\"at\":\"$(ago '5 minutes')\"}]")")|$(R=$(marks); echo "$(j marks.0.star "$R")|$(j marks.0.pin "$R")")"
check "an older change from a phone that was offline never writes over the newer one" "0|p1" "$(j took "$(put "[{\"id\":\"$M1\",\"react\":[],\"at\":\"$(ago '8 minutes')\"}]")")|$(j marks.0.pin "$(marks)")"
check "the same change sent twice is one" "0" "$(j took "$(put "[{\"id\":\"$M1\",\"star\":\"s1\",\"pin\":\"p1\",\"react\":[\"+1\"],\"at\":\"$(q -c "select to_char(changed_at, 'YYYY-MM-DD\"T\"HH24:MI:SS.USOF') from room_mark where message_id='$M1'")\"}]")")"
check "every mark taken off is a row with nothing in it, so the other phone learns it" "1|||[]" "$(j took "$(put "[{\"id\":\"$M1\",\"react\":[],\"at\":\"$(ago '1 minute')\"}]")")|$(R=$(marks); echo "$(j marks.0.star "$R")|$(j marks.0.pin "$R")|$(j marks.0.react "$R")")"
check "a phone whose clock runs ahead is set to now, so a later change still wins" "t" "$(put "[{\"id\":\"$M2\",\"star\":\"s2\",\"at\":\"$(q -c "select to_char(now() + interval '3 days', 'YYYY-MM-DD\"T\"HH24:MI:SSOF')")\"}]" >/dev/null; q -c "select changed_at <= clock_timestamp() from room_mark where message_id='$M2'")"

echo "-- his alone"
check "another account reads none of his" "[]" "$(j marks "$(marks $B)")"
check "another account cannot mark his message: it is left out and said" "0|1|0" "$(R=$(put "[{\"id\":\"$M1\",\"star\":\"x\",\"at\":\"$(ago '0 minutes')\"}]" $B); echo "$(j took "$R")|$(j skipped "$R")|$(q -c "select count(*) from room_mark where owner_id='$B'")")"
check "signed out, both are refused" "42501|42501" "$(code -c "set role anon" -c "select room_marks()")|$(code -c "set role anon" -c "select room_marks_put('[]'::jsonb)")"
check "he cannot read or write the table itself" "42501|42501" "$(code -c "set role authenticated" -c "select * from room_mark")|$(code -c "set role authenticated" -c "insert into room_mark (owner_id, message_id, changed_at) values ('$A','$M1',now())")"
check "a mark that is a paragraph, thirteen reactions, an id that is not one, a time that is not one: each refused whole" "INVALID_INPUT|INVALID_INPUT|INVALID_INPUT|INVALID_INPUT|INVALID_INPUT" \
  "$(j error "$(put "[{\"id\":\"$M1\",\"star\":\"$(head -c 60 /dev/zero | tr '\0' a)\",\"at\":\"$(ago '0 minutes')\"}]")")|$(j error "$(put "[{\"id\":\"$M1\",\"react\":[\"a\",\"b\",\"c\",\"d\",\"e\",\"f\",\"g\",\"h\",\"i\",\"j\",\"k\",\"l\",\"m\"],\"at\":\"$(ago '0 minutes')\"}]")")|$(j error "$(put "[{\"id\":\"nope\",\"at\":\"$(ago '0 minutes')\"}]")")|$(j error "$(put "[{\"id\":\"$M1\",\"at\":\"whenever\"}]")")|$(j error "$(put '{"id":1}')")"

echo "-- the Room's record, and the assistants"
check "the Room's record is byte for byte what it was" "$BEFORE" "$(q -c "select md5(string_agg(m::text, '' order by id)) from agent_room_message m")"
check "no delivery, no knock and no ping came of a mark" "0|0" "$(q -c "select count(*) from owner_ping")|$(q -c "select count(*) from agent_knock")"
check "what an assistant is handed names no mark" "0" "$(q -c "select (continuity_room_read('$A','$CL',null,50)::text ~ 'star|\"pin\"|react')::int")"
check "no function an assistant's door can call reads the table" "room_marks,room_marks_put" "$(q -c "select string_agg(proname, ',' order by proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and pg_get_functiondef(p.oid) ~ '\mroom_mark\M' and p.prokind = 'f'")"

echo "-- the undo"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "undone twice: the table and both functions gone, the Room as it was" "0|0|$BEFORE" "$(q -c "select (select count(*) from pg_class where relname='room_mark')||'|'||(select count(*) from pg_proc where proname like 'room_marks%')")|$(q -c "select md5(string_agg(m::text, '' order by id)) from agent_room_message m")"
q -f "$M" >/dev/null
check "and it applies again after its undo" "1" "$(q -c "select count(*) from pg_class where relname='room_mark'")"

echo
if [ "$fail" = 0 ]; then echo "ALL OK ($count of $count checks)"; else echo "FAILED ($fail of $count checks)"; exit 1; fi
