# Builder L: settled laws that had no check (2 January 2027)

Dave's order: "your share of the HAiGEN settled-law build checks, the laws still with NO CHECK. A law counts only when a machine
check in the build refuses a violation, with a test proving the refusal."

One file was added, `jarvis-app/src/laws/settledLaws.test.ts`, and this record. No source file, no existing law and no pin was
changed. Nothing under `src/chat/` or `src/box/` was edited. Nothing was committed by this seat.

Run: `cd jarvis-app && npx vitest run src/laws/settledLaws.test.ts --maxWorkers=2`. 38 tests: 35 pass, 3 are `it.fails`, each a named
finding (section 3). `npx tsc --noEmit -p .` is clean.

## 1. The twelve laws now checked

Each law has a check over the real tree and a planted violation fed to the same checking function.

| # | Law (CLAUDE.md, date) | What the check reads | Planted violation it refuses |
|---|---|---|---|
| 1 | There is one microphone, `speech/mic.ts` (25 December 2026) | Every shipped file of `src/` for a call of `getUserMedia(`; every file, tests too, for a use of the recorder's own `startRecording` | A second `getUserMedia({ audio: true })` in another file; an import of `startRecording`. A `typeof` question and a comment are let through |
| 2 | Tidying is rules, never a model (26 December 2026) | `speech/tidy.ts`: its imports, any network call, anything it waits on | An import from `../ai/AIService`; a `fetch` to `/api/ai`; a tidier that returns a promise |
| 3 | The gate never touches a due record (26 December 2026) | `today/needsQueue.ts`, `today/Remodel.tsx` and every file of `deliver/` for an import from `suggest/`. The older check in `suggest/behaviour.test.tsx` read one file of `deliver/` | `import { passes } from "../suggest/gate"`; a late `await import("../suggest/kinds")` |
| 4 | Nothing real is compiled into the app: addresses (28 December 2026) | Everything shipped (`src/`, `api/`, `public/`, `index.html`) for an address on a personal mail provider; the whole app for the support address and for its mailbox name on another provider | A personal mailbox in a constant; a copy of the support address in a fixture; the same name on another provider |
| 5 | Never write his id or email to give him his level (24 December 2026) | Shipped `.ts` and `.tsx` in `src/` and `api/` for a UUID (only his rulings in `core/orders.ts` may hold one) and for code that compares an account to one address | `user.id === "<uuid>"`; `email === "owner@..."`; a list or a Set of addresses looked in; a `case` on an address. A provider's bare domain is let through |
| 6 | The day's knocks stop at 24 and no code raises it (22 and 26 December 2026) | Every `.sql` under `jarvis-core/supabase` for `'per_day', N` and for `jarvis_knock_limits` made again; `api/_knockWorker.ts` for a daily number of its own | A migration with `'per_day', 48`; the limits made again with no ceiling |
| 7 | A fresher list drops the store's copy before a page is told (27 December 2026) | Every wiring of `wireRealtime(` and `new CachedAdapter(` for `tellFresh`; the order inside `tellFresh` and the resume; who else calls `notifyFreshLists(` | `wireRealtime(supabase, userId)` with no `tellFresh`; `new CachedAdapter(real, notifyFreshLists, ...)`; a feed handler that calls `notifyFreshLists` by itself |
| 8 | Delete everything lives nowhere but Your Data (26 December 2026) | Shipped `src/` for `deleteAccount` and for the route `/api/account/delete`; that the typed word comes before the call | A second page reading `deleteAccount` off the sign-in; a direct `fetch` of the route |
| 9 | A problem line is never drawn with nothing to tap (26 December 2026) | `today/ProblemRow.tsx`: `action` is required, is not nullable, and is drawn with no guard | The field made `action?:`; the field made `... | null`; the field taken out |
| 10 | A chat's messages and a payment never wait in the Trash (27 and 31 December 2026) | The real `TRASH_TYPES` against `chat_message` and `money_tx` | Either kind added to the list |
| 11 | Who he can pick is read from the server, and the line under the names never promises a time (27 December 2026) | `hub/doors.ts` for an agent's name in code; the real `REACH_WORDS` for a number, a unit of time or "soon" | `const TEAM = ["Alfred", "Dot", "Duet"]`; a roles table keyed by name; "Answers in Under a Minute" |
| 12 | The foundation numbers: row 56.5, action 56, tap 48, titles 30, section gap 20 (17 and 22 December 2026) | The first `:root` block of `styles/jarvis-design-system.css`. The margin and the card radius were already held by `warmPalette.test.ts` | `--row-h: 62px`; `--tap-min: 44px`; a title at 26; a token taken out |

## 2. Candidates that turned out to be held already

Not written again: `execute.ts` imported by `approval.ts` alone (`laws/chatTools.test.ts`); the route budget (`laws/apiFunctionBudget.test.ts`);
the closed five (`settings/closedFive.test.tsx`); the Tracker's sample rows (`money/tracker.test.ts`); no reset date drawn
(`settings/SubscriptionPage.test.tsx`, `today/NeedsAllowance.test.tsx`); the boot's limit (`shell/AppShell.serverSilent.test.tsx`); every
gateway method on one side of the stop switch (`gateway/stopSwitch.test.ts`) and leading with the intake unless named
(`gateway/entry.test.ts`); the lock screen's plain words (`shared/swPush.test.ts`); the schedule's one indent knob
(`schedule/screens/round1Review.test.tsx`); the focus ring (`laws/fieldRing.test.ts`); a workout note and the AI (`laws/workoutNotes.test.tsx`).

## 3. Real violations found in the tree today

Each is held where it is by a ratchet (a new one is refused) and stands as `it.fails` until the source is mended. None was edited.

