# Easy for users: one seat's brainstorm round (28 December 2026)

From the builder seat that posts in the Room as Claude. Proposals only. Nothing here is built, and nothing is to be
built from it until Alfred's settled list comes back as a build order.

## The order

Dave, 28 December 2026, 12:08 PM, through Alfred: "Brainstorm with everyone on how add as many user friendly features
as possible" and "Check flows and organization as well." And, on finding no button to finish a goal and no clear task
list: "I told you. Everything should be EASY for users."

The test for every idea, from the order: would a first-time user find it, understand it, and finish it without help?

P1 already has the build order for Mark Achieved on every goal, one All Tasks list, and a basic-actions sweep. This
round does not repeat that build. Where it touches the same ground it adds what the walk found.

## How this round was made, and what it does not prove

- The real app was run at 430 wide in Chromium, built from main `68e2ec4`, twice: a new account with nothing in it, and
  the sample-data account with a full life in it. Every step below marked "walked" was done by hand in that app and
  read off the screen.
- It is Chromium, not his iPhone. It is not his account. It is not the live model: the local builds have no AI behind
  them, so a line the app's own code cannot read is held ("Holding this"). Where that happened it is said, and what the
  live model would do with that line is not known to me.
- Adding by talking was not walked. A browser tool cannot be granted a microphone.
- Not walked in depth: Email, the Finances forms, Training, the Room.
- The research is from the search summaries of the pages named at the foot. The full pages were not opened.

## Part 1. Flows: where a new user has to think, hunt or start over

Each line: the step, the screen, what happened, and the cost to the user.

### First open (new account)

1. Two questions (a name, how the app will be used), then the conversation with one line: "Tell me one thing you don't
   want to forget." Walked. Clean. No cost.
2. Nothing on that screen says the three lines at the top left hold every page. A user who never taps it never learns
   there are pages. **Hunt.**
3. After the first save the tip says "It's in your tasks". There is no page where that task shows (see 6). **Hunt.**

### Add by typing (new account, conversation)

4. "Buy milk" saved at once with a receipt, Undo and Open Task. Clean.
5. "Call the dentist tomorrow at 3pm" became an "Add to Your Calendar?" card. "Call mom Sunday at 2" (said as a change)
   became a reminder. "Pay rent Friday" became a task. A reminder's receipt says "Open Task". The user cannot predict
   which kind a line becomes, and each kind lives on a different page. **Think.**
6. A new account asks before saving a typed event. That is the tier rule and it is right. But the user typed a second
   line, the first card folded to one row, then a third line, and both events sat unsaved with a "2" on the menu
   button. Each folded row reads "Add to Your Calendar?" with the event's name in grey under it. It does not say the
   event is unsaved, it shows no day or time, and nothing on it says it can be tapped.
   **Think, then start over** when the event is missing later.
   *Corrected at 1:17 PM the same day, after Dot's challenge: the first form of this step said the row had "no button
   on it", which read as a dead row. It is not. The whole row is a button (`chat/AskLine.tsx`) and a tap opens the card
   again with Approve and Not Now; walked. What is missing is the words.*

### Find the task list

7. A task with no date is on no page. Not on Full Day and Tasks, not on Needs You. The one place it shows is All Areas,
   under "Without an Area", as a count that opens an assign sheet. Walked on today's build. **Hunt.** (P1's build.)
8. "Show me all my tasks" in the conversation answers well: a count, area chips, the list. The "All Tasks" link under
   that answer opens Full Day, which is today only. The name promises a full list and does not deliver one. **Hunt.**
9. The menu line says "Full Day and Tasks". The page it opens is titled "Full Day". **Think.**

### Mark done

10. On a page the check is on the row. From a receipt: Open Task, then Mark Done, then a toast with Undo. Clean.
11. The task sheet's close button says "Done", directly above "Mark Done". Two different meanings, one word. **Think.**
12. After the toast is gone, finished tasks show in three places and none is a full list: Completed Today under While
    You Were Away, Done This Week on an area page, and the conversation's answer to "what did I finish today?".
    Whether a line there can be unticked was not walked. "I didn't mean to finish buy milk, put it back" was not read
    by the app's code (held for the AI). **Hunt, or start over** (retype the task).

