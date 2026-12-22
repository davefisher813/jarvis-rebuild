-- The knocks as they really went, newest first (0087). Reads only. Times are seconds from the message.
select k.message_at, c.display_name as who, k.state, k.code,
       round(extract(epoch from k.asked_at - k.message_at)::numeric, 1) as asked_s,
       round(extract(epoch from k.accepted_at - k.message_at)::numeric, 1) as accepted_s,
       round(extract(epoch from k.arrived_at - k.message_at)::numeric, 1) as arrived_s,
       round(extract(epoch from k.answered_at - k.message_at)::numeric, 1) as answered_s
  from agent_knock k join agent_connection c on c.id = k.connection_id order by k.asked_at desc limit 50;
