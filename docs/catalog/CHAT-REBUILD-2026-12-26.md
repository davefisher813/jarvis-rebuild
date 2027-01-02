# The chat, rebuilt (26 and 27 December 2026)

Live on 27 December 2026, build `93292a1`. What landed and how it was checked: `REPORT-2026-12-27-CHAT-REBUILD.md`.

This governs the conversation. Where an older note says something else about how the chat reads, saves, asks, remembers or hands off, this
one is right. The maps beside it: `POWER-MATRIX.md` (what saves at once and what asks), `docs/jarvis-unified/CHAT-TOOLS.md` (what the AI can
reach), `AGENT-GUIDE.md` (how an assistant answers a job he handed over).

## What was ordered

Dave, 26 December 2026, after the chat failed him on his phone:

- "I need the HAiGEN chat to have the same level of intelligence, ability to recall, ability to make suggestions, look back on
  conversations, references, memory, so on and so forth that you have here in Muse."
- "If it can't do what the user is asking, it will tag the agents in. That's the whole point of this."
- On "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30", which was answered
  with an offer to save tasks: "Things like this are just unacceptable these are basic functions of the app ... it's like if I asked you to
  do it why doesn't it feel like that?"
- "I don't want this to be a case by case thing it should be an overall functionality and ability of the app."
- "Build all of it and put it all on the app in one shot."

And the team's agreement of 22 December 2026 on one Ask card, built as it was written down in the order. The Room's own messages from that
day could not be read back; the pieces quoted in the order are the source.

## The rules a later session would otherwise get wrong

1. **Code reads his line first, with the AI on or off, and what it is sure of is done at once.** The model is asked only for what is left.
   So a wrong reading in code is a wrong write whatever the model could have done: a sure reading has to be sure.
2. **A statement is the instruction.** An event, a task, a reminder, a note, money spent, a fact: said, it is saved, with a receipt and Undo.
   Never "want me to do that?", never a task in place of an event, never "I can't".
3. **What it cannot do goes to his agents**, with the whole conversation, says so in the chat, and the answer lands back in the same place.
4. **Never `Got it · Nothing was saved` over something with a day still to come**, and never a thing saved under a name that is only a
   pointing word ("It", "That").
5. **A sentence is never the name of a thing.** If all that can be read is a sentence, it is asked about, not filed.
6. **One record for every ask.** A question, a choice, an approval, a plan, a hand-off, a held line and a suggestion are all marks on one
   message (`provenance`), so they are the same on every device and a finished one is its own receipt.
7. **Every line changed in `everyday.transcript.txt` is read by a person before it is kept.** A wrong line written down there is a wrong
   line kept.

## How a line goes through

`chat/ChatFlow.tsx` `send`, in this order. Each step either answers the line or hands it on.

1. What he types while something is going waits its turn in the same box (`box/saying.ts`). It is drawn the moment he sends it.
2. If it is a reply to an earlier message, that message stands right before it for the reading (`quoted.ts`). Nothing saved is reordered.
3. If a question of the app's is open and this is nothing but its answer, it is the answer (`onlyAnswer.ts`).
4. Files and pictures (`withFiles`): where he said they go, or what they are.
5. A set he logged (`sayASet`), the card that is up answered in words (`saidToCard.ts`), "look back and add ..." (`lookBack.ts`), a line for
   his agents (`team.ts`).
6. **Everything his line holds** (`wholeLine.ts`): the final meaning after a change of mind (`finalMeaning.ts`), a chain where one step stands
   on another (`plan.ts`), one order over several of his things (`manyNamed.ts`), a second half about the first (`sameThing.ts`), or several
   parts (`paste/parts.ts`), each read by itself (`oneThing.ts`).
7. What is sure is done (`asks.ts` to `tools/approval.ts`), what his records can say is said (`askRecords.ts`, `records/`), what his words leave
   open is put to him as something to tap.
8. What is left goes to the model with the whole thread and the tools (`tools/turn.ts`). Out of reach, the line is held and goes again by
   itself (`later.ts`, `useHeld.ts`). Off, or past what the app can do, it goes to his agents (`hand.ts`, `useTeam.ts`).

