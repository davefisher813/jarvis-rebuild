-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, after migration 0089 and after the deploy that carries it. Safe to run twice.
--
-- Claude's door already wakes the session that answers for Duet; this says so, so a message addressed to Duet by name knocks there and a
-- message for P1 (the same connection, another seat) does not.
update public.agent_knock_door set answers_for = 'Duet', key_name = 'claude'
 where connection_id = '4e37d387-3676-4886-9cc8-35ebbfcdb5ac' and seat = 'Duet on call';

-- DOT'S DOOR IS NOT MADE HERE. It is a wake email, and it needs a mail sender first (JARVIS_WAKE_EMAIL_KEY, _FROM and _TO in Vercel). A door
-- with no sender would be refused on every message. When the sender is set, run this one by itself:
--   insert into public.agent_knock_door (connection_id, owner_id, kind, address, seat, key_name)
--   select c.id, c.owner_id, 'wake_email', 'dot', 'Dot on call', 'dot' from public.agent_connection c
--    where c.id = '556db1b1-6b64-4bcf-8e9c-007a879a9889' and c.status = 'connected'
--   on conflict do nothing;
-- (After 0107 add ", leads" to the columns and ", true" to the values: Dot's one door takes every message for Dot.)
-- The other named doors on Claude's connection are ops/named_doors.sql (after 0107).

select c.display_name, d.kind, d.seat, d.answers_for, d.enabled from public.agent_knock_door d join public.agent_connection c on c.id = d.connection_id;
