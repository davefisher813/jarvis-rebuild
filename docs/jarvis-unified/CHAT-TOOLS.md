# Chat tools: the model's hands

Dave's chat box order (24 October 2026) made them; his order of 26 December 2026 made them cover everything he can say. The model proposes, the
app acts. This is the map of what exists, so a later session does not rebuild it or loosen it. The code is in `jarvis-app/src/chat/tools/`; how the
conversation itself works is `docs/catalog/CHAT-REBUILD-2026-12-26.md`; what saves at once and what asks is `docs/catalog/POWER-MATRIX.md`.

## Status

Thirty-two tools, on by default (`chat_tools_v1`, `src/substrate/flags.ts`): nine look things up, twenty change something of his, three are for the
conversation itself. Nothing on the menu sends, pays, buys or reaches outside his own records. He turns them off by kind of work, not one by one
(`toolGroups.ts`), in What HAiGEN May Do, Chat Tools. A switch is about what the AI brings him: his own words never wait on one.

**Most lines never get here.** His line is read in code first (`chat/wholeLine.ts`); the model is asked for what is left.

## One turn

```
ChatFlow.askModel             the thread (chat/thread.ts), what the app knows right now, and what of his line is already done
  ├ inHand (atHand.ts)        what he has, in front of his line: his calendar, his open tasks and reminders, what he waits on, his bills, and the records nearest to
  │                           what he said, each with its ref, its day and its hours (brief.ts). What does not fit is counted. What he closed to the AI is not there
  └ useChatTools.run          who may see what, which tools are on
      └ runToolTurn           a plain for loop, at most MAX_STEPS (8) model calls
          ├ AIService.completeTurn   POST /api/ai with tool NAMES, never definitions
          │    └ api/ai.ts           looks each name up in the registry, attaches the definition; the strongest model first (ai/chatModel.ts)
          └ dispatch(call)           the checks, in order; then a lookup, a change, or a question to him
               └ tool_result         bounded JSON, back to the model on the next step
```

The proxy keeps nothing. The app carries the conversation: each step sends the messages so far again, exactly as they were, and only adds to them.
A model that thinks leaves its working sealed in its turn, and the seal holds only while nothing before it has changed (`wire.ts`, `OwnBlock`).

Limits, all in code: 14 lookups a turn, 40 things made a turn, 10 cards a turn, 9,000 bytes for one result, 48,000 for a turn's results.

## The checks (`dispatcher.ts`)

Every no goes back to the model as the call's own result, so it can ask a different way:

1. the name is on the menu and he has not turned its kind off;
2. the turn's budget is not spent;
3. the input passes the tool's own closed schema (`validate.ts`);
4. every field shaped like a ref is a ref a search in this conversation returned, one the thread itself shows (`namedIn`), or one on the list in front of his
   line (`atHand.ts`), so a record cannot be made up or pointed at unseen;
5. a lookup runs; a change is judged against the record as it is now (`propose.ts`) and then takes ONE of three roads, below.

## The three roads to a change

| Road | When | Where it is decided |
|---|---|---|
| **His own words** | The thing, its day, its time and its amount are in his lines, in any form he could say them (`own.ts`; `hisWords.ts` for the words, `saidSo.ts` for a number, a day and an hour, `telling.ts` for whether he is telling or asking), and his setting lets it through | `chat/ownRule.ts` `ruleFor`; done by `runOwnWords`, with a receipt and Undo |
| **His standing grant** | The AI's own idea, on his own task inbox only: add, move, finish. Five uses, thirty days, his 18 December ruling. Never from anything pasted or read off a picture | `freedom.ts`, `limits.ts` |
| **A card** | Everything else, and always: a delete, a cancel, a bill, a subscription, a message to somebody, a decision taken back | `chat/ask.ts`; his tap is the approval, bound to a hash of exactly what the card says, five minutes, one use (`proposals.ts`, `approval.ts`) |

`approval.ts` is the only module that reaches `execute.ts`, and `writeDeps.ts` the only file in the layer that calls a service write. A record that
changed since the card was drawn is not written over: the card is drawn again and says what changed. What the model put on a change that he never said is
taken off, what he did say is saved, and the model is told what was left off (`left_off`), so nothing he said is lost and nothing he did not say is kept. A step that fails puts back the ones before it,
and what could not be put back is said.

## The tools

**Looks up (tier 0)**