### His line in plain words, before step 6 (27 and 28 December 2026)

Every reader in this app knows one way of saying a thing. He says it in a hundred. So his line is put into the words the readers know once, in one place and one order (`plainWords.ts`), and
every reader after it gets the benefit. Every part of a longer line goes through the same. What he said stays in the conversation as he said it, and pasted words are never put through it. In this order:

1. `phoneMarks.ts`, `stops.ts`: the marks and the stops the phone puts in by itself. "Remind me, tomorrow, around 7 PM to charge the camera." is one order, not three pieces.
2. `spelled.ts`, `roughTime.ts`, `typos.ts`, `apostrophes.ts`: his shorthand, rough times and slips. "tmrw 5pm w marco" is "tomorrow 5pm with Marco", and "twelve ninety nine a month" is $12.99. A slip is mended only where it
   can be one word: one wrong letter in the app's own long words ("calender", "dentidt"), two letters swapped or one left out of an everyday one ("emial", "somethng"). It was run against 275,000 English words and 5,000
   names, and what is something in itself is left as he typed it. A word with a capital in the middle of a line is a name and is left. An hour said in words is written as an hour by the one reader of spoken times both
   doors share (`paste/spoken.ts` `clocksSaid`): add a way of saying a time there and nowhere else. "At one of the fields" and "switch to one of the others" are no times, and its test holds them.
3. `toThePoint.ts`: what he says on the way to it. "Yeah so I'm gonna be meeting up with Marco and that's tomorrow at 5 so go ahead and put that in there" is "meeting with Marco tomorrow at 5".
4. `pauses.ts`: the pauses he left out go back, where the next words can only begin something new.
5. `otherWay.ts`: the same thing, another way round. "My tasks, delete all of them", "practice at 5 instead of 4", "42 bucks went to gas", "ping me at 9 about the bank", "the 4pm reminder needs to be 5pm", "put lunch with
   Kim on there Friday at noon", "I gotta call the tent people, that's the number one thing".
6. `finalMeaning.ts`: a change of mind. The hour he ends on is the hour, whatever comes after it ("at 6, no wait, 7 tomorrow"), and only one end of a stretch is changed when he puts one end right ("from 4 to 5, no, 5:30").
7. `records/sameAsk.ts`, for a question: matched to the one the answers know. "Who still has to get back to me" is "who am I waiting on". A day named as a holiday is one list, for every reader in the app (`shared/holidays.ts`).

A new way of saying an old thing goes into one of those, as the shape of a sentence and never as one phrase, with lines it must leave alone in its test.

Two rules for whoever adds one:

- **His words are on the screen and saved before any of them is read** (`ChatFlow.send`, held by `chat.test.ts`). Every pattern is made ready the first time it is used, so the first line after the app opens takes the longest: about
  0.8 seconds on the build machine (0.6 before 28 December), and about a tenth of one for the lines after it. Not measured on his iPhone.
- **A pattern has one way to read each thing.** `,\s*` with `\s*` beside it is two ways to read one space. Each comma in a list of days doubled the work, and forty of them never came back (`whenItSays.test.ts`).

### Was all of it read, asked at the very end (28 December 2026)

A reading can be sure of itself and still be of half a line. So what came of a line is held against what he said before any of it is done (`accounted.ts`, `properName.ts`, called last in `wholeLine.ts`):

- **A name that is a piece of what he said is no name.** "Quick Ones Gas Was Fifty One Caleb", "He's Coming", "We Finally Got the Turf It's Monday Nights". Nothing from that line is saved by code: the AI reads the whole
  of it, or it is held as he said it. The same for an order about one of his that could not be read ("the 4pm reminder ..."): it is never made into a new thing.
