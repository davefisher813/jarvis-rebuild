# His selections, into the app (29 December 2026)

Dave, 29 December 2026: "PUT MY SELECTIONS IN THE APP NOW. ... every pick and ruling Dave has already made that is not yet live in HAiGEN
goes in, in one shot ... If a pick truly cannot go in, name it and the concrete reason in your one closing report, do not stall the rest
on it."

This is what went in, what could not, and why. It was built from the record in this repository: `PICK-LEDGER.md`, the catalog records and
`CLAUDE.md`. The 264 picks' own file (`HAiGEN-selections.json`) is not in the repository, and of "the five calls" only one is written
down here. PRODUCT.md, DESIGN.md and SECURITY.md are not in the repository either.

## How the gap was found

Every pick the ledger lists as built with a part missing, every record's "not built" list, and every page still on the debt list
(`core/exceptions.ts` `NOT_MOVED`) was read against the code. Each was put in one of five piles: can be built in the app now; needs the
server; needs the iPhone app; needs something of his; was never his pick. Only the first pile can ship from a code seat.

## Built in this landing

- **A contact is read in the one sheet first** (detail B). On Contacts and on an area's page a tap on a person opens the reading sheet,
  with Close, Edit and Ask HAiGEN About This. Edit goes on to the contact's own page. It was the last kind that opened its own page.
- **A time zone on an event he makes himself** (fine:37, "Local with event zone if different"). The event sheet has a Time Zone row under
  Place: "Same as Yours" or a place. The time on the sheet stays his own clock's; the event's page says the other clock beside his.
  Saved from every screen that opens the sheet (Schedule, Full Day, an area's page, a schedule import, a meeting found in mail).
- **A locked screen says the kind of thing, never his words, for pings the server sends too** (fine:52). Until now only alerts the phone
  scheduled for itself kept to it; a message from an assistant showed the assistant's name and the message. The phone's worker now swaps
  those for "New Message" and "Open HAiGEN to See It" unless he has turned on Show Titles and Names. The alert is always shown, under the
  same tag, landing in the same place, and its arrival is still reported. A phone picks this up the first time the app is opened after
  the update, because the switch has to be left where the worker can read it.
- **Pending on an old task bill and on a saving goal** (M096, fine:48).
- **A saving goal's bar is not drawn while amounts are hidden** (fine:88), on Finances and on the goal's page.
- **The Briefing names a goal's next step**, as it already did for a project (Strong Heads: "Moving names the next step").
- **Three pages moved onto the signed look** (D3 A, D4 A, D5 B) and came off the debt list: the admin page and the two pages a visitor
  sees (book a time, cancel a booking). The debt list is four groups now, and Full Day is still first by name.
- **Words that pointed at a Settings that no longer holds the thing**: "AI is turned off in AI Control", "The Numbers Behind These Live in
  Learning Lab", "When It Interrupts You Says What Else Still Rings".
- The meeting sheet opened from mail now loads and saves the event's reminder and zone. Both rows were on the sheet and neither was
  written from there.

## Could not go in, and the concrete reason

**The database is not reachable from a code seat.** Each of these is written, tested against a local database and in the repository. It
goes live when the migration is run in the database's own editor, which is Alfred's:

- 0102 (a build says it is a build; Start a Build per assistant). 0103 (his own message is not counted against its chain). 0104 (a
  hand-over is a page). 0097 and 0101 (a wake held back says so). 0105 (an answered weekly thing comes up again). 0106 (Quiet This Assistant). 0107 with `ops/named_doors.sql` and
  `ops/knock_kick.sql` (a door per named agent).
- `ops/build_free_on.sql` is run only on his own order, never from a report.

**Needs server work that does not exist yet:** the 07:00 digest (K1 to K5); receipts and reviewed marks across devices (G2, W1); a timed
purge (M5, R2); the alternative on an approval (M076); coach and client live sharing, fine:75, fine:95, M081 with a real second person;
passkeys (fine:49, sign-in configuration); a guest moving their own booking (fine:81); an interrupt ping with the app shut; a tracker in
the conversation or on Projects; Room stars, pins and reactions across devices; a price or reset date on Your Subscription (there is no
payment provider).

**Needs the iPhone app, not the web app:** the phone's own text size (fine:4), Face ID (fine:51), an event reminder that rings
(fine:53), share to HAiGEN, the keyboard's one bar (option 3).

**Needs something only he has:** lesson B needs his demo videos. The layouts behind M037 to M047 are only in the export file, which is
not here. Doors for Dot, Alfred and Astra each need what `NAMED-DOORS-2026-12-27.md` says. The emailed sign-in code waits on the sign-in
email's template carrying the code.

**In the app, not built, with the reason:**

- M090, Missed on a plan of several weeks: it needs a rule for which week today is, which nobody has given, and the training pages are
  Duet's.
- fine:96, an AI action on one private item: whether his tap on that one item is his leave to send it has not been ruled.
- M1, "separate conversations" read as thirty minutes apart: a correction carries no chat id; changing that changes a stored record.
- M050, links a restore does not put back: not sized or tested, so not claimed.
- Pending on a set-aside: set-asides are entries inside the profile record, not rows that save by themselves.
- Pending on the day card's rows: they are inside the frozen guide.

## Not built, because they are not his selections

F7 and D6 to D12. The thirteen items listed for his word on 28 December. The six E-list items he ruled out. Duet's inner calls. The
catalog's C1 to C9 and R7. A build approved with no tap. Keep the Mic Ready on by default, and sending on silence.

## How it was checked

Unit tests for each change, the full suite, the build, and the walks at 430 in Chromium with a stand-in database: `tools/speech/selections.mjs`
(8 checks, light and dark: a contact's sheet, Edit on to its page, the Time Zone row, the zone saved on the event), beside `easy.mjs`,
`sample.mjs` and `searchEasy.mjs`. The live check is
signed out only: the live site cannot be signed into from a code seat. Not his iPhone. The lock screen change was proven by loading the
worker's own file with a fake phone around it, not on a locked iPhone.
