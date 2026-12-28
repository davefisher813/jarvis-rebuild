# Every message action, and the 34-line list (Dave through Alfred, 26 December 2026)

The order, in substance: "he wants edit options on messages, and all options like that, every user friendly feature everyone wishes
they had at all times. He said build it and execute it, and no approval from him is needed." Alfred's list has 34 lines. This is the
record of each line: built here, already in the app, or waiting, with the reason. Where a line fights a signed pick, the pick governs
and the line waits.

Proven in Chromium at 430, light and dark, with a stand-in account and a scripted model (`tools/speech/messageMenu.mjs`), and in jsdom
(`chat/ChatFlow.messageMenu.test.tsx`, `hub/roomMessageMenu.test.tsx`). NOT on his iPhone, NOT signed in as him, NOT against the live model.

## How it is built

- **One menu** (`chat/MessageMenu.tsx`, `useMessageMenu`), behind the hold and the button a message already had. The first sheet is his
  reactions, then Reply, Copy, Edit (his own), Try Again (the newest answer), Star, Remind Me, Make a Task, Log It, More. More holds
  Select Text, Edit and Resend, Pin to Top, Forward, Read Aloud, Translate, Make a Note, Make an Event, Share as Text, Share as a
  Picture, Search This Conversation, Delete.
- **His marks ride on the message** (`ChatMessageData`: `edited`, `reply`, `star`, `pin`, `react`, `fwd`), so they sync like the message.
  None is sent to the model except the reply's quote, which is told as a quote (`chat/replyTo.ts` `replyForModel`).
- **The conversation's tools** (`chat/ConversationTools.tsx`, `chat/chatTools.ts`): search, jump to a date, starred messages, pinned
  messages, and the one pinned line.
- **A Room message has the same menu, less what the Room's record cannot take** (`hub/RoomScreen.tsx` `RoomLine`, `room` option).

## The 34 lines

