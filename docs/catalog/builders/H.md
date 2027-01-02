# Builder H: swipe actions on every line that makes sense

Dave, in the Room, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense. Someone take the build".

The rule it was decided by is his own, locked on 5 October 2026 ("Row actions"): a swipe right is the kind's finish, a swipe left is the
row's quickest action, a hold is the menu. And his law of 28 December 2026: "a basic action ... is never only behind a swipe". So a line
got a swipe only where the same action already stands in sight on that line's sheet or page, with its Undo or its one ask.

Resumed on 2 January 2027 on top of main at 63d54963 (the basic-actions sweep of 31 December). Main had added no swipe to any line below,
so nothing here was dropped as a duplicate. What changed on the resume is under "Readings".

## 1. Built

One mechanism, the one the app had: `shared/useSwipe.ts` under `gym/GymSwipeRow.tsx` (wrap any line) and `shared/RuledSwipe.tsx` (a
task-shaped row). No second swipe was built. `GymSwipeRow` gained one optional part, `complete` (a swipe right with a green rail), so a
line that is not a task row can be finished by a swipe; its old callers pass nothing and are as they were.

| Kind | Page | Swipe right | Swipe left | The same action without a swipe | Undo or ask |
|---|---|---|---|---|---|
| A thing he is waiting on | All Tasks, Waiting | Handled | none (its sheet has no delete) | Tap: the sheet leads with Mark Handled. Hold: Open, Mark Handled | Toast "Marked Handled" with Undo (reopens it) |
| A thing he is waiting on that is due a follow-up | Needs You | Handled | none | Tap: the same sheet, Mark Handled. Hold: Open, Mark Handled | "Marked Handled" with Undo |
| His own late or due task | Needs You | Done | none (its delete is on the sheet, last) | Tap: the sheet leads with Mark Done. Hold: Open, Mark Done | The page's own tick: "Task Completed" with Undo |
| A deleted thing | Trash (every kind it holds) | Restore | none: Delete Forever has no Undo, so it is never a swipe | Tap: the line's sheet, Restore first, Delete Forever second. Hold: both | Says "Note Restored" (the kind's word); the way back is the thing's own delete on its own list |
| A note | An area's page, Notes (both forms of the page) | none (a note has nothing to finish) | Delete | Tap opens the note, whose page has Delete | Asks once by name ("Delete Note"); then "Note Deleted" with Undo; it waits in Recently Deleted |
| An event past this week | Schedule, Later | none (an event has no done) | Delete | Tap: the event's sheet, Delete Event. Hold: Open, Delete | The Schedule's own delete: asks once by name, then Undo |

What the user sees: the line follows the finger; past half of 88 points the finish runs and the line snaps back; a green rail with a
check and the word (Handled, Done, Restore) stands behind a finish, a red tray with Delete behind a delete. A short pull, or a pull up or
down the page, does nothing. The line is not dimmed while it moves. Nothing new is drawn at rest: no grip, no hint, no per-page tip.

Files: `gym/GymSwipeRow.tsx`, `tasks/waitingHandled.ts` (new), `tasks/screens/AllTasksPage.tsx`, `tasks/TasksFlow.tsx`,
`today/Remodel.tsx`, `today/TodayFlow.tsx`, `settings/TrashPage.tsx`, `brain/CategoryDetail.tsx`, `schedule/ScheduleCore.tsx`,
`core/recordViews.tsx`, `core/exceptions.ts`, `styles/ruled.css`, `styles/haigen-kit.css`, `laws/editingPrimitives.test.ts`.

### The whole inventory: what already swiped, and was left as it was

| Kind | Page | Right | Left |
|---|---|---|---|
| Task | All Tasks, Full Day, area pages, Finances "Also Tagged" | Done | its verb (Start, Wrap Up), Tomorrow, Delete |
| Project step, goal milestone | Project page, goal page | Done | Delete |
| Reminder | Reminders, All Reminders, the day's strip | Complete | Snooze, Delete |
| Goal | Goals, area pages | Achieved | Delete |
| Project | Projects, a goal's page | Close | Close, Move to Goal |
| Bill, account, set-aside, saving goal, receipt, Tracker row, match | Finances and the Tracker | the row's own (Paid) | Delete or its verb |
| Note | Notes (every grouping) | none | File, Delete |
| Event, protected block, proposed block, anytime task | The planner's day | none | Delete or Skip, its verb |
| Event | Schedule, Today | none | Delete or Skip |
| Contact | Contacts | none | Text, Email |
| Contact owed a nudge | An area's page | none | Nudge |
| Medication | Health | Took It | Took It |
| Decision, a thing it remembers | Decisions, What It Remembers | none | Delete |
| Mail, a mail thread he waits on, a draft | Email | Archive | Archive or Delete, Let Go, Delete |
| A nudge, a notice | Today, every page | away | away |

### Left without a swipe, each with its reason

- Trash, to the left: Delete Forever cannot be taken back.
- Needs You: an assistant's question, a flag, an ask waiting in the chat, a raised line, the allowance line, the phone's ping line. Each is
  on the list of things that ask, or is a problem line with its own fix, or its "Got It" has no Undo.
- While You Were Away: receipts of what was done; where one can be taken back, its Undo is a button in sight.
- All Areas lines, the Briefing's lines, Health's body lines, a contact page's lines, search hits: links. Their only action is to open.
- An area page's Coming Up events: since 31 December a tap opens the event's sheet, which holds Delete and, for a repeating one, Skip This
  Day beside Delete Every Day of It. The page itself holds no event delete, and a repeating event needs that choice. Not built.
