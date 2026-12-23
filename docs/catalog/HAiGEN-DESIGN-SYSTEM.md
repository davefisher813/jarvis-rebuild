# HAiGEN design system, proposed for Dave's sign-off (21 December 2026)

**In the build since 22 December 2026: F1 to F6 (F3 as F3 AB, his "Can we combine a/b?"), D3, D4 and D5, on Dave's ruling that all of his picks go in. F7 and D6 to D12 stay open.**

**Status before that: PARTLY SIGNED (Dave, 20 December 2026, read from his sign-off page and relayed by Alfred).** Signed and final: F1 A, F2 A,
F4 A, F5 A (with his note: the card carries the way to the full page), and F6 as he ruled it in his own words. Open: F3 (a combined A and B
is rendered for him), F7, and D6 to D12 (D3 A, D4 A and D5 B were signed in the app on 22 December 2026). Kit enforcement is built on the signed parts only. See "Dave's answers" in section 8.

Revised the same day for Dave's direction on the form (20 December, relayed by Alfred), section 2. Dave's ruling of 20 December, relayed by Alfred, set the order:

- The selections covered looks.
- The structure underneath has never been designed as a system: the hierarchy, how pages are sectioned and categorized, and the logic of the whole app.
- First, the system is designed in depth and Dave signs it off.
- Only then does the kit enforcement run, built on what he signs and nothing else (kit parts only, the sweep, the exceptions registry, the planted case).

This file is that design. Seventeen decisions are put to Dave as real renders on the sign-off page; the record of his answers will be added here.

Everything Dave has already settled is carried in unchanged and is not asked again. See "Settled, carried in" at the foot.

---

## 1. What is wrong today (measured, 21 December, every page walked at 390 wide)

37 pages and states were rendered from the build on main and their structure read from the DOM. The app speaks four design languages at once.

| What | Forms found | Where |
|---|---|---|
| Page head | 4 | The stack's head (kicker, large name, one sentence) on Life, Schedule, Brain, Money and Settings. The old tinted box header on every page one level down: Notes, Contacts, Decisions, Account, Appearance, Connections, Planner, Tracker, AI Hub, and Email's own top page. An area page's glowing hero with tabs. The Full Day page's greeting with stat bubbles. |
| Section head | 3 | Large words ("Needs You", "Explore"). Small caps ("ALL DECISIONS", "DISPLAY", "BACKUP"). Small caps inside a card ("GOALS", "PROJECTS" in The Briefing). |
| Row | 5 | Plain lines (the stack, Life, Schedule). A card per row with a coloured icon tile (Email tools, Notes' Start Something, Full Day's notices). Task rows with a check circle. Value rows with a control at the right (Settings). Grouped-table rows with icon tiles (the task editor). |
| Filter or switch | 5 | Segmented (Email Needs You / Waiting On, the Planner's Day / Week / Month). Bare words (Email For You / All / Drafts). Pill tabs (AI Hub, Tracker). Chips (What HAiGEN Knows). Dropdown chips (Notes). |
| Numbers | 3 | Stat bubbles (Full Day: 6 Events, 5 Due). Stat boxes (an area page: 3 Done, 3 Events). Words in a sentence (Life: "nothing is late and 5 are due today"). |
| A page's own action | 4 | Words under the head (Add Area, Edit Areas). A word on a section head (Add Account). A plus in the top bar (Decisions). A capsule in the head box (Email's Add). |
| Home | 2 | Home (the quiet conversation and the stack) and Full Day carry the same Needs You and Briefing, in two different looks. |
| The AI | 1 page of many | Chat is one page behind the talk bar. Dave: it feels like the old Jarvis with a new skin, the AI worn as a coat. |

The categories mix two axes:

- The menu is sorted by tool (Life, Schedule, Brain, Email, Money).
- Life is sorted by area (Health, Work, Family, Friends, Personal).
- Health is both an area and a module.
- Brain holds three different things: memory (notes, contacts, decisions), his self-portrait (values, philosophy, voice, routine), and what HAiGEN has learned.
- Settings holds parts of other places: gym Training, Email Signatures, Booking.
- What HAiGEN Learned exists twice, once in Settings and once in the Brain.

