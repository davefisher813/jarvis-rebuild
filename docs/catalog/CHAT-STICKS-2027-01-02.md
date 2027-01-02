# The conversation's second round of 2 January 2027: what he puts right sticks, and the everyday ways of saying a thing it still got wrong

Dave's nightly order (28 December 2026): "Nightly improvements throughout the night, every night, until Dave himself says it is perfect", with the chat box first: it "must operate
exactly the way Muse operates, in every way". This round is the pieces other builders left for this seat, and the classes found by playing everyday lines against a copy of the app,
with the AI on and off: 230 lines in two sweeps, and then 120 new ones written by somebody who had opened none of the code. The round before it is `CHAT-PARITY-2027-01-02.md`.

## What the builders left for this seat

| Piece | What it does now | Where |
| --- | --- | --- |
| **W8, corrections stick** | An area he puts right, a name he spells out, a name he mends in the box before he sends it: remembered from the first time, said under the receipt ("Remembered · Kerrigan, Not Carrigan"), and its one Undo takes the rule back with the change. Listed under What It Remembers, where he edits or forgets it. | `chat/lesson.ts`, `rules/lesson.ts`, `rules/spelling.ts`, `rules/useSpellings.ts`, `box/ChatBox.tsx` |
| **fine:88, hidden amounts** | With Hide Amounts on, the conversation's own answers and receipts hide the amount too. | `chat/alsoDoes.ts`, `chat/records/sums.ts`, `chat/records/week.ts` |
| **fine:96, one private item, once** | Ask HAiGEN About This on a private item sends that item, that once; the next line names nothing. An answer the app read out of a private area no longer goes back to the AI, or to an assistant, with the conversation. His own words always go. | `chat/aboutRecord.ts`, `chat/tools/atHand.ts` `onlyThis`, `chat/tools/sharedDesk.ts` `privateOn`, `ai/whatItSees.ts` `notFromPrivate`, `chat/chatPrompt.ts` `sentOnce` |
| **M050, links back** | "Bring back X" says how many of its links came back. A contact deleted in the conversation is taken off every task and decision first, as their own page does it, and its Undo puts them back. | `chat/tools/writeDeps.ts`, `chat/tools/carryOut.ts`, `shared/linksBack.ts` |
| **G2, the free inbox grant is the account's** | Given on one phone it stands on the other, with one count of five between them. It reads the server's 0116. Where 0116 is not run each phone counts its own, as before. Nothing widens the grant. | `grants/ownerGrants.ts`, `chat/tools/limits.ts` `join` and `confirm` |

**Nothing built, and why.** M076: no assistant's request is put in the conversation as an ask. It waits on the Hub and in Needs You, where its alternative is already drawn. fine:92: every receipt since the
conversation was rebuilt carries its record's id and opens it. One from before that with no id still opens nothing.

**Not covered.** An amount inside the AI's own sentence, and an answer stored before he turned Hide Amounts on. A forget does not reach his own earlier sentence in the conversation (M5), and a receipt line a year
old stays (R2): both wait on a ruling, as `builders/E.md` says.

## What he can say now that was wrong, held or doubled before

What each did before is what that morning's live code (`794a3534`) did on the same line, run side by side with the AI off. Each has lines it must leave alone beside it in the tests (`chat/stress/named`, `again`, `hours`, `fresh`, `sticks`).

1. **It, that and them, with more after it.** "Put that under Work", "take that back to the store", "call him back", said with nothing just before them, were tasks by those names. He is asked what he means.
2. **The name said last.** "Call it Tape Run", right after "buy tape", made a second task called Call the Tape Tape Run. "The name should be Tape Run" was held.
3. **A plain job whose verb the app was never taught.** "Restock the first aid kit" was held. "Map out the spring season" got "Got it · Nothing was saved".
4. **A delete that says where the thing is, or what kind it is.** "Delete Kim Lee from my contacts", "strike buy milk from my list", "remove camp ideas from my notes": no card came up.
5. **Not done after all.** "I never bought the milk", "wait, not yet", right after it was ticked: "Got it", and it stayed ticked.
6. **Numbers off a list he was just shown.** "1 and 3 are done, move 2 to Friday" was held. "Do 2 and 3 tomorrow" was a task called Do 2 and 3.
7. **Once more.** "Same thing next week" after a look at his day was a task called Same Thing. "Another session with Kim on Wednesday" was an event called Another Session with Kim. It is the event itself now: its
   hour, its length, its place and its person, on the new day.
8. **Who has what of whose.** "Marco has my clippers" and "I borrowed Kim's drill" got "Got it · Nothing was saved". They are waited on, and owed.
9. **What a thing waits on, said first.** "If Kim cancels remind me to call Jesse" was cut in two, and the half that was kept had lost its condition.
10. **What he spent, several at once, and the day it was.** "Yesterday I spent 42 on gas and 18 on lunch" filed the lunch under today. "Paid rent 1200 on the 1st" was filed on the 1st to come. "Bought cones for 30 and
    tape for 12" was one purchase. "Paid Marco 40 and Kim 60" got "Got it · Nothing was saved".
