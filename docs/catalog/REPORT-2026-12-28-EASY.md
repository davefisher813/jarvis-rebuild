# Report: Mark Achieved, All Tasks, and the basic-actions sweep (28 December 2026)

From P1. One report, filed when live. The full record is `docs/catalog/EASY-2026-12-28.md`.

Build: the commit this file landed in. The number is in About HAiGEN and `/version.json`, and in the copy of this report in the Room and in Drive.

## The two fixes

1. **A goal can always be finished.** Every live goal's page has Mark Achieved, a goal with nothing under it included. On an empty goal
   Add a Project is still the filled button and Mark Achieved is the quiet one under it. The write, the "Goal Achieved" toast and its Undo
   are the app's own. An achieved goal's page now says Reopen This Goal.
2. **All Tasks.** The menu, My Day, "All Tasks": one tap, nothing to unfold. Every task in one list: Overdue, Today, Later, No Date,
   Waiting, Done. No filter. Each head's number is the rows under it. Done is on the same page. It is the list the app already had, given
   a page and a name; no second list was built. The frozen day card and the seven doors were not touched.

## The sweep

Eleven kinds, four basics each (find the full list, add one, finish one, change it or take it back), read for an empty account and a full
one. The table, kind by kind, is in the record. What was fixed:

- **Tasks:** Undo on every tick; Mark Not Done on a finished task's sheet; Trash and Reminders at the foot of All Tasks; the "All Tasks"
  link under a chat answer opens the list (it opened today only).
- **Goals:** Reopen This Goal; Pick It Back Up on a dropped goal; Undo on a drop.
- **Projects:** Undo after Mark Done and Close; Reopen Project; Pick It Back Up on any hold; a done project with no live area is listed.
- **Milestones:** the first one needs no measure first; a visible menu on each (Rename, Delete).
- **Reminders:** a one-time reminder missed or done on an earlier day is listed (it was on no view); Reopen, Resume and Restore are on
  the row; an empty view says where the rest are.
- **Events:** events past this week are listed under Later; a failed read says so with Retry.
- **Money:** Add an Expense is on Finances; payday can be set with no bill; Undo on Mark Paid and Add Savings; plainer words on two
  controls; a page with only a savings goal no longer reads as empty.
- **Decisions:** Undo on an outcome; a replaced decision can be deleted.
- **Waiting:** on All Tasks, with Add, Edit, Mark Handled and Put It Back, no email needed.
- **Notes, Contacts:** the four basics were already in sight.

## Found and not fixed

- The Trash has a door on All Tasks only; the other lists' deleted things are in the same Trash with no door from their pages.
- The Trash page names where deleted notes are and does not open it.
- A task sheet opened from a chat receipt has Edit and no Delete (Delete is one tap further, on the edit page).

## For Dave's word (not changed: each would change a signed pick or a settled law)

1. Lines sit inside the seven doors; one tap only while the door is open.
2. "Full Day and Tasks" beside "All Tasks": two menu lines with Tasks in the name.
3. "Close" on a project row, "Mark Done" on its page.
4. Mark Paid asks first on some bills.
5. Email-made tasks are their own group on All Tasks.
6. Notes reopen on the last view used.
7. The header's add control reads "Add".
8. Two lists of accounts (Finances and the Tracker).
9. Paid This Month is a count that opens, not a list.
10. The second button on an empty goal is a quiet block (the order's words), not words only (his 22 December pick).
11. An open Waiting record has no Delete.
12. Import from File on the empty Contacts page (it is behind More on the head, by his 5 October ruling).
13. Made here, reversed by one word: four doors open the first time the menu is seen (it was one); My Day unfolds once on a phone with
    folds; Waiting On and "tasks" in the chat open All Tasks; a blocked task is listed under Waiting and not under its date.

**Needs him, outside the sweep:** the Tracker offers "Import September Data" to any account with an empty Tracker, and what it imports
is his own September statement data, shipped in the app. Not changed. Taking it out, or tying it to his account, is his call.

## How it was verified

- `tools/speech/easy.mjs`: the real app at 430 light, 430 dark and 390, signed in to a stand-in account, empty and full. 33 checks, all pass.
- The full test suite and the production build on the exact commit that shipped: all tests pass and the build exits 0. The counts are in the Room and Drive copy.
- Live: read after the deploy, signed out only (the open check, and the new words found in the live code). The result is in the Room and Drive copy, because it can only be read after this file ships.
- **Not proven:** on his iPhone, or signed in as him. The live site cannot be signed into from a code seat. Alfred verifies on his account.
- PRODUCT.md, DESIGN.md and SECURITY.md are not in the repository. Built from his orders, CLAUDE.md and the catalog records.

Catalog: checked. One drift found and fixed before landing (a Waiting line's icon stood off the page margin).