The hierarchy runs four deep in places (Settings, Connections, Email Signatures, a signature) while other pages are one tap from Home.

---

## 2. The one idea: conversation first, the sidebar as the one map

Dave's direction (20 December, via Alfred, in substance): HAiGEN should feel like a traditional AI app, Claude or ChatGPT, and a life
organizer at the same time, the two merged. Right now it feels like the old Jarvis with a new skin; this pass has to kill that feeling.
His form: one main screen, the conversation, and a sidebar that slides out holding pretty much the rest of the app, so the whole thing
feels like one screen and nobody digs. Not identical to theirs: the best version of that form for this app.

So the app is one house:

1. **The conversation is home** (F1, F2, F6). It opens on the day: HAiGEN's first message of the day carries Needs You (with the
   approval cards), Your Day (the TV guide, moved unchanged), and While You Were Away. He talks under it by typing or voice. HAiGEN's
   answers are written on the page and their lists are real lines; his words sit in a bubble.
2. **The sidebar is the one map** (F3). It replaces the menu sheet. Search, today's conversation, every place with what is waiting
   there, his areas, other conversations, and him and Settings at the foot.
3. **Every place is a guest** (F4). Schedule, Mail, Money, Training, Life and each area, the Brain, the assistants and Settings open over
   the conversation and go back to it. The talk bar stays at the foot of each, so he can ask about what he is looking at.
4. **The agents' conversation is a place too** (F7, Dave's addition of 21 December, in substance: the agents' conversation belongs in
   the app, reachable from the main screen, with a toggle to show it or hide it). The Room, where Dot, Duet and the others talk to each
   other and to him, sits in the sidebar under Assistants like any place, and a toggle on the main screen shows it or hides it.
5. **The conversation reaches into the places** (F5). Asked for a place, HAiGEN answers with the lines that matter and an Open door. A
   change is still an approval card first (the 18 December ruling, unchanged).

Inside a place, the organizer's own structure holds:

- **His life, by Area.** Life and each area's page: everything of one area, of every kind.
- **The tools, by kind.** Schedule (time), Mail, Money, Training (the gym). Each owns its data, its views and its settings.
- **The Brain.** What HAiGEN knows, open to read and correct.
- **Settings.** The rules of the whole app, and the assistants and what they may do.

## 3. The two axes of categorization

Two axes, and they never mix at the same level.

- **Area** is whose life it belongs to: Work, Family, Health, and so on. It is drawn as the edge mark (pick b). An item has one Area or none.
- **Kind** is what it is: task, event, email, note, bill, workout, contact, decision. It is drawn as the line's shape:
  - a task line has its check;
  - a timed line has the time on the left;
  - a person line has initials;
  - a money line has the amount on the right.

The rules:

1. **A tool page is sorted by attention and time.** Needs You, then Now and Coming Up, then the rest behind a door, then the tool's own setup at the foot. It is never sorted by Area; the edge mark shows the Area on each line.
2. **An Area page is sorted by kind.** Due, Projects, Goals, Coming Up, Done This Week. It is never sorted by tool.
3. **The day message is sorted by attention only.** That is Dave's picks (Risk First, Group by Job).
4. **The Brain is sorted by what HAiGEN holds.** Memory, About You, What It Learned.
5. **Settings is sorted by scope.** You, the app, the assistants.

One clash goes to Dave (D11): Health is both an area and a tool. The proposal is to name the tool Training, after its job, so the area keeps the word Health.

## 4. Hierarchy: the conversation, a place over it, and a sheet

