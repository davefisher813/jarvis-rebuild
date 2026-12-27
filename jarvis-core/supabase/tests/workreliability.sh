#!/usr/bin/env bash
# Real-Postgres proof for 0084 (claims under Astra's timing table, actions with idempotency keys and the uncertain state, flags, the
# watchdog and its own heartbeat, available versus occupied). Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./workreliability.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=workreliability_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
qs() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v VERBOSITY=verbose -d "$DB" -c "$1" 2>&1 | sed -n 's/^ERROR:  \([0-9A-Z]\{5\}\):.*/\1/p' | head -1; }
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
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected [$2] got [$3]"; fail=1; fi; }

echo "-- the database: stub, every migration through 0083, fixtures, then 0084 twice"
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do case "$(basename "$f")" in 0084*|0085*|0087*|0088*|0089*|009*|01*) continue;; esac; q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
q -c "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id in ('$A','$B')" >/dev/null
CL=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Claude') returning id")
DOT=$(q -c "insert into agent_connection (owner_id, provider_key, display_name) values ('$A','manual','Dot') returning id")
for c in $CL $DOT; do as_user $A authenticated "select connection_key_set('$c', '$(head -c 32 /dev/urandom | sha256sum | cut -c1-64)')" >/dev/null; done
q -c "insert into agent_seat (connection_id, owner_id, seat) select id, owner_id, '' from agent_connection where id in ('$CL','$DOT') on conflict do nothing" >/dev/null
q -f "$here/../migrations/0084_work_reliability.sql" >/dev/null
q -f "$here/../migrations/0084_work_reliability.sql" >/dev/null
check "running it twice is fine" "3" "$(q -c "select count(*) from pg_class where relname in ('work_effect','agent_flag','jarvis_watchdog') and relkind='r'")"

new_work() { j work_id "$(q -c "select continuity_checkpoint('$A','$1',null,null,'{\"title\":\"$2\",\"goal\":\"$2, done and proven.\",\"proof_required\":\"Tests\"}')")"; }
claim() { q -c "select continuity_claim_v2('$A','$1','$2',$3,'${4:-}',${5:-false})"; }
gen() { q -c "select lease_version from work_claim where work_item_id='$1'"; }
tick() { q -c "select room_watchdog_tick()"; }
begin() { q -c "select continuity_effect_begin('$A','$1','$2',$3,'$4','$5',${6:-null},${7:-true})"; }
settle() { q -c "select continuity_effect_settle('$A','$1','$2','$3',${4:-null})"; }
secs() { q -c "select round(extract(epoch from ($1)))"; }

echo "-- claims under her table: a normal lease is 10 minutes renewed every 2, and renewing is not progress"
W1=$(new_work $CL "Ship the watchdog")
C=$(claim $CL $W1 0)
check "a first claim is generation 1, renewed every 120 seconds" "1|120|false" "$(j generation "$C")|$(j renew_every_seconds "$C")|$(j urgent "$C")"
check "a normal lease is 600 seconds" "600" "$(secs "(select expires_at - now() from work_claim where work_item_id='$W1')")"
check "and progress is due 30 minutes after the claim" "1800" "$(secs "(select progress_at + interval '30 minutes' - now() from work_claim where work_item_id='$W1')")"
q -c "update work_claim set progress_at = now() - interval '10 minutes' where work_item_id='$W1'" >/dev/null
C=$(claim $CL $W1 1)
check "renewing keeps the generation and does not move the progress clock" "true|1|600" "$(j renewed "$C")|$(j generation "$C")|$(secs "(select now() - progress_at from work_claim where work_item_id='$W1')")"
check "a generation can never go down" "23514" "$(qs "update work_claim set lease_version = 0 where work_item_id='$W1'")"

