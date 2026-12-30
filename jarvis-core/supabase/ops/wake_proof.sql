-- OPS, READ ONLY. Run in the SQL Editor after a cold wake test. No message text,
-- addresses, credentials, wake IDs or session IDs. A database with several
-- owners of doors needs an owner selected in scope. Never mix their reports.
--
-- A knock can be marked answered by ANY post from that door, even one that
-- also supplied its first sign of life. Keep the ledger state for diagnosis.
-- Time only a reply linked to the original message from the exact receiving
-- seat, and count a check-in only if it preceded the post. A provider's yes
-- alone proves neither. A mail wake has a connection and no named seat.
with scope as (
  select coalesce(auth.uid(), (select min(owner_id::text)::uuid from agent_knock_door
                                having count(distinct owner_id) = 1)) as owner_id
), connections as (
  select c.id, c.status, case when c.display_name !~ '[@[:cntrl:]]' then c.display_name end as assistant
    from agent_connection c join scope using (owner_id)
), doors as (
  select d.connection_id, c.assistant, c.status, d.kind, d.seat, d.enabled, d.created_at,
         to_jsonb(d)->>'answers_for' as answers_for
    from agent_knock_door d join connections c on c.id = d.connection_id
), recent as (
  select k.owner_id, k.connection_id, c.assistant, k.message_id, k.asked_at, k.accepted_at, k.arrived_at,
         k.state, k.code, to_jsonb(k)->>'door_seat' as door_seat,
         m.created_at, m.author_kind, m.to_kind, to_jsonb(m)->>'to_seat' as to_seat
    from agent_knock k join connections c on c.id = k.connection_id
    join agent_room_message m on m.id = k.message_id and m.owner_id = k.owner_id
   order by k.asked_at desc limit 20
), evidence as (
  select k.*, d.kind, d.answers_for, coalesce(k.door_seat, d.seat) as seat,
         case when d.seat is not null and k.arrived_at >= k.asked_at
                   and (p.first_post is null or k.arrived_at <= p.first_post)
              then k.arrived_at end as awake,
         p.reply as answer
    from recent k
    -- Pre-0107 has no door_seat. Infer only a sole door existing at the time.
    -- Never attribute a missing or replaced door to another on its connection.
    left join doors d on d.connection_id = k.connection_id and d.created_at <= k.asked_at
      and (k.to_seat is null or k.to_seat = d.answers_for)
      and (k.door_seat = d.seat or (k.door_seat is null and not exists (
        select 1 from doors x where x.connection_id = k.connection_id and x.created_at <= k.asked_at and x.seat <> d.seat)))
    left join lateral (
      select min(r.created_at) as first_post, min(r.created_at) filter (where r.reply_to = k.message_id) as reply
        from agent_room_message r
       where r.owner_id = k.owner_id and r.author_kind = 'agent' and r.author_connection = k.connection_id
         and r.created_at >= k.asked_at and k.state not in ('refused', 'overtaken')
         and (r.author_seat = d.seat or (d.kind = 'wake_email' and r.author_seat is null and r.created_at >= k.arrived_at))
    ) p on true
), receipts as (
  -- Delivery rows are created on insert, even for a seat that never reads.
  -- The receiving side can also confirm by replying without a delivery call.
  select c.assistant, v.seat, m.author_kind, count(*) as queued, count(v.delivered_at) as handed,
         count(v.acked_at) as confirmed, count(v.answered_at) as answered,
         round((percentile_cont(0.5) within group (order by extract(epoch from v.acked_at - m.created_at)))::numeric, 3) as median_seconds,
         round(max(extract(epoch from v.acked_at - m.created_at))::numeric, 3) as worst_seconds,
         case when count(v.acked_at) >= 200 then
           round((percentile_cont(0.95) within group (order by extract(epoch from v.acked_at - m.created_at)))::numeric, 3) end as p95_seconds
    from agent_room_delivery v join connections c on c.id = v.connection_id
    join agent_room_message m on m.id = v.message_id and m.owner_id = v.owner_id
   where m.created_at > now() - interval '1 day'
   group by c.id, c.assistant, v.seat, m.author_kind
)
select jsonb_pretty(jsonb_build_object(
  'read_at', clock_timestamp(),
  'setup', jsonb_build_object(
    'owner_selected', (select owner_id is not null from scope),
    'rule_0097', position('holding_until' in pg_get_functiondef(coalesce(to_regprocedure('public.jarvis_knock_owed(integer)'), to_regprocedure('public.jarvis_knock_due()')))) > 0,
    'held_back_flag_0101', to_regprocedure('public.room_knock_held_watch()') is not null,
    'kick', exists (select 1 from pg_trigger where tgname = 'room_knock_kick' and tgrelid = 'public.agent_room_message'::regclass
                     and tgenabled in ('O', 'A') and not tgisinternal),
    'clock', case when to_regclass('cron.job') is null then 'no pg_cron here'
                  else coalesce((xpath('/row/schedule/text()', query_to_xml('select schedule from cron.job where jobname = ''jarvis-knock'' and active', false, true, '')))[1]::text, 'not scheduled') end,
    'knocks_last_day', (select count(*) from agent_knock join scope using (owner_id) where asked_at > now() - interval '1 day' and state <> 'refused'),
    'ceiling_a_day', (jarvis_knock_limits()->>'per_day')::int,
    'named_doors_0107', to_regprocedure('public.room_doors()') is not null,
    'doors', coalesce((select jsonb_agg(jsonb_build_object(
        'assistant', d.assistant, 'answers_for', d.answers_for, 'seat', d.seat, 'kind', d.kind, 'on', d.enabled,
        'connected', d.status = 'connected',
        'on_a_held_wait_now', exists (select 1 from agent_seat s where s.connection_id = d.connection_id and s.holding_until > now()
          and s.seat in (d.seat, coalesce(d.answers_for, '')))) order by d.assistant, d.seat) from doors d), '[]'::jsonb)),
  'wakes', coalesce((select jsonb_agg(jsonb_build_object(
      'assistant', assistant, 'door', kind, 'seat', seat, 'for', coalesce(to_seat, answers_for, assistant),
      'by_name', to_seat is not null, 'to', to_kind, 'from', case author_kind when 'user' then 'Dave' else 'an assistant' end,
      'question', created_at, 'knock', asked_at, 'provider_said_yes', accepted_at, 'awake', awake, 'answer', answer,
      'ledger_state', state, 'code', case when code ~ '^([1-5][0-9]{2}|NOT_SET_UP|BAD_ADDRESS|NO_ANSWER|BAD_WAKE|NO_SUCH_DOOR)$' then code end,
      'seconds_question_to_knock', round(extract(epoch from asked_at - created_at)::numeric, 3),
      'seconds_knock_to_awake', round(extract(epoch from awake - asked_at)::numeric, 3),
      'seconds_question_to_awake', round(extract(epoch from awake - created_at)::numeric, 3),
      'seconds_question_to_answer', round(extract(epoch from answer - created_at)::numeric, 3),
      'proven_under_minute', accepted_at is not null and awake is not null and answer is not null
                             and answer < created_at + interval '60 seconds')
      order by asked_at desc) from evidence), '[]'::jsonb),
  'acks', coalesce((select jsonb_agg(to_jsonb(r) order by assistant, confirmed desc, seat, author_kind) from receipts r), '[]'::jsonb)
)) as wake_proof;