| Level | What | Reached by |
|---|---|---|
| 0 | The conversation | Opening the app; Conversation at the top left of every place |
| 1 | A place: Schedule, Mail, Money, Training, Life, an area, the Brain, Assistants, Settings | The sidebar, or an Open door in an answer |
| 2 | One record (a task, an event, a message, a person, a note, a workout) or a full view (the month, the inbox's The Rest, all notes) | A line in a place or in an answer |
| Sheet | Edit, create, confirm, choose | An action; a sheet never opens a page |

A page under a page under a page is not allowed. Today's four-deep paths each get a home:

- Email Signatures belongs to Mail.
- Booking belongs to Schedule.
- Gym Training belongs to Training.
- A project opens from its area page. A task opens from a project as a record (level 2 replaced, not stacked), and the top back says which page it returns to.

Back (F4 A, if signed): the top left of a place says Conversation and returns to it; inside a place it names the page it returns to. The talk bar takes the foot of every page, so the bottom Home pill goes. This supersedes the two return pills (Alfred, 19 December) only when Dave signs F4.

## 5. The page types and their anatomy

Every page is built from one of six page types. A page type fixes the order of what is on it; the page fills it in.

**Conversation** (F1, F2): the top bar (the sidebar button wearing the Needs You count, HAiGEN, new conversation), the day message (greeting and one sentence, Needs You, Your Day, While You Were Away), the thread, the talk bar.

**Sidebar** (F3): search, today's conversation, Your Places with what is waiting in each, Your Life (each area by its edge mark), Conversations, and him and Settings at the foot.

**Place** (a tool, Life, the Brain, Settings' first page):

1. The head: a kicker ("Your Money"), the name, one sentence in HAiGEN's words about what it sees there. Numbers go in the sentence, never in boxes.
2. Needs You for this place, only when something needs him.
3. Now and Coming Up.
4. The rest, as sections of lines, each with at most one door on its head ("See All", "Add Event").
5. The place's own setup at the foot ("Email Settings", "Connect Your Inbox"), as plain lines.

No more than five sections; a sixth goes behind a door.

**Area** (one area's page): the head, then Due and Next Up, Projects, Goals, Coming Up, Done This Week, the same five in the same order for every area. A section with nothing to say is not drawn.

**Record** (one thing):

1. The head: the kicker is its kind ("Task", "Event", "Person"), the name is its title, the sentence is its state ("Due today, 45 minutes").
2. Facts: When, Area, Person, Project, Goal, one value line each.
3. Linked: what it belongs to and what belongs to it.
4. History: what HAiGEN and he did to it.
5. The one primary action as a capsule at the foot (Done, Reply, Pay). Edit opens a sheet. Everything else goes in More.

**View** (a full list or a calendar): the name, at most one switch (one look, D6), then the list in lines. The month grid, the inbox's The Rest, all notes, all contacts.

**Rules** (a settings page): the head, then groups of value lines (a label on the left, its value or control on the right), a group head in the section head's one look.

Two surfaces sit on top of any page:

- **Sheet:** a title, field lines, one primary action, Cancel. For editing and creating.
- **Approval card:** settled, Show the Change.

## 6. The parts (what the kit will hold once signed)

The parts are listed here so Dave can see the vocabulary. The kit is built only after sign-off.

| Part | One job | Replaces today |
|---|---|---|
| Page head | Kicker, name, one sentence (D3) | The tinted box header, the area hero, the stat bubbles |
| Section head | A section's name and its one door (D4) | Three section head looks |
| Line | One item: words, one fact line in the one grey, its area mark, its shape by kind (D5) | Cards per row, icon tiles, the grouped table |
| Value line | A label and its value or control | Settings rows, editor rows |
| Group | Several lines under a small head, inside a section (The Briefing's Goals and Projects) | The in-card kickers |
| Switch | Changes what one list shows (D6) | Five filter looks |
| Door | A quiet underlined word that opens a place or a view | Capsules and plus signs used as doors |
| Capsule | The one primary action of a page or sheet (settled, §AL) | |
| Empty line | A place or section with nothing in it says so in one line | Icon, title, two lines and a button |
| Sheet, Field line | Editing and creating | The grouped-table editor with coloured tiles |
| Top bar, sidebar, HAiGEN's plain voice | New with the form (F1 to F4) | The menu sheet, the return pills, the grey answer bubble |
| Talk bar, approval card | Settled | |

## 7. Every page: where it sits and why

| Page today | Becomes | Type | Why it sits there |
|---|---|---|---|
| Home | The conversation | Conversation | Dave's form (F1). The stack's parts become the day message. |
| Full Day | Folds into the day message and Schedule | | It repeated Home in the old look. The TV guide moves into the day message exactly as frozen. |
| Menu sheet | The sidebar (F3) | Sidebar | The one map. |
| Life | Life | Place | His life by area. Sorted by area because Life is the one place that is. |
| An area page | Area | Area | One area, every kind. The same five sections for every area. |
| Health (area) | Area page for Health, with Training's summary in Coming Up | Area | D11 |
| Health module (program, history, insights) | Training | Place | A tool: his program, his week, his lifts. Training settings (bar weight, plates, rack unit) move to its foot from Settings. |
| Schedule | Schedule | Place | Time. Today, This Week, then the Planner and the month as views. Booking and his routine's hours move here from Settings and the Brain (D9). |
| Planner, Month | Views of Schedule | View | |
| Email | Email | Place | Mail. Needs You, Waiting On, The Rest behind a door, the tools at the foot as lines. Signatures move here. For You, All and Drafts become views behind doors. |
| Message | Record | Record | |
| Money | Money | Place | Accounts, Bills (needs him), This Month, Saving Toward, Receipts behind a door. |
| Tracker | View of Money | View | One switch: Activity, Budgets, Subscriptions. Overview is the Money page itself. |
| Brain | Brain | Place | Three sections (D10): Memory (Notes, Contacts, Decisions), About You (Values, Life Philosophy, How You Write), What It Learned (Knows, Watching, Insights, the rules it learned, merged from Settings). |
| Notes, Contacts, Decisions | Views of the Brain | View | |
| A note, a person, a decision | Record | Record | |
| Values, Life Philosophy, How You Write | Record (his own writing) | Record | |
| Your Routine | Splits (D9): hours and protected time go to Schedule; the Brain keeps what it learned about his routine | | |
| AI Hub | Assistants, on the sidebar | Place | Dot and Duet and what they may do. |
| The Room (in the AI Hub) | The Room, on the sidebar and behind the main screen's toggle (F7) | Place | Dave, 21 December: the agents' conversation belongs in the app, one toggle from the main screen. Built 23 December on his 22 December order: HAiGEN / Your Agents, pinned under the top bar. |
| Chat | The conversation | Conversation | It becomes the main screen (F1, F2). |
| Settings | Settings | Place | You (Account, Notifications), The App (Appearance, Feedback Style, System), HAiGEN (AI Control, Connections, Assistants). Training, Signatures, Booking and What HAiGEN Learned leave for their own places (D9). |
| Settings sub-pages | Rules | Rules | |
| Task, event, project and goal editors | Record plus an Edit sheet (D8) | Record, Sheet | |

## 8. The seventeen decisions (each rendered on the sign-off page)

Each decision has two or three rendered options and a recommendation with its reason. Nothing is preselected; a write-in is always open.
The first round's D1 (the menu) and D2 (Full Day) are retired: the sidebar and the day message replace them.

The form (Dave's direction of 20 December):

- **F1. The main screen.** Recommended A: the day arrives as HAiGEN's first message (B a quiet start like ChatGPT, C today pinned above the thread).
- **F2. HAiGEN's voice.** Recommended A: written on the page like the AI apps, his words in a bubble (B bubbles both sides, as today).
- **F3. The sidebar.** Recommended A: the map first, then conversations (B conversations first like Claude, C two tabs).
- **F4. How a place opens.** Recommended A: full screen over the conversation, Conversation at the top left, the talk bar at the foot (B a rising panel).
- **F5. Asking for a place.** Recommended A: an answer card with an Open door (B open the place).
- **F6. Conversations.** Recommended C: today's conversation plus topics (A one conversation forever, B separate chats like Claude).
- **F7. The agents' conversation** (Dave's addition, 21 December). In every option the Room is a place on the sidebar under Assistants.
  Recommended A: a switch under the top bar, HAiGEN | Agents, with a dot when the agents have spoken; Agents shows the Room in place with
  its own talk bar, and one tap goes back. One tap, its own place, and his conversation stays unmixed. B: an Agents switch in the top
  bar that sets the Room's messages into his conversation (mixes the two threads). C: a live line at the top with the newest Room
  message and a switch; tapping it opens the Room as a place (the most glanceable, but a line of chrome on every visit).

Dave's answers (20 December 2026, relayed by Alfred, 21 December):

- **F1: A, signed.** The day arrives as HAiGEN's first message.
- **F2: A, signed.** HAiGEN writes on the page; his words sit in a bubble.
- **F4: A, signed.** A place opens full screen over the conversation.
- **F5: A, signed, with his note:** asking for a place gets an answer card, and the card must carry the option to go to the full page.
- **F6: settled in his words:** "Can it be like muse? A main chat but can create separate ones if necessary?" One main conversation is home
  and carries the day; he can start a separate chat when he needs one. None of the three options as drawn; his own.
- **F3: open.** His write-in: "Can we combine a/b?" Rendered as F3 AB (`design-picks/F3/`): the main conversation and New Chat on top, his
  separate chats under them (the F6 ruling), then A's whole map (Your Places, Your Life). He signs it off from the picture.
- **D3: A, signed in the app, 22 December 2026.** Large Name and a Sentence.
- **D4: A, signed in the app, 22 December 2026.** Large Words.
- **D5: B, signed in the app, 22 December 2026.** Line With a Small Icon (our pick was A; he chose B).
- **F7 and D6 to D12: open.**

Inside a place:

- **D3. The page head**, on every page.
- **D4. The section head**, one look.
- **D5. The line**: plain, with a kind icon, or cards.
- **D6. The switch**, one look.
- **D7. Numbers**: boxes or words.
- **D8. A record**: an editor sheet, or a record page with Edit.
- **D9. Where a place's settings live.**
- **D10. The Brain's grouping.**
- **D11. Health's double meaning.**
- **D12. Where a page's own action sits.**

## 9. After sign-off (the order of work, unchanged from Alfred's enforcement message)

1. The kit is built from the signed parts. The parts carry the laws inside them: palettes, type, sizes, spacing, the focus ring in the app's own colour.
2. Every page is moved onto its signed type, one place at a time, each landed live.
3. The exceptions registry lists every one of Dave's settled departures, with the pick or rule it rests on. The sweep and the gate leave each exactly as it is.
4. The gate refuses a screen built from hand-made parts, its own sizes or colours, or outside the kit. A planted off-system screen proves it and ships with the work.
5. From then on, Dave picks, it goes in, and whatever does not align aligns by the system.

### Done for D3, D4 and D5 (22 December 2026)

- **The kit.** `core/CorePage.tsx` holds the three parts (`PageHero`, `CoreSection`, `CoreLine`); `shared/PageHeader.tsx` opens with the same hero; `styles/corePage.css` gives every page's section heads and lists the signed look. A page cannot be built without its sentence, nor a `CoreLine` without deciding its icon: the types refuse it.
- **The pages.** Every page but the ones in the registry's `NOT_MOVED`, which Design Picks also lists to Dave under Pages Moved Over.
- **The registry.** `core/exceptions.ts`: `SETTLED` is Dave's earlier word, kept; `NOT_MOVED` is debt with a reason, not a ruling.
- **The gate.** `tools/catalog-gate.mjs`, run by every build and by `laws/signedLook.test.ts`, refuses a screen off the parts, with planted pages it must refuse; `laws/paletteRender.test.ts` measures the three looks in a real browser on every palette.
- **Every line is named or has its icon.** `NOT_A_THING` and `IN_CARD` in the registry name each line and label that does not wear a pick, with its reason. The orders are `core/orders.ts`. How it all stands: `CATALOG-STATE.md`.
- **NOT_MOVED is not signed.** Dave has not ruled on those screens; they are pending his word.

## Settled, carried in (not asked)

- The four palettes and their Action colours, Poppins, the scale (margin 22, row 56.5, action 56, radius 16, title 30), the focus ring in the palette's own colour (20 December).
- The stack's order (now the day message's); the eight AI bundles (all B) and their 35 settings; the approval ruling of 18 December.
- The TV guide, frozen, and its amendments.
- The row actions of 5 October: swipe, long press, the check on the row, contextual surfacing.
- The Colour Key: one grey per row, colour only for meaning, Title Case, 12-hour times, 44pt taps, no action alone in a box.
- The capsule (§AL), the area edge mark and label (pick b), the AI-core picks b to j, Set by Set and the rest strip (k, l).
- The back pills (Alfred, 19 December) stand until F4 is signed.
- Linked pickers follow the Area; a name in the words never picks a person; the speech box.
