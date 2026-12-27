-- OPS SCRIPT, NOT A MIGRATION. Run once, by hand, after migration 0105. Safe to run twice.
--
-- A DOOR PER NAMED AGENT (Dave through Alfred, 27 December 2026). Every Claude seat posts from the one connection "Claude". Until 0105 it
-- had one door, answering for Duet, so a message to P1 by name woke nobody (Alfred's proof ping of 27 December waited 7 hours 48 minutes).
--
-- This makes P1's door. It presses the SAME scheduled task as Duet's (its address is not a secret and opens nothing without its key, which
-- is JARVIS_KNOCK_CLAUDE_TOKEN in Vercel, already set), and the knock says which name it is for, so the session that starts checks in as
-- "P1 on call" and answers what was sent to P1. No new key and no new setting is needed for it.
--
-- What it is, said plainly: a fresh on-call session that answers under the seat's name from the Room and the repository, the way Duet's has
-- since 22 December. It is not the long-running session at that seat's desk: that one has no door a server can press.
insert into public.agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads)
select c.id, c.owner_id, 'claude_task', 'trig_01GpdtkE77UbHfk8ra4q4rE1', 'P1 on call', 'P1', 'claude', false
  from public.agent_connection c where c.id = '4e37d387-3676-4886-9cc8-35ebbfcdb5ac' and c.status = 'connected'
on conflict do nothing;

-- ANOTHER NAMED SEAT ON CLAUDE'S CONNECTION (the builder seat, the chat seat): one line each, with the name it signs in the Room. The seat
-- its session takes must differ from the name. Example, for a seat that signs "Builder":
--   insert into public.agent_knock_door (connection_id, owner_id, kind, address, seat, answers_for, key_name, leads)
--   select c.id, c.owner_id, 'claude_task', 'trig_01GpdtkE77UbHfk8ra4q4rE1', 'Builder on call', 'Builder', 'claude', false
--     from public.agent_connection c where c.id = '4e37d387-3676-4886-9cc8-35ebbfcdb5ac' and c.status = 'connected'
--   on conflict do nothing;
--
-- A SEAT WITH A SCHEDULED TASK OF ITS OWN: put that task's address in place of the one above and a key name of its own (say 'p1'), and set
-- JARVIS_KNOCK_P1_TOKEN in Vercel to that task's start key. The key is made in the Claude app by the person, and goes nowhere but Vercel.
--
-- NOT MADE HERE, and why (docs/catalog/NAMED-DOORS-2026-12-27.md):
--   Dot     a wake email: needs JARVIS_WAKE_EMAIL_KEY, _FROM and _TO in Vercel first (ops/knock_doors.sql has its line).
--   Alfred  runs on his own machine. No server can start it. Its door is the doorbell: that machine holding room.wait open.
--   Astra   has no connection in the Room. Nothing to knock until it is connected (Hub, Add Assistant).

select c.display_name, d.kind, d.seat, d.answers_for, d.leads, d.enabled
  from public.agent_knock_door d join public.agent_connection c on c.id = d.connection_id order by 1, 3;
