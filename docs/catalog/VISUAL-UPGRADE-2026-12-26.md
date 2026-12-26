# The visual upgrade, built 26 December 2026

The order (Dave through Alfred, 26 December 2026): "build the HAiGEN visual upgrade for real. The design work was done and he ruled on it; it
never reached his phone." Six things to build: Settings as a closed list of five, the managed-AI card, Take Your Data and delete, the intake
review, behaviour suggestions, and the hierarchy pass.

His word the same day: "I approve everything we need to do to move forward. Don't wait on me."

## Said first: what this was built from

The order names PRODUCT.md, DESIGN.md, SECURITY.md, the design journal and its section 48 list. **None of them could be opened from a code
seat.** Looked for on 26 December in: every branch of this repo (names and text), GitHub search across his repos, his Drive, the artifacts,
the Room and the rulings store. The only trace is one line in `docs/designs/INDEX.md`. Alfred was told in the Room at 3:24 PM
(message `2d53bfcb`); no copy had arrived when this was merged.

So this was built from **the order's own words**, which quote his rulings item by item, and from the settled record in this repo. Every place
where the order's words did not decide something is listed under "Readings" below, so that whoever holds the journal can check each one.

**The fourteen open rulings of the journal's section 48 are not filed here as ruled by adoption**, because the list could not be read. Nothing
below claims to be one of them. If the journal disagrees with a reading here, the journal wins and the reading is changed.

## What was built

### 1. Settings is a closed list of five

`more/SettingsPage.tsx` (`SETTINGS_FIVE`), held by `settings/closedFive.test.tsx`. In his order, and nothing else on the page:

| | Line | What is on it |
| --- | --- | --- |
| 1 | **You** | His name, how he signs in, and "Here's What I've Noticed About How You Work", which opens what HAiGEN has learned for him to correct. |
| 2 | **Your Subscription** | What he pays, his AI allowance, what happens when it runs out, what does not change, and his own AI plan. |
| 3 | **Where Your Information Comes From** | His connections. |
| 4 | **Your Data** | Two doors only: Take Your Data and Delete Your Information. |
| 5 | **Voice and Speaking** | Talking to HAiGEN, reading answers aloud, and Keep the Mic Ready. |

Everything that left went to the page of its own subject, opens there as a guest with that page's name on its Back (`more/SettingsGuest.tsx`,
`settings/homes.ts`), and is still found by its old name in the menu's search:

| What left Settings | Where it is now |
| --- | --- |
| AI Control, What HAiGEN May Do, What It Sees, Feedback Style | Your Agents (the AI Hub), under "What the AI May Do" |
| When It Interrupts You (alerts, quiet hours), Arrange Needs You | Needs You, under "This Page" |
| Booking | Schedule |
| Training Settings | Training |
| Email Signatures | Email |
| Appearance, Arrange the Sidebar, Design Picks, About | System |
| System (backup, advanced) | The menu's search |
| Trash | System, and the delete card's "Delete It Where It Is" |

### 2. Your Subscription and a spent allowance

`settings/SubscriptionPage.tsx`, `settings/AllowanceSection.tsx`, `ai/allowance.ts`, `today/Remodel.tsx`.

The page says what is true today: nothing is charged; his allowance is the amount he sets, shown in dollars, never tokens or credits; when it
runs out HAiGEN's own AI pauses, nothing is charged by itself, work already done stands and Take Your Data still works; every feature stays
(more allowance is more use, never more features); and connecting his own AI plan is his own tap on the same page.

When the allowance is spent, Needs You carries **one** line, "Your AI Allowance Is Spent". It opens a sheet with the doors and the same four
facts. Held by `today/NeedsAllowance.test.tsx`.

### 3. Take Your Data and delete

`settings/YourDataPage.tsx`, `backup/takeData.ts`, `backup/runExport.ts` (`runTakeData`).

- **Take Your Data** is one tap and one file he can open. Its sections are in his order: the diary record, tasks, calendar, corrections,
  confirmed preferences, then everything else he has. It opens by stating the day it was taken and what is not in it.
- **Delete Your Information** is the only place everything can be deleted. The card says to take a copy first, what is deleted, what deleting
  cannot reach, and where to delete just one thing. There is no delete button until he has typed the word DELETE.
- Deleting one thing still starts from the thing itself. Delete Account left the You page.

### 4. The intake review, on the contacts file

`people/intakeReview.ts`, `people/PeopleFlow.tsx`, `people/importContacts.ts`, `core/recordViews.tsx`. Held by `people/intakeReview.test.tsx`.

- **Said back first**: "42 People Read from This File", then what was not read, counted from the file: rows with no name that were left out,
  and columns that hold something and went nowhere.
- **Grouped by cause**: each person put to him stands under why ("Same Name, Nothing Else in Common · 2 of 3").
- **One question per column nobody could place**, opened from the sheet ("Say What 2 Columns Hold"). **Keep as Reference** is the first choice on every column and keeps
  the column word for word under its own head in the contact's notes.
- **Three dates** on every person a file made or changed, on the contact's own sheet: the file's own day where the phone gave one, the day it
  was imported, the last day he confirmed it.
- **A second import is a merge** that never replaces a value he saved. That was already true and is now tested by name.
- It is a sheet over the list, never a page. That was already true.

### 5. One suggestion