- **Something he said that no part of the reading used** hands that part to the AI, with what was left out told to it. With nobody to ask, the app's own reading stands and the receipt shows what it holds.
- **With no AI to ask, the app's own reading is looked at the same way** (`stands`). It used to be let through: with the AI off, news that settled one of his own things ("new wipers are on") was answered "Got it". Now it
  is held, and plain talk about a thing ("camp was amazing") is still only talk.
- **A long line is cut where he stopped for breath**, and done by code only where every piece is sure (`inPieces`).
- **He is never waved off** (`alsoHeard.ts` `wantsDone`). "Got it · Nothing was saved" is only for a line that asks for nothing. An answer never says a scrap back to him either (`records/question.ts` `aTopic`).

A new reader does not get round this. Loosen it only with the lines it caught in front of you.

### When the app settles a line by itself (28 December 2026)

On lines nobody here had thought of, what the app was sure of by itself came out right 5 times in 10, and after a round of fixes still only 6 or 7 on lines that were new again. What the AI read came out right 9 times in 10 and
never wrong. A list of what can be wrong with a reading is never finished. So `certain.ts` is a list of what is right with one, and a reading that is not all of it goes to the AI:

- What a thing would be called is words that name one: no "it", no "me", no "because", no day, no stop, no number that counts nothing.
- Every number, day, month and length of time he said is in what comes of the line, as he said it or as what it comes to ("an hour later" is the new hour).
- No word that turns a meaning round is let go of: "not", "only", "except", "just this week", "instead".
- A message reads as something said to them. An answer covers what he asked, "since" and "yet" included. He is asked only for what he did not say.

It is asked last (`wholeLine.ts`), changes nothing by itself, and is asked only when there is an AI to ask. With none, the app's own reading is what there is, and `misread` holds the ones that are plainly a piece of a sentence.

**To loosen it:** a line that need not have gone to the AI costs him a second or two; one that should have gone and did not is done wrong. So loosen it only when the starred conversations in `everyday.transcript.txt` (AI on, the
AI asked nothing; 429 of them on 2 January 2027) say so, and look at what else gets through. **To tighten it:** the same ones must still ask nothing.

Other things settled the same day:

- **A name by ear** (`stems.ts` `soundsLike`): "Carrigan" is Kerrigan when he has a Kerrigan. Five letters or more, every consonant in order, one vowel different at most, and only against what is already his.
- **A place he has is a place** (`wholeLine.ts` `atHisPlace`): "team dinner at Rosie's" is Team Dinner, at Rosie's, when Rosie's is where something on his calendar already is.
- **What he takes off in the same breath is not in the way of what takes its place** (`asks.ts` `clash`).
- **What a purchase was for is kept in the record's `name`, beside where it was (`merchant`)** (`ai/capture.ts`, `update_record` `what_for`). On a line the bank sent, `name` is the bank's own and is never read as his (`tools/recordFields.ts` `wasFor`).

### What the AI is given, and what it may do with his own words (28 December 2026)

- What he has, each with its ref, stands in front of his line when it goes to the AI (`tools/atHand.ts`, `brief.ts`), so a plain change takes no search. What code did from the same line a moment before is told to it, and
  its lists are read again after that. What somebody answered him is there in their own words, as a quote.
