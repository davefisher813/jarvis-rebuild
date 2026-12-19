# The hub: the Room, the three tiers, the inbox, the check-in rhythm

Dave's order, 18 December 2026, relayed by Alfred on 19 December: "HAiGEN is the central hub every AI plugs into. One chat room
inside the app where Dave and the agents talk to each other, under his three permission tiers (Never / Ask me / You're free). A
message inbox per agent that shows everything waiting the moment it checks in. A per-agent check-in rhythm Dave sets."

Built on the agent layer (Phases 1 to 4, migrations 0074 to 0077). Migration 0078.

## Plainly: what is built, and what waits on the keys

**Built, tested, landed:**

- Migration 0078 (`jarvis-core/supabase/migrations/0078_agent_hub.sql`), its rollback, and `tests/hub.sh`.
- Three gateway methods for an assistant: `checkin`, `room.post`, `room.read`.
- The tier check on every gateway method (step 4c in `substrate/gateway/handler.ts`).
- The app: the Room, the Room's row on the Hub, each assistant's Check-In, What It May Do and Waiting For groups, and a late
  check-in shown on the assistant's row.

**Waiting on the keys (Alfred holds this blocker):**

- 0074 to 0078 are applied live and recorded in schema_migrations (Alfred, 19 December: 0074 to 0077 about 5:29 PM, 0078
  about 5:44 PM, in the SQL Editor, each verified). The database side is done.
- What waits is the keys: an assistant does nothing until its connection has one.
- An assistant can only check in, read the room or post once it has its access key (an agent token on its connection).
- With 0078 live, Dave's side opens now: the Room (he can post; no assistant can read or answer until it has a key), and each
  assistant's tiers, check-in rhythm and Waiting For list. An assistant with no key shows as never checked in, never as late
  unless he set a rhythm it missed. If the hub ever cannot be read, the app says "Opens Once Your Assistants Are Connected"
  rather than faking it.

## The rules, in one place

1. **Three tiers, per assistant, per action.** Catalog M075: "Each assistant > Action > Never, Ask me or Free". Five actions:
   Read (the work board, rulings, a preflight), Talk (the Room), Ask (questions to him), Coordinate (claim, hand off, checkpoint,
   record a relayed ruling or hold, report a stage), Request (ask to change his tasks and decisions).
2. **A change to his records is never Free.** Request takes only Ask Me or Never (Dave, 18 December: "Keep unattended remote
   execution off"). Ask Me is what Phase 3 already built: the ask waits as his card on the Hub, and only his Approve makes the
   change. The other four take Free or Never.
3. **Not offered at all:** delete, anything that contacts another person, anything that spends money, any calendar change.
   They are listed under Never on every assistant's page, under "Not Offered to Assistants", so he can see the line is there.
4. **Never is enforced twice.** The gateway refuses a Never action before any method runs (`POLICY_NEVER`, 403, "Set to Never
   for This Assistant"), and fails closed if the tier cannot be read. The Room and the check-in functions check the tier again in
   SQL. The 0074 to 0077 functions rely on the gateway check alone; they were not edited.
5. **The defaults** are Free for the four reading and coordinating actions and Ask Me for Request, so applying 0078 changes
   nothing an assistant could already do.
6. **The check-in is an appointment, not a leash.** Rhythms: Not Set, Every Hour, Every 4 Hours, Every Day at a time, Every week
   on a day at a time, in his own time zone (the device's, saved with the rhythm). A check-in more than 15 minutes past due is
   late. Late is shown in the warn colour on the assistant's row and page (Astra: a consequential failure is always surfaced).
   Nothing forces an assistant to arrive; the app never pretends one did.
7. **The inbox is handed over at check-in.** `checkin` returns the Phase 1 inbox (the events since its cursor) and everything
   waiting: Room messages since it last read (not its own), questions routed to it, his answers to its questions, handoffs
   offered to it, its asks he decided, and its work. Each part is filtered by its tier. The cursor then moves, so nothing is
   handed over twice. He sees the same list on the assistant's page as "Waiting for Astra".
8. **The Room is words, never a change.** A message changes no record. He writes to everyone or to one assistant (the "To"
   control over the composer). An assistant writes to everyone, to Dave, or to another assistant by name. Messages are
   append-only; nothing is edited or deleted.
   While the Room is open, visible and online it reads itself again every 15 seconds, and once when the screen comes back
   into view (`hub/useRoomRefresh.ts`); a failed read keeps what is shown. It is not a live push.
9. **Dave's balance rule holds.** The Room and the tiers live on the Hub, one of the four places. Needs You does not show a late
   check-in: it is not one of the four places, and a late check-in is a fact about an assistant, not a failure of his work.
   If a late assistant ever means a consequential failure (work he is waiting on), that is the Phase 4 stage failure, which
   already surfaces in the warn colour.

## Proof

- `jarvis-core/supabase/tests/hub.sh`: 75 checks on real Postgres, all pass. With 0078 in the chain, `continuity.sh`,
  `coordination.sh`, `execution.sh`, `verification.sh`, `gateway.sh` and `substrate.sh` still pass.
- `src/substrate/gateway/hub.test.ts`: the three methods, the tier check, Never refused, a failed tier read refused.
- `src/hub/agentHub.test.tsx`: the words, what each tap sends (the room post, the rhythm with his time zone, a tier set to
  Never), Request never offered as Free, the closed state before the hub answers.
- `src/hub/hubCatalog.test.tsx`: the catalog gate on the Room, the Room's row and the assistant's page (one grey per line, one
  key colour, 12-hour times as dates, no capsule in a card, no action alone in a box).
- Rendered at 390 in light and dark through the real stylesheets before landing.

## Files

- SQL: `migrations/0078_agent_hub.sql`, `rollback/0078_agent_hub_down.sql`, `tests/hub.sh`.
- Gateway: `substrate/gateway/protocol.ts` (methods, schemas, `ACTION_OF`, `POLICY_NEVER`), `handler.ts` (step 4c and the three
  cases), `substrate/commands/errors.ts` (the line), `hub.test.ts`.
- App: `hub/hubClient.ts` (types and the four calls), `hub/hubWords.ts` (every word), `hub/RoomScreen.tsx`, `hub/HubFlow.tsx`,
  `hub/AgentsTab.tsx`, `hub/AgentDetail.tsx`, `styles/hub.css`.

## Needs list (routed through Alfred, never Dave's homework)

- Done: 0074 to 0078 applied and recorded (`AGENT-HUB-APPLY.md`, steps 1 to 3).
- Open: mint each assistant's access key (Alfred's lane).
