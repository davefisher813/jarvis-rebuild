# Builder A: Pending marks, Queued on mail, hidden amounts, old receipts

Dave's order of 28 December 2026, 9:28 PM ET: "I want every single one of these items with builders." App only. No migration, no new
environment variable, no server change.

## 1. Built

**M096 / fine:48, Pending on the day card's rows.** An event, a proposed task, a task held in a block and a protected block each say
Pending while their own save has not reached the server, and nothing once it has. A tap tries the held saves again. It is drawn by
the rows, as a line under the title. The frozen guide was not touched: both hashes in `laws/tvGuide.test.ts` stand.
Files: `schedule/screens/DayRow.tsx`, `ProposedRow.tsx` (both rows in it), `LockedRow.tsx`, `styles/components.css` (two rules beside
the `.block-held` grid, outside the frozen block), `bench/wholeDayBench.tsx`, `laws/wholeDayRender.test.ts`.

**M096 / fine:48, Pending on a set-aside.** A set-aside says Pending while a held save of the profile changes that set-aside. One that
did not change says nothing. Where the server's copy is not on the phone to compare against, every set-aside says it.
Files: `data/heldRows.ts` (now keeps what is held as well as which), `data/heldEntries.ts` (new), `shared/PendingMark.tsx`
(`PendingEntryMark`), `money/MoneyFlow.tsx`. A protected block uses the same mechanism, because it is an entry inside the routine record.

**Queued on mail (fine:85, M096).** A message he approved that is still in the send queue says Queued: on its row in Drafts and in
Sent from HAiGEN, on the page that row opens, and on the receipt after Send This Message. Sending is only for one a worker has taken.
Read from the server's own outbox state, which `draft_list` already returns. No second queue.
Files: `email/drafts.ts` (`isQueued`), `email/copy.ts`, `DraftsScreen.tsx`, `SendOutcomeScreen.tsx`, `HeldSendScreen.tsx`, `EmailFlow.tsx`.

**fine:88, hidden amounts, finished.** With Hide Amounts on, what mail says a bill or a receipt came to reads $••• on its card under the
message: the headline, the Previously Saved and Latest pair, the saved line, a dismissed card, and the name of the dismiss button. Show
Amount on that card shows that one amount. It is kept in the page's memory only: the next time the message is opened it is hidden again.
A card ready to save wears Show Amount as its capsule until he has seen the number, then Save Bill or Save Receipt comes back.
Files: `email/CandidateCards.tsx`, `email/copy.ts` (`SHOW_AMOUNT`), test `email/hiddenMailAmount.test.tsx`.

The sweep, every amount found that was written past the switch:
- FIXED `review/report.ts`, the month report's "Put Away" win: it built its own "$" string. It goes through `formatMoney` now (which also
  mends a half-dollar reading "$1,200.5").
- FIXED `search/find.ts`, the finder's line that says why a bill or receipt matched ("Amount: $89.17"): the record is still found by its
  number, the line says $•••. Test for both: `money/hiddenElsewhere.test.ts`.
- HANDED TO THE CHAT BRAIN SEAT (section 4): `chat/records/sums.ts` `cash`, `chat/alsoDoes.ts` `dollars`.
- LEFT, with the reason: `messages/home.ts` (lines near 550 and 577) and `messages/attachmentKind.ts` (near 102), the old mail page's bill
  notice. They are drawn only with `email_intake_v1` off, which is not the app he has. `notes/pages/templateLogic.ts`, totals of numbers he
  typed into a note. `ai/tokenLog.ts` and `ai/aiBudget.ts`, the AI allowance, which is a limit and not his money. `admin/*`, the admin page.
  `substrate/destinations/money.ts` and `money/ledger/emailBill.ts`, the words of a toast after he saved ("Already in Money · ..."): a
  receipt of what he just approved with the number in sight. `email/CaptureSheet.tsx`, the Amount field he types in. `chat/tools/readTools.ts`
  and `recordFields.ts` go to the model and are not drawn.

