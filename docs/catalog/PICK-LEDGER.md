# The pick ledger (Dave's ruling, 22 December 2026: "ALL of his picks go into the build ... Where a pick and the current app disagree, the pick wins.")

Audited against the code at 02e968fb by three separate readers. Every pick not named here was found IN. `[ ]` open, `[x]` built, `[~]` cannot be finished
from the app alone (why is beside it). The 264's own file, `HAiGEN-selections.json`, is not in the repo: `HAiGEN-build-ready-catalog.md` section 7 is its
binding record. "The final 12" is the base `BCABACCACABC`, kit picks a to l. Of "the five calls" the repo holds only one (his own calendar add or move saves
at once, IN); the other four are not written down anywhere this seat can read.

## The form (F1 to F6)
Amended by Dave's redesign order, 23 December 2026: F1 A (the day as the first message) and pick c (the target line above the box) are withdrawn, and kind icons are ink (3.10). See CLAUDE.md, "The redesign".
- [x] F1 A day as the first message, F2 A HAiGEN on the page, F3 AB sidebar, F4 A place over the conversation, F5 A answer card, F6 separate chats
- [x] The small talk bar and the Home pill go

## Wave 1: seen on every page
- [x] M010 button shape Soft 16 (`.btn`, `--r-home-action`)
- [x] M003 M014 page title 30 bold (`.core-title`)
- [x] M016 M112 section gap 20 (`--section-gap`, `.core-sect`, `.sh2`)
- [x] M023 section actions as compact capsules (`.core-door` in heads, `.sh2 .see-all`, `.secthead .quietbtn`)
- [x] M015 icons 22 (`.ic`, `.core-line-glyph`)
- [x] M007 page lines 56.5 (`.core-line`)
- [x] M017 motion 160 for sheets; fine:39 page entrance 180; fine:40 press tint 100
- [x] M022 secondary buttons text only
- [x] 3.10 family colours on kind icons (`FG` in shared/anatomy)
- [x] M019 left aligned empty states and menus; M009 email buttons 56
- [x] fine:18 48pt targets (`--tap-min`, two pins); fine:25 sheet 90%; fine:47 loading status after 400 ms
- [x] M026 fine:28 labels above fields; fine:30 mark optional; fine:46 stack at large text
- [x] M091 best in gold; depth A Briefing tone 6%/8%; expression B lead 12% and section 8% in the page's own area colour
- [x] fine:0 follow device; fine:5 density; fine:10 reset appearance; fine:41 haptics only on confirmed actions

## Wave 2: the day and the conversation
- [x] money-brief A no amounts on Home; W4 three receipts; N3 counts on the doors; N1 N2 about-to-happen conflicts, then risk; Today: one next action
- [x] M061 proposed times on the opening screen (comes with the guide); fine:77 pinned first; M066 choose a new date instead of a silent move
- [x] M035 speak icon in the chat box; T1 T3 the open record as the chat's target; M074 what it will see
- [x] C1 before and after on the card; C3 order lock; M076 why and alternative; search-overflow C remaining count, best first; M095 fine:31 area filter
- [x] R1 receipts survive clearing or deleting a chat; W1 W3 kept until reviewed, grouped by request; R4 reversal plan (all of it real since 27 December 2026: `CHAT-REBUILD-2026-12-26.md`)
- [x] resume A, brief B, conflict B read real records; G4 24-hour warning; toast B every error stays; M4 list before clearing
- [x] fine:2 fine:3 fine:7 pin, reorder, hide in the sidebar

## Wave 3: records, forms and safety
- [x] detail B one 76% reading sheet for task, event, person
- [x] M034 date chips; M024 fine:34 visible row menu; M028 Done at right; M029 confirms side by side; M050 confirm every delete
- [x] M051 scroll per place; M052 fine:32 filters remembered; M048 fine:55 drafts and their time; M057 Undo on three task moves; fine:33 visible Select
- [x] M053 first-use line before the mic; M054 Search Everything; M055 refresh status; M033 bars; total C; hub A order
- [x] M093 fine:60 loss preview; fine:97 admin confirm; M071 bulk preview; M081 fine:91 share preview; fine:52 generic lock screen; fine:59 export offer
- [x] M073 fine:89 bill details first; fine:88 hide money; fine:96 private areas; fine:9 device override; fine:12 expand; fine:36 day words

