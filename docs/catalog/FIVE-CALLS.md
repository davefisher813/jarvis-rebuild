# The five calls (reconstructed 29 December 2026)

Dave's order of 28 December 2026: reconstruct "the five calls" into the repository from the catalog records held, "and name plainly
any part no record supports."

This file holds only what a record in this repository says. It does not guess.

## What the records say the five calls are

- They are dated **21 December 2026**.
- They are Dave's, relayed, and "confirmed by Alfred in the Room" (`HAiGEN-Approval-Ruling.md`).
- No record in this repository lists five calls, numbers them, or says where one ends and the next begins.
- The Room's own messages are not in this repository. `CHAT-REBUILD-2026-12-26.md` says of the Room on 22 December: "The Room's own
  messages from that day could not be read back".
- `PICK-LEDGER.md` (23 December) and `SELECTIONS-2026-12-29.md` both say only one of the five is written down here.

Three statements are tied to the five calls by name. They are set out below as A, B and C. The letters are this file's. They are not
call numbers.

## A. His own calendar instruction is done at once

- **Date of the call:** 21 December 2026.
- **The record's words** (a relay, not a quote of Dave): "The same day he was also relayed (his five calls of 21 December, confirmed by
  Alfred in the Room) as settling moves: his own spoken or typed calendar instruction, add or move, is done at once with a receipt
  and Undo."
- **Source:** `docs/catalog/HAiGEN-Approval-Ruling.md`, "Amended 22 December 2026: his own events". Written 22 December 2026.
- **Also:** `docs/catalog/PICK-LEDGER.md`: "Of 'the five calls' the repo holds only one (his own calendar add or move saves at once,
  IN)". A code comment in `jarvis-app/src/chat/battery.test.kit.tsx`: "his ruling of the five calls: his own events save right away".
- **His own quoted words in the same record** are his answer to a separate question in the app that day, "Save Events Right Away".
  The record does not say those three words are one of the five calls.

This is the one call a catalog record supports.

## B. His own words save tasks, notes, reminders and Waiting items at once

- **Date of the call:** 21 December 2026.
- **The words as the record quotes them:** "his own words save tasks, notes, reminders and Waiting items at once".
- **Source that is in the repository today:** a code comment in `jarvis-app/src/chat/capturePlan.test.tsx`: "His later word
  (26 December 2026; his five calls of 21 December: \"his own words save tasks, notes, reminders and Waiting items at once\")."
- **Source in git history only:** `docs/catalog/POWER-MATRIX.md` as it stood from 26 December 2026 (commit `ddd956b8`) until it was
  rewritten on 27 December 2026 (commit `17e7692f`). It quoted the order through Alfred as resting "on his five calls of 21 December".
- **What is not known:** whether this is a call of its own or part of another. No catalog record that is in the repository today ties
  these words to the five calls.

## C. What still takes a card

- **Date of the call:** 21 December 2026.
- **The words as the record quotes them:** "Cards are only for delete, contacting someone, spending, and agent-proposed calendar
  events".
- **Source, git history only:** the same passage of `docs/catalog/POWER-MATRIX.md` (commit `ddd956b8`, 26 December 2026), where these
  words follow B inside one pair of quotation marks. The passage was removed on 27 December 2026 (commit `17e7692f`).
- **What is not known:** whether this is a call of its own or the second half of B.

## The calls no record supports

A, B and C are at most three calls and may be fewer. So at least two of the five have no record. For each of those:

- Not in any record in this repository.
- Not in any record in this repository.

If B and C are parts of one call, a third is missing too. If all three statements belong to one call, a fourth is. Each of those would
also be: Not in any record in this repository.

## A nearby record that is not labelled as the five calls

`docs/catalog/POWER-MATRIX.md`, as it stands today, gives "His settled tiers, as the order for the rebuilt chat gives them": "his own
words save tasks, notes, reminders, paid expenses and Waiting items at once, and his own calendar events save directly;
agent-proposed events, delete, contacting someone and spending take the approval card." It does not name the five calls or their
date, so it is not counted above.

## How this was searched

- Every file in the repository for "five calls", "5 calls", "four calls" and "the calls".
- `git log --all --oneline | grep -i call`.
- `git log --all -S"five calls" --oneline`, and each commit it returned was read at the lines that matched.
- Every commit message for "five calls".
- `docs/`, `CLAUDE.md`, `ALFRED-ORDERS.md` and the catalog JSON files for "21 December", "2026-12-21" and "Dec 21".

The other matches for "five calls" in the code are about batching (a pass that makes five calls) and are not his calls.

## What would close this

Alfred's message in the Room that confirmed the five calls, or Dave saying them again. Neither is in this repository.