- An area page's projects, Repetitions and Done This Week: the page holds no close or move for a project, and the other two have no action.
- Schedule, This Week (days, which are links) and the Repeats list (deleting a whole series asks in its own editor).
- A thing he is waiting on, to the left: its sheet has no delete.
- A mail thread he waits on, to the right: the law there says letting go is the whole gesture.
- The Hub's lines (assistants, jobs, requests, questions): approvals and settings. Never a swipe to approve.
- Settings and menu lines, section heads, the sidebar.
- NOT TOUCHED, fenced: everything under `src/chat/`, the list of separate chats included (a whole chat's delete is hard and asks; a swipe
  there would be the lead's to order). The workout pages (another builder's). The frozen TV guide. Finances' rows, the planner's `DayRow`,
  mail rows and search, which other builders were editing and which already swipe.

## 2. Migrations and ops files

None.

## 3. New environment variable names

None.

## 4. Could not be built

- A swipe on an area page's Coming Up events (above): it needs the Schedule's own delete, with its ask and its Skip choice, handed to the
  area page. That function lives inside `schedule/ScheduleFlow.tsx`; copying it would be a second copy, so it was stopped.
- Nothing else that was ordered.

## 5. Readings I made

- "Makes sense" was read as: the action is already on the line's sheet or page, and it has an Undo or its ask. Where either was missing
  the line got no swipe, and the list above says which.
- One Handled. `tasks/waitingHandled.ts` `markHandled` is the one write, the one sentence and the one Undo. On the resume the sheet's own
  Mark Handled (`core/recordViews.tsx` `settle`) was pointed at it, so the button and the swipe cannot drift apart. From Needs You, when
  the line was saying their answer is in, Handled keeps which message settled it, as the sheet does.
- A task finished from Needs You goes through Today's own tick (`TodayFlow` `onToggleTask`), the same one the page's check uses: the same
  receipt and the same Undo, not a copy.
- A note deleted from an area's page uses the Notes service's own pair (`trashNote`, `untrashNote`) and the note page's own words ("Note
  Deleted", Undo). Main holds no shared function for it: the Notes list and the note page each call the pair themselves.
- A Later event's delete is the caller's `onRemove`, the function Today's lines on that page already swipe to.
- The Trash restores on a swipe and says what it restored, with no Undo toast: the sheet's Restore has none either, and the thing is back
  on its own list, where its delete is the way back.
- A pin moved, and why: `laws/editingPrimitives.test.ts` listed `gym/GymSwipeRow.tsx` under `NO_RIGHT` (files that must not swipe right).
  It now swipes right when a caller passes `complete`, so it was taken off that list, with a dated note in its place.
- A line named in the registry: `core/exceptions.ts` `NOT_A_THING` names the swipe's shell around a Trash line as `part`. The catalog gate
  reads the first child of a swipe for an icon; there it is the kit's `Row`, which carries its icon as a prop and is checked by its own
  rule. The gate itself was not edited.
- Shared styles, both additive: `styles/ruled.css` (a Trash line sliding right is opaque over its rail, inside a card) and
  `styles/haigen-kit.css` (on Needs You the last line of a section still draws no hairline when it, or the line before it, swipes; rule
  20's two pinned selectors are untouched).

## 6. Checks run, and what is not proven

Run on 2 January 2027, after the merge of main, from `jarvis-app`:

- `npx tsc --noEmit -p .`: clean.
- `node tools/catalog-gate.mjs`: clean.
- The new tests, 8 files with `src/core`, 43 tests, all pass: `gym/GymSwipeRow.complete.test.tsx` (4), `tasks/AllTasks.swipe.test.tsx` (3),
  `today/NeedsSwipe.test.tsx` (4), `settings/TrashPage.test.tsx` (its new swipe test with the page's old ones),
  `brain/CategoryDetail.noteSwipe.test.tsx` (2), `schedule/ScheduleCore.swipe.test.tsx` (its new Later test with the old ones). Each new
  kind is held three ways: the swipe does the action, the same action is reached without a swipe, and the Undo or the ask is there.
- The neighbours and the laws, 45 files, 780 tests, all pass: the other `CategoryDetail`, `AllTasks`, `Needs*`, `QuietHome`, `Remodel`,
  `RuledSwipe`, `useSwipe`, `useRowMenu`, `PeopleFlow` and people list tests, `gym/LibraryPage`, `src/core`, and the laws `laws`,
  `signedLook`, `sheetFields`, `sheetCloses`, `pressAnswers`, `editingPrimitives`, `swipeDelete`, `swipeSlot`, `strongHeads`, `rowTap`,
  `undoLaw`, `accessibleName`, `tvGuide` (both hashes as they were), `motion`, `swipeAway`, `astra`, `backNav`, `emptyState`, `savedLaw`,
  `oneEventLine`, `gymShelf`, `healthSkin`, `workoutBoard`, `waitingLook`.
- The walk, `tools/speech/buildersH.mjs`: the built app in Chromium at 430 wide with real touch events and a stand-in account and
  database. 33 of 33 checks in light and 33 of 33 in dark: each of the six kinds is swiped, the record is read for the change, the Undo or
  the ask is pressed, a short pull and a pull up the page change nothing, the line is not dimmed, and nothing runs off the side. Its
  pictures were looked at (the rails, the trays, Needs You's hairlines).

Not run: the whole suite (the lead's to run), and the tests under `src/chat/`, which are fenced and were not touched.

NOT proven: his iPhone (a real finger, Safari's own scroll against a sideways pull, the installed app), the live site, the live database,
and his real records. Chromium's touch is not iOS's. The walk's records are made up.
