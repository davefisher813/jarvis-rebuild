# 10/10 group 03, close the loop across people and agents: the report

24 December 2026. Astra's items 12 to 17. The record, item by item, is `TEN-OF-TEN.md`, "Group 03".

## What is built

**12. A commitment with an end condition.** "Kim owes me the signed contract by Friday" and "I owe Dana the grant budget by Monday" are
tracked from one card each. "Who owes me something this week?" is answered from his records with the AI on or off, and each line opens
what it rests on in one tap. A draft never counts as an answer. Nothing new is stored: it reads Waiting, his tasks with a person on
them, and his assistants' jobs.

**13. Follow-up that stops itself.** A due follow-up is checked against its own thread and person before it reaches him. A real reply
stops the nudge and shows "They Replied". An automatic reply and a vague one are told apart, and neither closes it. Mail that is stale
is read again first. If it cannot be read, the line says "Cannot Verify", never "No Reply".

**14. A dependable handoff.** Her crash scenario runs start to end on a real Postgres: an agent acts and dies before it reports, the job
is recovered with its proof, the action is not done twice, a seen question stays open, a second seat on one connection gets its own
ping. 29 checks pass. No new migration was needed.

**15. Reachability people can trust.** Holding only off a wait the server sees now. "Scheduled, Not Live" for an assistant on a
schedule. Urgent work to one live seat, then the next, then to Dave once at 60 seconds. Repeated failures are one incident. 22 checks
pass. His phone now times its own arrivals and quotes no 95th under 200 samples.

**16. Decisions that survive a new chat.** A decision has a scope (a person or an area), a start day, and can be revoked and put back.
"What did I decide about receipts for Kim?" gives the narrowest one in force and says what it set aside. "Why did you do that?" answers
from the last thing done, with a link. "Revoke that" is a card with Undo. A revoked decision leaves his answers, search and what the AI
is told, and stays readable on the Decisions page under No Longer in Force.

**17. One place to find anything.** One finder for the conversation and the sidebar, over tasks, events, notes, contacts, projects,
goals, decisions, files, facts, Waiting, bills, receipts, mail the app holds, and his own earlier lines in the conversation. Each hit
shows the line that matched, the field it came from, and its day. Naming a client never returns another client's records. A name two
contacts fit is asked about first. What was not covered is said beside the answer.

**Also:** Dot's intake note. A block's cap of twelve no longer holds back anything urgent; the rest is read twelve at a time.

## Proof

- Real app, phone width (390 by 844, Chromium, which is not his iPhone): tracked both kinds of commitment and asked who owes him;
  saved, asked about, revoked and looked up a decision, and opened the Decisions page; searched for a record by a word inside it, a
  line he only said, something he saved a moment before, and something that is not there.
- That run found four faults, all fixed before landing: the line he typed showed as a second hit beside the record it made; something
  saved inside 20 seconds of an earlier search was not found; a short hit drew a short hairline; a decision's card kept an empty time column.
- Item 17's fifty known answers: 50 of 50 in the first three rows, zero cross-client results.
- Local Postgres, every migration in the repository: `handoff.sh` 29, `reach.sh` 22, `revoke.sh` 12.

## Not measured, and why

- **200 deliveries a route, p95 under 1 second to a waiting agent and under 2 to his phone.** This needs the real HAiGEN, his phone and
  0092 applied. Nothing here claims it. The sampler that will produce the phone's number is in the build.
- **Kill a listener, close the phone app, on the real thing.** Proven on a local database only.
- **The fifty answers** are over a fixed test set, not his data.
- **The Needs You follow-up line** was proven in tests, not seen in a browser: local mode has no connected mailbox.

## Where his record won over her spec

- Nothing closes on its own. A reply stops the nudge; he closes the Waiting record.
- A name in the words never picks a person. Two fits are asked about.
- His search-overflow C answer stays the form; the line and day were added to it.
- A decision's scope is set on its page, never guessed from chat words.
- Revoking is a card.

## Waiting on Alfred

- 0095 `revoked_decisions`: until it is applied, a revoked decision still rides in an assistant's project brief.
- Still waiting from before, in order: 0089 and `ops/knock_doors.sql`; 0090; 0091 and `ops/send_trace_cron.sql`; 0092 and
  `ops/owner_ping_cron.sql`; the web push key pair in Vercel; 0093 and `ops/intake_day_on.sql`; 0094.

## Not done

- Other separate chats are not searched.
- Chat sets no scope on a decision from his words.
- Mail search covers only what the app already holds, and says how far back that reaches.

Catalog: checked at 390 in the real app. Two drifts found and fixed (the short hairline, the empty time column).