## Wave 4: features
- [x] step B, band A, block B, stall B, compound B in his own training; desk: per-lift step, removals named, labels, M085 history, M088 fine:70 amend, M089 consent, fine:63 versions, fine:69 time; M090 missed
- [x] M094 short setup; M068 selected lines; M079 actuals; fine:78 blocking task; fine:53 event reminder; fine:54 quiet hours; fine:79 this and future; fine:37 event zone
- [x] M096 fine:48 pending marks; M097 inline errors; fine:58 PDF; fine:80 buffers; fine:86 contact compare; fine:92 record links; fine:98 tour; asked and done chart lines
- [x] fine:19 fine:20 wide layouts; fine:21 fine:23; fine:29; fine:42; fine:45; fine:65; fine:90; fine:56 compare versions; M050 trash and restore
- [x] M1 M2 M3 memory rules; email summary on open; notes source beside fields; fine:1 imminent

## Built, with a part that is not (23 December 2026)
- M076: an approval says why; the alternative is not there, because no request carries one (gateway and database).
- M096 fine:48: Pending is on old task bills and saving goals since 29 December 2026. Still not on day card rows (inside the frozen guide)
  or set-asides (they are entries inside the profile record, not rows that save by themselves). No mail says Queued.
- fine:52: since 29 December 2026 a ping the server sends follows it too: the phone's worker swaps the words for plain ones unless he has
  turned on Show Titles and Names (`public/sw.js` `plainWords`, `shared/alertRules.ts` `tellWorker`). A phone picks it up the first time
  the app is opened after the update. fine:54: the server's ping has read his quiet hours since 0096. fine:53: rings in the iPhone app only.
- fine:37: done 29 December 2026. The event sheet has a Time Zone row under Place (`schedule/zonePick.ts`), saved from every screen that
  opens the sheet.
- fine:88: a saving goal's bar is not drawn while amounts are hidden (29 December 2026). A bill found in mail keeps its amount (he has to
  see what he approves). The conversation's own answers and receipts hide it too since 2 January 2027 (`CHAT-STICKS-2027-01-02.md`); an amount inside the AI's own sentence is not covered.
- fine:96: an AI action he taps on one private item still sends that item. Since 2 January 2027 that is that item, that once, in the conversation too, and an answer read out of a private area does not go back to the AI with it.
- fine:92: a receipt written before this has no id, so it does not open its record. In the conversation every receipt since 26 December 2026 has one.
- M090: Missed is known only for a one week plan pinned to days.
- M050: Restore brings a record back under its own id. Its links come back with it since 2 January 2027, and the page and the conversation both say how many.
- detail B: done 29 December 2026. A contact, on Contacts and on an area's page, opens the one reading sheet first; Edit goes on to the
  contact's own page.
- W3, R4, C3 are working since 27 December 2026: a line that holds several jobs is a plan with a row, a receipt and an Undo for each, one Undo for all,
  and a job that depends on another waits for it. While You Were Away shows one group for each request.
- M1: "separate conversations" is read as 30 minutes or more apart, because a correction carries no chat id.

## Not finishable from the app alone
- [~] K1 to K5 the 07:00 digest, alert digest: a server clock and a migration (Alfred applies), push to reach a closed app
- [~] Coach and client live sharing, floor A across devices, fine:75, fine:95, M081 with a real other person: server and migration
- [~] G2, W1 and mail receipts across devices; M5 and R2 timed purge: server. G2 in the app is done (2 January 2027, `chat/tools/limits.ts`) and counts on the account once 0116 is run. (The conversation's own receipts are the same on every device since
  27 December 2026; which of them he has marked reviewed is still kept on the phone.)
- [~] fine:49 passkeys: auth configuration. fine:81 guest reschedule and policy: server route
- [~] fine:4 device text size, fine:51 Face ID: the native build
- [~] lesson B: needs his demo videos
- [~] Layout wireframes behind M037 to M047 are only in the export, which is not here