**fine:92, a receipt written before receipts held an id (the Brain's part).** On What HAiGEN Knows, a watched fact's sheet lists its receipts
("Finished in the 9 AM Window", "Pushed to a Later Day"), each with its day. Since 29 December a new one opens the task it stands on. An
older one now does too, when the log names exactly one task for that receipt and that task is still there: it gets the chevron and opens
the task. None, several, an entry with no id, a deleted task, a day older than the 30-day log, or a log read that came back full: it
stays plain words. It is worked out when the sheet is drawn. No stored receipt is rewritten.
Files: `brain/strands/oldReceipt.ts` (new), `brain/strands/StrandsPage.tsx`, `brain/strands/ReadinessPanel.tsx` (`useReadiness` also
hands back the window it read), tests `brain/strands/oldReceipt.test.ts` and three cases added to `brain/strands/StrandsPage.test.tsx`.

**The walk.** `tools/speech/buildersA.mjs`, the real app at 430 against a stand-in database and a stand-in mailbox: 19 checks, light and dark.

**Checked against main after the merge of 63d54963:** main had built none of these (Pending was on tasks, notes, contacts, decisions, old
bills and saving goals only; no Queued word; the mail card ignored the switch; old receipts were plain). Nothing of mine was a duplicate.

## 2. Migrations and ops files

None.

## 3. New environment variable names

None. The walk reads `SPEECH_LAB`, `CHROMIUM_PATH` and `STEP` (one part only), and its build needs `VITE_JARVIS_FLAGS=email_intake_v1`, which exists.

## 4. Could not be built

**Handed to the chat brain seat** (the fence: no edit under `jarvis-app/src/chat/`). I read these and did not build or test them.
- fine:92 in the conversation and in While You Were Away. `src/chat/ChatFlow.tsx` `refsOf` (near line 2052) hands a receipt's
  `provenance.refs` to the line, and a receipt written before refs has none, so it opens nothing. The change: when a receipt has no refs,
  find its record at read time and never write it back. By id where the message already holds one (`provenance.inverse`). Otherwise only
  when exactly one live record of that kind has exactly the receipt's name and was made on or before the receipt's day. None or several
  stay words. A pure file beside it (for example `src/chat/oldReceipt.ts`) with the three tests: one match opens, two do not, a deleted
  record does not. `today/QuietHome.tsx` `DoneLine` opens the receipt in the conversation, so While You Were Away follows from it.
- fine:88 in the conversation's answers. `src/chat/records/sums.ts` `cash` (line 10) and `src/chat/alsoDoes.ts` `dollars` (line 48) build
  their own "$" strings and never ask `amountsHidden()`. `src/chat/records/money.ts` already does. The change: both return `HIDDEN_AMOUNT`
  while hidden, for words drawn in the thread.

**Not built, and why.**
- Pending on a set-aside or a protected block cannot say WHICH one changed when the phone holds no copy of the server's record. It says
  it on all of them then. Knowing more needs the server's copy, which is what is missing.
- The old mail page's bill notice (`messages/home.ts`, `messages/attachmentKind.ts`) still shows its amount with Hide Amounts on. It is
  drawn only in a build with `email_intake_v1` off. Hiding it needs the same Show Amount step on `today/NoticeCard.tsx`, because that
  card saves a bill on one tap.

## 5. Readings I made

- The mark on a day row is a line under the title, not a word at the row's end. At the row's end it took the title's room: measured at
  390, a long event title was left 159 of 346 and every task held in the block 128. The render law caught it.
- A protected block with no copy of the server's routine on the phone says Pending on every block while the routine save is held.
- On the receipt the line is now Queued (amber), Not Sent Yet (grey), then the seconds or Preparing to Send (white). Two pins that held
  "Not Sent Yet leads" were updated, because the order moved them: `email/emailCatalog.test.tsx` ("Waiting to Send") and
  `email/EmailFlow.paused.test.tsx` (the paused send, resaved). Each carries a dated note.
- Nothing is saved with its amount out of sight. `money/amountView.ts` already said "What he is asked to approve, and what he types, always
  say the number", so a hidden card cannot be approved blind: it costs one more tap (Show Amount, then Save) while the switch is on.
- A card with no amount yet ("Amount Needed") is not hidden, and neither is who it is from or when it is due.
- An offline send does not exist in this app (Send is shut while offline), and a paused send is not queued: it stopped and needs him.
  Neither says Queued.
- fine:92 in the catalog is the Brain's receipts ("Insight evidence: Link every claim to dated records"), so that is the part built. The
  brief also named conversation receipts; those are the chat seat's (section 4).
- "Certain" for an old receipt is stricter than a new receipt's own rule. A new one takes the first finish of the day; an old one opens
  only when there is exactly one.
- A push receipt does not hold which area slipped, so it opens only when one task was pushed that whole day.
- The finder still FINDS a bill by its number while amounts are hidden (he typed the number); only the line that says why is hidden.

Shared files touched, all additive: `data/heldRows.ts`, `shared/PendingMark.tsx`, `styles/components.css` (two rules, outside the frozen
block), `bench/wholeDayBench.tsx`, `laws/wholeDayRender.test.ts` (one new measurement per form, nothing loosened), `email/copy.ts`,
`brain/strands/ReadinessPanel.tsx`, `search/find.ts`, `review/report.ts`. No law was edited around. No file under `src/chat/` was touched.

## 6. Checks run, and what is not proven

Run on the tree with main 63d54963 merged in, 2 January 2027 (UTC):
- `npx tsc --noEmit -p .`: clean. `node tools/catalog-gate.mjs`: clean.
- `laws/tvGuide.test.ts` 4 of 4: both frozen hashes unchanged. `laws/wholeDayRender.test.ts` 12 of 12 in Chromium, with the new marks on the bench.
- `laws/laws.test.ts`, `signedLook.test.ts`, `sheetFields.test.ts`, `sheetCloses.test.ts`, and the 25 other laws that name a file I
  touched: all pass.
- New tests: `data/heldEntries.test.ts` 13, `schedule/screens/dayRowsPending.test.tsx` 7, `money/setAsidePending.test.tsx` 4,
  `email/queuedMail.test.tsx`, `email/hiddenMailAmount.test.tsx` 8, `money/hiddenElsewhere.test.ts` 3, `brain/strands/oldReceipt.test.ts` 9,
  three added to `brain/strands/StrandsPage.test.tsx`.
- Every test file under `src/email`, `src/money`, `src/review`, `src/schedule/screens`, `src/today`, `src/brain`, with `search/find.test.ts`
  and `findWhen.test.ts`: all pass (the three runs were 901 of 901, 1959 of 1959 after the one pin above, and 1275 of 1275).
- The walk, `SPEECH_LAB=<lab> CHROMIUM_PATH=<chromium> node tools/speech/buildersA.mjs light 430` and `dark 430`: 19 of 19 each.

Not run: the whole suite (the brief forbids it for a builder), and nothing under `src/chat/`.

NOT proven: anything on his iPhone, on the live site, or against the live database or a real mailbox. The walk's server is a stand-in
that drops writes; a real phone losing signal was not tried. Queued was drawn from a stand-in `draft_list` answer, not from a real send
queue. Nobody has seen a real old receipt open its task: the tests write the log themselves.
