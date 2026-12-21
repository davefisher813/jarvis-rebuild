# HAiGEN, the full visual catalog (Dave's order of 20 December 2026, through Alfred)

Every page of HAiGEN, designed in the form Dave signed and rendered in the real app at 390 wide, in dark and light.
Alfred builds Dave's pick page from these pictures.

## How to read it

**Signed, drawn on every page.**

- **F1 A:** the day arrives as HAiGEN's first message.
- **F2 A:** HAiGEN writes on the page, and his words sit in a bubble.
- **F4 A:** a place opens full screen over the conversation.
  - The top bar shows the way back at the left (Conversation, or the page it returns to), the place's name in the middle, and the sidebar button with the Needs You count at the right.
  - The talk bar stays at the foot.
- **F5 A:** asking for a place gets an answer card, and the card carries Open, the way to the full page (his note).
- **F6:** one main conversation, plus a separate chat when he wants one.
  - His words: "Can it be like muse? A main chat but can create separate ones if necessary?"

**Not settled, so drawn as options.**

- **F3** (the sidebar). The combined drawing he asked for ("Can we combine a/b?") is `04-the-sidebar`. It waits for his sign-off.
- **F7** (the agents' conversation). See `06-the-room`.
- **D3 to D12** (inside a place).

Where a page carries one of these, the real options are rendered side by side (`*-side-by-side-dark.jpg` and `-light.jpg`), the same way as the pick sheets.

**Recommendation is not a ruling.** Every single-page render is drawn at the design system's recommendation for each open decision, because a page has to be drawn some way. That recommendation is not settled. The table below names, page by page, every unsettled decision the page shows.

**How the pictures were made.** They come from the real app with its sample data, through the real stylesheets.

- Pages whose structure stays are the live pages, restaged in the form:
  - the old back row and boxed header are replaced by the form's top bar and the stack's head;
  - nothing else is touched.
- Pages whose structure the design system changes are rebuilt from that page's own real content, using the app's own parts: the stack's head, section, line and door, the capsule, the segmented switch, the stat tiles, and the area edge mark.
  - These pages are Email, an area page, Health, the Brain, Settings, and the record pages.
- The script is `how-these-were-made/catalog.mjs`, with `harvest.mjs` before it and `sheets.py` after it; `cat.mjs` opens the demo app. The Room page uses a scratch bench (`bench-room.html`, `roomBench.tsx`, kept here): copy them to `jarvis-app/` and `jarvis-app/src/bench/` for a run and take them out again before a commit.

**Sample content.** A few things are drawn with sample words, because the sample data in the build holds none. Each one is the page's shape, not a fact:

- the History lines on record pages;
- the Assistants page (the sample build cannot reach the Hub);
- the two placeholder chat names in the sidebar.

Every file comes in two themes: `...-dark.jpg` and `...-light.jpg`.

## The decisions still open, and where each is drawn side by side

| Decision | What it asks | Options drawn | Side by side in |
|---|---|---|---|
| F3 | The sidebar | A, B, C and AB (his combined) | `04-the-sidebar/F3-side-by-side-*` |
| F7 | The agents' conversation | A (hidden and shown), B, C (shown and opened) | `06-the-room/F7-side-by-side-*` |
| D3 | The page head | A the stack's head, B the boxed header (today), C the name in the top bar only | `33-contacts/33-contacts-D3-side-by-side-*` |
| D4 | The section head | A large words, B small caps (today) | `53-appearance/53-appearance-D4-side-by-side-*` |
| D5 | The line | A plain lines, B a small kind icon, C cards with coloured tiles (today) | `20-email/20-email-D5-side-by-side-*` |
| D6 | The switch | A segmented, B underlined words, C chips | `17-planner/17-planner-D6-side-by-side-*` |
| D7 | Numbers | A stat boxes, B words in the head's sentence | `11-an-area-work/11-an-area-work-D7-side-by-side-*` |
| D8 | A record | A the editor sheet (today), B a record page with Edit | `60-a-task/60-a-task-D8-side-by-side-*` |
| D9 | Where a place's settings live | A all in Settings (today), B each place owns its own | `50-settings/...-D9-side-by-side-*` and `15-schedule/...-D9-side-by-side-*` |
| D10 | The Brain's grouping | A one list (today), B Memory, About You, What It Learned | `30-brain/30-brain-D10-side-by-side-*` |
| D11 | Health's two meanings | A both called Health (today), B the area is Health and the gym is Training | `12-an-area-health/...-D11-side-by-side-*` |
| D12 | Where a page's own action sits | A words under the head, B one word on its section, C a plus in the top bar | `11-an-area-work/11-an-area-work-D12-side-by-side-*` |

## Every page

**Key to the levels.**

- **Level 0** is the conversation.
- **Level 1** is a place, opened over the conversation.
- **Level 2** is one record or a full view inside a place.

Nothing goes deeper.

The last column lists the unsettled decisions the page shows. Where it says "drawn at", the single render shows the recommendation.

### The conversation and the map

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `01-the-conversation` | The main conversation | 0, Conversation | Top bar: the sidebar button wearing the Needs You count, HAiGEN, and New Chat. The day message: the date, HAiGEN's greeting and one sentence, Needs You (tap a line to open it), Your Day (the TV guide, frozen, untouched), The Briefing, and While You Were Away. The talk bar is at the foot. | F3 (through the sidebar button) |
| `02-an-answer` | HAiGEN answering | 0, Conversation | His words sit in a bubble at the right. HAiGEN's answer is written on the page, and its lists are real lines. "Show my week" comes back as an answer card: a sentence, the lines that matter, and Open Schedule on the card, the way to the full page (his F5 note). | none |
| `03-a-change-asks-first` | A change asked in words | 0, Conversation | "Move Deep Work to 4pm" comes back as an approval card first: the change, then Approve and Not Now. A receipt with Undo follows the tap. This is the 18 December ruling, unchanged. | none |
| `04-the-sidebar` | The sidebar | over 0, Sidebar | F3's options, folded in from the design picks. AB is his combined drawing: Main Conversation and New Chat on top, Your Chats (the separate ones he starts), Your Places with what waits in each, Your Life (each area by its edge mark), and him and Settings at the foot. | **F3** |
| `05-a-separate-chat` | A separate chat | 0, Conversation | F6 as he ruled it. New Chat opens a clean chat, with its name in the top bar and no day message (the day stays in the main conversation). It is listed under Your Chats in the sidebar (`-in-the-sidebar`). | F3 (the sidebar drawn is AB) |
| `06-the-room` | The agents' conversation | 0 or 1 | F7's options, folded in: the Room behind a toggle on the main screen. | **F7** |

### His life, by area

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `10-life` | Life | 1, Place (sorted by area) | Head: Your Areas, Life, and one sentence with the numbers. Add Area and Edit Areas sit under the head. Then one section per area, each with its edge mark, what is due, and an Open door. | D12 (its adds sit under the head, as today) |
| `11-an-area-work` | An area (Work) | 2, Area | Head: Your Area, Work, and one sentence ("2 things are due today, next is Reply to Nadia Re: Invoice. 3 done this week, 3 events today."). Then the same five sections for every area: Due and Next Up (a check on each task line), Projects, Goals, Coming Up (time on the left), and Done This Week. A section with nothing in it is not drawn. | **D7, D12** side by side; D3, D4 and D5 drawn at A |
| `12-an-area-health` | Health | 2, Area | **D11 A (today):** the area holds the gym, with tabs (Health, Insights, All Data). **D11 B:** the Health area is like every area (Due and Next Up with the meds, Goals, Coming Up with the gym session), and Training's summary is one line in Coming Up that opens Training. | **D11** side by side |
| `13-training` | Training | 1, Place (tool) | Only under D11 B. Head: Your Training, and a sentence ("Pull Day is next in your program ..."). Then Ready to Train (the Start capsule, Log a New Workout, Change Workout), This Week, Your Training (Program, History, Exercises), Recent Workouts, and Training Settings at its foot (D9 B). | D11, D9 (drawn at B) |
| `14-training-settings` | Training Settings | 2, Rules | Today's Settings, Training page, moved to Training's foot. Value lines in groups. | D9, D4 (drawn at A) |

### Schedule

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `15-schedule` | Schedule | 1, Place (tool: time) | Head: the date, Schedule, and a sentence ("Today holds 6 events ..."), with Open the Planner, Add Event and See the Month as doors. Then Today (time on the left, area edge mark), This Week, and Schedule Settings at its foot (Your Hours, Protected Time, Booking). | **D9** side by side; D12 (Add Event under the head) |
| `16-your-hours` | Your Hours | 2, Rules | Today's Brain, Your Routine, moved to Schedule (D9 B). Active Hours, Work Hours, Protected Time and Weekends. | D9, D4 (drawn at A) |
| `17-planner` | The Planner | 2, View | Its name, one switch (Day, Week, Month), then the day. Proposed blocks, open time and booked events, with Plan My Day on the day's head. | **D6** side by side |
| `18-month` | The month | 2, View | The same view with Month chosen. | D6 (drawn at A) |
| `19-booking` | Booking | 2, Rules | Moves from Settings, Connections to Schedule's foot (D9 B). | D9 |

### Email

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `20-email` | Email | 1, Place (tool: mail) | Head: Your Mail, Email, and one sentence ("3 need you and 4 are waiting on someone else ..."), with All Mail and Drafts as doors (today's For You, All and Drafts switches become doors). Then Needs You (Sweep on its head), Waiting On (each with what is next), The Rest behind Open, Tools (Clean Out, Only a Few Minutes?, Read It to Me), and Email Settings at its foot (Signatures, Email Windows, Connect Your Inbox). | **D5** side by side; D9 (drawn at B) |
| `21-the-rest` | The Rest | 2, View | Mail that needs nothing from him. *Drawn on today's list as the sample build opens it.* | D6, D5 |
| `22-a-message` | A message | 2, Record | Head: Email, the subject, and its state in one sentence. Then Facts (From, Received, Area, Person), Linked (the task and the call it belongs to), History, and Reply as the one capsule at the foot. Edit and More sit under the head. | D8 (drawn at B) |
| `25-email-signatures` | Signatures | 2, Rules | Moves from Settings, Connections to Email's foot (D9 B). | D9 |

### Money

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `23-money` | Money | 1, Place (tool) | Head: Your Money, Money, and the balance in a sentence. Then Accounts (Add Account on its head), Where It Went (the Tracker), Bills (Set Up Payday and Add Bill on its head; each bill's amount on the right), Saving Toward, and Also Tagged Money. Receipts sit behind a door. | D7 (the Total Balance card), D12 (drawn at B) |
| `24-tracker` | The Tracker | 2, View | Its name, one switch (Activity, Budgets, Subscriptions), then the month: Import, The Month, and Categories. | D6 (drawn at A) |

### The Brain

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `30-brain` | The Brain | 1, Place | **D10 B:** Memory (Notes, Contacts, Decisions), About You (Values, Life Philosophy, How You Write), What It Learned (What HAiGEN Knows, Watching, Insights, Rules It Learned, merged from Settings). **D10 A** is today's single list. | **D10** side by side |
| `31-what-haigen-knows` | What HAiGEN Knows | 2, View | What it learned and is watching, plus the rules it learned (from Settings, under D10 B). Its filter chips become one switch under D6. | D6, D10 |
| `32-notes` | Notes | 2, View | Each area's notes under its unified chip, Start Something at the foot. | D6 (today's dropdown chips), D12 |
| `33-contacts` | Contacts | 2, View | Head with a sentence ("5 people. Nadia Brandt is on today ..."), search, then the people with Add Person on the section head. | **D3** side by side |
| `34-a-person` | A person | 2, Record | Kind (Person), name, and her state in one sentence. Then Facts, Linked (today's call, the task, the mail), History, and Message as the capsule. | D8 (drawn at B) |
| `35-decisions` | Decisions | 2, View | Each decision with its reason and its date; a decision up for a second look says so. | D5 (today's row icons), D12 (today's plus) |
| `36-values`, `37-life-philosophy`, `38-how-you-write` | His own writing | 2, Record | Under About You. Each is empty in the sample build, so each shows its empty state and Start Writing. | D10 |

### Assistants

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `40-assistants` | Assistants | 1, Place | Head with a sentence. Then Waiting For You (an empty line when nothing waits), Your Assistants (Dot and Duet, with Add Assistant on its head), The Room (the newest line and Open), and What They May Do (his three tiers). *Drawn from the app's parts with sample lines: the sample build cannot reach the Hub.* | F7 (the Room's way in), D12 |

### Settings

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `50-settings` | Settings | 1, Place (rules) | **D9 B:** You (Account, Notifications), The App (Appearance, Feedback Style, System), HAiGEN (AI Control, Connections, Assistants). Training, Signatures, Booking and What HAiGEN Learned leave for their own places. **D9 A** is today's page. | **D9** side by side |
| `51-account` | Account | 2, Rules | The profile, then Notifications (they live inside Account today). | D4 (drawn at A) |
| `53-appearance` | Appearance | 2, Rules | Display, Today (TV Guide Scroll), Preview, Feedback Style. | **D4** side by side |
| `54-feedback-style` | Feedback Style | 2, Rules | Opened from Appearance. | D4 |
| `55-connections` | Connections | 2, Rules | Google Accounts. Signatures and Booking moved out (D9 B). | D9, D4 |
| `56-ai-control` | AI Control | 2, Rules | AI Features, then AI Level and Per-Feature. | D4 |
| `57-system` | System | 2, Rules | Backup (Your Data, Account Sync), then Advanced and About. | D4 |

### Records

| Folder | Page | Level and type | What is on it, in order, and how it works | Unsettled on this page |
|---|---|---|---|---|
| `60-a-task` | A task | 2, Record | **D8 B:** Task, the name, and its state ("Due today, about 45 minutes ..."). Then Facts, Linked, History, and Done as the one capsule at the foot. Edit (opens today's editor as a sheet), Move and More sit under the head. **D8 A** is today's editor sheet. | **D8** side by side |
| `61-a-project` | A project | 2, Record | Next Up (Add Task on its head), Facts, Done. It opens from its area. A task opened from it replaces it, never stacks on top. | D8 |
| `62-an-event` | An event | 2, Record | Facts (When, Where, Area, Person), Linked, and Join as the capsule. | D8 |
| `63-a-goal` | A goal | 2, Record | Projects (Add Project on its head) and Facts. | D8, D7 |

## Not drawn, and why

- **A note, a decision or an assistant's own page as a record.** Each follows the Record type above (`60` to `63`). No separate render was made.
- **Insights.** The sample build did not open it.
- **The Edit sheet.** Under D8 B, Edit opens today's editor as a sheet, which is `60-a-task-D8-A`.
- **Notifications as its own page.** It sits inside Account today (`51-account`).
- **The sheets for creating** (Add Task, Add Event and the others). These are today's sheets, unchanged by the form.