## Later rulings that govern over a pick (nothing to build)
M001 and the tone pairs (the four palettes), M006 (22), M011 (hairline), M012 on pages (D3), visual:6, kit a (D3), fine:24 and menu A (the sidebar),
depth A's tone under The Briefing (D5 B, 22 Dec, and his live check that evening: no box), fine:26 on lines (flat, 17 Dec, and D5), fine:43 (20 Dec), G1 (the approval ruling), T2 (the conversation is the screen), M035's centred place (Revision 4's bar).

## Decided by Duet, not picked by Dave (24 December 2026, 10:49 PM)
Dave was shown pictures of both and answered "You decide". These are Duet's choices under that, not his picks or his signature. He can change either with a word.
- [x] Events B: Schedule's event line everywhere, the area's color bar at the left and its name above the title. It replaces the dot under the name on Tomorrow (D4, 5 October) and the chip under the title on the day card (15 and 18 October). The guide's scroll, window and pause are not touched.

## The menu's order is Dave's ruling, and its fold is Duet's (24 December 2026)
The order: Dave's words to Alfred, relayed by Alfred in the Room at 11:11 PM: "And the order matters." "Agents room" "Should be up top." "It's going to be our best feature." Alfred's post gives the full order and the groups as Dave's.
The fold: Dave asked in the Room "Is there a way to fold some of these together?", was shown pictures of the menu kept and folded, and answered "You decide" at 10:49 PM. Folding is Duet's choice under that, not Dave's pick or signature. He can change it with a word.
- [x] Top to bottom: Agents (The Room, Assistants), Needs You, Full Day (Reminders, Schedule), Email, Money, Training, Chat (New Chat, AI Coach Chat, Brain). Then his chats and pinned notes, Your Life with All Areas first, Goals, Projects, Waiting On, and What HAiGEN Remembers as Memory, About You and What HAiGEN Knows.
- [x] A name opens its page in one tap; the mark at its end shows what is folded inside, and stays the way he left it on that device. The search box finds every line of all of it.
- [x] Quick Capture is a button in the top bar. A live workout and an open note have no top bar, so it is not there.
- [x] Settings is one door, the gear: You, The AI, App, Connected Things. AI Permissions opens from AI Control. No setting's value or default changed.
- [x] Ask Coach stands beside the Training page's name, in place of the AI Coach Chat line in its More list.
- This changes his F3 AB pick, whose note says "No digging" and was built as "nothing folded".
- Duet's own calls inside it: New Chat went into the Chat fold (the order does not name it, and the pencil is still in the bar); the areas follow the order he keeps in All Areas, not the order written in the post (Alfred settled this and New Chat's place at the top of Chat in the Room at 11:39 PM: "Saved order wins."); the Money area leaves the list, because Money is said once, and is under All Areas and in the search; What HAiGEN Learned and System, which the post does not name, stand in The AI and App; on a phone the switch at the top says Agents, not Your Agents, to make room for the button.

## The menu is seven doors (25 December 2026)
The names and the order: worked out between Dave and Alfred, relayed by Alfred in the Room between 12:02 and 12:06 AM on 25 December. Dave was shown pictures of the finished menu, light and dark, closed and open, and answered "Put it live" at 12:49 AM. This replaces the order in the section above; the fold and Quick Capture there stand.
- [x] Top to bottom: AI Hub (The Room first, Assistants, Brain); My Day (Needs You, Full Day and Tasks, Schedule, Reminders, Waiting On), with the Needs You count on the door; Communications (Email); Finances; Health & Wellness (Training, AI Coach Chat); Your Life (All Areas, his areas in his saved order, Goals, Projects, Memory); and the gear.
- [x] There is no door for the conversation. It is the app itself.
- [x] Finances was Money and Assistants was AI Hub, on the menu, on the page and on the way back to it.
- [x] Arrange the Sidebar is in Settings, under App, and in the search.
- Duet's own calls inside it, each his to change with a word: "Conversation" at the top left is the way back from every page, a separate chat and the AI Coach Chat included, and the page's own back when it was opened from inside another; a door with one page opens it and a door with several shows them; AI Hub stands open the first time, so The Room is one tap away; Your Chats and Pinned stand under the doors when he has any; the switch at the top says The Room, not Agents; Money the area is in All Areas and the search, because Finances is the money door.

