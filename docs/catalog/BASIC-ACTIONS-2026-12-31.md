# Basic actions, every screen (order of 31 December 2026)

The law is his, 28 December: a basic action never waits on other content, and is never only behind a swipe, a hold or an unsigned menu.
Find the full list, add one, finish one, change it, take it back: each in sight, in plain words, on an empty account too. This sweep opened
every page of the menu at 430 in a test copy, empty and with made-up records, pressed what stood on each, and tried those five on each kind
of thing. What was missing was built. The workout pages and the date rules belong to other seats' landings of the same day and were left.

## Batch 1

**An area's page** (`brain/CategoryDetail.tsx`)
- A tick took the line off the page and said nothing. It says "Task Completed" (or "Reminder Completed"), with Undo.
- Move to Tomorrow had no way back. It has Undo.
- A row under Coming Up did nothing when it was tapped, unless it was a workout. It opens the event's own sheet: Edit, Change the Day, Delete.
- A finished task under This Week could not be opened, so a wrong finish could not be put right from there. It opens the task's sheet, which
  offers Mark Not Done. A task under Repetitions opens too.

**Contacts** (`people/PeopleFlow.tsx`, `people/screens/*`)
- Delete stood at the foot of a form, behind two Edits, the second a bare pencil. The sheet a tap opens ends in Delete Contact, and so does
  the row's menu, which also gained Edit. It is asked first (M050) and has Undo.
- The contact's own page says Edit, a word, as a goal, a project and an area do.
- An empty Contacts offered Add alone; bringing in a file was behind the head's menu, which is not drawn on an empty page. It has its line.

**Decisions** (`decisions/DecisionsFlow.tsx`)
- The page's pencil and three dots are the words Edit and More. More holds what it held.
- The list ends in "N Recently Deleted", as Tasks, Goals, Projects and Contacts do (E1).

**Schedule** (`schedule/ScheduleFlow.tsx`)
- A repeating event's sheet offered Skip This Day alone. It also has Delete Every Day of It: asked first, says every day goes, with Undo.
- The page ends in "N Recently Deleted" for events.

**Finances** (`money/MoneyFlow.tsx`)
- A tick on a task under Also Tagged Money has its Undo.
- The page ends in "N Recently Deleted" for bills. A bill deleted from its own page counts as one (`data/useDeleted.ts`).

## Batch 2

- **An area, a money account, a Tracker account and a subscription wait in the Trash** for thirty days (`data/trash.ts` `TRASH_TYPES`). They had
  the toast's Undo and nothing after it. Finances ends in one line for its bills and accounts, the Tracker in one for its accounts and
  subscriptions, Areas in one for areas. Undo puts each back under the id it had, so nothing stands in both places. An area comes back
  empty: what was filed under it stays unfiled, as M050 says of links. A payment is left out, because a receipt or a bill can be matched to
  it and a copy put back whole would claim a match that is gone. The Tracker's sample rows are nobody's and are never kept.
- **Health, All Data** listed every record and could not add one. Add is on its head and opens Log Something, on an empty account too.
- One glass of water is "1 Glass".

## Batch 3, from the second look (dark, and every page empty)

- **Dismiss was drawn over a notice's own words** wherever a notice stood on the page instead of in a card: "Couldn't Check Today's
  Suggestions", the Tracker's sample offer (under its Add button), a first step on Tasks. Its swipe tray showed at rest. The tray hides until the row
  moves (`styles/corePage.css`), and those four notices carry the close button in sight, so a swipe is not the only way.
- **An unconnected Email** put its one button half a page below the words it answers. It stands under them.
- Contacts' file line says Import from File, the words its menu already used.

## Batch 4, every pop-up closes two ways (the check owed since 22 December)

- **The handle was five pixels tall, and it was all that answered.** Most pop-ups draw the handle over a title line, and a finger on the
  title pulled nothing. A pop-up is now pulled down from anywhere across its top 44 pixels, from its title, or from any part that has
  nothing to scroll: a "..." menu goes down by its rows, and its Cancel goes with it (`shared/useTouchMoves.ts`). A list still scrolls, a
  field still selects, and a pop-up holding unsaved words still refuses and settles back.
- **Six had no handle at all**: every "..." menu of two or more actions, File to Brain As, a mailbox's status, the two "why is this here"
  sheets in Email, and Linked Item.
- **Schedule Something Here** had no button that closed it. Done is on its bar.
- The rule is a test: `laws/sheetCloses.test.ts`. A new pop-up without a handle, or without a button that says the way out, fails.

The three states Duet asked for on 23 December (Working, Failed, Changed Since) are drawn on today's cards and were looked at in light and
dark: the button reads Working and takes no second tap; a failure names what did not happen, says nothing was changed and offers Try Again;
a change that went stale says so and offers Look Again. The pictures A and B of the chat screen are not owed: his later picks settled it
(the conversation is the app, the day as its first message, the New Chat page).

## Batch 5, a notice swiped away by a slip

- A notice that was swiped, or closed by its Dismiss, went without a word and stayed away for a day. The app's own line now says Notice
  Dismissed, with Undo, and Undo sets it back exactly as it stood (`shared/noticeAway.ts` `putAway` answers the way back, `saidAway` says it).
- It covers the connection, sync, offline, problem, workout and time zone notices, Email's bulk outcome, and the Tracker's two sample cards.
- No Undo, on purpose: a toast (it is the Undo), and the word above the chat box, which is over by itself.

## Batch 6, the same Undo on a card

- Every card Today can wave off says Dismissed, with Undo: a mail notice, a suggestion, What HAiGEN Knows, the unfinished tasks, a task
  that keeps sliding, the place he left, a project to close or due, the next task, a birthday, a goal, the month's report, the weather
  offer, and the ones away for the visit only. So do the first-step cards on Tasks and on Projects, which are the same card.
- `shared/cardAway.ts` runs the card's own dismissal and keeps its rule for how long it stays away. Undo takes back what that one dismissal
  wrote and leaves anything written since: a second card waved off stays off.
- The conversation's What Needs You line too (`deliver/handover.ts` `handed` answers the way back): it returns and is owed again.
- One card keeps its own words: the morning move's, whose line offers Undo the Move.

## For his word, not made

- **A contact's Edit** opens the contact's page, and that page's Edit opens the form (detail B, signed 29 December). One Edit that opens the
  form would save a tap. It is his pick to change.
- The thirteen lines under "Left for him to rule" in `EASY-2026-12-28.md` stand as they are.

## How it was checked

Tests: `laws/sheetCloses.test.ts`, `shared/useTouchMoves.test.tsx`, `shared/SwipeAway.test.tsx`, `shared/cardAway.test.tsx`, `people/PeopleFlow.test.tsx`, `brain/CategoryDetail.test.tsx` ("what a tap can take back"), `schedule/ScheduleFlow.deleteSeries.test.tsx`.
Each fix was also pressed in the built app at 430 with made-up records: open, do it, Undo, and the Trash. Not checked: his iPhone, and his
own records signed in.
