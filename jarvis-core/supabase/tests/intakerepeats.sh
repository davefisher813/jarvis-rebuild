#!/usr/bin/env bash
# Real-Postgres proof for 0105 (an assistant's check-in is handed when a repeat falls: `nth` on an event, `until` inside a reminder).
# No real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./intakerepeats.sh
#
# It holds that the two fields are handed over, that nothing else about the list moved (the text is compared with 0093's), that a field nobody
# named still never leaves, that who may call is as it was, and that the undo puts 0093's list back to the letter.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=intakerepeats_test
BASE="$here/../migrations/0093_intake.sql"; UP="$here/../migrations/0105_intake_repeats.sql"; DOWN="$here/../rollback/0105_intake_repeats_down.sql"
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
fail=0; count=0
check() { count=$((count+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [${3:0:400}]"; fail=$((fail+1)); fi; }
stops() { q -f "$1" 2>&1 | grep -o "$2" | head -1 || true; }
def() { q -c "select pg_get_functiondef('public.intake_data(text,jsonb)'::regprocedure)"; }
acl() { q -c "select coalesce(proacl::text,'none') || '|' || prosecdef::text || '|' || provolatile::text from pg_proc where oid = 'public.intake_data(text,jsonb)'::regprocedure"; }
ask() { q -c "select intake_data('$1', '$2'::jsonb)"; }

echo "-- the guard"
q -f "$here/stub_supabase.sql" >/dev/null
check "without 0093 it stops and says so" "0105 stopped, nothing changed. No intake_data(text, jsonb) here. Apply 0093 first." "$(stops "$UP" '0105 stopped, nothing changed.*')"
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 008[89]_*|009[0-24-9]_*|01*) continue;; esac; q -f "$f" >/dev/null; done
WAS="$(def)"; WHO="$(acl)"
EVENT='{"title":"Board","date":"2027-01-04","start":"19:00","recurrence":"monthly","nth":[1],"until":"2027-12-31","interval":2,"notes":"his own","personId":"p1"}'
REM='{"text":"Vitamins","reminder":{"time":"08:00","until":"2027-06-01","repeat":{"kind":"daily"},"note":"his own"}}'
check "as 0093 has it, the first Monday is not said" "" "$(ask event "$EVENT" | grep -o '"nth"' || true)"
check "nor that a reminder ends" "" "$(ask reminder "$REM" | grep -o '"until"' || true)"

echo "-- forward, twice"
q -f "$UP" >/dev/null; ONCE="$(def)"; q -f "$UP" >/dev/null
check "running it again changes nothing" "same" "$([ "$ONCE" = "$(def)" ] && echo same || echo moved)"
check "an event says which weekday of the month" "[1]|2|2027-12-31" "$(q -c "select (intake_data('event','$EVENT'::jsonb)->'nth')::text || '|' || (intake_data('event','$EVENT'::jsonb)->>'interval') || '|' || (intake_data('event','$EVENT'::jsonb)->>'until')")"
check "a reminder says when it ends" "2027-06-01" "$(q -c "select intake_data('reminder','$REM'::jsonb)->'reminder'->>'until'")"
check "his notes on it, and who it is with, still never leave" "" "$(echo "$(ask event "$EVENT")$(ask reminder "$REM")" | grep -oE 'his own|personId|note' | head -1 || true)"
check "nothing else on the list moved" "same" "$([ "$WAS" = "$(def | sed -e "s/'interval', 'nth', 'exdates'/'interval', 'exdates'/" -e "s/'repeat', 'until', 'paused'/'repeat', 'paused'/")" ] && echo same || echo moved)"
check "who may call it is as it was" "$WHO" "$(acl)"
# The query in docs/catalog/AGENT-INTAKE-SQL.md ("0105"), read out of the page and run as it is written there.
PAGE="$here/../../../docs/catalog/AGENT-INTAKE-SQL.md"
check "the page's own check reads as it says it will" "t|t|f" "$(q -c "$(awk '/^## 0105/{on=1} on&&/^```sql/{sql=1;next} sql&&/^```/{exit} sql' "$PAGE")")"
check "a task is handed what it was" '{"due": "2027-01-04", "text": "Rent"}' "$(ask task '{"text":"Rent","due":"2027-01-04","until":"x","nth":[1],"notes":"n"}')"
check "a kind it does not know is handed nothing" "{}" "$(ask note '{"nth":[1],"until":"x","title":"t"}')"

echo "-- back, twice, and forward again"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "the undo is 0093's list to the letter" "same" "$([ "$WAS" = "$(def)" ] && echo same || echo moved)"
check "with who may call it untouched" "$WHO" "$(acl)"
q -f "$UP" >/dev/null
check "and it goes forward again" "same" "$([ "$ONCE" = "$(def)" ] && echo same || echo moved)"

echo "$count checks, $fail failed"; psql -qAt -d postgres -c "drop database if exists $DB" >/dev/null
[ "$fail" -eq 0 ]
