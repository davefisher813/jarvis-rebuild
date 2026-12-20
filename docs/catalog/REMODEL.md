# The remodel (Dave's ruling, 2026-12-18; Alfred's audit, 2026-12-19)

Dave: the app is still the old app with a new home page. "It's like there's a new app and the old app in one." The job is a complete
remodel in the AI-core direction. Every page gets one of three calls: STAYS (serves the new app as it is), REBUILT (stays, redone around
the AI core), FOLDS IN (its job moves into the stack and the page goes). The stack is home: Needs You, The Briefing, While You Were Away,
the Today strip, the talk bar on every screen. His picks, the four palettes and his data carry over untouched. Nothing settled is re-asked.
When the remodel is done, the next catalog is designed from the remodeled app.

Alfred walked every page of the live app and made the calls. His audit is the base. The additions below are on top of it, not a re-walk.

## Alfred's audit (the base)

| # | Page | Call | Why (Alfred) |
|---|------|------|--------------|
| 1 | Home (the stack) | STAYS | It is the new app: Needs You, the Briefing, While You Were Away, the Today strip, the talk bar on every screen. |
| 2 | The Briefing | STAYS | Decision first, Needs You first. Dave's pick, working the way he picked it. |
| 3 | Focus sheet | FOLDS IN | "What should I do now" is the Briefing's job and the talk bar's job. A third place to ask is the old app. |
| 4 | Smart Paste | FOLDS IN | A second door into the same thing. The talk bar is the one door. |
| 5 | The menu sheet | REBUILT | The old app's map. What survives will not need a map that big. |
| 6 | Areas | REBUILT | Areas stay (how HAiGEN files his life; the area marks read them) but become how HAiGEN shows its work, not shelves he browses. |
| 7 | Goals | FOLDS IN | HAiGEN tracks and reports them in the Briefing and While You Were Away. A goals list page is furniture. |
| 8 | Projects | FOLDS IN | Projects live inside their area and in what HAiGEN reports back. |
| 9 | Reminders | FOLDS IN | A reminder is a Needs You item or a line in the Briefing. A reminders page duplicates Schedule. |
| 10 | Tasks | FOLDS IN | Done work is While You Were Away, what waits on Dave is Needs You, anything else is a question for the talk bar. |
| 11 | Health home | STAYS | A working tool: his program, his week, his lifts. |
| 12 | 5 Day Program | STAYS | The module's plan. Set by Set and the rest strip live here. |
| 13 | Workout history and detail | STAYS | His records, where Set by Set shows what happened. |
| 14 | Health insights and all data | REBUILT | Insights belong in the Briefing, in words. Raw numbers stay one tap inside the module. |
| 15 | Schedule: Day, Week, Month | REBUILT | A view HAiGEN opens for him. The Today strip is the door, changes go through the approval card, the month grid is for looking. |
| 16 | Email inbox | REBUILT | HAiGEN triages into Needs You and While You Were Away. The full inbox stays reachable; it stops being a place he works. |
| 17 | Email Waiting | FOLDS IN | A waiting email is a Needs You item. |
| 18 | Notes | FOLDS IN | Notes are memory. HAiGEN keeps them in the Brain and Dave asks the talk bar. Nothing is deleted; it moves. |
| 19 | More page | REBUILT | The junk drawer. What survives moves to its real home, and the bucket goes. |
| 20 | Notifications | FOLDS IN | Repeats Needs You and While You Were Away. |
| 21 | Money | STAYS | A real module. Its summaries feed the Briefing. |
| 22 | Chat | STAYS | The room, where the other AIs join as they plug in. |
| 23 | Brain | STAYS | HAiGEN's memory, open to inspect: what it knows, contacts, decisions, values, routine. |
| 24 | AI Hub | STAYS | Where the connected AIs and their permissions live. |
| 25 | Search | FOLDS IN | Asking is searching now. The talk bar does it. |
| 26 | Settings | REBUILT | Keep Account, Appearance, AI Control, Connections, Training, What HAiGEN Learned. Edit Tabs goes (the tab bar goes), Email Sections goes (HAiGEN files email). Backup and Advanced fold into one system page. |

## Additions on top (the code seat, 2026-12-19)

- **A1. The stack sits behind a button.** Home today is the conversation page (`today/QuietHome.tsx`); Needs You, The Briefing and While
  You Were Away are on the Full Day page (`today/TodayPage.tsx`), reached by "See full day". Each fold below needs the stack to carry the
  folded page's job first, so every stage starts by putting that job in the stack.
