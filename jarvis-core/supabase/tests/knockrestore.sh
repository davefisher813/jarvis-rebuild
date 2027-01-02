#!/usr/bin/env bash
# Real-Postgres proof for migration 0122 (the wake rule's function, put back) and for the order that mends the night of 1 January 2027.
# It builds the database the way it should stand, then builds it the way that night left it (the wake migrations run again from 0089
# on a database already at 0107, two refusals, the function dropped on the database's own hint), and holds that 0090 again, 0104 and
# 0122 leave the second word for word the first: every function, grant, constraint, trigger, column and index. No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./knockrestore.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
GOOD=jarvis_knockrestore_good; NIGHT=jarvis_knockrestore_night; OLD=jarvis_knockrestore_old
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=$((fail+1)); fi; }
mig() { ls "$here"/../migrations/"$1"_*.sql; }
run() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$1" -f "$2" >/dev/null; }
qerr() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$1" "${@:2}" 2>&1 | sed -n 's/.*ERROR:  //p' | head -1; }
code() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$1" "${@:2}" 2>&1 | sed -n 's/^.*ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$1" "${@:2}"; }
base() { # a database with everything before the 01xx migrations
  PGOPTIONS="-c client_min_messages=warning" psql -qAt -d postgres -c "drop database if exists $1" -c "create database $1 encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
  run "$1" "$here/stub_supabase.sql" 2>/dev/null
  for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; run "$1" "$f"; done
}
# Everything a later reader could see differ: each function's text and grants, each constraint, trigger, column and index.
shape() { psql -qAt -d "$1" <<'SQL'
select 'F '||p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p where pronamespace='public'::regnamespace and prokind='f' order by 1;
select 'C '||conrelid::regclass||' '||conname||' '||md5(pg_get_constraintdef(oid)) from pg_constraint where connamespace='public'::regnamespace order by 1;
select 'T '||tgrelid::regclass||' '||tgname||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1;
select 'K '||table_name||'.'||column_name||' '||data_type||' '||coalesce(column_default,'-') from information_schema.columns where table_schema='public' order by 1;
select 'I '||indexname||' '||md5(indexdef) from pg_indexes where schemaname='public' order by 1;
SQL
}
differ() { diff <(shape "$1") <(shape "$2") | grep -c '^[<>]' || true; }
M="$(mig 0122)"
# 0102 is on hold and is never run here.
IN_ORDER="0100 0101 0103 0104 0105 0106 0107 0108 0109 0110 0111 0112 0113 0114 0115 0116 0121"
# That night, as it was posted: from 0089 again, in the list's order. 0101 and 0103 are tried where the list has them.
THAT_NIGHT="0105 0106 0107 0109 0108 0110 0111 0112 0113 0121 0114 0116 0115"

echo "-- the database as it should stand"
base $GOOD; for m in $IN_ORDER; do run $GOOD "$(mig $m)"; done
check "the wake rule answers on it" "0" "$(q $GOOD -c "select count(*) from jarvis_knock_due()")"

echo "-- the night of 1 January: already at 0107, then run again from 0089"
base $NIGHT; for m in 0100 0101 0103 0104 0105 0106 0107; do run $NIGHT "$(mig $m)"; done
run $NIGHT "$(mig 0089)"; run $NIGHT "$(mig 0097)"
check "0101 is refused on a newer rule, as it was live" "42P13" "$(code $NIGHT -f "$(mig 0101)")"
check "0103 is refused on a newer rule, as it was live" "42P13" "$(code $NIGHT -f "$(mig 0103)")"
for m in $THAT_NIGHT; do run $NIGHT "$(mig $m)"; done
q $NIGHT -c "drop function if exists jarvis_knock_owed(integer)" >/dev/null
check "0101 then refuses in the words that were posted" "0101 stopped, nothing changed. jarvis_knock_due() here is not 0097's. Apply 0097 first." "$(qerr $NIGHT -f "$(mig 0101)")"
check "with the function gone the wake rule cannot answer at all" "42883" "$(code $NIGHT -c "select count(*) from jarvis_knock_due()")"
check "and the take that knocks fails with it" "42883" "$(code $NIGHT -c "select room_knock_take()")"
check "0089 run again cut a Room message back to 4000 characters" "1" "$(q $NIGHT -c "select count(*) from pg_proc where proname = 'jarvis_room_post_0083' and prosrc ~ 'between 1 and 4000'")"
check "two things differ from the database as it should stand" "3" "$(differ $GOOD $NIGHT)"

