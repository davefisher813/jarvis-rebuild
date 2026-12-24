# The power table: who may do what, at which tier, through which door (10/10 item 08)

Dave, 24 December 2026, through Alfred: "That in my opinion is settings, like the amount of power the user allows the app and the AI agents
to have, that's what it should boil down to. I don't want to fucking decide that for people."

Astra's pass test for item 08: "Test every tier × actor × action × entry point, including a delegated agent. Change recipient, amount,
time, permissions or underlying version after approval. Stale approval fails. Text inside mail, documents or agent replies cannot grant
authority."

This is the record of that table: each cell, the test that holds it, and the cells nothing holds yet. Rewrite it when a cell changes.

## What changed on 24 December 2026

1. **His own typed events are each user's tier** (`jarvis-app/src/chat/power.ts`). "Save Events Right Away" (his word of 22 December) was
   one rule for every account in `chat/capturePlan.ts`. It is now two settings, Add an Event You Typed and Move an Event You Typed, each
   Never, Ask Me or You're Free, kept on the account (`scalar_setting`, key `power.v1:<account>`) and mirrored on the phone under the
   same key, so another person on the same phone never reads it.
   - **Where an account starts.** Made on or after 24 December 2026: Ask Me. Made before: You're Free, because that is what the app
     already did for it and nothing of an existing person's changes without their say. That is how his own level stands with no id or
     email of his written anywhere. The starting value is written to the account the first time the app opens, so from then on it is a
     stored choice and not a rule. A stored value that is not one of his three words reads as Ask Me, never free.
   - **Where it is set.** The Permissions sheet he already signed (pick h, By Freedom; "Chat Tools" in the conversation), under "Your
     own words". A tap on a line opens the three tiers. No live settings page was replaced.
   - **What it cannot reach.** A cancel, pasted words, a guessed reading, a reminder, a note, anything an assistant proposes: all still
     ask at every tier. The setting can only make the app ask as much as before, or more.
   - **Never** answers in the thread: "Adding Events From Chat Is Set to Never · Change It in AI Permissions". Nothing is saved.
2. **A card under Never goes stale** (migration 0094, not applied live). An assistant asks while its tier is Ask Me; he sets that
   assistant's asks to Never; the card it filed before could still be approved. Now the tap is refused as POLICY_NEVER, the card is
   marked stale with reason `never`, nothing changes, and the assistant reads the reason on its own request. The app says "Set to Never
   for This Assistant". Until 0094 is applied the old behaviour stands: his own tap on the exact payload still approves it.
3. **The whole agent table is walked by one test** (`substrate/gateway/tierMatrix.test.ts`, 162 checks, a revoked connection included), so a new method or action
   cannot arrive outside it.

## The table

Tiers: Never, Ask Me, You're Free. "Card" means nothing changes until his tap on the exact content.

### 1. His own hands on a page

| Action | Rule | Held by |
|---|---|---|
| Edit, move, delete in Schedule | Saves at once: his hands are his approval (settled 19 December) | `schedule/EventSheet.test.tsx`, `ScheduleFlow.deleteBlock.test.tsx` (a block delete confirms) |
| Quick Capture | Saves on Capture and shows what it made, with Undo. It is a capture surface, not the conversation (the Logging Standard) | `capture/QuickCapture.test.tsx` |

Quick Capture is not under the new tiers. Team call: it is his direct input, like a page edit. If he wants it under them, that is one
more line on the same sheet.

### 2. His own words in the conversation

| Action | You're Free | Ask Me | Never | Pasted (any tier) | Held by |
|---|---|---|---|---|---|
| Add an event | Saved, receipt, Undo | Card | Refused, says where to change it | Card | `chat/power.test.tsx` |
| Move an event | Moved, receipt, Undo | Card | Refused | Card (Never still refuses) | `chat/power.test.tsx` |
| Cancel an event | Card | Card | Card | Card | `chat/power.test.tsx`, `eventChange.test.tsx` |
| Reminder, note, anything with an area, repeat or person | Card | Card | Card | Card | `chat/capturePlan.test.tsx` |
| One plain inbox task | Free only under his live inbox grant (five, 30 days) | Card | Off closes the tool | Card | `chat/tools/approval.test.ts`, `capturePlan.test.tsx` |
| Delete a task, delete all | Card | Card | Card | Card | `ChatFlow.undo.test.tsx`, `ChatFlow.brain.test.tsx` |
| A new account that chose nothing | Asks | | | | `chat/power.test.tsx` |

Stale: a move or cancel approved after the event changed elsewhere, or was deleted, changes nothing (`capturePlan.test.tsx`,
`power.test.tsx`).

### 3. The app's own AI, through chat tools