| # | Line | State |
|---|------|-------|
| 1 | Edit your own message, with an "edited" mark | **Built.** Edit changes his words where they stand and says Edited; Undo puts them back exactly. It asks nothing again (Edit and Resend does). Room: waits, the Room's record is append-only on the server. |
| 2 | Delete a message, into the 30 day Trash | **Built.** Asks once (M050: "Confirm > Move to trash > Restore available"), then Trash with Undo on the spot; Trash page restores it under its own id. Room: waits, same reason as 1. |
| 3 | Copy, whole and part | **Built.** Copy, and Select Text (the words, selectable, Copy Selection). |
| 4 | Reply quoting it | **Built.** Named above the box, carried on the line, drawn over the answer, told to the model as a quote. Room: a quote at the head of his own box. |
| 5 | React with an emoji | **Built** in his conversations (six, on the first sheet; a tap on the chip takes it off). Room: waits (no place in the server's record). |
| 6 | Pin to the top | **Built, and flagged.** One line at the top of the conversation, only when he pins. It sits close to the 23 December redesign ("nothing is stacked on it"); it is his later word and his own act. If he calls it stacking, take `ConversationTools`' pinned line out. |
| 7 | Star; starred in one place | **Built.** Starred Messages lists every chat's, newest first. |
| 8 | Forward | **Built.** To another of his conversations, to the Room's box as a draft he sends himself, or to a person through the phone's share sheet. Nothing here sends anything to anyone. |
| 9 | Read it aloud | **Built.** Every message, with Stop. |
| 10 | Translate | **Built.** Asks the AI, shows the words, saves nothing; with the AI off it says so. Not proven against the live model. |
| 11 | Remind me about this | **Built.** In an Hour, This Evening, Tomorrow Morning, or a day and time; a day in his words ("on friday") is read. A past time is refused in words. |
| 12 | Task, note or event in one tap | **Built.** Task and note are one tap with a receipt and Undo. An event asks for its day and time (an event is never made without both) and says when the time is taken. Log It stays where it was. |
| 13 | Share or export as text or a picture | **Built.** The picture is drawn on the phone in the page's own colours. |
| 14 | Search inside the conversation | **Built.** As he types; one slip forgiven and said ("Nothing Matched Exactly. These Are Close."). |
| 15 | Jump to a date | **Built.** A day picker and the days that hold something, with counts. |
| 16 | Mark a conversation unread | **Built for a chat of his own** (a word on its line in the menu until he opens it; kept on the phone per account). The main conversation is where the app opens and has no line to wear it. The Room has its own unread count from the server. |
| 17 | Mute a conversation | **Already there for the Room, by kind:** Needs You, alerts, Messages: Buzz or Quiet (0099). His own HAiGEN chats send no alerts, so there is nothing to mute. A per-conversation switch inside the Room is NOT built. |
| 18 | Stop an answer; edit the question and send again | **Already there** (Stop while it thinks; Edit and Resend). |
| 19 | Answers word by word; every answer can be copied | Copy: **already there.** Word by word: **built on 27 December 2026** (see the second table, line 19). |
| 20 | Undo for everything; no "are you sure" where Undo exists | Undo: **built on every new action here.** The delete still asks once: M050 is his signed pick and governs. |
| 21 | Drafts survive | **Already there** (the box per account and conversation; task, reminder, event, goal, bill and more through `shared/draftStore.ts`). |
| 22 | Swipe a row; hold for more | **Already there.** |
| 23 | Pull down to refresh | **Already there** for every list (`shared/useTouchMoves.ts`); **the Room now hears it too.** |
| 24 | Full offline use | **Already there** for his records (read, add, sync later, "as of"). The Room needs the server and says so. |
| 25 | Reopen where you left off | **Waits.** The 23 December redesign opens the app on the conversation. Half typed words are kept. |
| 26 | Tap the top to jump to the top | **Already there** (27 December sweep). |
| 27 | A notification opens the exact thing | **Already there** to the place (`push/usePhonePings.ts`). To the exact message: waits on the ping carrying its id (server). |
| 28 | Search Everything forgives typos, recent searches, a next step | **Already there.** |
| 29 | Every tap answers at once; a double tap never does it twice | **Built into the form sheet:** a save that hands back its promise holds the button until it lands (`shared/FormSheet.tsx`). The new sheets and the Decision sheet use it; a sheet that hands back nothing is as it was. |
| 30 | Alerts off by kind; quiet hours | **Already there** (0096, 0099). |
| 31 | Light and dark; text size; VoiceOver; Reduce Motion | **Already there**, held by the route and state walk. Every new control here has a name and is reachable by keyboard. |
| 32 | Export everything in one file | **Already there** (Take Your Data; the conversation is in it as words). His stars, pins and reactions are NOT said in that file yet. |
| 33 | Dates, times and zones across travel | **Partly there** (clashes in real instants, `schedule/reality.ts`). A full travel pass is NOT done. |
| 34 | Changes show on the other device in seconds | **Already there** for his records; **the conversation now hears it too** (`useFreshLists` in `ChatFlow`). A delete from the other device needs migration 0034's setting, as before. |

## The second build (27 December 2026, evening): what waited is built

Dave, through Alfred: "I want them all with a builder right now and I want them all to go directly into the app." Each line below was
"waits" in the table above. The table is left as the first build's record; this section is what is true now.

| # | Line | Now |
|---|------|-----|
| 1, 2 | Edit and delete in the Room | **Built, the Room's way.** The record stays append-only. His edit shows at once with Edited and, once Undo has left the screen, is posted as a `correction` in reply to the first; a delete asks once, the line goes with Undo, and a `cancellation` is posted after. Neither is drawn as a line of its own. Undo before the post un-sends. A Room that cannot take it says so on the line with Try Again and Leave It; a plain post is never made in its place. **Needs `room_say` (0107) live**: until then every edit and delete in the Room says "The Room Cannot Take That Yet". `hub/roomEdits.ts`, `hub/roomLine.tsx`. |
| 5, 6, 7 | React, pin, star in the Room | **Built, on the phone** (`hub/roomMarks.ts`, `jarvis.room.marks.v1:<account>`). The server's record has no place for them, so they do not travel to his other devices. A Room star is in Starred Messages with the rest; a pin is one line at the top of the Room. |
| 17 | Mute one assistant | **Built** (`hub/roomQuiet.ts`, migration 0106): Quiet This Assistant under More on its message, and on its page on the Hub. Its messages still arrive and count; the phone is not buzzed for them. A question, a request and trouble still ring. Drawn only once the server says it reads the list, so **nothing shows until 0106 is run.** It quiets every seat on that connection. |
| 19 | Answers word by word | **In the app since 27 December 2026**, built again on the rebuilt chat's own path (`api/_aiStream.ts`, `ai/streamWire.ts`, `chat/tools/liveWords.ts`): whole sentences only, each through the claim filter, the strongest model first, the money settled on the reply sent last. Proven in Chromium with a scripted model (`tools/speech/answerArrives.mjs`, 15 checks), not against the live model. What stood here before: it was built and tested on the chat's old server path (commit d09d0810: whole sentences only, each through the claim filter, the money settled by the same lines). The same day the rebuilt chat landed on main and remade that path (the strongest model first, fall-backs, a reply held open past 14 s). Streaming was held out of the merge rather than laid over a path it was not written for. It has to be built again on `ai/chatModel.ts` and `api/ai.ts` as they now stand. |
| 25 | Reopen where he left off | **Built around the redesign** (`shell/lastPlace.ts`): only on a return inside 30 minutes, to a place other than the main conversation, and never over a destination he asked for (an alert, a link). Past that it opens on the conversation, as the 23 December redesign says. |
| 27 | A notification opens the exact thing | **Built** (`push/pingTarget.ts`, `push/pingOwed.ts`, `public/sw.js`): the message in the Room, marked; a question or a request's own sheet; trouble at its line on Needs You. A thing that is gone opens its place and says so once. No migration. **No real push to a real phone was seen.** |
| 32 | Marks in Take Your Data | **Built**: stars, pins, reactions, Edited and a reply's quote sit under their message, and one Starred Messages list. |
| 2 | A trashed message's file | **Built** (`data/trash.ts`): the file is removed only when the message ages out or is deleted for good; Restore and Undo keep it. |
| 13 | The Latest pill over a toast | **Built** (`laws/latestOverToast.test.ts`): the pill stands 8 above any toast. |
| 33 | Travel | **Built** (`schedule/eventClock.ts`, `travel/`): a timed event is one instant, shown on the clock the phone is on; all-day events, due dates and reminders stay on their day; one line on Needs You says the zone changed. Identity while the phone is in the zone his calendar was written in. **Not fixed:** a repeating event reads an hour off, seen from another zone, in the weeks the two zones change clocks on different nights. |

Walks added: `tools/speech/nothingLost.mjs` (drafts across reload and switch, a refused save returns his words), `tools/speech/pingExact.mjs`,
`tools/speech/comeBack.mjs`. All Chromium at 430 with a stand-in server, light and dark. NOT his iPhone, NOT the live model, NOT signed in live.

## Things a future session would get wrong

- **Delete of one message is soft; delete of a whole chat is hard.** `chat_message` is not in `TRASH_TYPES` on purpose: `deleteThread` and
  `clearAll` stay as they were. One message goes through `ChatService.remove` and `TrashService.keep` by hand.
- **Files of a deleted message** are dropped only by Delete Forever (`ChatService.forget`). One that ages out of the Trash after 30 days
  leaves its file in storage. Not cleaned up yet.
- **Icons come from `shared/icons.tsx`.** A chat file may not import an icon package (the consistency law).
- **Two faults the walk found in the conversation itself, both mended here.** With Earlier Conversation open, a blank stretch as tall as
  those days sat under the last line (today's part kept the whole page as its least height): `shell.css`, the rule under `.chat-earlier`.
  And a jump to an older line was pulled back to the foot some of the time, because the conversation holds itself at its foot until a
  scroll event says he left and the browser sends that a frame late: the jump says it at once (`ConversationTools`, `dispatchEvent`).
- **The pinned line is outside the thread on purpose.** The thread is a scroll box of its own that never scrolls, so a sticky line inside it
  slid away with the page. The first walk only scrolled 48 points and called that "stays"; the walk now scrolls a long page to its foot
  and reads the line still at the top (`pinAtFoot`).
- **No card flashes for his own inbox task.** The proposal is open for an instant before the own-words save lands, and its card was drawn
  for that instant on main too. Two older tests tapped that card and passed only by catching it; they now hold "no card, ever"
  (`ChatFlow.tools.test.tsx`, `ChatFlow.speech.test.tsx`). Since the chat was rebuilt the same day there is no such instant: what he may have at once
  is done first and written down as done (`asks.ts`).
- **A reply steers what his words mean** (27 December 2026, `chat/quoted.ts`). "Make it Saturday" answered to this morning's receipt changes that
  thing, "yes" answered to a card is that card's yes, and a reply to an assistant's line goes back to that assistant with the line quoted.
- **The jump moves only the page.** `scrollIntoView` slid the whole conversation out of its frame in the real app; `ConversationTools`
  sets `.app-scroll`'s own `scrollTop`.
- **A sheet action that goes on inside the same sheet says `stay`** (`RowAction.stay`), or the sheet closes under it (Translate did).
- **A dim Save still takes the tap.** A sheet checks what it would save in its own `onSave`.