echo "-- real progress: a checkpoint by the holder moves the clock; 30 minutes without it and the renewal is refused"
q -c "select continuity_checkpoint('$A','$CL','$W1',(select revision from work_item where id='$W1'),'{\"next_step\":\"Write the tick\"}')" >/dev/null
check "a checkpoint is progress" "0" "$(secs "(select now() - progress_at from work_claim where work_item_id='$W1')")"
q -c "update work_claim set progress_at = now() - interval '31 minutes' where work_item_id='$W1'" >/dev/null
check "the watchdog flags a live claim with no progress in 30 minutes" "1" "$(j stalled "$(tick)")"
check "renewing it is refused, in words" "STALLED" "$(j error "$(claim $CL $W1 1)")"
check "and the claim lapsed for review" "f" "$(q -c "select expires_at > now() from work_claim where work_item_id='$W1'" | sed 's/false/f/')"
check "one flag for the incident, though it was seen twice" "1|2" "$(q -c "select count(*) || '|' || max(times) from agent_flag where kind='stalled' and subject='$W1'")"
C=$(claim $CL $W1 1)
check "claiming again is a new generation with a fresh clock" "2|false" "$(j generation "$C")|$(j renewed "$C")"
tick >/dev/null
check "and the stalled flag clears once the work moves" "0" "$(q -c "select count(*) from agent_flag where kind='stalled' and subject='$W1' and resolved_at is null")"

echo "-- urgent: only a Holding seat that is not at capacity; a 3 minute lease renewed every 30 seconds; start inside 30 seconds"
W2=$(new_work $CL "Urgent one")
check "a seat with no live wait cannot take urgent work" "NOT_HOLDING" "$(j error "$(claim $DOT $W2 0 '' true)")"
q -c "select continuity_room_deliver('$A','$DOT','',0,null,true)" >/dev/null
C=$(claim $DOT $W2 0 '' true)
check "Holding, Dot takes it: urgent, renewed every 30 seconds, start due" "true|30|true" "$(j urgent "$C")|$(j renew_every_seconds "$C")|$([ -n "$(j start_due_at "$C")" ] && echo true || echo false)"
check "an urgent lease is 180 seconds" "180" "$(secs "(select expires_at - now() from work_claim where work_item_id='$W2')")"
W3=$(new_work $CL "Urgent two")
check "occupied: Dot at capacity takes no second urgent job" "BUSY" "$(j error "$(claim $DOT $W3 0 '' true)")"
S=$(q -c "select continuity_claim_start('$A','$DOT','$W2',1)")
check "Dot acknowledges the start in time" "true" "$(j on_time "$S")"
check "a start under a generation it does not hold is refused" "VERSION_CONFLICT" "$(j error "$(q -c "select continuity_claim_start('$A','$DOT','$W2',2)")")"
q -c "select continuity_room_deliver('$A','$CL','',0,null,true)" >/dev/null
check "Claude, holding W1, is at capacity too" "BUSY" "$(j error "$(claim $CL $W3 0 '' true)")"
q -c "select continuity_release('$A','$CL','$W1',2)" >/dev/null
C=$(claim $CL $W3 0 '' true)
q -c "update work_claim set start_due_at = now() - interval '1 second' where work_item_id='$W3'" >/dev/null
check "no start inside 30 seconds: the watchdog ends the claim" "1" "$(j urgent_start_missed "$(tick)")"
check "so it can be taken, and Dave is told once" "f|1" "$(q -c "select (expires_at > now())::text from work_claim where work_item_id='$W3'" | sed 's/false/f/')|$(q -c "select count(*) from agent_flag where kind='urgent_start_missed' and subject='$W3'")"

echo "-- available is not occupied: the one read Dave's screens share"
q -c "select continuity_room_deliver('$A','$DOT','',0,null,true)" >/dev/null
ST=$(as_user $A authenticated "select room_state()")
check "Dot is Holding and occupied, so not available" "holding|true|false" "$(python3 -c "import json,sys; s=[x for x in json.loads(sys.argv[1])['seats'] if x['name']=='Dot'][0]; print(s['state']+'|'+str(s['occupied']).lower()+'|'+str(s['available']).lower())" "$ST")"
check "the flags are on it" "true" "$(python3 -c "import json,sys; print(str(len(json.loads(sys.argv[1])['flags'])>0).lower())" "$ST")"
check "the watchdog has ticked and is not overdue" "false" "$(j watchdog.overdue "$ST")"
q -c "update jarvis_watchdog set last_tick_at = now() - interval '31 seconds'" >/dev/null
check "a watchdog that stops ticking shows as overdue, read apart from the watchdog itself" "true" "$(j watchdog.overdue "$(as_user $A authenticated "select room_state()")")"
check "another person sees none of Dave's flags" "0" "$(python3 -c "import json,sys; print(len(json.loads(sys.argv[1])['flags']))" "$(as_user $B authenticated "select room_state()")")"