11. **Minutes with the word left off, a place for this week only, a note by its name, a reason on the end, sums said out loud.** "Remind me to check the oven in 20" had no hour. "Practice is at the field house
    this week" kept the place as Field House This Week. "Buy milk tomorrow and remind me at 9", with the milk on his list already, made a second one.
12. **What he already did, said with the hour it was at.** "Called the plumber at 4 Friday" went on his calendar for next Friday as Called the Plumber. Eleven of fourteen such lines did. He did it: it is heard, and
    a thing of his that it finishes is finished.
13. **What he arranged is the thing itself.** "Booked dinner with Kim Friday at 7" was an event called Booked Dinner with Kim, and "got practice at 5 Friday" was Got Practice.
14. **Each day with its own hour.** "Practice Mondays at 6 and Wednesdays at 7" was ONE event, Mondays at 6, called Practice Wednesdays at 7. It is two now, each every week at its own hour. So are reminders: "my meds
    at 8 on weekdays and 10 on weekends". In somebody else's words ("tell the parents practice is Mondays at 6 and Wednesdays at 7") the "and" is kept: it was dropped.
15. **The hours a place keeps.** "The gym closes at 9" was an event tonight called Gym Closes. It is a thing to know now, and "the gym closes at 9 tonight" is still tonight.
16. **A note is all of what he said, until he orders something.** "Note: call the printer and buy cones" was two tasks. "Note: field lights are out on court 2" was called Field Lights Are Out on Court.
17. **Time set aside, a list by its own name, six to get up.** "Set aside 2 hours for the report tomorrow" was a task called Set Aside for the Report. "Add chicken to groceries" was a task by that name. "Be up by 6
    Monday" was six in the evening.
18. **Words turned to face the one they go to.** "Ask Marco what he wants to eat" drafted "what you wants to eat?", and "where he is" became "where you're?".
19. **A thought, a no and a miss are not things.** "No calls before 10 tomorrow" was an event called No Calls. "Skipped my meds" was a task.
20. **Taken back or put right in the same breath.** "Tell Marco 8 is better. Nah never mind leave it" drafted "8 is better. leave it.". "Buy two no three cases of water" was a task by that name. "My anniversary is June 12
    and I better not forget it this year" was kept as "My anniversary is June 12 and this year". "Scratch practice Monday, do it Tuesday same time" found nothing by that name; it is a move.
21. **Something still to do, or money in, answered "Got it · Nothing was saved".** "Riverside check finally came in, 1500", "I never got back to the insurance lady about the van", "gotta order more before the season
    starts", "were skipping it". Each is saved now, or held. "I never got back to sleep" is still only heard.
22. **The same thing on two days is in order.** Said on a Saturday, "practice Friday at 6 and Sunday at 2" put the Sunday before the Friday. The games "both at Eastside" are two games at Eastside: it was an event called Both
    at Eastside.
23. **"Later" is no hour, and neither is when he leaves.** "Remind me later to check on Dad" was a reminder called Later to Check on Dad that would never have rung. "Remind me when I get home today to call the bank"
    was told 8:00 AM Has Passed. He is asked, with hours to tap, and none of them has gone by already. "Remind me about it later" was a reminder called It Later.
24. **Everyday names and hours.** "Need milk", with Buy Milk on his list, made a second one. A recital at 7 was seven in the morning. "Three things for Monday. Pay the ref, …" made a fourth task called Three Things.
    "Trash goes out every Sunday night can you remind me" was called Trash Goes Out Can You.

**How much of it was wrong before, on the same scenarios.** The four new families hold 384. That morning's live code got 123 of them right every way they are run, and this round gets all of them. With the AI on, which is
how he has it, the app itself saved 69 of them wrong; most of the rest it handed to the AI, whose answer is not known here. They were written from what was found broken, with the lines to leave alone beside them, so
this is no rate for everyday lines.

## On lines nobody had seen

A Claude agent wrote 120 everyday lines, each with what it means, and opened none of the code, the tests or the records to do it. It was not strictly unaware of the app: this repository's notes are handed to every
agent that starts here, and it said so. They were played before anything was mended from them, and graded by this seat against those meanings.

| | By itself and right | Close | Wrong, or waved off | Not settled |
| --- | --- | --- | --- | --- |
| **AI on** | 30 | 3 | 6 | 81 handed to the AI |
| **AI off** | about 41 | 8 | 25 | 46 held until the AI is back |

What the live model makes of the 81 is not known here: nothing in this round was run against it.

The same lines on the code as it landed, which is no measure any more, because this round was made from them: with the AI off 57 right, 10 close, 3 asked about when the app should have known, 50 held, none saved wrong.
With the AI on it settles 50 by itself, the same way, and hands on 70. The three: "push the reprot to Thursday", "text Jesse Miller the field address wait no email him", and two days of tryouts with their hours said
after both. The next measure needs new lines.

## Found by this round's own gates, before it landed