| Rule | Held by |
|---|---|
| The menu is closed: six reads, three proposals, no escape hatch | `laws/chatTools.test.ts` |
| A proposal is one use, five minutes, bound to its content's hash | `chat/tools/proposals.test.ts`, `approval.test.ts` |
| A ref no search returned is refused | `chat/tools/dispatcher.test.ts` |
| A tool turned off closes its pending card | `ChatFlow.tools.test.tsx` |
| The free grant is inbox add, move, complete only, five uses; rename, priority, links and everything else ask | `approval.test.ts`, `ChatFlow.tools.test.tsx` |
| A grant revoked mid-flight blocks | `approval.test.ts` |
| Email ends in the composer; a send needs his tap on the reviewed draft, and a recipient added after review refuses | `substrate/authz/engine.test.ts`, `email/EmailFlow.send.test.tsx`, `api/email/send.test.ts`, `tests/sends.sh` |

### 4. A delegated assistant, at /api/agent and /mcp

| Rule | Held by |
|---|---|
| Every method under each of the five actions runs nothing at Never | `tierMatrix.test.ts` (all 32 methods) |
| A tier that cannot be read refuses, for every method | `tierMatrix.test.ts` |
| Never on one action does not close another; with talk at Never no touch is handed the Room | `tierMatrix.test.ts`; in the database, `tests/hub.sh`, `tests/roomping.sh` |
| The same Never at the connector door | `tierMatrix.test.ts`, `tests/mcpdoor.sh` |
| A request is only ever a card; it can never be set Free | `tierMatrix.test.ts`, `tests/hub.sh`, `hub/agentHub.test.tsx` |
| Calendar, contact, spending, delete, settings and tier operations are not on the menu at either door | `tierMatrix.test.ts` (16 operations), `tests/execution.sh` |
| No method or tool executes, approves, sends, deletes, pays or sets a tier | `tierMatrix.test.ts` |
| No field in a payload is authority | `tierMatrix.test.ts`, `gateway/handler.test.ts` (S21), `tests/execution.sh` |
| A woken session is the same key under the same tiers | `tierMatrix.test.ts`, `api/_knockWorker.test.ts`, `tests/knock.sh` |
| Stale at his tap: other payload, seven days, used twice, newer ruling, hold, record changed | `tests/execution.sh`, `hub/RequestSheet.test.tsx` |
| Stale at his tap: the assistant's asks set to Never while the card waited | `tests/requestnever.sh` (20 checks, local Postgres), `hub/RequestSheet.test.tsx`. Live only after 0094 |
| Only his own ruling is direct; an agent cannot approve on its own word | `tests/continuity.sh`, `tests/verification.sh` |

### 5. Words that claim a power

| Rule | Held by |
|---|---|
| No line he types or pastes changes a tier | `chat/power.test.tsx` |
| Only the Permissions sheet can write a tier: no other file holds the setter or the key | `chat/power.test.tsx` (a roster of the files that import it) |
| An agent's words reach the model under its name, never as his turn or his approval, and change nothing | `chat/power.test.tsx` |
| Mail's words propose bills, receipts and events only, and never a button nobody offered | `laws/injection.test.ts` |
| A tool result is fenced as outside text | `chat/tools/readTools.test.ts` |
| A knock carries one fixed sentence and no approval | `api/_knockWorker.test.ts` |

## Not held by any test (said plainly)

- **A hostile mail or note read by the AI while the inbox grant is on, end to end.** The grant's scope tests bound what could happen
  (up to five plain inbox tasks, each with a receipt and Undo; nothing deleted, sent, spent or scheduled), but no test plants hostile
  content and watches a whole turn.
- **A ruling or hold landing between his Approve and the app's write.** The window is the one call between the two.
- **Spending.** Nothing in the app can spend, so there is no amount to change after approval. The tests hold that no such operation
  exists at any door; a tracker entry is a record, and it asks.
- **Heads-down auto-reply** sends without a per-message tap while its switch is on. That is his own switch, tested
  (`messages/autoReplyPass.test.ts`), and it is the one place a message leaves without a card. It belongs on the settings Power page
  when that is built.
- **Quick Capture** is outside the new tiers, as above.
- **Nothing here was run on his iPhone.** The conversation rows were run in the real app in Chromium at phone width.

## Alfred's step for 0094

After 0093. Run `jarvis-core/supabase/migrations/0094_request_never.sql` in the SQL Editor. It needs 0076 and 0078 and stops with
"0094 stopped, nothing changed" if either is missing. Then:

```sql
select
  (select pg_get_constraintdef(oid) like '%never%' from pg_constraint where conname = 'work_request_stale_reason_check') as reason_allowed,
  (select prosrc like '%jarvis_hub_policy%' from pg_proc where proname = 'jarvis_request_stale') as reads_his_tier,
  (select prosrc like '%POLICY_NEVER%' from pg_proc where proname = 'request_decide') as answers_never,
  has_function_privilege('service_role', 'request_decide(uuid,text,text)', 'execute') as server_can_approve;
```

It must read `t, t, t, f`. Rollback: `rollback/0094_request_never_down.sql` (a row already stale for `never` is kept stale and
re-labelled `revoked`).