echo "-- actions: a permanent key, written before the action"
C=$(claim $CL $W1 2); G=$(j generation "$C")
check "a released claim taken again is a new generation" "3" "$G"
E=$(begin $CL $W1 $G "w1:merge:abc" "git.merge" "'main'")
check "a new key: go" "true|intended" "$(j go "$E")|$(j effect.state "$E")"
check "the same key again, same worker: begun already, settle it" "true|true" "$(j replay "$(begin $CL $W1 $G "w1:merge:abc" "git.merge" "'main'")")|$(j go "$(begin $CL $W1 $G "w1:merge:abc" "git.merge" "'main'")")"
check "the same key for a different action is refused" "IDEMPOTENCY_CONFLICT" "$(j error "$(begin $CL $W1 $G "w1:merge:abc" "email.send" "'main'")")"
settle $CL "w1:merge:abc" done "'merged as 245edad'" >/dev/null
E=$(begin $CL $W1 $G "w1:merge:abc" "git.merge" "'main'")
check "done: it is never done again" "false|Already done. Do not do it again." "$(j go "$E")|$(j words "$E")"
check "settling is progress" "0" "$(secs "(select now() - progress_at from work_claim where work_item_id='$W1')")"
begin $CL $W1 $G "w1:retry" "git.push" null >/dev/null; settle $CL "w1:retry" failed "'remote refused'" >/dev/null
E=$(begin $CL $W1 $G "w1:retry" "git.push" null)
check "failed: it did not happen, so a retry begins again under this claim" "true|true" "$(j go "$E")|$(j retry "$E")"

echo "-- the claim lapses mid-action: the next worker is told, and cannot repeat it blindly"
settle $CL "w1:retry" done "'pushed'" >/dev/null
begin $CL $W1 $G "w1:email:1" "email.send" "'dave'" false >/dev/null
begin $CL $W1 $G "w1:deploy:1" "vercel.deploy" "'prod'" true >/dev/null
q -c "update work_claim set expires_at = now() where work_item_id='$W1'" >/dev/null
q -c "select continuity_room_deliver('$A','$DOT','',0,null,true)" >/dev/null
q -c "select continuity_claim_start('$A','$DOT','$W2',1)" >/dev/null
q -c "select continuity_release('$A','$DOT','$W2',1)" >/dev/null
C=$(claim $DOT $W1 $G)
check "Dot's claim is the next generation and lists both unsettled actions as uncertain" "$((G+1))|w1:deploy:1,w1:email:1" "$(j generation "$C")|$(python3 -c "import json,sys; print(','.join(sorted(e['key'] for e in json.loads(sys.argv[1])['uncertain_effects'])))" "$C")"
check "the one that cannot be checked is flagged for Dave; the checkable one is not" "1|0" "$(q -c "select count(*) from agent_flag where kind='uncertain_effect' and subject='w1:email:1' and resolved_at is null")|$(q -c "select count(*) from agent_flag where kind='uncertain_effect' and subject='w1:deploy:1'")"
check "Dot cannot begin it again" "UNCERTAIN" "$(j error "$(begin $DOT $W1 $((G+1)) "w1:deploy:1" "vercel.deploy" "'prod'")")"
check "settling an uncertain action needs evidence" "INVALID_PAYLOAD" "$(j error "$(settle $DOT "w1:deploy:1" done)")"
check "with evidence, the holder settles it" "done" "$(j effect.state "$(settle $DOT "w1:deploy:1" done "'deployment dpl_9 is live'")")"
settle $CL "w1:email:1" done "'sent, message id 1890'" >/dev/null
check "the one who began it can still say what happened, and the flag clears" "done|0" "$(q -c "select state from work_effect where idem_key='w1:email:1'")|$(q -c "select count(*) from agent_flag where kind='uncertain_effect' and subject='w1:email:1' and resolved_at is null")"