- **"Pull up Marco's contact" was read as a delete**, and eight more kept answers changed, six of them for the worse. Only the replay of the kept conversations showed it; every new scenario had passed. So that replay
  comes before a new reader is called done, not after.
- **"Email Josh about this Friday" asked "About What Friday?"** The older bench showed it. A day is never a pointing word.
- **"Email Kim about this Friday", said right after the roster went on his list, was saved as Email Kim About the Roster.** The new walk showed it, because its lines follow one another as his do. "This
  Friday" is a day wherever it stands, and so is "that Friday" after "about". "Send that Friday" is still a thing, and when.
- **What the app had read right was handed to the AI all the same.** "1 and 3 are done" worked with the AI off. With it on, as Dave has it, the last check took "numbers" for a word nobody had used, and the line
  waited on the AI. The bench had only ever run its lines with the AI off or out of reach, so nothing showed it: the walk did. Every line of the bench now runs with the AI on and saying nothing as well. Of 1,430
  scenarios run that way the first time, 65 were handed over, and the app had read 52 of them right.
- **What the read-back of the changes found, after every bench had passed.** A rule that takes "and I can't miss it" off the end of his own event took it off a message as well: "tell Marco the game is at 5 and I
  can't miss it" would have gone to Marco without it. No rule that trims his own line touches what he tells somebody, or a note.
- **Two slips only the replay showed.** "45 on gas", third in a list of what he spent, was saved as "45 · $30", and "the plumber is my number one thing this week, I gotta call the tent people first" asked What Day.
- **A short name was never kept** (John and Jon, Kim and Kym, Sara and Sarah), which is the commonest spelling fix there is. It is kept now when every sound of it is the same: Tim and Tom are two people.

## Rules this round leaves

- **A lesson is kept by a file that can never act on one** (`rules/lesson.ts` `Learns`). The conversation learns from a fix; only Smart Paste applies a rule.
- **A number off a list counts as said only when as many things changed** (`certain.ts`).
- **What is paid was paid on a day gone by.** A day to come in the same line is the other thing's. The day he says once, first or last, is for every amount in the line.
- **A word that is in what comes of a line is never a reason to hand the line on** (`certain.ts`, `accounted.ts`): a place in the list when as many things changed, "both" for two of them, "not" for what is open
  again or taken off. What hangs on something that has not happened ("if Kim cancels") stays the AI's, which may know when that will be. A scenario that is the AI's says so with its own `ways`.
- **A place in a list, "it", "the same" and "again" are worked out from what was shown or done just before, or asked about.** None of them is ever a name.
- **What he already did is never on his calendar** (`paste/parts.ts` `HE_DID`, `properName.ts` `HE_DID_IT`), and **what he arranged is called by the thing** (`otherWay.ts` `arranged`).
- **Each day with its own hour is read before anything else about the line** (`paste/parts.ts` `hasOwnHours`), and the same thing again on a named day comes after the one before it (`weekInOrder`).
- **A note is all of what he said until he orders something** (`paste/parts.ts` `A_NOTE`, `HE_ORDERS`). A place's hours are a fact (`otherWay.ts` `keepsHours`).
- **"Got it · Nothing was saved" is never said over money in, or over something still to do** (`alsoHeard.ts` `wantsDone`), in any part of a line.
- **No hour that has gone by is ever one of the hours to tap** (`alsoDoes.ts` `whenThere`).

## Seen, and left as it is

- With the AI off these are held, not read: "2 can wait" and "#2 is a priority" off a list, "put 200 toward the van fund", "do this Friday", "games Saturday at 9 and 11", "bought tape for 12 Friday".
- "If it rains tomorrow move practice to Tuesday" is held on purpose: what hangs on the weather is not done by code.
- "Push the reprot to Thursday", a slip inside one of his own names, is asked about. "Get Kim's contact" is a task.
- "Buy milk and eggs tomorrow" makes a task beside Buy Milk. A film at 6 before a dinner at 7 gives no word of a clash on the receipt.
- "Mias recital" typed with no mark is kept as Mias Recital.

## What was run, on the merged code

- Types: 0 errors. ESLint: 0 errors. `npm run build` with the catalog gate: clean.
- The full suite: 1,518 files, 28,332 passed, 5 skipped, none failed.
- The stress bench, every way it lists (the AI off, out of reach, and on and silent): 1,638 scenarios, 4,489 graded runs, none wrong, 39 right by asking.
- The kept conversations, replayed and read line by line: one older answer changed, for the better, and 22 new ones are kept. The 429 starred ones with the AI on and out of reach: all pass, and ask the AI nothing.
- Every walk of the conversation and the pages it opens at 430 (22 runs): clean. `parity` 30 of 30 light and dark, `chatRebuild` 32 of 32 light and dark, `answerArrives` 15 of 15, `agentIntake` 26 of 26, `searchEasy` 31 of 31.
- The new walk, `sticks.mjs`: 22 of 22 light and dark.

Chromium at 430 with a stand-in account, server and model. **Not** his iPhone, **not** signed in as him, **not** the live model, and nothing of his was read or changed.