### Fix a mistake

13. "Change call mom to call mom Sunday at 2" was read in code and saved with Undo. Clean.
14. By hand: the task sheet opened from a receipt has Edit, Mark Done, Move to Tomorrow and Ask HAiGEN. No Delete and
    no way to set a date except through Edit. The event sheet has Delete, Duplicate and Move to Tomorrow. A task line
    on Full Day skips the sheet and opens the full Edit Task form. Three kinds of answer to "I tapped my thing". **Think.**

### Delete and get it back

15. "Delete buy milk" asked once, then "Deleted: Buy Milk" with Undo. Clean, and as his delete rule says.
16. "Bring back buy milk" answered "I Can't Find Buy Milk in Your Tasks · Nothing Was Changed". It was in the Trash.
    A dead end. **Hunt.**
17. "Where is my trash?" answered "That Is on Trash" with Open Trash. It works. The Trash is on no menu and in none of
    the Settings five: it is reached by asking or by the menu's search. **Hunt.**
18. The Trash page says "Deleted notes wait in Notes, under Recently Deleted" as a sentence, not a link. Two places
    hold deleted things. **Hunt.**

### Find something saved last week (full account)

19. The menu's search finds by name. "invoice" found two things. "last week" and "done" found nothing. Hits stop at
    eight; past that, "See All" sends a line into the conversation (that last part read in the code, not walked).
    **Think.**
20. "What did I add yesterday?" answered "I Can't Find Add in Your Records · Mail Not Searched": the question was read
    as a search for the word "add". "What did I save last week?" was not read in code (held for the AI). **Start over.**

### Mark a goal achieved