echo "-- an old worker's writes are refused, in words"
check "Claude, superseded, cannot begin an action" "CLAIM_SUPERSEDED" "$(j error "$(begin $CL $W1 $G "w1:late" "git.push" null)")"
check "or acknowledge a start" "CLAIM_SUPERSEDED" "$(j error "$(q -c "select continuity_claim_start('$A','$CL','$W1',$G)")")"
check "or checkpoint (0075's lease rule, still in force)" "CLAIMED" "$(j error "$(q -c "select continuity_checkpoint('$A','$CL','$W1',(select revision from work_item where id='$W1'),'{\"next_step\":\"x\"}')")")"
check "0075's claim runs under the same rules" "CLAIMED" "$(j error "$(q -c "select continuity_claim('$A','$CL','$W1',$((G+1)))")")"

echo "-- the 5 second unacknowledged warning"
m=$(j id "$(q -c "select continuity_room_post_seat('$A','$CL','','hello dot',null,null,'information',null,null)")")
q -c "select continuity_room_deliver('$A','$DOT','',0,null,false)" >/dev/null
q -c "update agent_room_delivery set last_delivered_at = now() - interval '6 seconds' where connection_id='$DOT'" >/dev/null
tick >/dev/null; tick >/dev/null
check "handed over and not acknowledged for 6 seconds: one warning, counted twice" "1|2" "$(q -c "select count(*) || '|' || max(times) from agent_flag where kind='unacknowledged' and subject='$DOT/' and resolved_at is null")"
q -c "select continuity_room_ack('$A','$DOT','',(select array_agg(message_id) from agent_room_delivery where connection_id='$DOT' and acked_at is null))" >/dev/null
tick >/dev/null
check "acknowledged: the warning clears" "0" "$(q -c "select count(*) from agent_flag where kind='unacknowledged' and subject='$DOT/' and resolved_at is null")"

echo "-- Dave's acknowledgment quiets a flag and keeps it"
F=$(q -c "select id from agent_flag where kind='urgent_start_missed' and resolved_at is null limit 1")
check "his acknowledgment is recorded" "true" "$(j acknowledged "$(as_user $A authenticated "select room_flag_ack('$F')")")"
check "and someone else cannot acknowledge his flags" "NOT_FOUND" "$(j error "$(as_user $B authenticated "select room_flag_ack('$F')")")"
check "it stays open" "1" "$(q -c "select count(*) from agent_flag where id='$F' and resolved_at is null")"

echo "-- a connection revoked mid-work: every next action is refused"
q -c "update agent_connection set status='revoked' where id='$DOT'" >/dev/null
check "Dot revoked cannot begin an action" "CONNECTION_REVOKED" "$(j error "$(begin $DOT $W1 $((G+1)) "w1:after" "git.push" null)")"
q -c "update agent_connection set status='connected' where id='$DOT'" >/dev/null

echo "-- the doors"
check "the browser cannot begin an action" 42501 "$(as_user_state $A authenticated "select continuity_effect_begin('$A','$CL','$W1',1,'k','x',null,true)")"
check "the browser cannot run the watchdog" 42501 "$(as_user_state $A authenticated "select room_watchdog_tick()")"
check "anon cannot read the state" 42501 "$(as_user_state $A anon "select room_state()")"
check "the browser cannot read the action ledger" 42501 "$(as_user_state $A authenticated "select * from work_effect")"
check "the browser cannot write a flag" 42501 "$(as_user_state $A authenticated "insert into agent_flag (owner_id, kind, subject) values ('$A','stalled','x')")"

echo "-- rollback, and forward again"
before=$(q -c "select count(*) from work_claim")
q -f "$here/../rollback/0084_work_reliability_down.sql" >/dev/null
check "tables gone, claims kept" "0|$before" "$(q -c "select count(*) from pg_class where relname in ('work_effect','agent_flag','jarvis_watchdog')")|$(q -c "select count(*) from work_claim")"
W4=$(new_work $CL "After rollback")
C=$(q -c "select continuity_claim('$A','$CL','$W4',0)")
check "0075's claim answers as it did" "1|120|" "$(j lease_version "$C")|$(j renew_every_seconds "$C")|$(j generation "$C")"
q -f "$here/../migrations/0084_work_reliability.sql" >/dev/null
q -c "update work_claim set expires_at = now() where work_item_id='$W4'" >/dev/null
check "and 0084 applies again cleanly" "2" "$(j generation "$(q -c "select continuity_claim('$A','$DOT','$W4',1)")" 2>/dev/null || echo x)"

if [ $fail -ne 0 ]; then echo "SOME FAILED"; exit 1; fi
echo "ALL OK"
