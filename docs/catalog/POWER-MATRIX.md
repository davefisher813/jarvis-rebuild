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
2. **A card under Never goes stale** (migration 0094, applied live by Alfred on 24 December 2026). An assistant asks while its tier is Ask Me; he sets that
   assistant's asks to Never; the card it filed before could still be approved. Now the tap is refused as POLICY_NEVER, the card is
   marked stale with reason `never`, nothing changes, and the assistant reads the reason on its own request. The app says "Set to Never
   for This Assistant". Before 0094 his own tap on the exact payload still approved it.
3. **The whole agent table is walked by one test** (`substrate/gateway/tierMatrix.test.ts`, 162 checks, a revoked connection included), so a new method or action
   cannot arrive outside it.

## What changed on 26 and 27 December 2026

Dave, on his phone, adding his list by voice: "It was asking me to sign off and approve on adding tasks but I was still speaking and
trying to let it know what I needed to get done." His settled tiers, as the order for the rebuilt chat gives them: "his own words save tasks,
notes, reminders, paid expenses and Waiting items at once, and his own calendar events save directly; agent-proposed events, delete,
contacting someone and spending take the approval card." The chat was rebuilt on that (`CHAT-REBUILD-2026-12-26.md`). What it changed here:

1. **Whatever he says in his own words is done at once, with a receipt and Undo**, at every account and every tier: a task, a reminder, a
   note, what he spent, money in, something he waits on or owes, a fact, a decision, a contact's detail, a set, a body number, a budget, a
   balance, a project, a goal or an area made, protected time, a bill he says he paid, and any change to a task, a note or a record he names.
   This is not a tier. It is the app doing what the person holding the phone told it. **The two tiers are events he adds and events he moves**,
   and how often one repeats, or when it ends, follows the move tier.
2. **What always asks, on his words too**, is one list both doors read (`chat/ownRule.ts` `alwaysAsks`): a delete (forgetting a fact
   included), a cancel, a decision taken back, a bill added or changed, a subscription, and a text or an email to somebody.
3. **What somebody else said is not his word.** "Kim said practice is cancelled", "coach says practice is at 6 now", "Marco wants to push
   dinner to 8": put to him as the change, never done on their word, You're Free included.
4. **What he pasted, and what a picture says, is a card at any tier**, one card for one paper. The inbox grant is never used for either.
5. **The grant of 18 December is what the AI may do on its own idea**: add, move or finish on his own task inbox, five uses, thirty days. His
   own words do not spend it. A switch in Chat Tools is about the same thing and never stops his own words.
6. **A yes can be said.** A typed or spoken yes approves exactly what the card in front of him says, or the one he replies to. It has to have
   been open when he began the line, and nothing else may have been said by the app since. "Yes, but make it 7" is not a yes; the change is made
   to the card and it asks again. Pasted words answer nothing. Voice never sends: a message still needs his tap in Messages or the draft.
7. **A tap on a suggestion never approves a delete, a message, money or a calendar change** (`ownCard`): it opens that change's own card.
8. **No card is drawn while he is talking or typing** (`box/capturing.ts`). It is in Needs You at once and comes up when he stops. His next line
   never turns a card down: it folds to one row and waits.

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
| Add an event | Saved, receipt, Undo | Card | Refused, says where to change it | Card | `chat/power.test.tsx`, `ChatFlow.model.test.tsx` |
| Move an event; change its name, place, length, how often it repeats, when it ends | Done, receipt, Undo | Card | Refused | Card (Never still refuses) | `chat/power.test.tsx`, `everyChange.test.ts` |
| One of a repeating event, his words not saying which | "Just This One" or "Every One" | Same | Refused | Card | `chat/battery.test.tsx` |
| Cancel an event, a day, a stretch | Card | Card | Card | Card | `chat/power.test.tsx`, `eventChange.test.tsx` |
| Somebody else's word about his calendar | Card | Card | A move is refused, a cancel is a card | Card | `chat/everyday.test.tsx` |
| A task, reminder, note, expense, money in, waiting, fact, decision, contact detail, set, body number, budget, balance, protected time; a project, goal or area made | Saved, receipt, Undo | Same | Same | Card | `ChatFlow.ownWords.test.tsx`, `everyday.test.tsx`, `everyChange.test.ts` |
| A change to a task, note, project, goal or waiting he names; ticking one off | Done, receipt, Undo | Same | Same | Card | the same |
| A bill he says he paid | Marked paid, receipt, Undo | Same | Same | Card | `everyChange.test.ts` |
| A bill added or changed, a subscription | Card | Card | Card | Card | `laws/chatTools.test.ts`, `everyday.test.tsx` |
| A text or an email to somebody | Card, then his own send | Same | Same | Card | `ChatFlow.tools.test.tsx`, `battery.test.tsx` |
| Delete anything, forget a fact, take back a decision | Card | Card | Card | Card | `ChatFlow.undo.test.tsx`, `laws/chatTools.test.ts` |
| The AI's own idea: add, move or finish on his own inbox | Under a live grant: done, receipt, Undo. Without one: card | Same | Same | Card | `approval.test.ts`, `ChatFlow.tools.test.tsx` |
| The AI's own idea: anything else | Card | Card | Card | Card | `laws/chatTools.test.ts` |
| A new account that chose nothing | Asks for events | | | | `chat/power.test.tsx` |

Stale: a move or cancel approved after the event changed elsewhere, or was deleted, changes nothing (`capturePlan.test.tsx`,
`power.test.tsx`).

### 3. The app's own AI, through chat tools

| Rule | Held by |
|---|---|
| The menu is closed: nine lookups, twenty changes, three for the conversation, no escape hatch | `laws/chatTools.test.ts` |
| An approval is one use, five minutes, bound to its content's hash; a card older than that is drawn again from the record as it is | `chat/tools/proposals.test.ts`, `approval.test.ts`, `chat/asks.test.ts` |
| Only what is word for word in his own lines goes by his own rule; what came from a note, a mail or the model's head is the AI's idea | `chat/tools/own.test.ts`, `ChatFlow.model.test.tsx` |
| A ref neither a search returned nor the thread shows is refused | `chat/tools/dispatcher.test.ts` |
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
| Stale at his tap: the assistant's asks set to Never while the card waited | `tests/requestnever.sh` (20 checks, local Postgres), `hub/RequestSheet.test.tsx`. 0094 is live |
| Only his own ruling is direct; an agent cannot approve on its own word | `tests/continuity.sh`, `tests/verification.sh` |
| Starting a build (0102, NOT applied live): Ask Me unless he set that assistant free; Free is marked `standing` on the record; Never opens no build and records no build step; none of it reaches the calendar track | `tests/buildtrack.sh` (95 checks, local Postgres), `hub/agentHub.test.tsx`, `hub/stages.test.tsx`, `gateway/verification.test.ts` |
| Citing a ruling approves nothing, on a build or on the calendar; a free assistant starts only a build it has and has not put to him; a job is never named and done in one call; a build with no finished track is never done | `tests/buildtrack.sh` |
| Only the signed-in owner sets his build switch; the migration gives Free to nobody; the ops script changes one account and never a choice he made | `tests/buildtrack.sh` |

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
