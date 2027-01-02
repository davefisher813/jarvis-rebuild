#!/usr/bin/env bash
# Real-Postgres proof for the PARKED coach_share.sql (coach and client, live). It is not a migration and is not to be run on any real
# database: see the head of coach_share.sql. This only shows the drawing does what it says. No real project.
# Three accounts: A the athlete, C the coach, S a stranger. And B, a second athlete, so "only their own shares" has another side.
#
# Usage: eval "$(../tests/local_pg.sh start)"; ./coachshare.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=jarvis_coachshare_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null 2>&1
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
as_user() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | tail -1; }
code_of() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "set role $2" \
  -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"$2\"}', false)" -c "$3" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
j() { python3 -c "import json,sys
d=json.loads(sys.argv[2]) if sys.argv[2] else {}
v=d
for k in sys.argv[1].split('.'):
    v=(v[int(k)] if len(v)>int(k) else None) if isinstance(v,list) else (v.get(k) if isinstance(v,dict) else None)
print('' if v is None else (json.dumps(v) if isinstance(v,(dict,list)) else (str(v).lower() if isinstance(v,bool) else v)))" "$1" "$2"; }
len() { python3 -c "import json,sys;print(len(json.loads(sys.argv[1])))" "$1"; }
fail=0; n=0
check() { n=$((n+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

M="$here/coach_share.sql"; DOWN="$here/coach_share_down.sql"
q -f "$here/../tests/stub_supabase.sql" >/dev/null 2>&1
# The whole chain as it is live (the 01xx migrations are each proven by themselves), then this one.
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 01*) continue;; esac; q -f "$f" >/dev/null; done
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b; C=00000000-0000-0000-0000-00000000000c; S=00000000-0000-0000-0000-00000000000d
q -c "insert into auth.users (id, email) values ('$A','a@example.test'),('$B','b@example.test'),('$C','c@example.test'),('$S','s@example.test') on conflict (id) do nothing" >/dev/null

echo "-- before it"
check "(before: there is nothing to ask for a share)" "0" "$(q -c "select count(*) from pg_proc where proname like 'coach_share%'")"

echo "-- the parked file"
q -f "$M" >/dev/null; q -f "$M" >/dev/null
check "running it twice is fine: four tables, twelve functions, six policies" "4|12|6" "$(q -c "select (select count(*) from pg_tables where schemaname='public' and tablename like 'coach_share%')||'|'||(select count(*) from pg_proc where proname like 'coach_share%')||'|'||(select count(*) from pg_policies where tablename like 'coach_share%')")"
ath() { as_user $A authenticated "$1"; }; coach() { as_user $C authenticated "$1"; }; other() { as_user $S authenticated "$1"; }
DAY=$(date -u +%Y-%m-%d)
PLAN='{"id":"week","client":"Athlete","coach":"Trainer","date":"'$DAY'","lighter":false,"lifts":[{"day":"Monday","name":"Bench Press","sets":2,"low":8,"high":10,"load":100,"unit":"lb","cue":"Elbows in"}]}'
sess() { echo "{\"id\":\"$1\",\"day\":\"Monday\",\"signed\":\"Athlete\",\"time\":\"${DAY}T15:10:00.000Z\",\"actual\":[{\"index\":0,\"name\":\"Bench Press\",\"load\":100,\"reps\":$2,\"author\":\"Athlete\"}]}"; }

echo "-- the invitation"
check "nobody signed in can invite" "AUTH_REQUIRED" "$(j error "$(q -c "select coach_share_invite('Athlete','Trainer','{}')")")"
check "a visitor's key cannot call it at all" "42501" "$(code_of $A anon "select coach_share_invite('Athlete','Trainer','{}')")"
R=$(ath "select coach_share_invite('Athlete','Trainer','{\"plan\":true,\"sessions\":true}')"); SH=$(j share_id "$R"); CODE=$(j code "$R")
check "the athlete gets a code: twelve characters a person can read out" "yes" "$(python3 -c "import re,sys;print('yes' if re.fullmatch(r'[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}', sys.argv[1]) else 'no')" "$CODE")"
check "the code is nowhere in the database, only its hash" "0|64" "$(q -c "select (select count(*) from coach_share where row_to_json(coach_share)::text like '%$CODE%')||'|'||(select length(code_hash) from coach_share where id='$SH')")"
check "not even the athlete can read the hash back" "42501" "$(code_of $A authenticated "select code_hash from coach_share")"
check "it runs out in 48 hours" "t" "$(q -c "select code_expires_at between now() + interval '47 hours' and now() + interval '49 hours' from coach_share where id='$SH'")"
check "the athlete sees it as invited, with nobody on it" "invited|" "$(j shares.0.state "$(ath "select coach_share_mine()")")|$(j shares.0.since "$(ath "select coach_share_mine()")")"
R2=$(ath "select coach_share_invite('athlete','TRAINER','{\"plan\":true}')")
check "asking again for the same coach is the same share with a new code" "$SH|different" "$(j share_id "$R2")|$([ "$(j code "$R2")" != "$CODE" ] && echo different || echo same)"
check "and the first code is dead" "NOT_FOUND" "$(j error "$(coach "select coach_share_accept('$CODE')")")"
CODE=$(j code "$R2")

echo "-- published before anyone has the code: nobody reads it"
check "the athlete publishes a plan and two signed sessions" "3" "$(j items "$(ath "select coach_share_put('$SH', '[{\"kind\":\"plan\",\"id\":\"week\",\"body\":$PLAN},{\"kind\":\"session\",\"id\":\"s1\",\"body\":$(sess s1 8)},{\"kind\":\"session\",\"id\":\"s2\",\"body\":$(sess s2 9)}]')")")"
check "the coach-to-be reads no share, no item" "0|0|0" "$(coach "select count(*) from coach_share")|$(coach "select count(*) from coach_share_item")|$(len "$(coach "select coach_share_athletes()")")"
check "a note is refused, wherever it sits in what was sent" "INVALID_PAYLOAD|notes are never shared" "$(R=$(ath "select coach_share_put('$SH', '[{\"kind\":\"session\",\"id\":\"s3\",\"body\":{\"id\":\"s3\",\"actual\":[{\"index\":0,\"note\":\"felt heavy\"}]}}]')"); echo "$(j error "$R")|$(j detail "$R")")"
check "and nothing of that call landed" "3" "$(q -c "select count(*) from coach_share_item where share_id='$SH'")"

echo "-- the code: one use, the other person, a signed-in account"
check "a wrong code is no share" "NOT_FOUND" "$(j error "$(other "select coach_share_accept('AAAAAAAAAAAA')")")"
check "the athlete cannot take their own code" "own code" "$(j detail "$(ath "select coach_share_accept('$CODE')")")"
check "nobody signed in cannot take it" "AUTH_REQUIRED" "$(j error "$(q -c "select coach_share_accept('$CODE')")")"
R=$(coach "select coach_share_accept('$(echo "$CODE" | tr 'A-Z' 'a-z' | sed 's/\(....\)/\1-/g')')")
check "the coach takes it, typed in small letters with dashes" "$SH|Athlete" "$(j share_id "$R")|$(j athlete_name "$R")"
check "the code is spent: the stranger gets nothing with it" "NOT_FOUND" "$(j error "$(other "select coach_share_accept('$CODE')")")"
check "and its hash is gone" "t" "$(q -c "select code_hash is null from coach_share where id='$SH'")"
check "the athlete sees who has access and since when" "active|Trainer|t" "$(M1=$(ath "select coach_share_mine()"); echo "$(j shares.0.state "$M1")|$(j shares.0.coach_name "$M1")|$(q -c "select since is not null from coach_share where id='$SH'")")"

echo "-- the coach reads, and only reads"
V=$(coach "select coach_share_view('$SH')")
check "the coach's list has the athlete" "1|Athlete|3" "$(L=$(coach "select coach_share_athletes()"); echo "$(len "$L")|$(j 0.athlete_name "$L")|$(j 0.items "$L")")"
check "the shared view is the plan and the two sessions" "3" "$(len "$(j items "$V")")"
check "row security hands the coach the same three rows" "3|1" "$(coach "select count(*) from coach_share_item")|$(coach "select count(*) from coach_share")"
check "the coach cannot add an item" "42501" "$(code_of $C authenticated "insert into coach_share_item (share_id, kind, item_id, body) values ('$SH','session','x','{}')")"
check "nor change one" "42501" "$(code_of $C authenticated "update coach_share_item set body='{}'")"
check "nor delete one" "42501" "$(code_of $C authenticated "delete from coach_share_item")"
check "nor touch the share" "42501" "$(code_of $C authenticated "update coach_share set stopped_at=null")"
check "nor publish through the athlete's function" "NOT_FOUND" "$(j error "$(coach "select coach_share_put('$SH', '[{\"kind\":\"session\",\"id\":\"x\",\"body\":{}}]')")")"
check "the athlete cannot write around the function either" "42501" "$(code_of $A authenticated "update coach_share set coach_id='$S'")"

echo "-- the stranger"
check "reads no share, no item, no suggestion" "0|0|0" "$(other "select count(*) from coach_share")|$(other "select count(*) from coach_share_item")|$(other "select count(*) from coach_share_suggestion")"
check "has no athletes and no view" "0|NOT_FOUND" "$(len "$(other "select coach_share_athletes()")")|$(j error "$(other "select coach_share_view('$SH')")")"
check "cannot suggest, stop or publish" "NOT_FOUND|NOT_FOUND|NOT_FOUND" "$(j error "$(other "select coach_share_suggest('$SH','{\"a\":1}')")")|$(j error "$(other "select coach_share_stop('$SH')")")|$(j error "$(other "select coach_share_put('$SH','[]')")")"
check "a visitor reads nothing" "42501" "$(code_of $S anon "select count(*) from coach_share_item")"

echo "-- only their own: a second athlete"
RB=$(as_user $B authenticated "select coach_share_invite('Second','Trainer','{}')"); SB=$(j share_id "$RB")
as_user $B authenticated "select coach_share_put('$SB', '[{\"kind\":\"plan\",\"id\":\"w\",\"body\":$PLAN}]')" >/dev/null
check "the coach does not see an athlete who has not been accepted" "1|3" "$(len "$(coach "select coach_share_athletes()")")|$(coach "select count(*) from coach_share_item")"
check "one athlete never reads another's share" "1|3" "$(ath "select count(*) from coach_share")|$(ath "select count(*) from coach_share_item")"

echo "-- choosing entries: one record taken back"
check "the athlete takes one session back" "2" "$(j items "$(ath "select coach_share_put('$SH', '[]', '[{\"kind\":\"session\",\"id\":\"s2\"}]')")")"
check "the coach no longer has it" "2" "$(coach "select count(*) from coach_share_item")"
check "the athlete's list says what each share holds" "plan,session" "$(python3 -c "import json,sys;print(','.join(i['kind'] for i in json.loads(sys.argv[1])['shares'][0]['items']))" "$(ath "select coach_share_mine()")")"

echo "-- a suggestion waits for the athlete"
G=$(j id "$(coach "select coach_share_suggest('$SH', '{\"version\":\"1\",\"plan\":$PLAN}')")")
check "the coach's suggestion is waiting" "1|waiting" "$(q -c "select count(*)||'|'||min(state) from coach_share_suggestion where id='$G'")"
check "it changed nothing the athlete published" "2" "$(q -c "select count(*) from coach_share_item where share_id='$SH'")"
check "the athlete sees it" "$G" "$(j suggestions.0.id "$(ath "select coach_share_mine()")")"
check "a suggestion with a note in it is refused" "INVALID_PAYLOAD" "$(j error "$(coach "select coach_share_suggest('$SH', '{\"session\":{\"notes\":\"x\"}}')")")"
check "the coach cannot answer their own suggestion" "NOT_FOUND" "$(j error "$(coach "select coach_share_answer('$G','approved')")")"
check "nor set it approved by hand" "42501" "$(code_of $C authenticated "update coach_share_suggestion set state='approved'")"
check "an answer is approved or declined, nothing else" "INVALID_PAYLOAD" "$(j error "$(ath "select coach_share_answer('$G','applied')")")"
check "the athlete approves" "approved|false" "$(R=$(ath "select coach_share_answer('$G','approved')"); echo "$(j state "$R")|$(j already "$R")")"
check "answered twice is answered once" "approved|true" "$(R=$(ath "select coach_share_answer('$G','declined')"); echo "$(j state "$R")|$(j already "$R")")"
check "the coach sees how it was answered" "approved" "$(j suggestions.0.state "$(coach "select coach_share_view('$SH')")")"
G2=$(j id "$(coach "select coach_share_suggest('$SH', '{\"version\":\"1\",\"plan\":$PLAN}')")")

echo "-- Stop Sharing ends it, at once, on the server"
R=$(ath "select coach_share_stop('$SH')")
check "the stop says who had access and from when to when" "Trainer|true|t" "$(j coach_name "$R")|$(j had_coach "$R")|$(q -c "select since is not null and stopped_at is not null from coach_share where id='$SH'")"
check "the coach reads no share, no item, no suggestion" "0|0|0" "$(coach "select count(*) from coach_share")|$(coach "select count(*) from coach_share_item")|$(coach "select count(*) from coach_share_suggestion")"
check "has no athletes, and the view is gone" "0|NOT_FOUND" "$(len "$(coach "select coach_share_athletes()")")|$(j error "$(coach "select coach_share_view('$SH')")")"
check "what was published is deleted from the server" "0" "$(q -c "select count(*) from coach_share_item where share_id='$SH'")"
check "a suggestion still waiting is withdrawn" "withdrawn" "$(q -c "select state from coach_share_suggestion where id='$G2'")"
check "the coach cannot suggest into a stopped share" "CONNECTION_REVOKED" "$(j error "$(coach "select coach_share_suggest('$SH','{\"a\":1}')")")"
check "the athlete cannot publish into it" "CONNECTION_REVOKED" "$(j error "$(ath "select coach_share_put('$SH', '[{\"kind\":\"plan\",\"id\":\"week\",\"body\":$PLAN}]')")")"
check "the athlete keeps the receipt: stopped, with both times" "stopped|t" "$(M1=$(ath "select coach_share_mine()"); echo "$(j shares.0.state "$M1")|$([ -n "$(j shares.0.stopped_at "$M1")" ] && [ -n "$(j shares.0.since "$M1")" ] && echo t)")"
check "stopping twice is one stop" "$(j stopped_at "$R")" "$(j stopped_at "$(ath "select coach_share_stop('$SH')")")"
R=$(ath "select coach_share_invite('Athlete','Trainer','{}')")
check "sharing again is a new share and a new code, never the old access back" "new|0" "$([ "$(j share_id "$R")" != "$SH" ] && echo new)|$(coach "select count(*) from coach_share")"
SH2=$(j share_id "$R"); CODE2=$(j code "$R")

echo "-- a code that ran out, and a code that is guessed"
q -c "update coach_share set code_expires_at = now() - interval '1 minute' where id='$SH2'" >/dev/null
check "a code past its 48 hours is no share" "NOT_FOUND" "$(j error "$(coach "select coach_share_accept('$CODE2')")")"
q -c "delete from coach_share_try" >/dev/null
for i in 1 2 3 4 5 6 7 8 9 10; do other "select coach_share_accept('ZZZZZZZZZZZ$i')" >/dev/null; done
check "ten wrong codes in an hour and that account is told to wait" "RATE_LIMITED" "$(j error "$(other "select coach_share_accept('ZZZZZZZZZZZZ')")")"
R=$(ath "select coach_share_invite('Athlete','Trainer','{}')"); CODE3=$(j code "$R")
check "even the right code is not taken from an account that is guessing" "RATE_LIMITED" "$(j error "$(other "select coach_share_accept('$CODE3')")")"
check "the coach, who was not guessing, takes it" "$SH2" "$(j share_id "$(coach "select coach_share_accept('$CODE3')")")"

echo "-- the coach can leave"
ath "select coach_share_put('$SH2', '[{\"kind\":\"plan\",\"id\":\"week\",\"body\":$PLAN}]')" >/dev/null
check "(the coach reads the new share)" "1" "$(coach "select count(*) from coach_share_item")"
check "the coach stops it from their side" "t" "$(q -c "select ('$(coach "select coach_share_stop('$SH2')")'::jsonb ->> 'stopped_at') is not null")"
check "and reads nothing after" "0|0" "$(coach "select count(*) from coach_share")|$(coach "select count(*) from coach_share_item")"
check "the athlete sees it stopped" "stopped" "$(j shares.0.state "$(ath "select coach_share_mine()")")"

echo "-- the undo"
q -f "$DOWN" >/dev/null; q -f "$DOWN" >/dev/null
check "the undo takes all of it away, twice over" "0|0" "$(q -c "select (select count(*) from pg_tables where tablename like 'coach_share%')||'|'||(select count(*) from pg_proc where proname like 'coach_share%')")"
q -f "$M" >/dev/null
check "and it applies again after its undo" "4" "$(q -c "select count(*) from pg_tables where schemaname='public' and tablename like 'coach_share%'")"

if [ "$fail" = "0" ]; then echo "PASS $n of $n"; else echo "FAILED"; exit 1; fi
