#!/usr/bin/env bash
# Real-Postgres proof for Track 3 migration 0008 (a guest moves their own booking, fine:81). No real project.
# It loads the Track 3 schema (track3/0001 to 0007), never the live project's migrations: bookings live in Track 3.
#
# Usage: eval "$(./local_pg.sh start)"; ./guestmove.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_guestmove_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
qerr() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@" 2>&1 | sed -n 's/.*ERROR:  //p' | head -1; }
code() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "$1" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
as_role() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "set role $1" -c "$2" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d.get(sys.argv[1])
print('' if v is None else (str(v).lower() if isinstance(v,bool) else v))" "$1" "$2"; }
fail=0; n=0
check() { n=$((n+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

M="$here/../track3/0008_guest_move.sql"
q -f "$here/stub_supabase.sql" >/dev/null 2>&1
check "0008 refuses a database with no bookings table" "track3 0008 stopped, nothing changed. No bookings table here. This file is for the Track 3 project, after 0003." "$(qerr -f "$M")"
q -c "create schema if not exists extensions" >/dev/null
for f in $(ls "$here"/../track3/000[1-7]_*.sql | sort); do q -f "$f" >/dev/null 2>&1; done

O=00000000-0000-0000-0000-0000000000a1
ORG=$(q -c "insert into orgs (name, template) values ('Personal','personal') returning id" | head -1)
T=$(q -c "insert into bookable_types (org_id, owner_id, name, duration_min) values ('$ORG','$O','Meeting',30) returning id" | head -1)
L=$(q -c "insert into booking_links (org_id, owner_id, bookable_type_id, slug, visibility) values ('$ORG','$O','$T','abcdefghjk','link_only') returning id" | head -1)
# Every time is built from the clock: day d at hour h, in UTC, d days from now.
at() { q -c "select to_char(date_trunc('day', now() at time zone 'utc') + make_interval(days => $1, hours => $2, mins => ${3:-0}), 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')"; }
book() { q -c "insert into bookings (org_id, owner_id, booking_link_id, bookable_type_id, requester_name, requester_email, time_range) values ('$ORG','$O','$L','$T','$1','guest@example.com', tstzrange('$2','$3','[)')) returning id" | head -1; }
move() { q -c "select booking_guest_move('$1','$2','$3')"; }
range() { q -c "select to_char(lower(time_range) at time zone 'utc','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')||'|'||to_char(upper(time_range) at time zone 'utc','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') from bookings where id='$1'"; }

echo "-- the fault, before 0008"
check "(before: there is no way to move a booking but the owner's hand)" "0" "$(q -c "select count(*) from pg_proc where proname='booking_guest_move'")"

echo "-- 0008"
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "running it twice is fine: one of each function, one check" "1|1|1|1" "$(q -c "select (select count(*) from pg_proc where proname='booking_guest_move')||'|'||(select count(*) from pg_proc where proname='booking_guest_cancel')||'|'||(select count(*) from pg_proc where proname='booking_guest_refusal')||'|'||(select count(*) from pg_constraint where conname='bookable_types_guest_policy_check')")"
check "a service that was there starts on today's behaviour: any time, no limit" "0|" "$(q -c "select guest_change_notice_hours||'|'||coalesce(guest_max_moves::text,'') from bookable_types where id='$T'")"
check "a notice past a month, or a count past twenty, is not a policy" "23514" "$(code "update bookable_types set guest_change_notice_hours=1000 where id='$T'")"

echo "-- one statement moves it"
A1=$(at 3 15); A2=$(at 3 15 30); B1=$(at 4 10); B2=$(at 4 10 30); C1=$(at 5 9); C2=$(at 5 9 30)
G=$(book Guest "$A1" "$A2")
R=$(move "$G" "$B1" "$B2")
check "the move is taken" "true" "$(j moved "$R")"
check "the same booking, by id, at the new time" "$B1|$B2" "$(range "$G")"
check "it is counted" "1" "$(q -c "select guest_moves from bookings where id='$G'")"
check "the answer says where it was, for the notice to the owner" "$A1" "$(q -c "select to_char((('$R'::jsonb)->>'was_start')::timestamptz at time zone 'utc','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')")"
check "there is still one booking, never two" "1" "$(q -c "select count(*) from bookings")"
H=$(book Other "$A1" "$A2")
check "the old hour is free the same instant: somebody else takes it" "1" "$(q -c "select count(*) from bookings where id='$H' and status='confirmed'")"
check "the new hour is taken: a booking on it is refused by the constraint" "23P01" "$(code "insert into bookings (org_id, owner_id, booking_link_id, bookable_type_id, requester_name, requester_email, time_range) values ('$ORG','$O','$L','$T','Third','third@example.com', tstzrange('$B1','$B2','[)'))")"

echo "-- never double-booked"
R=$(move "$H" "$B1" "$B2")
check "a move onto a taken hour is an answer, not a failure" "TAKEN" "$(j error "$R")"
check "and it changed nothing: the booking stands where it was, uncounted" "$A1|$A2|0" "$(range "$H")|$(q -c "select guest_moves from bookings where id='$H'")"
R=$(move "$H" "$(at 4 10 15)" "$(at 4 10 45)")
check "a move that only overlaps a taken hour is refused too" "TAKEN" "$(j error "$R")"
# two guests go for the same free hour in the same moment
tmp=$(mktemp -d)
( move "$G" "$C1" "$C2" > "$tmp/a" ) & ( move "$H" "$C1" "$C2" > "$tmp/b" ) & wait
RA=$(cat "$tmp/a"); RB=$(cat "$tmp/b"); rm -rf "$tmp"
check "two moves for one hour at once: exactly one is taken" "1" "$(printf '%s\n%s\n' "$(j moved "$RA")" "$(j moved "$RB")" | grep -c true)"
check "and the other is told it went" "1" "$(printf '%s\n%s\n' "$(j error "$RA")" "$(j error "$RB")" | grep -c TAKEN)"
check "no two confirmed bookings overlap, and none was lost" "2|0" "$(q -c "select (select count(*) from bookings where status='confirmed')||'|'||(select count(*) from bookings a join bookings b on a.id<b.id and a.owner_id=b.owner_id and a.status='confirmed' and b.status='confirmed' and a.time_range && b.time_range)")"
q -c "delete from bookings" >/dev/null

echo "-- the owner's policy"
G=$(book Guest "$A1" "$A2")
R=$(move "$G" "$A1" "$A2")
check "a move to the time it already has is not a move" "false|true|0" "$(j moved "$R")|$(j same "$R")|$(q -c "select guest_moves from bookings where id='$G'")"
q -c "update bookable_types set guest_max_moves=1 where id='$T'" >/dev/null
check "one move allowed: the first goes" "true" "$(j moved "$(move "$G" "$B1" "$B2")")"
check "and the second is refused by the count" "NO_MOVES_LEFT" "$(j error "$(move "$G" "$C1" "$C2")")"
check "refused means untouched" "$B1|$B2" "$(range "$G")"
q -c "update bookable_types set guest_max_moves=0 where id='$T'; update bookings set guest_moves=0" >/dev/null
check "zero is never" "NO_MOVES_LEFT" "$(j error "$(move "$G" "$C1" "$C2")")"
q -c "update bookable_types set guest_max_moves=null, guest_change_notice_hours=48 where id='$T'" >/dev/null
S=$(book Soon "$(at 1 12)" "$(at 1 12 30)")
check "inside the notice a guest cannot move it" "TOO_LATE" "$(j error "$(move "$S" "$C1" "$C2")")"
check "nor cancel it" "TOO_LATE" "$(j error "$(q -c "select booking_guest_cancel('$S')")")"
check "it still stands" "confirmed" "$(q -c "select status from bookings where id='$S'")"
check "outside the notice the move goes" "true" "$(j moved "$(move "$G" "$C1" "$C2")")"
check "the notice is measured on the clock it is given, not the caller's" "TOO_LATE" "$(j error "$(q -c "select booking_guest_move('$G','$B1','$B2', '$C1'::timestamptz - interval '47 hours')")")"
q -c "update bookable_types set guest_change_notice_hours=0 where id='$T'" >/dev/null
check "a booking that has begun cannot be moved" "STARTED" "$(j error "$(q -c "select booking_guest_move('$G','$B1','$B2', '$C1'::timestamptz + interval '1 minute')")")"
check "a move to a time already past is not a time" "INVALID" "$(j error "$(q -c "select booking_guest_move('$G', now() - interval '2 hours', now() - interval '1 hour')")")"
check "an end before its start is not a time" "INVALID" "$(j error "$(move "$G" "$B2" "$B1")")"
check "a booking nobody made is not found" "NOT_FOUND" "$(j error "$(move 00000000-0000-0000-0000-00000000dead "$B1" "$B2")")"

echo "-- cancel, under the same policy"
R=$(q -c "select booking_guest_cancel('$S')")
check "with no notice set, cancel is what it has always been" "true|false|cancelled" "$(j cancelled "$R")|$(j already "$R")|$(q -c "select status from bookings where id='$S'")"
R=$(q -c "select booking_guest_cancel('$S')")
check "cancelled twice is one cancellation, and still a yes" "true|true" "$(j cancelled "$R")|$(j already "$R")"
check "a cancelled booking cannot be moved back on" "NOT_STANDING" "$(j error "$(move "$S" "$B1" "$B2")")"
check "its hour is free" "true" "$(j moved "$(move "$G" "$(at 1 12)" "$(at 1 12 30)")")"

echo "-- whose functions they are"
check "a visitor's key cannot call the move" "42501" "$(as_role anon "select booking_guest_move('$G','$B1','$B2')")"
check "a signed-in user cannot call it either" "42501" "$(as_role authenticated "select booking_guest_move('$G','$B1','$B2')")"
check "nor the cancel" "42501" "$(as_role anon "select booking_guest_cancel('$G')")"
check "the server's own role can" "" "$(as_role service_role "select booking_guest_move('$G','$B1','$B2')")"

echo "-- its undo"
D="$here/../track3/rollback/0008_guest_move_down.sql"
before="$(q -c "select count(*)||'|'||coalesce(string_agg(id::text||lower(time_range)::text||status, ',' order by id),'') from bookings")"
q -f "$D" >/dev/null; q -f "$D" >/dev/null
check "the undo, run twice, leaves none of it" "0|0|0" "$(q -c "select (select count(*) from pg_proc where proname like 'booking_guest_%')||'|'||(select count(*) from information_schema.columns where column_name in ('guest_change_notice_hours','guest_max_moves','guest_moves','moved_at'))||'|'||(select count(*) from pg_constraint where conname='bookable_types_guest_policy_check')")"
check "and no booking moved or went with it" "$before" "$(q -c "select count(*)||'|'||coalesce(string_agg(id::text||lower(time_range)::text||status, ',' order by id),'') from bookings")"
q -f "$M" >/dev/null
check "and 0008 applies again after its undo" "3" "$(q -c "select count(*) from pg_proc where proname like 'booking_guest_%'")"

if [ "$fail" = "0" ]; then echo "PASS $n of $n"; else echo "FAILED"; exit 1; fi
