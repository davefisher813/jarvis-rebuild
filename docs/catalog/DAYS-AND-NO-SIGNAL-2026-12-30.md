# A day it can't read, and no signal (Duet, 30 December 2026)

Found by a stress test of the chat: 212 made-up scenarios and 42 ways to say a day, on a separate copy with made-up records and a scripted AI. No real record, account or live service was used.
Right before: 123 of 212 (72 of 136 and 51 of 76). Right with these two changes: 137 (73 and 64). None that was right became wrong. The rest of the failures are lists, "add them all", corrections, the app killed
in the middle of a save, clock changes and ends past midnight. They are not in this change.

## 1. A day it can't read is never saved as another day

"Dinner with Kim New Year's Day at 6pm", said December 29, was saved for December 30, and the receipt said Saved. The time was read, the day was not, and a line with a time and no day is today or tomorrow.

- `shared/holidays.ts` works the named days out for any year (it was a list inside one screen). A holiday, the day after or before it, "5 January" and "the first Monday in February" are read by `paste/when.ts`.
- `paste/noDay.ts` finds the words that name a day the reader could not date, and says why: `never` (February 29, 2027), `past` ("yesterday"), `open` ("next month", "in June"). A line that has one is never given a day of the app's own.
- For an event he is asked "What Day?" in the chat, with his own sentence ready to finish. A task keeps his words and has no date.
- A date gone by 45 days or less is two days (the one just gone, and next year's), and he picks. "New Year's" alone is two days, the Eve and the Day.
- A question asked before midnight and answered after means the day he meant when he said it.
- The model's day for such a line is not used. The mail reader uses the same words.

Still open: "today at 3pm" said at 5 PM; times that do not exist or come twice when the clocks change; an event that ends after midnight.

## 2. No signal is never "gone"

The signal drops and he says "I called the plumber": the answer was "That task is gone · Nothing was changed". The app looks the record up first, the look failed, and a failed look was read as no record.

- `CachedAdapter.read`: with no network, one record is answered from the phone's own copy. No copy is an error, never null. What the server refused is still its answer.
- `chat/tools/carryOut.ts`: a look that failed says "Couldn't Reach It · Nothing Was Changed". "Gone" is said only when the server says so.
- `chat/later.ts`: a line held for the network or a busy server goes by itself with the AI off too. Only a line held for the AI waits for the AI.
- `chat/heldSince.ts`: a held line never wins over what was done since. If what it would change was written after he said it, he gets a card, as the record stands now.

Not covered: the app killed in the middle of a save.

## Proof

`paste/noDay.test.ts`, `shared/holidays.test.ts`, `chat/battery.days.test.tsx`, `chat/battery.signal.test.tsx`, `chat/heldSince.test.ts`, `data/CachedAdapter.offline.test.ts`.