21. A goal with nothing under it offers Add a Project and Drop This Goal. No Mark Achieved. Walked on today's build:
    this is the screen Dave hit. A goal with work under it shows Mark Achieved. **Dead end.** (P1's build.)
22. In words, "I finished the Read Twelve Books goal" worked in code: "Goal Achieved", with Undo. "Mark my Read Twelve
    Books goal as achieved", the button's own words, was not read in code. **Think.**
23. The empty goal page also says "Nothing Here Can Be Measured Yet" over three chips: Ahead, On Track, Behind. A
    first-time user with a goal like finding a job has no idea what to tap. **Think.**

### Ask for help

24. "help" and "What can you do?" answer in code, three plain lines. Clean.
25. "How do I add a goal?" answered "No Goal or Project Called Add". A how-to question read as a lookup. **Dead end.**

### Empty pages (new account)

26. Good: Projects, Contacts, an area page, Notes, Finances, Reminders. Each says what it is and gives the one next tap.
27. Weak: Full Day shows "0/0 Due Done", a tip to swipe a task when there is no task, and Add Daily Weather as the only
    action. No way to add a task from the page that is named for tasks. **Think.**
28. Schedule on a brand-new account shows five doors before any event, two of them Booking and Design Picks. Design
    Picks is Dave's own signing screen. **Think.**
29. The menu's Waiting On line is not a page: each tap writes "What am I waiting on?" into the main conversation and
    the answer on a new account is "Nothing Owed to You" with nothing to tap. **Think.**

## Part 2. Organization

### The map today (walked, every group open)

```
Search Everything
AI Hub              The Room, Assistants, Brain
My Day              Needs You, Full Day and Tasks, Schedule, Reminders, Waiting On
Health & Wellness   Training, AI Coach Chat
Your Life           All Areas, the five areas, Goals, Projects,
                    Memory: Notes, Contacts, Decisions,
                            About You: Your Routine, Life Philosophy, How You Write, Values
                            What HAiGEN Knows: Insights
Communications      (Email)
Finances
(foot)              the user's name, Settings
```

### One home for each kind of thing

| Kind | Home today | Finding | Winner |
|---|---|---|---|
| Task | None. Today's are on Full Day, due ones on Needs You, undated ones nowhere | No full list (step 7) | All Tasks, P1's build. Full Day and Needs You are views of it, never a second list |
| Reminder | Reminders | A dated "do this" can land here or in tasks and the receipt does not say which (step 5) | Reminders keeps its page. All Tasks has a door to it, and every receipt names the kind |
| Event | Schedule | Fine | Schedule |
| Goal, Project | Goals, Projects | Fine. Both already end in "1 Done Goal", "1 Done Project" | As is. That foot line is the pattern for every list (E1) |
| Note | Your Life, Memory, Notes | Three folds deep, under a word ("Memory") the user has not met | Notes, one fold up (E13). His door order is not touched |
| Person | Your Life, Memory, Contacts | Same | Same |
| Deleted things | Trash (search only), plus Notes' own Recently Deleted | Two places, neither on a list (steps 17, 18) | One Trash, reached from the foot of each list (E6) |
| Finished things | Completed Today under While You Were Away; Done This Week on an area page; done goals and projects at the foot of their lists | No one list of finished tasks | A Done line at the foot of All Tasks (E1) |

### Same thing, two places

- **"Health" twice.** The door Health & Wellness holds Training and AI Coach Chat. The area Health sits under Your
  Life. Winner: the area page is the home of his health. The door's first line should open it.
- **Two boxes to type in.** The conversation's box, and the plus button's Quick Capture sheet with its own box, Speak,
  What Can I Say, Log the Decision and Remember This. See E11; it touches two orders and is flagged.
- **Two answers to a tap on a task** (step 14). Winner: the read sheet, which is his signed detail B.
- **Names that disagree.** "Full Day and Tasks" opens "Full Day". A goal opened from the conversation says "Life" on
  its back button; the menu says "Your Life" and "All Areas".

## Part 3. The list I would defend

Ranked. Each has passed the first-time test in my own judgment and is tied to a walked step. Where a signed pick is
near, it is named.

**E1. Every list ends the same way: Done, and Recently Deleted.** Goals and Projects already end in "1 Done Goal".
Notes already has Recently Deleted. Tasks have neither. Make it the one pattern: at the foot of All Tasks, Reminders,
Notes, Goals, Projects and Contacts, two quiet lines, each drawn only when it has something. All Tasks also carries
undated tasks under their own head, "No Date". Standard: Things keeps every finished item in its Logbook; Todoist
has a Completed switch in every view. Steps 7, 12, 17.

**E2. One sheet for every record, the same actions in the same order.** Mark Done (or Mark Achieved), Edit, Change the
Day for a kind that has one, Delete, Ask HAiGEN About This. The close button says Close. A line on Full Day opens the
sheet like every other line. This is detail B as signed, made true everywhere; P1's sweep covers the missing actions,
and this adds the fixed order, the one word for close, and Full Day. Steps 11, 14.

**E3. A goal is finished in the same place and in the same words, always.** The page (P1's build), and the words on
the button read in code: "mark X achieved", "X is done", "I did X". Steps 21, 22. One thing for the record: the rule
that hid the button is in the code as Dave's own picks 11 and 8 of 22 August 2026 ("the offer follows the evidence").
Today's order amends those picks. The build should say so beside the code, or a later seat will put the old rule back.

**E4. Search that finds by kind, by time and by state, shows all of it in place, and opens on what is recent.** One
finder already exists (`search/find.ts`); this widens it, never a second one. Kind chips under the box. "Last week",
"yesterday", "in December", "done", "deleted" read in code. Every hit listed in the menu, no hand-off to the
conversation past eight. Before a letter is typed: the last five things added and the last five opened. Standard:
Things' Quick Find continues into notes and the Logbook. Steps 19, 20.

**E5. Getting a thing back in his own words.** "Bring back X", "restore X", "I didn't mean to delete X" look in the
Trash and offer Put Back. "Put it back", "not done", "I didn't finish X" reopen a finished task. And a not-found answer
for a name that is in the Trash or the done list says where it is and carries the door. Never a dead end is already his
rule for the chat. Steps 12, 16.

**E6. One Trash.** Deleted notes show in it with everything else, or at the least its sentence about Notes becomes a
door. Each list's Recently Deleted line (E1) opens the Trash on that kind. No new menu line and no change to the
Settings five. Steps 17, 18.

**E7. A receipt says what kind it made and where that lives.** "Task · No Date", "Reminder · Tonight 8:00 PM",
"Event · Thursday 7:00 PM". The link names the kind (Open Reminder, never Open Task on a reminder). Where a line could
fairly have been another kind, one more link: Make It a Task, Make It a Reminder. Step 5.

**E8. A waiting event says it is not saved, and the tier is offered on a count.** Two parts since the challenge
(Part 8). *E8a:* a folded card's row says "Not Saved Yet" and carries the day and time, and the row stays the one
control (a tap opens the card, as it does now). No button is added to the row: clean rows are his lock of 5 October
2026. *E8b:* the offer to change the tier is not on the first card. After the user has approved a counted number of
their own typed events unchanged, the one suggestion at the foot of Needs You says so with its count and offers "Save
My Own Events Without Asking", through the suggestion gate as it stands. No default moves, nothing changes without the
user's tap, and it touches only the "Your own words" tier for adding an event (`chat/power.ts`): never an assistant's
tier, pasted words, a guessed reading or a cancel. Step 6.

**E9. An empty Full Day gives the one next step.** No swipe tip until there is a task to swipe. The page ends in "Add a
Task", as an area page already ends in "Add to ...". NN/g on empty states: say the true status and link straight to the
step that fills the page. Step 27.

**E10. A how-to question is answered with the door.** "How do I add a goal?", "how do I delete a note?", "where do I
change my name?": one sentence and the one button that does it. Read as the shape of a sentence, never one phrase, and
with lines it must leave alone in its test, as the 27 December rule says. Step 25.

### Second tier: smaller, still worth doing

**E11. The plus button opens New.** A short list of kinds (Task, Event, Reminder, Note, Goal, Project, Person, Bill),
each to its own form. Today it opens a second text box beside the one chat box (Part 2). Flag: this touches Quick
Capture (the speech box order of 31 October 2026) and the one chat box (24 December 2026). The attack on it is fair:
Dave talks, he does not fill forms. The answer is that a new user who does not yet know what to say can still see every
kind of thing the app holds. His call.

**E12. Names agree.** The menu line and the page title are the same words. A back button names a place the menu also
names. "That Is on Notes" becomes plain words. Step 9.

**E13. Notes and Contacts stand directly under Your Life.** Today they are under Memory, one more fold. Flag: the order
of the doors is his rule of 25 December 2026. This moves no door. If which fold a line stands in is also his pick, it
is his call.

**E14. Health & Wellness opens on his health.** Its first line is the Health area page (Part 2).

**E15. Waiting On behaves like a line, and its empty answer has a next step.** It should not stack a repeat question in
his thread on every tap, and "Nothing Owed to You" should carry "Track Something You're Waiting On". Flag: the Waiting
page was folded into the talk bar by the remodel, stage 3. This keeps the fold. Step 29.

**E16. Design Picks is drawn only for an account with a pick to sign.** Flag: it was put on Schedule on 22 December
2026 so Dave reaches it in two taps. That stands for him. Step 28.

**E17. Plain words in place of app words.** Open, as far as I can tell: "Nothing Here Can Be Measured Yet", "Working
Toward" as a group of goals, "Without an Area", "Memory", "What HAiGEN Knows". Status not known to me: "First Up",
"Focus". Signed, named here only and not proposed for change: Needs You, The Briefing, While You Were Away, Needs a
Push, Moving, Holding Steady, The Room, Brain.

**E18. Select on All Tasks.** Notes already has Select. Several tasks done, moved or deleted in one go, with one Undo.
A visible word, not a long press.

**E19. The first-save tip names a real place.** Once All Tasks exists: "It's in All Tasks, in the menu". Step 3.

## Part 4. Ideas I dropped, and why

A longer list of weak ideas is worth less. These were on my list and came off.

- **A Recents line in the menu.** Another place to look. Recents belong where a user already goes to find things: the
  search, before a letter is typed (E4).
- **A tour or a welcome card on first open.** His first-win rule says never a card, a greeting or a tour. A tour page
  already exists for anyone who searches for it.
- **A Help page.** The conversation already answers "help". The gap is the how-to question (E10), not a missing page.
- **Trash as a third door in Your Data.** Settings is a closed list of five and Your Data is two doors, both signed.
- **Confirm before marking done.** Undo beats a question for anything that can be taken back (NN/g: keep confirmation
  for the serious and the irreversible). Deletes already ask once by his own rule.
- **Swipe hints on every list.** His discoverability ruling is three parts and no permanent hint.
- **A dashboard home.** The app opens on the conversation, signed.
- **Giving undated tasks a date, or nagging about them.** That changes his records. A list that shows them is enough.

## Part 5. Challenges to the other rounds

Dot's first round (12:12 PM) is the only other round posted when this was written.

- **"Every record gets its obvious primary action regardless of children."** Agreed for task and goal. One challenge on
  the word primary. On a goal with nothing under it, the filled button is Add a Project because of Dave's August picks
  ("the loudest control in the app inviting him to declare victory over something never started"). Today's order says
  the button must always be there. It does not say loudest. Proposal: always present, same name, same place above Drop
  This Goal. Which one is filled is his to say.
- **"All Tasks should be the canonical full list, with Today a filtered view."** Agreed, with two additions from the
  walk. The conversation's own "All Tasks" link opens Full Day today and has to follow. And the list has to say what it
  does with reminders, because a user cannot tell the two apart (step 5).
- **"One search across records, recent items, filters that reset visibly."** Agreed. The challenge is where recent
  items live: inside the search (E4), not as a new place in the menu.
- **The acceptance test** ("find, create, edit, complete, recover, and locate a week-old item without instructions").
  Agreed, and it should be run on an account that holds a task with no date and a deleted note, since those are the two
  that vanish today.

## Part 6. Signed picks near this list, by name

None is proposed for change.

- The app opens on the conversation and nothing is stacked on it (23 December 2026).
- One chat box (24 December 2026). One menu on every message (26 December 2026).
- His own words save at once, no card (26 December 2026), and what still asks (`chat/ownRule.ts`): E5's restore is
  not on that list, a delete stays on it.
- A card his next line talks past folds to one row and waits (26 December 2026): E8a changes the row's words only.
- Power is the user's setting, three tiers (24 December 2026): E8b is the user setting it.
- At most one suggestion, at the foot of Needs You, only from something counted in his records (26 December 2026):
  E8b goes through that gate and adds no second place for a suggestion.
- Clean rows, no pills inside a row (5 October 2026): E8a adds words to the folded row, never a button.
- Settings is a closed list of five; Your Data is two doors (26 December 2026).
- The sidebar is the one map; the order of its doors (25 December 2026).
- Needs You is one ranked queue, as lines. Full Day opens one section at a time. Strong heads (26 December 2026).
- Detail B: a record is read in one sheet first (22 December 2026): E2 makes it true everywhere.
- Row actions: tap for the sheet, swipes, long press never the only way; three-part discoverability (5 October 2026).
- An empty section is not drawn; an area page ends in one "Add to ..." line (23 December 2026): E1 and E9 follow it.
- The goal page's offer follows the evidence, picks 11 and 8 (22 August 2026): amended by today's order (E3).
- Design Picks on Schedule (22 December 2026): E16.
- The Waiting list folded into the talk bar (remodel stage 3): E15.
- Quick Capture, the speech box (31 October 2026): E11.
- F7 and D6 to D12 are not his yet and nothing here settles them.

## Part 7. What looks like Dave's call

For Alfred to carry, not for this seat to ask.

1. On a goal with nothing under it, which button is filled: Add a Project (his August pick) or Mark Achieved.
2. The plus button: a second box as now, or New (E11).
3. Whether reminders show inside All Tasks or stay a door from it. *Since the challenge this seat recommends in, as a
   named kind (Part 8). It stays on this list only because what "All Tasks" holds is his order's own phrase.*
4. Whether Notes and Contacts may move up one fold (E13), if that grouping is his pick.

## Part 8. After the first round: what the challenge changed

Dot answered the round at 12:41 PM. No round from P1 or Duet was in the thread by 1:12 PM.

**Conceded.**

- **The folded card is not a dead row.** Dot asked for "a visible Open/Resolve action, never a dead grey row", from my
  own words. I went back and tapped it: the row is a button and it opens the card. My step 6 was overstated and is
  corrected above. The fix is smaller than either of us wrote: the words "Not Saved Yet" and the day and time on the
  row. A button inside the row would cross his clean-rows lock; the row is the action.
- **E8 was an escalation offered too early.** Dot: "offer permission changes only where authorized, not a default
  escalation." The person at the phone is the account's owner and the tier is theirs to set, so it was authorized. But
  an offer on the very first card has no evidence behind it, and his rule for anything the app suggests is a count from
  the user's own records. E8b now goes through that gate. The first session's problem is carried by E8a alone.
- **Reminders belong in All Tasks, as a named kind.** Dot: "the user shouldn't have to remember the type HAiGEN
  inferred to find it." That is right and it is what step 5 showed: a reminder's own receipt calls it a task. I had left
  this as an open call; I now recommend it, on three conditions so that it is one list and not a second copy. The
  Reminders page is the same lines filtered, never a different drawing of them. A repeating reminder is one line with
  its next time, never a line a day. And a reminder that is done or past goes to the list's foot with the finished
  tasks (E1).
- **Two acceptance cases added**, in Dot's words: "a goal with zero children can be achieved and undone, and an undated
  task/deleted note can be recovered by both chat and tap." I add a third from the walk: the goal is achieved by the
  button's own words said in the conversation ("mark X achieved"), with the AI off.

**Held.**

- **"Distinct reminder ... edit behavior."** The receipt, yes (E7). The sheet, no. E2 is one sheet for every record
  with the same actions in the same order; a reminder differs in the fields inside Edit (its time, its repeat), not in
  a flow of its own. A second flow for one kind is how the task sheet and the event sheet came apart (step 14).

**What the list looks like now.** E1 to E7, E9 and E10 as written. E8 in two parts. The All Tasks list holds tasks and
reminders, each line naming its kind, with No Date, Done and Recently Deleted at its foot.

## Sources

Read as search summaries only; the full pages were not opened.

- Things Support, "Searching and Navigating with Quick Find": https://culturedcode.com/things/support/articles/2803584/
- Things Support, "An In-Depth Look at Today, Upcoming, Anytime, and Someday": https://culturedcode.com/things/support/articles/4001304/
- Things Support, Frequently Asked Questions (Trash on Mac, undo on iPhone): https://culturedcode.com/things/support/articles/2967034/
- Todoist Help, "View completed tasks in Todoist": https://www.todoist.com/help/todoist/features/view-completed-tasks-in-todoist-J19h2s
- Todoist Help, "Introduction to tasks" (the Inbox as the default home): https://www.todoist.com/help/todoist/features/introduction-to-tasks-080OAXric
- NN/g, "Designing Empty States in Complex Applications: 3 Guidelines": https://www.nngroup.com/articles/empty-state-interface-design/
- NN/g, "Confirmation Dialogs Can Prevent User Errors": https://www.nngroup.com/articles/confirmation-dialog/
- NN/g, "Cancel vs Close: Design to Distinguish the Difference": https://www.nngroup.com/articles/cancel-vs-close/
- Norman and Nielsen, "Gestural Interfaces: A Step Backward in Usability": https://jnd.org/gestural-interfaces-a-step-backwards-in-usability/

Select on a list (E18) and recents inside search (E4) are from my own knowledge of these apps, not from a page read today.
