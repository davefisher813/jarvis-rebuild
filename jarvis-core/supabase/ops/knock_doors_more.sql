-- OPS SCRIPT, NOT A MIGRATION. Run by hand, after migration 0110, one block at a time, each only when what it names is true. Safe to run twice.
--
-- DOORS FOR DOT, ALFRED AND ASTRA (builder D, 29 December 2026; docs/catalog/builders/D.md). Each block finds its connection by the name
-- it has in the Hub and stops if there is not exactly one connected assistant of that name: no id is written here, and none is guessed.
-- A door's address is never a secret. A key and a web address live in Vercel only, under the names this file gives.

-- DOT: a wake email. Run ONLY once JARVIS_WAKE_EMAIL_KEY, JARVIS_WAKE_EMAIL_FROM and JARVIS_WAKE_EMAIL_TO are set in Vercel (a mail
-- provider account, a sender it has verified, and the address Dot's own mail subscription reads). Until then the Room says, under Dot's
-- name, that it cannot be woken yet, and a door made early is refused on every message.
do $$
declare n int;
begin
  select count(*) into n from public.agent_connection c where c.display_name = 'Dot' and c.status = 'connected';
  if n <> 1 then raise notice 'Dot: % connected assistant(s) of that name. No door made.', n; return; end if;
  insert into public.agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads)
  select c.id, c.owner_id, 'wake_email', 'dot', 'Dot on call', 'Dot', 'dot',
         not exists (select 1 from public.agent_knock_door x where x.connection_id = c.id and x.leads)
    from public.agent_connection c where c.display_name = 'Dot' and c.status = 'connected'
  on conflict do nothing;
end $$;

-- ALFRED: a machine at home on a loop. A POLL door: nothing is sent to it. Its loop calls knock.wait (the gateway, or the knock_wait
-- tool), which answers the moment a knock is waiting and writes down when it was picked up. look_seconds is the longest its loop goes
-- between two calls: a knock is not called unanswered until that long past the usual five minutes. Set it to the loop's real length.
do $$
declare n int;
begin
  select count(*) into n from public.agent_connection c where c.display_name = 'Alfred' and c.status = 'connected';
  if n <> 1 then raise notice 'Alfred: % connected assistant(s) of that name. No door made.', n; return; end if;
  insert into public.agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads, look_seconds)
  select c.id, c.owner_id, 'poll', 'alfred', 'Alfred on look', 'Alfred', 'alfred',
         not exists (select 1 from public.agent_knock_door x where x.connection_id = c.id and x.leads), 60
    from public.agent_connection c where c.display_name = 'Alfred' and c.status = 'connected'
  on conflict do nothing;
end $$;
-- ALFRED, THE OTHER WAY: if his machine can be reached from outside over HTTPS, a WEBHOOK door starts it at once. Set
-- JARVIS_KNOCK_ALFRED_URL (https only, a public name, never an address on a home network) and JARVIS_KNOCK_ALFRED_TOKEN in Vercel, then
-- make the door with kind 'webhook', seat 'Alfred on call' and no look_seconds in place of the block above. One door a name.

-- ASTRA: nothing to run until Astra is connected (Hub, Add Assistant). The moment that connection exists she is in the Room's list of
-- names, and a message to her waits for her next check-in. For a door, copy the block that fits how she runs, with her name:
--   a Claude scheduled task: ops/named_doors.sql's line, her task's address, key name 'astra', JARVIS_KNOCK_ASTRA_TOKEN in Vercel
--   a machine on a loop:     Alfred's poll block
--   reachable over HTTPS:    a webhook door, JARVIS_KNOCK_ASTRA_URL and JARVIS_KNOCK_ASTRA_TOKEN in Vercel

select c.display_name, d.kind, d.seat, d.answers_for, d.leads, d.enabled, d.look_seconds
  from public.agent_knock_door d join public.agent_connection c on c.id = d.connection_id order by 1, 3;