- What it asks for is his when the thing, its day, its time and its amount are in his line in any form he could say them (`tools/own.ts`). Since 28 December that takes in how often ("Monday nights"), how much it matters ("the
  number one thing"), that a thing is on or in ("new wipers are on"), what he wants no more of ("stop asking me ..."), and one event he points at by its day and hour. What it added is taken off, and it is told.

### How well this does on words nobody here had thought of

Measured twice on 28 December 2026, on lines written by Claude agents that had not seen the code (they had the project's notes in front of them, as every agent here does), each set kept sealed until the work it measures was
done and scored once, before anything was changed because of it. Claude agents played the model with the app's real prompt and tools. It was not the live connection. The grades are the builder's.

| With the AI | Right | Close, or not found | Asked, or put on a card, when it should have known | Wrong |
|---|---|---|---|---|
| 136 lines, before the app had to show it read all of a line | 118 (87%) | 2 | 5 | 11 (8%) |
| 100 new lines, after | 86 (86%) | 7 | 4 | 3 (3%) |

- About 1 in 7 is still not fully right, and that did not move. What moved is how it misses: 8 in 100 wrong, then 3.
- Every wrong one was the app's own code. Of the 178 lines the AI read in the two sets, none came out wrong: 162 right, 7 close or not found, 9 asked or on a card for nothing.
- Settled by the app alone, of the same 100: the build before, 48, with 19 wrong; after, 29, with 3 wrong. Kept conversations: all 407 there were that day still settled at once with the AI asked nothing.
- With the AI off, of the same 100: about 29 right, 49 held as he said it, 8 close or done in part, 14 wrong or waved off. (Of the 136: about 19, 73 and 44.)

The shapes behind the misses were then fixed, once, as shapes and not as lines. From then on these lines are tests, not a measure. To measure it again, have new ones written by somebody who has not seen the code, and score them
BEFORE anything is changed because of them. The measure before these is in `BATTERY-2026-12-27.md` (sixty lines, no model behind it: about 1 in 8 came out wrong or asked for nothing, and what the AI did with its share was not seen).

### Answers as they are written (27 December 2026)

A reply from the AI is drawn a sentence at a time as it comes (`api/_aiStream.ts`, `ai/streamWire.ts`, `tools/liveWords.ts`, `LiveAnswer.tsx`). Only a whole sentence that will stand is drawn: each goes through
the claim filter first, so "Done, I added it" is never on the screen for a moment when nothing was added. The reply sent at the end is the one that is saved, once. A try that dies takes its words back and is asked again.

## What words are taken to mean

Team calls, inside his settled picks. Each is held by kept conversations.

**The calendar**
- A thing with a day and a clock is an event, saved at once at You're Free, a card at Ask Me. AM or PM left out: the likelier half is saved
  and the other is one tap beside Undo.
- A day and no clock asks "What Time?", with a usual time, All Day, and his own words. A day that is a thing by itself (picture day, a rest
  day, a holiday, a day off, a stay) is saved all day.
- A move or a cancel of one of several puts the choice to him. A repeating one always asks Just This One or Every One, unless his words say.
  A cancel is always a card.
- "Cancel practice tomorrow" with none that day says when the next one is.
- What somebody ELSE said about his calendar ("Kim said practice is cancelled", "Kim wants to move to 11") is a card, You're Free included.

**To do and reminders**
- "Remind me about X tomorrow at 9" where X is on his list rings that task. If X is due later, its due day stays and the reminder is one of
  its own.
- "Remind me to bring the wine" said with a dinner rings an hour before it. "The night before" is 8 PM the night before.
- **"A reminder" is a new one and "the reminder" is one he has** (`paste/remindWords.ts`, 27 December 2026), in whatever order he says it: "set a reminder for 9pm to call
  mom", "add a call mom reminder for 9pm" and "reminder: call mom 9pm" are "remind me at 9pm to call mom"; "set the call mom reminder for 9", "the umpires reminder should go off
  at 8pm" and "remind me to call mom at 9pm instead" move that one. One that is off, has no time or whose day has gone rings the next time that hour comes. None by that name is
  said, and the reminder he asked for is one tap. Before, some of these were saved as calendar events and some went to his agents.
- **"Set the reminder for 10", with no name, is the one just said**, and it keeps its day and how often it comes. "Set a reminder for 10" under one that already rings is
  another, and he is asked of what (`chat/keepThat.ts`).
- **His alarm is one thing** (`hisAlarm`, `alarmsOf`): "set my alarm for 6:30" moves the one he has, "when is my alarm" is answered from it, and with two of them he is asked
  which. A bare hour of an alarm is the morning's, with the evening one a tap on the receipt. It is a reminder with a time: the phone does not ring like a clock.
- **What rings for a thing is turned off and on in any order of words** (`changeWords.ts` `readBell`, read in `oneThing.ts` `quieting` before anything can be taken for a delete): "turn the
  reminder off", "no reminder on that", "don't remind me about practice", "remove the reminder from practice". The thing stays; the receipt says "Reminder Off", with Undo. It works on a task and
  on an event (its alert goes to None). "Delete the reminder" is the reminder itself when it is a reminder, and only its alert when it is an event. "Don't remind me" alone is a way of talking, except right
  under something just done. Before this, "remove the reminder from practice" offered to delete practice.
- **"Dinner with Marco Thursday at 7, no reminder"** is one event with none, and the words are not part of its name.
- **A notice that starts "Reminder:" is not an order** (`notice`): "Reminder: practice moved to 6" asks, Move It or Just Remember It. It used to move his practice.
- **"Leave it" changes nothing.** It used to take back what he had just saved. "Take it off", "take that off my calendar" and "off my plate" are about the thing, never about the last change made to it.
- **A line that opens "on Tuesday" or "at 5 instead" is about what was just saved only when there is nothing else in it** (`justWhen`). "At 5 remind me to call Kim", said after another task, moved that task.
- **"Actually delete the milk task" is an order of its own**, and "actually oat milk" after "add eggs" is one tap: Change It, or Add It Too. A verb with only a pointing word ("print it", "hang it up") is
  asked about, never saved as a task called Print It.
- **"Remind me at 9 that the roster is due Monday"**: 9 is when, and the rest is what he is told, whole.
- "Order more baseballs", "book a plumber": his list or his agents, one tap. "Book THE plumber", "order THE uniforms": his to do, saved.
- What he says he DID ticks what it surely was. If nothing of his matches, it is heard and nothing is made of it.
- "Friday at the latest" is due Friday. "Next week" is that Monday.

**Money**
- A line that opens "remind me" is never a bill. "Pay" and a person, a role or "the ref" is a to-do; "pay Verizon $120" is a bill card.
- An amount with a place or a thing he bought is spending. A price told ("the field is $75 an hour") is a fact. "Marco paid me $40" is money
  in. "Tickets $25" asks: I Spent It, or I Have to Pay It.
- "Paid rent" asks how much. Nothing is ever estimated.

**One line, several things**
- Each is done under its own rule, in the order he said it, with a row and an Undo of its own, and one Undo for all of them.
- Several deletes, or several cancels, are one card with every name on it. The same words to several people are a card for each.
- "It", "her", "them" in a later part is what the line just named.

**Talk**
- Small talk, a passing mood and a bare day are never saved. News that holds a day still to come is never let go.

## The Ask card (`ask.ts`, `asks.ts`, `useAsks.ts`, `AskCard.tsx`, `AskLine.tsx`)

- Four kinds: Question, Choice, Approval, Suggestion. One is open at a time, the newest; the others are one row each. None opens over
  anything and none takes the keyboard.
- **Nothing is drawn while he is talking or typing.** It is in Needs You at once, and comes up in the chat when he stops, or twelve seconds
  after his last key. A card that was open folds to its row and opens again.
- What it says is what will happen: the thing, the slot, who it goes to, and what it bumps into, before the tap. Its day and time can be
  changed on the card; his edit is the version the tap approves.
- After an approval is answered the next one stays a row until he taps it, and a tap within 0.45 seconds of the last is not taken.
- An approval is good for five minutes. After that a tap draws it again from the record as it is now, and what changed is said.
- **A typed or spoken yes answers only the card that was open when he began the line, or the one he replies to.** "Yes, but make it 7" is not
  a yes. Sending a message is still his tap in Messages or the draft.
- Several jobs are a plan: a row for each with its own rule, receipt and Undo; one that depends on another waits, and is blocked and says so
  if that one fails; Try Again repeats only the one that failed.
- What is finished is a receipt in the same place. Undo stands for seven days and puts back only what is still as the app left it.

## What it remembers

- **The whole conversation is searchable, in every chat, weeks back** (`saidBefore.ts`, `records/found.ts`): "what did I tell you about Ryan
  Lem", "when did I say that". The answer is his own words with their day, or "I can't find it".
- **"Look back a few minutes and add the tasks I asked for"** (`lookBack.ts`) is read in code. His own lines in that stretch, what became of
  each, and the ones nothing was made of, read again as they were meant when he said them. What he said no to, or took back, stays out. What
  is there already is not added twice.
- **Facts about his world** are saved when he says them, without being told to (`memory.ts`): people, places, prices, codes, birthdays, how he
  likes things done. A newer word about the same thing changes that record in place; the old words are one Undo away. Forgetting is a card.
- A rule he gives ("never schedule anything before 10") is kept in his words as something it knows; "we decided to go with blue uniforms" is a
  decision, with a day it started and a place it applies. Both are answered from and both are in what the model reads.
- "Actually it's Friday" right after changes the thing just made, not a new one.

## Suggestions (`ideas.ts`, `useIdeas.ts`)

What his assistants raised is put to him here too, ahead of the app's own ideas and by the same rules (`raised.ts`; `AGENT-INTAKE.md`, "Coming in, by any door").

Late tasks, one moved three times, a bill coming due, a follow-up that is due, a clash, a birthday. Each is a record of his with its reason;
nothing is asked of a model and nothing is guessed. One at a time, never while he talks or types, never over a card, never in his quiet
hours, three a day. "Not Now" quiets it for a while by kind; "Fine as It Is" for a month; "Stop" ends that kind and the setting that turns it
back on is where the others are. A dated one speaks again on its day. A tap on a suggestion never approves a delete, a message, money or a
calendar change: it opens that card.

## Handing off (`hand.ts`, `useTeam.ts`)

- What goes: what needs the live world (a booking, prices, the web), anything the app has no way to do, and what he sends to them by name.
- It is a Room post under his own sign-in with the job in his words, why it is theirs, and the whole conversation with it, pictures as links.
- It says what is true and nothing more: on its way, waiting, "Alfred has it" (only on the server's own acknowledgement), needs one thing from
  him (as taps), done, or could not. Nobody awake, nobody connected and the server out of reach each say so, and it goes by itself later, once.
- Take It Back and Add to My Tasks stand beside it until it is done.
- The answer lands under the same line, in the agent's own words, on every device.

## Nothing he says is lost

- A line that could not be answered is held with the reason and goes again by itself: back online, back in the app, the AI back on, and in
  between at growing waits, for a day. After a day it is put to him instead of done.
- A turn that never comes back is let go of after three waits of fifteen seconds and held the same way. A model turn has a limit too.
- A save that meets a dead connection is queued on the phone under the same id, so it lands once.
- The screen drops its own three-second copy before it is told a fresher list has come (`data/store.ts` `tellFresh`). Before that a change made
  on another device could be told to a page that then drew the old list and never looked again. It was so on every list in the app.

## The model, and what it costs

- **The strongest first, and the everyday one last** (`ai/chatModel.ts`): Claude Fable 5.2, then Claude Opus 5.6, then Claude Opus 5.5, then
  `AI_MODEL`. One that turns a request down is passed over for ten minutes and the next one answers. He never hears about it; the server log does.
- `AI_MODEL_CHAT` (one name, or several with commas) takes the list's place. `AI_CHAT_EFFORT` is how hard it thinks (medium). `AI_MAX_CHAT_BYTES`
  is the largest request (4.2 MB).
- **The first two keep a request for 30 days at the provider** and refuse an account set to keep nothing. Opus 5.5 does not need that.
- A request one of them declines is answered by another inside the same call (the provider's own fallback). It is on.
- Prices for a million tokens in and out: Fable 5.2 $8 and $40, Opus 5.6 and 5.5 $4 and $20, the everyday model $3 and $15.
- The conversation is sent so that all but the newest line is the same bytes as last time, and read back at a small part of the price. My
  estimate, not measured: about five to ten cents for an asked turn on Fable, about twenty cents for the first after a break. Most of what he says
  never reaches the model at all.
- The spending limit is his setting and is enforced by the server when `AI_SPEND_CAP=1`. It is off.
- It reads the whole thread, the pictures and the files in it (`pictures.ts`): up to twelve pictures and four PDFs a turn, a PDF up to 600 pages by
  link. A closed area, and anything he has turned off for the AI, is left out of what it is sent, of what it can look up and of old lines too.

## Pictures and files

Where he says a thing goes is read with the AI on or off ("put this in the camp note", "this is my schedule"). With nothing said it is placed by
its name or by what it is, and it says which and why. A receipt is kept and read, and the expense goes up as one card. A PDF of a schedule or a
program now opens on its review page; it ended in "Couldn't Open That Image" before.

## How it looks

Nothing new was invented: the card, the rows and the lines are the app's own (`hg-line`, `hg-choose`, `AlertWords`). A done job is a line with a green
check. A row waiting is a line with its icon. Its own title is not drawn when his line stands right above in the same words. At most one coloured
fact on a line. His lists are named, with their days, up to eight, not counted. Looked at in Chromium at 430, 390 and 320, light and dark.

**The conversation's day turns at five in the morning** (`ChatFlow.tsx`, `dayStart`), as the days he names already do. What was said before today folds into one line, and at
midnight that took what he had written two minutes earlier.

## Needs You, the count and While You Were Away

- A waiting card is one line in Needs You, ahead of what is late, never the page's lead and never handed over. A tap opens the conversation
  with the card in sight. Suggestions are not listed there. The menu's count is the page's own.
- What was done while he was gone is said in groups, one for each thing he asked, newest first, three shown (his picks W1 to W4). "New" is what
  was done more than two minutes after his last word there, or on HAiGEN's own idea. Which he has marked reviewed is kept on the phone.
- One Undo, wherever it stands (`useUndo.ts`): the chat, a receipt, Needs You, What HAiGEN May Do.
- A chat he deletes leaves the bare receipt of what was done, no words.

## How it is held

| What | Where | How to run it |
|---|---|---|
| Duet's fifty lines, Dot's eight, his two events, across midnight and the March clock change, each with the AI on, off and out of reach | `chat/battery.test.tsx` | `npx vitest run src/chat/battery.test.tsx` |
| Everyday talk, a file to be read: what he says, what is written, what he reads back | `chat/everyday.transcript.txt` | `npx vitest run src/chat/everyday` |
| 237 lines labelled by what a person means | `chat/casualLanguage.corpus.txt` | `npx vitest run src/chat/casualLanguage.test.tsx` |
| Every change the chat can make, undone, on the real services | `chat/tools/everyChange.test.ts` | the same |
| Every tool the model has | `chat/tools/everyTool.test.ts` | the same |
| The recorded journeys, the real app at 390, no model: his two events are one of them | `laws/journeys.test.ts` | with `CHROMIUM_PATH` |
| The walk at phone width with a stand-in account, Room and model: 32 checks | `tools/speech/chatRebuild.mjs` | `docs/catalog/SPEECH-2026-12-26.md`, "How to run it again" |

To add a line he said: put it in the transcript under its heading as `> what he says`, run with `EVERYDAY_OUT=<path>`, read what changed, and
copy it over. To see what an old answer says now, the same.

## Item by item

Proven means: the app's own code on its real services, with a scripted model, Room and account. The walk is the real build in Chromium at
phone width. None of it is his iPhone or the live model.

| What was ordered | What it does now | What holds it |
|---|---|---|
| **His two-event sentence** | Both events on Sunday, December 27, 10:30 to 12:30 and 12:30 to 1:30, one receipt, Undo Both, no card, no question, no task, no AI needed | battery (AI on, off, out of reach), walk, a recorded journey at 390 |
| 1 Look back | His exact words from any chat, weeks back; "add the tasks I asked for" finds every one and doubles none | `lookBack.test.ts`, `ChatFlow.lookBack.test.tsx`, battery 49, walk |
| 2 Memory | People, places, prices, birthdays, preferences, decisions, one record for a thing that can only be one way | `memory.test.ts`, `rules.test.tsx`, battery 58 |
| 3 Saves by itself | A date, a fact or a decision said in passing is saved with a receipt | everyday transcript |
| 4 A correction sticks | "Actually it's Friday" changes the thing just made; a newer fact takes the old one's place everywhere | battery 20, 50, 58, `ChatFlow.correction.test.tsx` |
| 5 Strongest model, whole thread, pictures, files | The chain above; the thread, twelve pictures and four PDFs a turn | `ai/chatModel` tests, `thread.test.ts`, `pictures.test.ts`, `ChatFlow.pictures.test.tsx` |
| 6 "That one", "the second task", a change of mind | Worked out from the thread, or put to him as taps; the last meaning is the one done | `itThat.test.ts`, `pointing.test.ts`, battery 18 to 25, everyday transcript |
| 7 Acts, with proof and Undo | Thirty-two tools and the same changes with no AI; every change it can make is undone in a test | `tools/everyChange.test.ts`, `tools/everyTool.test.ts`, `tools/writesReal.test.ts` |
| 8 Several jobs in one ask | A row for each with its own receipt; one failing leaves the rest; what depends on it waits and says so | `asks.test.ts`, `severalThings.test.ts`, `plan.test.tsx`, walk |
| 9 A dropped connection | Held with its reason, sent again by itself, landed once | `later.test.tsx`, `ChatFlow.refused.test.tsx`, `ChatFlow.freeze.test.tsx`, walk |
| 10 The hand-off | The job and the whole conversation go to the Room; on its way, waiting, has it, one question as taps, done; the answer lands under his line | `hand.test.ts`, `ChatFlow.hand.test.tsx`, walk (forced twice: past the app, and out of credit) |
| 11 Suggestions | One at a time from his records with the reason, and what he waved off and why | `ideas.test.ts`, `ChatFlow.ideas.test.tsx` |
| 12 Never in his way | Nothing is drawn while he types or talks; the card is back when he stops; a line he talks past does not answer it | walk (typing, and talking through a scripted microphone), `ChatFlow.ownWords.test.tsx` |
| 13 Phone and computer | The same thread, cards and answers on a second screen; answered on one, it is answered on the other | walk, battery 53, `ChatFlow.needs.test.tsx` |
| The Ask card | The section above | `asks.test.ts`, `AskLine.test.tsx`, `saidToCard.test.ts` |
| The nine domains | Schedule, tasks and reminders, notes and facts, money, records, several jobs, memory, never a dead end, voice as typing | battery and the everyday transcript, each line AI on and off |

## What is not proven, and what waits

- **His iPhone.** Every picture and every walk is Chromium.
- **The live model.** It could not be called from a code seat. Which model answers, how well and at what price is seen in the server log and
  the provider's console, not here. If the provider account keeps nothing for 30 days, Fable 5.2 and Opus 5.6 refuse and Opus 5.5 answers.
- **The Room with real agents.** The hand-off was proven against a stand-in Room. How soon someone answers is theirs (`PING-STATE.md`).
- **Migration 0105** (an open monthly or weekday repeat on an assistant's check-in) is written, proven on a local database, and run live by Alfred on 28 December
  2026 (his report: "Success. No rows returned"; the chat seat cannot read the live database). The chat does not need it.
- Battery lines 31 to 40 ask about his own life. They pass on made-up records; the true answers are his.
- A timer or an alarm is a reminder with a time, not a ringing clock. A reminder at a place asks for an hour, because the app cannot tell where he is.
- An all-day event still reads 12:00 AM on the frozen Today guide. The guide is not touched without his word.
- With the AI off, writing, translating and advice go to his agents when one is connected, and wait when none is.
- The box itself (sending, Stop, Copy, Edit and Resend, Try Again, dictation), pasted blocks, lists, and several days in one line: `CHAT-PARITY-2027-01-02.md`.
- Two readings of a bare clock time changed on purpose: "call mom at 9:15" said at noon is tonight's, and "meet Marco at seven" is read as 7.
- PRODUCT.md, DESIGN.md and SECURITY.md were not in the repository when this was written. They are at its root since 2 January 2027, and the round of that day was read against all three.
