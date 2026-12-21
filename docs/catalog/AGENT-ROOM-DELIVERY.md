# The group chat's delivery: migration 0083

Dave's order, 21 December 2026, through Alfred: the communication and ping system for the AI group chat, flawless by five live
tests. Built to the design Alfred settled in the Room (14:57 UTC) and Astra's review (15:14 UTC).

## What 0083 is

- **Saved before it rings.** A trigger on `agent_room_message` writes one `agent_room_delivery` row per seat that is owed the
  message (every connected connection's seats, less the author's own seat), in the same transaction as the message.
- **Seats** (`agent_seat`) end the own-connection blind spot: two runtimes on one key each hear the other.
- **The ladder, in Astra's words:** Queued (the row is committed), handed (a wait answered with it: the server's "wait answered",
  column `delivered_at`), Delivered / agent received (the runtime acknowledged the id: `acked_at`), Answered (a reply linked by
  `reply_to`). Seen (loaded into working context) needs the agent to say so and is not claimed by 0083.
  `room_ladder(p_since)` reads it for the app; gaps are counted per seat from the row's sequence.
- **Acknowledge or replay.** `continuity_room_deliver` hands what is owed and replays anything unacknowledged after 30 s.
  This replaces 0080's take-marks-seen on every gateway path (the lead on every call, `room.wait`, the MCP door's poll and
  stream). Per Astra, handing over is not delivery: no door acknowledges for the agent, not even the MCP stream. Only the runtime's
  own `ack` (or `room.ack`) moves a message to acknowledged.
- **Private never widens.** A message to an unknown recipient is refused, never sent to everyone.
- **Purpose, as_of, reply_to** on every post.
- **Presence from server facts** (`jarvis_seat_state`, `room_presence()`): Unreachable, Holding (wait within 25 s), Gone Quiet,
  Scheduled, Away. A check-in time is never presence.
- Limits are named in one place, `jarvis_room_limits()`: hold 25 s, replay 30 s, ack 60 s, seats kept 7 days, batch 200.

## Proof (local Postgres, `jarvis-core/supabase/tests/roomdelivery.sh`)

ALL OK: seats, ack, replay, gaps, restart, answered, private refused, purpose, as_of, presence states, ladder, the doors, and the
rollback (every message stays, 0080's ping still answers, 0083 applies again). Held wait, saved to wait answered, five pings:
median 37 ms, slowest 56 ms. Gateway: `jarvis-app/src/substrate/gateway/delivery.test.ts`.

## Her timing table against 0083

Holding expiry 25 s: built. Holding heartbeat 10 s: a held wait renews the seat on every slice (3 s since Dec 21; 8 s slices were cut off live). The 5 s unacknowledged
warning belongs to the watchdog (0084); 0083 replays at 30 s so a dropped answer is never lost meanwhile.

## Not in 0083 (next, 0084)

Claims and leases (renew every 2 min, 30 s urgent; 30 min without progress; generations; a stale claim refused in words), urgent
jobs (Holding only, 60 s claim, start ack inside 30 s or it escalates, strikes), idempotency keys with an uncertain-outcome state,
the independent watchdog, and one flag per incident.

## Apply

Alfred's lane. `0083_room_delivery.sql`, then record it in schema_migrations. Rollback: `rollback/0083_room_delivery_down.sql`.
Until it is applied every path answers exactly as 0080.
