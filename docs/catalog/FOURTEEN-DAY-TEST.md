# The 14-day usefulness test

10/10 item 31, Astra's launch bar. Internal. Not started.

Her words: "Run the assistant alongside Dave's real day for two weeks. Compare to a baseline week. Review unresolved commitments,
corrections, interruptions and retrieval misses once a day with a human. Use a separate test set for rare failures. Keep this
scorecard internal." The pass: "Across at least 100 real requests, target 95% correct without repair ... Zero unreported misses,
unauthorized effects, lost drafts or false completions. At least 90% of interruptions judged worth it. Report raw counts and every
exception."

## Why it has not started

It measures his real days on the live app, and three things it counts do not exist live yet:

1. Pings to his phone and their receipts (0092, the key pair). Without them "interruptions judged worth it" has nothing to judge.
2. The intake at check-in (0093). Without it no assistant brings him his day.
3. The send trace (0091). Without it a lost or late send is not recorded.

The start is his word. It is the one call in group 06 that is his, and it goes to him through Alfred once the migrations are live.

## What is counted, and from where

Raw counts only. No score, no grade, no percentage that is not two of these counts divided.

| Count | Source | Who judges |
| --- | --- | --- |
| Requests he made | His lines in the main conversation and the Room, per day | Counted |
| Correct without repair | A request with no correction, Undo, Try Again or re-ask after it inside ten minutes | A person, reading the thread |
| Corrections | "No, ...", "I meant ...", "Actually ..." lines, and Undo taps on a receipt | Counted, then read |
| Unresolved commitments | Open Waiting records, his tasks with a person, assistants' work items, past their day | Counted from `chat/commitments.ts` |
| Retrieval misses | A find that named nothing, or the wrong thing, followed by him finding it another way | A person |
| Interruptions | Every ping with status `got` (0092's ledger) | Dave, one tap each: worth it or not |
| Unreported misses | Anything late, lost or wrong that the app did not say | A person, daily |
| Unauthorized effects | Any change with no approval, grant or his own hands behind it | The audit trail and the work ledger |
| Lost drafts | Words typed and not found again | Dave says so |
| False completions | "Done" on something not done | The proof on the record (`proofOf`, 0086) |

## The day

Once a day one person (Alfred, or whoever he names) reads the day's thread and the counts above and writes one line per
exception: what happened, what the app said, what was true. Every exception is listed. A day with no review is recorded as not
reviewed, never as clean.

## The baseline week

The week before the start, counted the same way with no changes shipped to the front door, so the two weeks have something to
stand against.

## The rare-failure set

Not his real days. The recorded journeys (`jarvis-app/src/laws/journeys.test.ts`) and the 93 live-model lines, run on every
change. They cover denied, ambiguous, offline, interrupted and malicious input, which two ordinary weeks may never produce.

## What the report holds

Sample size, every count, every exception, every day not reviewed and every count that could not be observed. Nothing rounded up.