echo "-- the mend: 0122 by itself brings the wake back; 0090 again and 0104 are the Room's message length"
# 2 January 2027: the first file of the mend stopped live, and the wake waited behind it for no reason. 0122 needs neither of the others.
run $NIGHT "$M"
check "0122 by itself: the wake rule answers again" "0" "$(q $NIGHT -c "select count(*) from jarvis_knock_due()")"
check "0122 by itself: the take that knocks runs again" "" "$(qerr $NIGHT -c "select room_knock_take()")"
check "what still differs is the Room message's length alone" "2" "$(differ $GOOD $NIGHT)"
run $NIGHT "$(mig 0090)"; run $NIGHT "$(mig 0104)"
check "nothing differs from the database as it should stand" "0" "$(differ $GOOD $NIGHT)"
check "the wake rule answers again" "0" "$(q $NIGHT -c "select count(*) from jarvis_knock_due()")"
check "the take that knocks runs again" "" "$(qerr $NIGHT -c "select room_knock_take()")"
check "a Room message holds 50000 characters again" "0" "$(q $NIGHT -c "select count(*) from pg_proc where proname = 'jarvis_room_post_0083' and prosrc ~ 'between 1 and 4000'")"
check "the function is 0110's, word for word" "$(q $GOOD -c "select md5(pg_get_functiondef('jarvis_knock_owed(integer)'::regprocedure))")" "$(q $NIGHT -c "select md5(pg_get_functiondef('jarvis_knock_owed(integer)'::regprocedure))")"
check "nobody but the database's own functions may call it" "0" "$(q $NIGHT -c "select count(*) from (select (aclexplode(proacl)).grantee g from pg_proc where proname = 'jarvis_knock_owed') a join pg_roles r on r.oid = a.g where r.rolname in ('anon','authenticated','service_role')")"

echo "-- safe to run again, and where nothing was wrong"
run $NIGHT "$M"; run $NIGHT "$(mig 0090)"; run $NIGHT "$(mig 0104)"
check "a second run of all three changes nothing" "0" "$(differ $GOOD $NIGHT)"
run $GOOD "$M"
base $OLD; for m in $IN_ORDER; do run $OLD "$(mig $m)"; done
check "on a database where nothing was dropped it changes nothing" "0" "$(differ $OLD $GOOD)"

echo "-- it only puts back 0110's"
base $OLD; for m in 0100 0101 0103 0104 0105 0106 0107; do run $OLD "$(mig $m)"; done
check "it refuses before 0110" "0122 stopped, nothing changed. 0110 is not here. This only puts back 0110's own function." "$(qerr $OLD -f "$M")"
check "and leaves 0107's rule as it was" "0" "$(q $OLD -c "select position('proof boolean' in pg_get_function_result('jarvis_knock_owed(integer)'::regprocedure))")"

echo "-- 0101 and 0103 are not the mend"
check "0101 is still refused after the mend: it is not to be run again" "42P13" "$(code $NIGHT -f "$(mig 0101)")"
check "and so is 0103" "42P13" "$(code $NIGHT -f "$(mig 0103)")"
check "their refusal changed nothing" "0" "$(differ $GOOD $NIGHT)"

for d in $GOOD $NIGHT $OLD; do psql -qAt -d postgres -c "drop database if exists $d" >/dev/null; done
echo; if [ $fail -eq 0 ]; then echo "ALL OK ($count checks)"; else echo "$fail of $count FAILED"; exit 1; fi
