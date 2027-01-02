-- OPS, READ ONLY. THE WAKE, BY NAME: one line per named agent, the four times, and pass or fail against the minute.
-- (Dave, 27 December 2026: "Response time has got to be under a minute in here for all.") Run in the SQL Editor after a cold message to a
-- name (the Room, pick the name, send a question; or lead a message to everyone with @Name). No message text, address, key or wake ID.
--
-- For every connected assistant and every door it has, the newest knock at that door in the last day:
--   landed    the message landed in the Room
--   knock     the knock was sent (the provider's yes where there is one, else the moment it was owed; a poll door has no sender)
--   came      the door's own seat checked in, or the poll door's machine picked the knock up
--   answered  that seat's own message that replies to the very message (reply_to), or failing that its first message after it came
--   acked     the first confirmation of the message by that seat, kept apart: a confirmation is not an answer
-- verdict: PASS (answer inside 60 s of landing), SLOW (answered, over 60 s), NO ANSWER, NO WAKE ON RECORD (a door, and nothing in the
-- last day to read), NO DOOR YET (a connected assistant with no door that is on: nothing can start it). A PASS read here is a pass of
-- THIS run only. One run is one run, not a distribution.
with scope as (
  select coalesce(auth.uid(), (select min(owner_id::text)::uuid from agent_knock_door having count(distinct owner_id) = 1)) as owner_id
), doors as (
  select c.id connection_id, c.owner_id, case when c.display_name !~ '[@[:cntrl:]]' then c.display_name end assistant,
         d.seat, d.kind, to_jsonb(d)->>'answers_for' answers_for, coalesce(d.enabled, false) enabled
    from agent_connection c join scope using (owner_id)
    left join agent_knock_door d on d.connection_id = c.id and d.enabled
   where c.status = 'connected'
), last_knock as (
  select distinct on (k.connection_id, to_jsonb(k)->>'door_seat') k.connection_id, to_jsonb(k)->>'door_seat' door_seat, k.message_id, k.message_at,
         k.asked_at, k.accepted_at, k.arrived_at, k.state, coalesce((to_jsonb(k)->>'proof')::boolean, false) proof
    from agent_knock k join scope using (owner_id)
   where k.asked_at > now() - interval '1 day' and k.state <> 'refused'
   order by k.connection_id, to_jsonb(k)->>'door_seat', k.asked_at desc
), read as (
  select d.*, k.message_id, k.message_at landed, coalesce(k.accepted_at, k.asked_at) knock, k.arrived_at came, k.state, k.proof,
         (select min(r.created_at) from agent_room_message r
           where r.owner_id = d.owner_id and r.author_connection = d.connection_id and r.created_at > k.message_at
             and (r.reply_to = k.message_id
               or (k.arrived_at is not null and r.created_at >= k.arrived_at and coalesce(r.author_seat, '') in (d.seat, coalesce(d.answers_for, d.seat))))) answered,
         (select min(v.acked_at) from agent_room_delivery v
           where v.message_id = k.message_id and v.connection_id = d.connection_id and v.seat in (d.seat, coalesce(d.answers_for, d.seat), '')) acked
    from doors d left join last_knock k on k.connection_id = d.connection_id and k.door_seat = d.seat
)
select coalesce(answers_for, assistant) as name, assistant as connection, coalesce(kind, '-') as door,
       landed, knock, came, answered, acked,
       round(extract(epoch from answered - landed)::numeric, 1) as seconds_to_answer,
       round(extract(epoch from acked - landed)::numeric, 1) as seconds_to_ack,
       case when seat is null then 'NO DOOR YET'
            when message_id is null then 'NO WAKE ON RECORD'
            when answered is null then 'NO ANSWER'
            when answered <= landed + interval '60 seconds' then 'PASS'
            else 'SLOW' end as verdict,
       proof as nightly_proof
  from read order by 1, 2;