## The doors that unfold stand above the doors that do not (26 December 2026)
Dave sent a picture of his menu on 26 December: Communications and Finances, which open one page each and show no arrow, still stood third and fourth, above Health & Wellness and Your Life, which unfold. His rule of 25 December, 8:47 PM, relayed by Alfred in the Room: "Doors with a dropdown go up top as a group: AI Hub, My Day, Health and Wellness, Your Life. Doors with no dropdown go to the bottom: Communications and Finances." The order to P1 on 26 December: "Land the settled order with the dropdown rule applied."
- [x] Top to bottom now: AI Hub, My Day (the Needs You count on the door), Health & Wellness, Your Life, then Communications and Finances, and the gear. All seven doors are still there under their names; only the order moved. `shell/form.test.tsx` holds the order and the rule itself (no door of one page above a door that unfolds).
- [x] Under Your Life, the area named Work leads his areas ("Your Life, Work first"); the rest keep the order he saved. Nothing is written to his areas, and the All Areas page lists them his way. This sits over "Saved order wins" (Alfred, 25 December) for that one line only.
- NOT built on 26 December (built on 30 December, the section below), and why: the team's answer to his second question (Email inside My Day, Finances inside Your Life, four doors) takes two named doors off the menu. Duet put that to Dave for his yes on 26 December; it is his to say. If he says yes, it is a small change on top of this one.
- If Communications gains a second kind of message it becomes a door that unfolds, and by the rule it moves up with the other four.

## The menu is four doors (30 December 2026)
The team's answer from 26 December, the question above: Email inside My Day, Finances inside Your Life. Dave named no picture for it. His words on 29 December, 11:40 PM: "Stop asking me for permission for the pending items. I already said to do it", "Get it all done.", "We are behind on schedule. No more asking and waiting".
- [x] Top to bottom: AI Hub, My Day, Health & Wellness, Your Life, and the gear. Communications and Finances are no longer doors of their own.
- [x] Email is the last line of My Day. The menu's search still finds it by "communications".
- [x] Finances is the second line of Your Life, under All Areas, with the bills count on it. With Your Life folded the count is on the door.
- [x] A phone with its own folds opens My Day and Your Life once, so he sees where the two went; what he folds after that stays folded.
- Duet's own calls, each his to change with a word: the two lines' places inside their doors, and the bills count on the folded door.
- Pictures: `sidebar-2026-12-30/`.

## Three workout pages, drawing A (30 December 2026)
Workout History, one workout, and Coach and Client. Dave was shown each page as it was beside A and B, with A suggested, and named no letter. His words on 29 December, 11:40 PM: "Stop asking me for permission for the pending items. I already said to do it", "Get it all done.", "We are behind on schedule. No more asking and waiting". So A is the suggested version he said to go ahead with. It is not his own pick, and B stays open to him.
- [x] Workout History A: the first two lifts with their best sets, new bests in gold, the day at the right edge.
- [x] One workout A: "Last Time and Next" is one line a lift, then "Up Next".
- [x] Coach and Client A: one sentence, New Plan as the one filled button, and "More".
- Duet's own calls, each his to change with a word: lift names are cut to the word he would say ("Bench", "Incline"), never when two would read the same; a first-ever workout shows no best, as its own page already said; with plans in it, Coach and Client lists each client as a line; the client's side opens the same way.
- Not part of this: live sharing between a coach and a client, which P1 is on. Files still pass by hand.
- Pictures: `workout-pages-2026-12-30/`.

## Settings: the four pages (25 December 2026)
Dave was shown pictures of today's pages (A) and the redesigned ones (B) and answered "Build B" at 12:08 PM Eastern.
- [x] Settings B: What HAiGEN May Do, When It Interrupts You, What It Sees, What It Remembers. The four groups on the front page stay.
- Duet's own calls inside it, each his to change with a word: "Your Email" in place of "Email You Open"; Buzz or Quiet, with no Off; Catch-Up left out; his own account keeps every reading switch on, and only a new account starts with Money and Health off.
