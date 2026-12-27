-- OPS, READ ONLY. The wake's proof, read from the receiving side. It changes nothing and can be run at any time, any number of times.
-- Asked for by Alfred with Dave's yes (26 December 2026): "question time, knock time, Dot awake time, answer time", and the repeated
-- confirmation measurement. Run it in the SQL Editor after a cold wake test and paste the one answer in the Room.
--
-- It answers ONE row of JSON with three parts:
--   setup   what is switched on here: each door (assistant's name, kind, on or off), whether 0097 and 0101 are in, the kick and the clock.
--   wakes   the last 20 knocks, newest first: when the message was written, when the knock went, when the provider said yes, when the
--           assistant came in, when it answered, and the seconds between. A wake is proven only where "awake" is filled: accepted is not arrived.
--   acks    for each assistant with a door, the last 24 hours of Room messages handed to it: how many, how many it confirmed, and the
--           median and worst seconds from the message to its own confirmation. No 95th is given under 200 samples (hub/roomTiming.ts).
-- It never returns a message's words, an address, a wake ID, a key or an email. Names of assistants only.
select jsonb_pretty(jsonb_build_object(
  'read_at', clock_timestamp(),
  'setup', jsonb_build_object(
    'rule_0097', position('holding_until' in pg_get_functiondef(coalesce(to_regprocedure('public.jarvis_knock_owed(integer)'), to_regprocedure('public.jarvis_knock_due()')))) > 0,
    'held_back_flag_0101', to_regprocedure('public.room_knock_held_watch()') is not null,
    'kick', exists (select 1 from pg_trigger where tgname = 'room_knock_kick' and not tgisinternal),
    'clock', case when to_regclass('cron.job') is null then 'no pg_cron here'
                  else coalesce((xpath('/row/schedule/text()', query_to_xml('select schedule from cron.job where jobname = ''jarvis-knock''', false, true, '')))[1]::text, 'not scheduled') end,
    'knocks_last_day', (select count(*) from agent_knock where asked_at > now() - interval '1 day' and state <> 'refused'),
    'ceiling_a_day', (jarvis_knock_limits()->>'per_day')::int,
    'named_doors_0105', to_regprocedure('public.room_doors()') is not null,
    'doors', coalesce((select jsonb_agg(jsonb_build_object('assistant', c.display_name, 'answers_for', to_jsonb(d)->>'answers_for', 'kind', d.kind, 'on', d.enabled,
                         'connected', c.status = 'connected',
                         'on_a_held_wait_now', exists (select 1 from agent_seat s where s.connection_id = d.connection_id and s.holding_until > now())) order by c.display_name, d.seat)
                from agent_knock_door d join agent_connection c on c.id = d.connection_id), '[]'::jsonb)),
  'wakes', coalesce((select jsonb_agg(w order by w->>'knock' desc) from (
      select jsonb_build_object(
        'assistant', c.display_name, 'door', d.kind, 'for', coalesce(to_jsonb(d)->>'answers_for', c.display_name), 'from', case m.author_kind when 'user' then 'Dave' else 'an assistant' end,
        'question', m.created_at, 'knock', k.asked_at, 'provider_said_yes', k.accepted_at, 'awake', k.arrived_at, 'answer', k.answered_at,
        'state', k.state, 'code', k.code,
        'seconds_question_to_knock', round(extract(epoch from k.asked_at - m.created_at)::numeric, 1),
        'seconds_knock_to_awake', round(extract(epoch from k.arrived_at - k.asked_at)::numeric, 1),
        'seconds_question_to_awake', round(extract(epoch from k.arrived_at - m.created_at)::numeric, 1),
        'seconds_question_to_answer', round(extract(epoch from k.answered_at - m.created_at)::numeric, 1)) w
        from agent_knock k join agent_connection c on c.id = k.connection_id
        -- one door a connection before 0105; after it, the knock says which door (door_seat), and an older knock is its connection's first
        left join lateral (select x.* from agent_knock_door x where x.connection_id = k.connection_id
                            order by (x.seat = coalesce(to_jsonb(k)->>'door_seat', x.seat)) desc, x.created_at limit 1) d on true
        join agent_room_message m on m.id = k.message_id
       order by k.asked_at desc limit 20) x), '[]'::jsonb),
  'acks', coalesce((select jsonb_agg(a order by a->>'assistant') from (
      select jsonb_build_object(
        'assistant', c.display_name, 'handed', count(*), 'confirmed', count(v.acked_at),
        'median_seconds', round((percentile_cont(0.5) within group (order by extract(epoch from v.acked_at - m.created_at)) filter (where v.acked_at is not null))::numeric, 1),
        'worst_seconds', round(max(extract(epoch from v.acked_at - m.created_at))::numeric, 1),
        'p95_seconds', case when count(v.acked_at) >= 200
          then round((percentile_cont(0.95) within group (order by extract(epoch from v.acked_at - m.created_at)) filter (where v.acked_at is not null))::numeric, 1) end,
        'note', case when count(v.acked_at) < 200 then 'under 200 confirmed: no 95th is quoted' end) a
        from agent_room_delivery v join agent_room_message m on m.id = v.message_id
        join agent_connection c on c.id = v.connection_id
       where m.created_at > now() - interval '1 day'
         and exists (select 1 from agent_knock_door d where d.connection_id = v.connection_id)
       group by c.display_name) y), '[]'::jsonb)
)) as wake_proof;