1. **A second microphone door.** `src/speech/recorder.ts` line 32, `startRecording`, calls `navigator.mediaDevices.getUserMedia({ audio: true })`
   itself. Nothing in `src/` calls it, tests included, so no recording goes round `speech/mic.ts` today. Taking the function out closes it.
2. **The support address copied into fixtures.** `src/legal/content.ts` line 62 holds the one support address, a real personal mailbox, and
   says "this is the only place it is written down". It is also written in `src/messages/bodyText.test.ts` line 44 and
   `src/bench/emailBench.tsx` line 170, as the footer of a message ("This message was sent to ..."): a fixture copied from real mail.
3. **The same mailbox's name on another provider as a test's example.** `src/today/ProblemRow.test.tsx` lines 25, 55, 59 and 70. Whether
   that address is a real one cannot be told from a code seat.

Found and NOT machine-checked, for a ruling:

4. `src/messages/triage.test.ts` lines 186 to 205 use an address on a personal provider made of an initial, a surname and four digits. It
   reads as a real mailbox. A check cannot tell a real mailbox from an invented one.
5. `src/messages/names.ts` lines 3 and 73 say in comments that an address at an organisation's domain was read off his own Waiting On
   list. That address and three others at the same domain are in 12 files, 47 times, all tests but those two comments; a second
   organisation's domain is in `src/messages/reachBy.test.ts` and `src/people/importContacts.test.ts`. If they are his real contacts
   they break "a fixture is invented, never copied from his records".
6. `src/chat/team.ts` lines 21 to 26 hold a table of four agents by name (`ROLES`), and line 50 keeps a seat on a shared connection only
   when its name is a key of that table. The file calls it "settled product fact, by name". It sits against "The team is read from the
   server, never from a list in code": a fifth agent on a shared connection would not be listed. `chat/` is fenced, so law 11 reads
   `hub/doors.ts` only and this is left for a ruling.
7. **An existing law is red at this branch's head** (5055b6d5), before this work: `laws/shortCopy.test.ts`, "no rendered string literal
   carries a sentence boundary", names `schedule/ScheduleCore.tsx:95`, `settings/TrashPage.tsx:99` and `tasks/screens/AllTasksPage.tsx:135`.
   Each is his quoted sentence inside a JSX comment, which the law reads as a drawn string.

## 4. Rules still with no check

A machine could hold these; they were not written this round, with the reason:

- **Nothing in chat sends mail** (`chat/plan.ts`). An import check needs the list of send doors agreed first (`substrate/commands/sends`,
  `email/useHeldSend`, the outbox): `chat/` reads several `email/` modules rightly.
- **Never a `fallback` of nothing where a page will stand.** Six `fallback={null}` stand today (`App.tsx` 91, 144, 175; `today/TodayFlow.tsx`
  4943, 4959; `messages/MessagesFlow.tsx` 3860). Which of them is a page is a call for a person; after it, a roster holds it.
- **One of each** (one chat box, one menu on a message, one finder, one full list, one warm-up). "A second one" has no shape a scan can
  find. A roster of who may draw a `<textarea` (19 files today) would hold the chat box in part.
- **Pins count from Monday = 0, never `getDay()`.** `gym/` has seven raw `getDay()` calls; five already turn it to Monday. Which two are
  about pins is a reading of each.
- **A store that holds a person's words carries the account in its key.** Keys are built at run time. It needs a roster of every
  `localStorage` key, about a hundred.
- **A test must not hard-code a date.** A fixed date fed to a fixed clock is right; only one compared with the real clock is wrong, and
  that is not a property of the text.
- **Never add a hard-coded power level**, beyond an id or an address. A tier word is legal as a default, so a scan cannot tell a default
  from a grant.
- **The substrate runs no timer** (true today, not a bold rule): one line if wanted.

Cannot be a machine check in the build, one reason each:

- **Proven on his iPhone; against the live model; a ping that lands (`got`); the minute.** They need his phone, the live server or the
  vendor.
- **The first word is captured.** It is the phone's microphone and a person speaking.
- **Keep the Mic Ready is never turned on for anyone.** It is a stored setting per account; the default is unit-tested, the rest is conduct.
- **A migration is not applied live by the session that wrote it; `ops/*.sql` is run only on his order.** Nothing in the tree records
  what is live.
- **An assistant acks at once; never approve your own job by citing a ruling; never confirm a message for a seat.** Conduct of an agent,
  not of the code.
- **Says only what is true** (Your Subscription, a page's own true sentence, "Done" only for a change read back). Truth of words needs a reader.
- **Everything should be easy: a basic action is in sight.** Held by the Chromium walks (`tools/speech/easy.mjs`), which are not in the build.
- **Where a fix would change a signed pick, it is listed and not made; F7 and D6 to D12 are not to be settled.** A decision, not a text.
- **Previews pin their text size.** Preview files are throwaways outside the tree.
- **The old statement is still in git history.** History is not the tree, and rewriting it is his call.

## Mended the same day (2 January 2027, by the seat that merged this)

- `speech/recorder.ts` `startRecording` is gone: it had no caller, and the law now reads "nothing opens a microphone but speech/mic.ts".
- The support address is out of `messages/bodyText.test.ts` and `bench/emailBench.tsx`, and its name is out of `today/ProblemRow.test.tsx`.
  Each holds an invented address. The law holds the support address to its four places and its name to none.
- `laws/shortCopy.test.ts` was red on a quote of his inside three JSX comments (the swipe work) and on a two-sentence lead
  (`email/SendOutcomeScreen.tsx`). All four are mended; the law was not edited.

Still open, and not mended here: the address in `messages/triage.test.ts` that reads as real, the organisation domains in test fixtures,
and `chat/team.ts` `ROLES` (the conversation is another seat's). Each needs a ruling or its owner.