`suggest/behaviour.ts`, `suggest/SuggestionSeam.tsx`. Held by `suggest/behaviour.test.tsx`.

At most one, at the foot of Needs You ("Something I Noticed"), and only from something counted in his own records, shown with its count
("Seen 4 Times"). The answers are Confirm, Dismiss, and Stop Suggesting This Kind. A confirmed one becomes his own preference, listed behind
the You page's "correct me" door, in the words it was observed in. With learning turned off, nothing is suggested. A private area is never
suggested about: its numbers are left out before anything is counted.

### 6. The hierarchy pass: what was done

- Settings is one short list.
- The pages that left Settings stand under a named section on the page of their subject, never in a general list.
- System lost two heads that each stood over one line (Design, About); those lines stand with Appearance under "The App".
- Two of the five names P1's sweep found not matching now match: the menu's You opens "You", Training Settings opens "Training Settings".

## Not built, and why

1. **A price, a bought allowance, a purchase, a reset date, payment states.** The app has no payment provider and charges nothing
   (`legal/sync.test.ts` forbids the words until there is a paywall). Drawing a price or a reset date would be a made-up number. So the card
   says "Nothing Today", the allowance is the limit he sets himself, and of the three ruled doors on a spent allowance **two are drawn** (Add
   More, Connect Your Own AI Plan). "Wait until the reset date" is not drawn, because nothing resets. All three belong on the card the day
   there is a plan to buy.
2. **A drop surface for any file.** The ruled intake review is "a sheet over the drop surface". The app has no general place to drop a file;
   its one file intake with columns is the contacts import, and the review is built there. A spreadsheet of anything else still has nowhere to go.
3. **The hierarchy pass on the rest of the app.** P1's sweep (`docs/catalog/hierarchy-sweep-2026-12-26/`) found Full Day, Needs You and The
   Briefing, Health, All Areas, the area pages and Finances the worst, and drew three directions. Rebuilding those pages was not done here.
   Two reasons. The directions are a new look, and P1's own record says the drawings leave out parts of today's pages that each still need a
   place. And they are P1's ground, with the menu. What it needs next: P1's direction 1 built on those five pages with nothing dropped.
4. **The fourteen section 48 rulings**, by name: see "Said first".

## Readings: decided here because the order's words did not

1. **You** is the old Account page with the noticed door added. The plan line, Template and Status rows left it; Status is on Your Subscription.
2. **The diary record** in Take Your Data is the conversation. **Corrections** are the rules HAiGEN learned from his corrections.
   **Confirmed preferences** are what he told it or accepted about himself.
3. **The deliberate confirmation** is typing the word DELETE.
4. **"Add More"** on a spent allowance raises his own limit on Your Subscription. His own limit of $0 is the AI turned off, not a spent allowance.
5. **The natural seam** for a suggestion is the foot of Needs You: after what needs him and what was done, before the page's own controls.
6. **The kinds of suggestion** are two: how long tasks in an area really take, and a weekday that runs heavy. A streak is a state, not a habit to
   confirm, and is never offered. **Dismiss** holds for 30 days. **Stop Suggesting This Kind** is undone on What It Remembers.
7. **A column is ambiguous** when it holds something and was read into nothing. An empty column is never asked about. Until he opens the
   question, such a column is left unread, as before, and the sheet says how many there are.
8. **The source date** is the day the phone says the file was last changed. **Last confirmation** moves when he applies an import that makes
   or changes the person, or answers whose it was. A person the file changed nothing about is not rewritten.
9. Buttons elsewhere that say "Open Connections" keep that short name; the page's sentence says "Your connections".
10. The older suggestion queue on the Brain's page was left as it is.

## Three calls the update asked for

Each was decided from the settled record, and each is what the app already did, so nothing changed:

- **Check-in choices** stay one per assistant, on that assistant's own page in Your Agents (never, hourly, daily at a time, weekly on a day).
  None is in Settings.
- **A missed check-in** is a word on that assistant's line in Your Agents. It never becomes a Needs You line and never pings him.
- **After Clear Chat** no separate work record is kept. A bare receipt of what was done stays, with no words; the records themselves are the record.

## P1's ground that this touched

`shell/Sidebar.tsx`: the search list now leads with the five by their new names and finds each page by its old words too.
`shell/AppShell.tsx`: it hands the moved pages their doors (`more/doors.tsx`). No line of the menu moved and its order is as P1 left it.

## How it was checked

- The whole test suite, the type check, the catalog gate and the bar gate.
- The real app at 430 wide in Chromium: Settings and each of the five, the delete card, every moved page from its new home and back.
- This is Chromium, not his iPhone. The demo has no account, so a signed-in delete, a real allowance running out and a real contacts file on
  his phone were proven in tests, not by hand on his records.

## Landed and live (26 December 2026)

Merged to main as `5fd66394`; the live site reported build `5fd6639`. Without an account the live site shows only the sign-in page, so the
signed-in pages could not be walked on live from a code seat. What was checked on live: the build id, and the live code itself, which
carries the new pages' words (Your Subscription, Where Your Information Comes From, Take Your Data, Delete Your Information, Voice and
Speaking, Something I Noticed, Keep as Reference, Stop Suggesting This Kind, The File Is From, Last Confirmed, Suggestions You Stopped).
The page by page walk at 430 was done on a build of the same code with the demo data, in Chromium. Neither is his iPhone.
