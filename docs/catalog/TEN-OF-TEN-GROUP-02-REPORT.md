# 10/10 Group 02: the front door, landed

24 December 2026. P1. Astra's items 06 to 11, built in her order, each run against her own pass-when line.
The record, item by item, is `docs/catalog/TEN-OF-TEN.md`, "Group 02".

## What Dave gets

- **It knows his real team.** Rename an assistant, add one, revoke one: "Who can do this?" answers from the server, on Home and in the Room. If the list cannot be reached it says so and does not guess.
- **It reads plain talk.** "pls add dinner w sam fri 7", "can you put the dentist on my calendar Tuesday at 3 please", "Finish the monthly report" as a task or as a completion. A change to something that is not on his calendar is never filed as a new event.
- **It asks one short question when a detail matters.** "Coffee with Josh Saturday" gets "What time?" and saves nothing until he answers.
- **One sentence, separate steps.** "Move my session with Kim to 11, let her know and watch for a reply": one summary, each protected step on its own card, and a step that does not happen holds the ones after it.
- **Done means read back.** A change still on the phone says "On This Phone". One the app could not confirm says "Not Confirmed". Undo leaves a newer edit alone and says so.
- **When the AI is out, his words are kept.** Saved with the day and time he said them. When the AI is back, he is shown the day he meant. A day that has passed is never acted on.

## Her pass tests

| Item | Her test | Result |
|---|---|---|
| 06 | Rename, revoke, add, ask "Who can do this?" from Home and Room; unknown when unreachable; a revoked agent gets no context | Pass, in tests. A revoked key is refused on every method (410 and 401). |
| 07 | 200 labelled lines, 95% or better, zero wrong writes, "Finish the monthly report" both ways | 203 lines. AI off: 203 of 203, zero wrong writes. See the limit below. |
| 08 | His rules at execution | Landed earlier at 44ae6b7. |
| 09 | Reject the move: no notice. Allow the move, break mail: "Moved · Message unsent". Retry: once, calendar untouched | Pass. 19 tests. |
| 10 | A write accepted then its reply lost: no duplicate. Record changed before Undo: conflict shown, newer edit kept. A model's claim alone never marks work done | Pass. 8 tests. |
| 11 | AI off at 11:59 PM, "tomorrow morning", back two days later: the day he meant is shown, recovery offered, nothing stale, dropped or doubled | Pass. 10 tests. |

## The honest limit on the 95%

The 203 lines are typed into the real conversation over a small test life and every card is approved.

- AI off: every outcome is the app's own. 203 of 203 as labelled. 112 end in a write, 91 in none.
- AI on: the app finishes 78 lines itself, answers 32 from his records, and hands 93 to the model. In the test the model is a stand-in.
- **How well the live model reads those 93 is not measured.** It cannot be measured from here: no AI key in this workspace, and I cannot sign in as Dave. That number comes from the 14-day test on his account.

## Where his record won over her spec

1. **A message is a draft, never a send.** Her item 09 says "retrying sends once". His record (24 October): a send is never the agent's, it ends in the composer. The step parks a draft and says "Message drafted, not sent".
2. **Clear local requests first** (his pick B, 20 December) over "interpret the whole utterance before shortcuts". A line the app is sure of does not go to the model. A line holding more than one thing still goes whole.
3. **His own typed event is each user's tier** (his ruling, 24 December). In a plan the move runs at once under You're Free and on a card under Ask Me. A new account starts at Ask Me.
4. **A watch for a reply gets its own card.** An unlisted effect under his 18 December approval ruling.

## Proof in the real app

Run in the real app at 390 by 844, typed and tapped, not only in tests. Chromium on Linux is not his iPhone.

- A typed event: card, then "Saved" with a green Done once read back.
- "cancel yoga friday at 6" with no yoga: "I can't find that on your calendar · Nothing changed".
- "coffee with Josh saturday": "What time? · Nothing saved yet"; "9am" brings the card for Sat 9:00 AM.
- A line that needs the AI, with the AI off: "Saved for later · I'll bring it back when the AI is on".
- The three-step plan with a contact made through the app's own Contacts page: summary, Move card, Not Now gives "Not moved · Message unsent · Reply not watched · Nothing changed"; Approve gives the move, the draft, the Watch card, and "Moved · Message drafted, not sent · Watching for the reply".

Found by looking, and fixed before landing: the drafted message wore a green "Done", which read as sent. It now says "Draft for Kim Lee · Not sent". The write-guard law also caught two unguarded writes in the plan; both are guarded.

## Not done

- The plan reads one shape: a calendar change, then a message about it, then a watch. Other combinations go to the model.
- The message is email only. A contact with no email holds the step and says so.
- "On This Phone" stays on a receipt after the change has gone up.
- A saved-for-later line the model runs depends on the model honouring the note that says when it was said.
- None of this has been seen on his phone or with the live model.

## Waiting on Alfred

0094 (a card under Never goes stale). Steps and the verify query are in `docs/catalog/POWER-MATRIX.md`. Still open from before: 0089 to 0093 with their ops files, the web push key pair in Vercel, and `AI_MAX_TOOL_INPUT_BYTES`.

Catalog: checked, one drift found and fixed (the green Done on a draft).