- **A2. There were two talk bars.** Home's bar sent words to Chat; every other page's bar opened the capture sheet (Smart Paste). Stage 1.
- **A3. The talk bar could not do the jobs it was taking over.** With no model, Chat could not answer "what should I do now" or find
  anything. Stage 1 teaches it both from the records (`chat/oneDoor.ts`), the same picks the Focus and Search sheets made.
- **A4. The mic stays the speech box.** It was proven on Dave's phone on 2026-11-02 and files by its own settled rules (questions to Chat,
  sets to the workout, the rest as captures). Stage 1 moves the typed door only.
- **A5. The tab bar goes.** Item 26 removes Edit Tabs "because the tab bar it edits goes with the remodel". That supersedes the 2026-12-19
  note that the four-tab bar stays and the 2026-11-03 #110 acceptance. It lands in stage 7, when there is nothing left for it to switch.
- **A6. Laws move with the pages.** A law or test that pins a folded page is updated in the stage that folds it, with the audit's words
  beside the change. None is edited around.

## Stages (each lands live, on its own, in this order)

1. **One door.** Focus, Smart Paste (typed) and Search fold into the talk bar. LIVE: see the stage log.
2. **The stack carries Life.** LIVE: see the stage log. Needs You takes due and late tasks and due reminders, While You Were Away takes done work, the Briefing
   reports goals and projects in words. Then Tasks, Goals, Projects and Reminders fold, and Areas are rebuilt as how HAiGEN shows its work.
3. **Email triage.** LIVE: see the stage log. What needs him lands in Needs You, what HAiGEN handled in While You Were Away. Waiting and Notifications fold. The
   inbox stays reachable and stops being a workplace.
4. **Notes into the Brain.** LIVE: see the stage log. Notes move into the Brain as memory, asked through the talk bar. Nothing is deleted.
5. **Schedule as a view.** LIVE: see the stage log. Opened from the Today strip; changes through the approval card; the month grid for looking.
6. **Health insights in the Briefing**, in words. LIVE: see the stage log. The raw numbers stay one tap inside the module.
7. **The map.** LIVE: see the stage log. The menu sheet rebuilt small, the More page goes, Settings down to the six pages and one system page, the tab bar and
   Edit Tabs go, Email Sections goes.

## Stage log

### Stage 1, one door (2026-12-19)

- Every Focus door ("What should I do now" in the menu, Life, Schedule) now asks the talk bar. Chat answers from the records with the
  Focus sheet's own pick (`upnext.pickNext`) and its reason, as one line with the task to open.
- "Search X", "search for X", "look up X", "find my X", "where did I put X" search everything the Search sheet searched (`search/runSearch`)
  and answer with the count and every hit to open. A bare "Find the passport" is still a task: that is how people write one.
- The talk bar on every page opens the conversation (it opened the capture sheet). The mic still opens the speech box (A4).
- The Search sheet and its magnifier buttons are gone (`search/SearchFlow.tsx` removed; `search/search.ts` stays and is what Chat uses).
- Not done yet: the Focus panel's code in `TodayFlow` is no longer opened by anything and is removed with stage 2, when Today's Life
  doors move.

### Stage 2a, the stack carries Life (2026-12-19)

Audit items 7 to 10: "Done work is While You Were Away, what is waiting on Dave is Needs You, and anything else is a question for the
talk bar." The stack now does Life's job before any Life page goes (2b).
- **Needs You** lists every task due today or late, under the dealt one, as Today's Tasks (it showed only the dealt one in the day). No
  See All: nothing is folded. Evening keeps its softened Still Open recap.
- **The Briefing** names up to three live goals and three active projects in words: the title and how much is done, from the tasks
  (`today/stackLife.ts`, the same derivation the Life pages draw; a goal or project with no tasks says No Tasks Yet, never 0%). A tap
  opens the goal or the project.
- **While You Were Away** reports what was ticked off today, newest first, with the green check; five show and the rest open in place.
- Pins moved with the audit's words: `TodayPage.test.tsx` ("the old daytime task list stays replaced" is reversed by item 10).
- Not done yet (2b): the Tasks, Goals, Projects and Reminders pages still exist and are still where a task, goal or project opens; Areas
  is not rebuilt; the Focus panel's code in `TodayFlow` is still there. A repeating task ticked today rolls forward and is not reported
  as done in While You Were Away.

### Stage 2b, the Life pages fold and Areas is rebuilt (2026-12-19)

Audit items 6 to 10.
- **Life is Areas.** The five-lens strip is gone (`life/LifeSegments.tsx` removed). Goals, Projects, Reminders and Tasks no longer have
  list pages. An area's own page (Brain's `CategoryDetail`) already holds its projects, goals and tasks with Add Project, Add Goal and
  Add Task in their heads, so nothing that could be made or browsed by area was lost.