| Tool | What it returns |
| --- | --- |
| `search_items` | Hits across his tasks, reminders, events, notes, people, projects, goals, decisions, files, facts, waiting, bills and spending, each with a ref and, in a few words, its day, hours, place, repeat or amount (`about`) |
| `read_document` | One record by its ref, whole up to 6,000 characters: a note's words, an event's fields, a mail, a picture or a PDF as itself |
| `get_schedule` | His events (repeats worked out) and open tasks between two days, at most 31, and what is late when that reaches today |
| `search_email` | Threads from the connected mail. Search only |
| `recall_facts` | What he has told HAiGEN to remember, with the day; what the app only noticed is labelled so |
| `get_activity` | What was done lately, from the conversation's own receipts |
| `check_records` | The app's own answer to a question about his day, money, people or work, worked out in code, the same one he would get himself |
| `search_conversation`, `read_conversation` | His exact words, in every chat, weeks back, and what became of each |

**Changes (tier 1)**

`create_task`, `update_task`, `create_reminder`, `create_event`, `update_event`, `keep_free`, `create_note`, `add_to_note`, `remember`,
`capture_decision`, `log_expense`, `add_bill`, `set_money`, `track_waiting`, `save_contact`, `draft_message`, `start_project`, `update_record`,
`log_health`, `delete_items`. A draft is only ever a draft: he sends it from Messages or the mail draft himself. The exact fields are in
`registry.ts`, which the server reads too.

Since 28 December 2026: an event with a day and no hour comes back to him as one question with likely hours, asked by the app and not by the model (`build.ts` `askTime`);
`create_event` and `create_task` carry a note; `update_record` changes words inside a note (`find`, `put`); `log_expense` says what it was for as well as where
(`what_for`), kept on the record beside where it was, and `update_record` can say it afterwards; a kind of spending only where it is plainly one of his.

**The conversation (tier 1)**

| Tool | What it does |
| --- | --- |
| `offer_choices` | Puts a question to him as two to four taps. What each one means is answered as if he had said it |
| `undo_change` | Takes back something this conversation did, by the same Undo he has |
| `hand_off` | Gives the job to his agents, with the conversation (`chat/hand.ts`) |

## What the model may see

It reads his lists through `sharedDesk.ts`: a kind he has turned off for the AI and an area he has made private are not there, and a list that is
closed is named as not read, never shown as empty. Old lines of the conversation that cite a closed record are left out too (`ai/whatItSees.ts`).
Mail, notes, files and an agent's words are fenced and marked as outside text. None of that is a guarantee, so the wall that matters is the
dispatcher: what a lookup returns is text, and text can approve nothing.

## Words are not receipts

- What is said to be done is drawn by the app from what it did. A claim of a change in the model's own words is taken out, a sentence at a time
  (`turnWords.ts`), and the model is told once to use the tool instead.
- **An answer that ends nowhere is not shown** (`deadEnds.ts`): "I can't", "I don't have a way to", an offer to do what he plainly asked for, or a
  thing claimed and not done. The model is asked once more with what it missed; after that the job goes to his agents.
- A turn that ran out of steps or came back empty is asked again, then handed on or held. He is not told to try again. Nothing is asked again after a change
  that was done, a card, a question in taps or a hand-off: what is on the screen has said it.
- **Where the app had done part of the line already** and the rest turns out to ask for nothing, the model ends with `NOTHING LEFT` (`toolPrompt.ts`). It is never drawn (`liveWords.ts`), and the turn ends on
  the receipts. Where he did ask for more and nothing came back, that is said.
- A question in words is only for where there is nothing to choose from. Anything with likely answers is `offer_choices`.

## Laws and tests

`laws/chatTools.test.ts` holds the roster (a new tool is a decision made there), closed and bounded inputs, no escape hatch (`run_query`, `call_api`),
one place for reads, one for writes, three roads and no fourth, and the list of what always asks. `everyTool.test.ts` puts every tool through the real
services and takes it back; `everyChange.test.ts` does the same for every change; `asItStands.test.ts` holds a card to the record as it is;
`own.test.ts` and `saidSo.test.ts` hold what counts as his words; `atHand.test.ts` what stands in front of his line; `deadEnds.test.ts` holds what may never be shown.

## Not built, on purpose

- **Sending, paying, buying, booking.** Nothing in the app can. A send is his tap; the rest goes to his agents, who need his yes too.
- **The web for the model.** Live facts go to his agents.
- **The model's raw words.** Answers arrive as they are written (27 December 2026, `api/_aiStream.ts`, `liveWords.ts`), a whole sentence at a time, each checked for a
  false "done" before it is drawn.
