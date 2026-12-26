# Click timings, every page in the menu (26 December 2026)

The click sweep owed HAiGEN's per-screen timings. These are all 51 pages, on the build that is live (`109490f`).

**What this is and is not.** The live app sits behind sign-in, there is no test account, and none may be made without Dave's word. So these are
the same build, served here with the demo's records, in Chromium at 430 wide. They time the app's own work after a tap. They do not time his
network, his real records or his iPhone. The slowed column holds the processor to a quarter of its speed, which is nearer a phone than this
machine is. On the live site itself only the signed-out page can be reached: it opens at 430 with no error and no sideways scroll on `109490f`,
and its load numbers are in `RELEASE-NUMBERS.md`.

**How.** From the tap on the menu line to the first frame that shows the new page's words (first), and to the last change on that page
(settled). Three runs each, the middle one shown. Milliseconds. `jarvis-app/tools/click-timings.mjs` runs it again.

| | Middle page | 9 in 10 under | Slowest |
| --- | --- | --- | --- |
| First frame, full speed | 7 | 32 | 45 |
| First frame, quarter speed | 37 | 93 | 193 |
| Settled, quarter speed | 62 | 119 | 441 |

No page takes longer than a fifth of a second to show at quarter speed. The two slowest are the two the hierarchy sweep calls the longest:
Full Day (it draws about 33 rows and the day card) and System and Backup (it settles late because it asks the phone about its own storage and build).

| Page | First, full speed | Settled, full speed | First, quarter speed | Settled, quarter speed | Worst first, quarter speed |
| --- | --- | --- | --- | --- | --- |
| Full Day and Tasks | 41 | 56 | 193 | 271 | 195 |
| Communications | 43 | 43 | 115 | 115 | 124 |
| Profile | 43 | 43 | 114 | 119 | 119 |
| Account | 42 | 42 | 107 | 141 | 125 |
| Health | 22 | 22 | 97 | 97 | 118 |
| Assistants | 45 | 45 | 93 | 102 | 112 |
| Schedule | 21 | 24 | 88 | 93 | 93 |
| Training | 26 | 26 | 88 | 125 | 93 |
| Waiting On | 19 | 28 | 84 | 107 | 84 |
| Work | 17 | 17 | 76 | 76 | 84 |
| Needs You | 20 | 24 | 67 | 114 | 70 |
| The Room | 32 | 32 | 66 | 96 | 72 |
| Family | 15 | 15 | 66 | 66 | 88 |
| You | 14 | 14 | 62 | 62 | 64 |
| Reminders | 14 | 19 | 61 | 81 | 62 |
| Finances | 31 | 31 | 55 | 79 | 109 |
| Notes | 12 | 32 | 55 | 132 | 66 |
| Tour of HAiGEN | 6 | 13 | 51 | 51 | 56 |
| Your Routine | 10 | 12 | 48 | 60 | 52 |
| Friends | 23 | 23 | 43 | 43 | 53 |
| Insights | 10 | 14 | 42 | 60 | 46 |
| AI Coach Chat | 9 | 13 | 41 | 63 | 45 |
| All Areas | 11 | 11 | 39 | 44 | 42 |
| What HAiGEN Knows | 8 | 13 | 38 | 61 | 39 |
| Personal | 13 | 13 | 37 | 37 | 42 |
| Contacts | 8 | 12 | 37 | 56 | 40 |
| Setup Questions | 7 | 13 | 33 | 60 | 50 |
| Brain | 6 | 10 | 30 | 44 | 31 |
| When It Interrupts You | 7 | 21 | 30 | 87 | 36 |
| Goals | 7 | 12 | 29 | 52 | 40 |
| Decisions | 7 | 10 | 29 | 47 | 33 |
| Appearance | 7 | 20 | 29 | 79 | 30 |
| Training Settings | 6 | 14 | 29 | 65 | 32 |
| Feedback Style | 7 | 15 | 28 | 61 | 29 |
| System and Backup | 6 | 369 | 28 | 441 | 29 |
| Learning Lab | 6 | 13 | 28 | 62 | 28 |
| Booking | 6 | 14 | 27 | 67 | 28 |
| What HAiGEN May Do | 6 | 12 | 27 | 56 | 28 |
| Trash | 6 | 11 | 27 | 52 | 30 |
| Life Philosophy | 6 | 8 | 26 | 33 | 28 |
| Connections | 6 | 11 | 26 | 47 | 30 |
| What It Remembers | 6 | 12 | 26 | 58 | 27 |
| What It Sees | 6 | 13 | 26 | 70 | 27 |
| Brain Settings | 6 | 10 | 26 | 47 | 39 |
| About | 6 | 10 | 25 | 47 | 27 |
| Email Signatures | 6 | 10 | 25 | 52 | 29 |
| AI Control | 6 | 13 | 25 | 59 | 26 |
| Design Picks | 6 | 13 | 24 | 63 | 27 |
| How You Write | 5 | 6 | 21 | 28 | 23 |
| Projects | 5 | 9 | 20 | 39 | 27 |
| Values | 5 | 8 | 20 | 28 | 21 |

Not timed: sheets and the pages one tap further in, sending a message, saving a record, and anything that waits on the server. The live numbers
for sign-in to first screen and for a send need a test account.