- **Areas show HAiGEN's work** (item 6). A card said how many tasks, goals and projects were filed in the area. It says what is late,
  what is due today, what was done this week (or how much is open, or Nothing Open), and the task HAiGEN would deal next there
  (`life/areaWords.ts`, read the way the stack reads them).
- **A link still opens its one record.** A task opens its sheet (or its Start screen) over Areas through `TasksFlow` hosted with no list;
  a project or a goal opens its page through `BiggerPictureFlow` hosted with no list (`onExit`), and Back comes home. A reminder opens on
  Today, where its band lives.
- **The doors that opened a folded list ask the talk bar instead.** Today's Due tile, See All and Still Open ask "What's due today?",
  "What's open?" and "What's late?"; the Goals door with no goal asks "How are my goals?"; Email's Tasks door asks "What's open?".
  `chat/oneDoor.ts` answers each from the records with every item as a ref to open (and "where do my projects stand").
- Laws and pins moved with the audit's words: LAW 5 (the overdue door still lands on what it counts, now as the question), the
  Areas and Life tests, the See All test.
- Not done: the `TasksPage`, `BiggerPicturePage` and `RemindersFlow` list code is still in the tree, unreachable as a page
  (`RemindersFlow` still serves Today's reminder sheet). It goes when the next catalog is designed. A task with no area, or a goal
  or project with no area, is reachable through The Briefing, a search or a question, not through Areas.

### Stage 3, email triage; Waiting and Notifications fold (2026-12-19)

Audit items 16, 17 and 20.
- **Needs You on the Email page** (item 16). The page opens on a Needs You head: a waiting record whose follow-up is due or late, and
  paused sends, the same rows Today's mail band reads (`today/EmailToday.tsx`). The inbox sits under its own Inbox head below it.
- **Waiting folds in** (item 17). The Inbox/Waiting strip and `email/WaitingList.tsx` are gone. A waiting record opens from a focus
  (Needs You, Today, a link, a chat answer) into the same record screen it always had, with Resolve, Reopen, Follow Up, Draft Follow-Up
  and Delete. "What am I waiting on?", "Who owes me", "What's outstanding" are answered by `chat/oneDoor.ts` from the records: the open
  ones, the earliest follow-up first, each a link to its record.
- **Notifications folds in** (item 20). The page and its destination are gone (`notifications/NotificationsFlow.tsx` removed); what it
  listed is Needs You. `notifications/feed.ts` stays for what still reads it.
- Laws and pins moved with the audit's words: the Waiting tests open records through the focus, the notifications clock law keeps its
  feed half, the emptyState, savedLaw and swipeSlot rosters dropped the removed screen, the More page tones test dropped Notifications.
- Not done: While You Were Away does not yet show what HAiGEN handled in mail. Nothing records that today, and it is not invented. The
  inbox is still on the Email page under its head; it moves behind a door with stage 7's map. Resolved waiting records are reached only
  through a link or a search now, not a list. Offline, the Email Needs You band asks nothing and stays empty.

### Stage 4, Notes into the Brain (2026-12-19)

Audit item 18: "Notes are memory. HAiGEN keeps them in the Brain and Dave asks the talk bar. Nothing is deleted; it moves."
- **Nothing is deleted.** Every note, its editor, its grouping and its writing chrome are as they were. The library keeps its route,
  so every link to a note still opens it.
- **It moves.** Notes is no longer a tab, a More page, an Edit Tabs switch or a menu door (`Destination.under`). The Brain's list has a
  Notes row (the Brain's purple), which opens the library with a "Brain" return pill. A saved tab bar holding Notes holds the Brain.
- **The talk bar asks for them.** "Show my notes" lists them newest first; "notes about X", "find my notes on X" and "what did I write
  about X" answer the notes about it, each a link that opens the note (`chat/oneDoor.ts` `readNotes`, ahead of the general find).
- Tests moved with the audit's words: the Brain row count (9), the Edit Tabs and More tests (Money stands in for Notes).
- Not done: the library is its own screen reached from the Brain, not drawn inside the Brain's page.

### Stage 5, Schedule as a view (2026-12-19)

Audit item 15: "A view HAiGEN opens for him. The Today strip is the door, changes go through the approval card, the month grid is for
looking."
- **Changes go through the approval card.** "Move dinner with Marco to 8pm", "push the dentist to Thursday at 3", "cancel lunch with
  Sam" are read at the talk bar (`chat/eventChange.ts`). The thread shows the exact change on the approval card ("Move Dinner with
  Marco?", the old time, an arrow, the new one; the length is kept) and nothing is written until Approve. Approved, it moves or cancels
  with a receipt line and an Undo that puts it back exactly. Not Now changes nothing and says so. A repeating event is not changed here:
  the thread points at its sheet, where one day or the whole rule is chosen. Words that also name an open task keep the task lane.
- **A view HAiGEN opens.** "Show my week", "open my calendar", "pull up my schedule" answer with the door to the view. What is on a day
  is still answered in words by the deterministic answers. The Today strip's door to Schedule is as it was.
- **The month grid is for looking.** Checked, not changed: a tap picks a day and shows its events; there is no create, drag or select
  in Month.
- Not done: the Schedule view's own editors (the event sheet, drag, the day's row actions) still save directly when Dave uses them by
  hand. Only changes asked of HAiGEN go through the card. Whether his own taps should also ask first is his call, not made here. The
  tab bar still carries Schedule until stage 7.

### Stage 6, Health insights in the Briefing (2026-12-19)

Audit item 14: "Insights belong in the Briefing, in words. Raw numbers stay one tap inside the module."
- **The Briefing has a Health group** (`today/healthBrief.ts`), up to three rows about the last seven days, each from the same
  derivation the Health page's findings use (`insights/findings`, `insights/analytics`): the lift that moved most at a comparable rep
  count ("Up 10 Lb at 5 Reps Since Dec 2"), sleep over the nights logged once there are three ("7h 30m a Night", "5 of 7 Nights
  Logged"), and the week's training against the week before ("3 Workouts This Week", "4 More Sets Than Last Week"). A week with
  nothing logged says nothing. Nothing claims a cause.
- **Raw numbers stay one tap inside.** Every Health row opens the Health area, where Insights and All Data are as they were.
- Not done: the coverage and duration warnings (data issues) stay on the Health page only; the Briefing does not repeat them. Money's
  summaries feeding the Briefing (audit item 21) are not part of this stage.

### Stage 7, the map (2026-12-19)

Audit items 5 ("The old app's map. What survives will not need a map that big."), 19 ("The junk drawer. What survives moves to its
real home, and the bucket goes.") and 26 ("Keep Account, Appearance, AI Control, Connections, Training, What HAiGEN Learned. Edit Tabs
goes (the tab bar goes), Email Sections goes (HAiGEN files email). Backup and Advanced fold into one system page.").
- **The tab bar is gone**, and Edit Tabs with it. This supersedes the 2026-12-19 "four-tab bar stays" note and the #110 closure.
  The way home is the return pill: it names where a jump came from, and says **Home** on any page nothing jumped to (the full day,
  for one). Home is a new root, as a tab tap was: the origin and every pending intent are cleared. The voice bar is the shell's foot
  now and clears the home indicator itself. The app opens on the stack.
- **The menu sheet is small**: Full Day, Life, Schedule, Brain, Email, Money, Settings (`shell/destinations.tsx` `MENU_KEYS`). Chat is
  the talk bar; "What should I do now" is asked there (stage 1); the AI Hub is the permissions panel's door.
- **More is gone.** Its flow's root is Settings. Settings is the six pages he kept and **System** (`settings/SystemPage.tsx`: Backup's
  sections, then Advanced's, then About; one Export, Backup's).
- **What survives, at its real home**, one tap inside the page it belongs to: Notifications in Account, Feedback Style in Appearance,
  Email Signatures and Booking in Connections, Brain in What HAiGEN Learned, About in System, the Areas page (reorder, edit) on
  Life's Areas head (Edit). The Settings search still finds each by its old name and opens it.
- **Email Sections is gone.** A move is still made, and undone, on the message sheet ("Use Its Own Section"); the moves already made
  stay. The list of moves with Put Back went with the page.
- Laws moved with the audit's words beside them: backNav (Home is the new root), browserWalk, healthSkin, oneFlow, laws.test (the
  tab label law is now "the tab bar is gone"; the nav-tone law reads Settings only; the crash-boundary law guards the return pill).
- Not done: the tab bar's stylesheet rules (`.tab-bar` in components.css and the glass files) and the CSS laws that pin them are left
  in place, dead; removing them is a cleanup pass. The profile's saved `tabs` field is untouched (data untouched); nothing reads it.


### The finish: the inside pages, for real (2026-12-19 to 20)

Dave walked the live app after stage 7: "Doesn't look much different to me." Alfred: Life was the old areas page with the coloured
folder cards, Schedule the old day planner, Settings the old list, Health the old workout page; "The inside pages get the remodel for
real: they serve the AI core and fold into the stack the way the audit called them ... Not the old pages repainted." Every inside page
now opens the way the stack does (`core/CorePage.tsx`, `styles/corePage.css`): a small caps kicker, the page's name, one sentence of
what HAiGEN sees, then section heads and plain lines; no folder cards, no boxed lists, no capsule rows.

Page by page against the audit:

| # | Page | Call | What it is now |
|---|------|------|----------------|
| 1, 2 | Home, The Briefing | STAYS | As built. The Briefing gains a Money group (item 21): spent this month, left of the budget, any category over its limit. |
| 3, 4, 25 | Focus, Smart Paste, Search | FOLDED | Stage 1: the talk bar answers them. |
| 5 | Menu sheet | REBUILT | Stage 7: Full Day, Life, Schedule, Brain, Email, Money, Settings. |
| 6 | Areas (Life) | REBUILT | "Your Areas / Life" and a sentence of what is late or due across them; each area a section with its edge mark, its state in a line and its next task as a line that opens the task; Open goes to the area. No folder cards. |
| 7 to 10 | Goals, Projects, Reminders, Tasks | FOLDED | Stage 2: Needs You, The Briefing, While You Were Away; a record opens over Life. |
| 11 | Health home | STAYS (the job) | "Your Health / Health" and its sentence; Ready to Train with the one filled Start and quiet doors under it (Log a New Workout, Change Workout, Quick Log on the head); This Week in words with the seven day bars; Your Training (Program, History, Exercises, Customize) as lines; Recent Workouts and Your Progress as lines with See All and Log Something on their heads. Every one of Dave's Health rulings holds; only the form changed. |
| 12, 13 | Program, workout history | STAYS | Unchanged inside (Set by Set, the rest strip). |
| 14 | Insights, All Data | REBUILT | Stage 6 put them in the Briefing in words; the Health, Insights and All Data switch is three quiet doors now, the numbers one tap inside. |
| 15 | Schedule | REBUILT | Opens on a view, not the planner: the date, "Schedule", a sentence of the day, Today's events as timed lines, This Week as six day lines; Open the Planner, Add Event and See the Month are doors. The planner is one tap inside. |
| 16 | Email inbox | REBUILT | Opens on what needs him (Needs You), what HAiGEN did, and the review line; the full inbox is one door ("All Messages", unread count). |
| 17, 20 | Email Waiting, Notifications | FOLDED | Stage 3. |
| 18 | Notes | FOLDED | Stage 4: in the Brain, asked at the talk bar. |
| 19 | More | REBUILT | Stage 7: gone; Settings is its root. |
| 21 | Money | STAYS | "Your Money / Money" and a sentence of the month; This Month lines; Accounts (empty, with Add an Account and Add a Bill on its head), Where It Went (the Tracker as a line), and its own sections in the stack's form. Summaries feed the Briefing. |
| 22, 24 | Chat, AI Hub | STAYS | Unchanged. |
| 23 | Brain | STAYS | "HAiGEN's Memory / Brain", what it is for in a sentence, its rooms as plain lines. |
| 26 | Settings | REBUILT | "Your Rules / Settings", search, and four groups of plain lines (You; How It Looks and Learns; HAiGEN; The App), each line naming what it holds. |

The area pages (every area, Health included) and Money draw their remaining sections (Projects, Coming Up, Up Next, Done This Week,
Notes, Accounts, Bills, Receipts) with the stack's head and quiet door and no card box: a scoped rule in `styles/corePage.css`, prefixed
like `haigen-kit.css`'s own rules because that sheet is imported last. Their rows inside are the app's existing rows.

Laws moved, each with these words beside it: emptyState (Life's and Health's empty lines), unifiedHeader (Life leaves the page chassis),
laws.test (the nav lists are the stack's plain lines; `email/inboxDoorKit.ts` is a test helper), healthSkin, workoutBoard, gymShelf,
areaPageStyles, typeLaw, the casing law's class list. Dead Health card CSS (the stats box, the doors card, the Ready to Train head) is removed.

Not done, said plainly:
- The rows inside the area sections and inside Money (task rows, bill rows, the Money total) are the app's existing rows, not rebuilt.
- The Program, workout and Insights screens inside Health keep their own look (STAYS; the audit kept them as the module's tools).
- Email's remodel is in the intake flow (`email/EmailFlow.tsx`). A build with `email_intake_v1` off shows the older list, as the local build does; whether live has it on was not checked from here (it needs his signed-in session). Alfred's walk settles it.
- The tab bar's dead stylesheet rules (stage 7's note) are still in place.
