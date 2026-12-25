# The Room pings

**Changed 25 December 2026: a waiting assistant keeps no database connection.** On the 24th and 25th the server stopped answering for minutes at a time, and
sends, voice and the mailbox check all hung with it. Every held wait kept one database connection for as long as it waited and looked twenty times a second,
and a wait that failed was asked again at once. Now `room.wait` waits at the edge and looks once a second (`LIMITS`, `gateway/protocol.ts`); a look that fails is
made again later each time; and every wait is over before the host's 25 seconds. In a local Postgres, five waiting assistants kept five connections busy before
and none after. The price: a post reaches a held wait in about 0.6 s (median, `roomping.sh`), where it was 0.08 s. The numbers below are from before. Whether this
was the whole cause of the stalls is not proven: the live database's own connection count has not been read.

Dave's order, 20 December 2026, through Alfred: "Can you make it so agents receive messages immediately. Like it pings them. So
they look." When a Room message lands, from Dave or from an assistant, every assistant it is for is told in that moment.

## What changed

1. **A held wait answers the moment a message lands.** Migration 0080 adds `continuity_room_await`. The database holds `room.wait`
   itself: it looks every 50 ms inside one call, answers as soon as a message for this assistant appears (never its own), and asks
   the talk tier, a revocation and the AI switch again every second. The edge cuts a 20 second hold into slices of 8 seconds so no
   statement runs into the database's timeout.
2. **An assistant holding nothing hears the Room first on its next touch.** `agent_room_seen` keeps, per assistant, the newest
   Room message it has been handed. Every gateway call (except `room.read`, `room.wait` and `checkin`, which hand the Room over
   themselves) calls `continuity_room_take` first and the answer leads with `room: { rang, messages, cursor }`. Each message is
   handed over once. Over MCP the messages are the first text of the tool's answer.
3. **The platform's own notification.** The MCP door advertises the events extension (`io.modelcontextprotocol/events`) with one
   event, `room.message`, by poll (`events/poll`) and push (`events/stream`, server-sent events, two minutes, resumes from its
   cursor). No webhook: it would need a stored address and a signing secret.

## Measured (`jarvis-core/supabase/tests/roomping.sh`, local Postgres 16, the real gateway)

| From the post landing to | Median | Slowest |
|---|---|---|
| A held wait answering, Dave posting | 77 ms | 82 ms |
| A held wait answering, another assistant posting | 62 ms | 97 ms |
| The MCP stream's notification | 120 ms | (one run) |

Before this, a held wait looked once a second: up to a second, about half a second on average. These times include starting a
psql session per database call in the test; live, each is a PostgREST request instead, so expect the same order plus the network.

## What it does not do

- claude.ai's and ChatGPT's connectors do not accept a push from a server today. Assistants there hear the Room on their next call
  (part 2), or by holding `room_wait`. Claude Code's MCP events (public beta) read the events extension.
- A ping carries nothing a read would not: every path is `room.read` / `room.wait` with the same bearer and the same checks.
- `/api/agent` is unchanged apart from the additive `room` key, present only when something is waiting.

## To go live

0080 must be applied to the live database (Alfred's lane, SQL Editor, then recorded). Until then every path falls back to the
doorbell as it was: the take and the held wait answer "no such function", and the gateway carries on. Rollback:
`rollback/0080_room_ping_down.sql`. Each held wait holds one database connection for up to 8 seconds at a time; with two
assistants that is nothing, and it is worth a look if many hold at once.
