# 10/10 group 04, give Dave a quiet day: the report

24 December 2026. Astra's items 18 to 22. The record, item by item, is `TEN-OF-TEN.md`, "Group 04".

## What is built

**18. Needs You earns its space.** Needs You is one ranked list. A conflict is first, then a decision on a clock or red trouble, then
what is late or due, then the rest. Each line says why now ("Late 2 Days", "Blocks Dot"). The same thing raised twice is one line.
Something settled anywhere is gone on the next look and does not come back on a refresh. The page opens with a sentence naming the
lead: "Five things need you. Start with Pay Ticket."

**19. One Home.** Verified, and one hole closed. The number beside Needs You in the menu did not count questions and flags until the
page had been opened once. It is now worked out behind the conversation by the same code as the page, so the menu, the bar and the page
agree.

**20. A day that reflects reality.** A clash is worked out in real time: time zones, both clock changes, and the drive he typed. Moving
something in chat into a clash says what it overlaps, on the card and on the receipt, then offers one repair with what it costs ("Move
Practice to 7:00 PM Instead? 60 Min Later"). A repeating event always asks Just This One or Every One, each with a preview and its own
Undo. The next commitment and a promise with no day are in The Briefing.

**21. Freshness and quiet notifications.** Needs You no longer says "Nothing needs you right now" when mail is not connected or his
assistants could not be read. It says "Nothing needs you that HAiGEN can see", which source, and as of when. His quiet hours now reach
the ping the server sends when an assistant writes, asks or flags: a held ping is not sent later, trouble rings only if he switched on
"Assistant Trouble", a test always rings. Quiet Hours is now on the Notifications page for the Home Screen app (it was drawn only in
the native app, which is not the phone he uses). A phone that blocks alerts has its line in Needs You.

**22. One visual system in every state.** A walk reads the route list from the app's own sidebar and renders every route four ways:
390 x 844, 375 x 667, large text, offline, on a fresh account and a full one. 432 renders, no findings left. What it found first and
what was fixed for the whole app: 67 of 86 sheets did not tell a screen reader they were a dialog, 39 picked chips only looked picked,
and today's bar on Health was told apart by ink alone.

## Proof

- Real app, phone width (390 by 844, Chromium, which is not his iPhone): saved two events, moved one onto the other, saw the overlap on
  the card and the receipt and the one repair; moved a repeating event and chose Just This One; opened Needs You on a full account and
  read the order, the why-now words, the opening sentence and the same count (5) in the menu.
- The walk: 54 routes, 4 passes, 2 accounts. `docs/catalog/STATE-COVERAGE.md` has what it reaches and what it does not.
- Her seed for item 18 (30 signals, 1 conflict, 5 duplicates, 7 routine) in `today/needsQueue.test.ts`.
- Local Postgres, 0092 then 0096: `pingquiet.sh`, 33 checks.
- That real-app run found one fault, fixed before landing: Quiet Hours could not be set on the phone he uses.

## Not measured, and why

- **Item 19's five-second glance test with ten people.** It needs people. Not done.
- **Item 22 on real phones, with VoiceOver and a keyboard.** Cannot be done from here. The walk is Chromium.
- **Resolve in the Room and watch Home agree, on the live app.** Held by a test; I cannot sign in to the live Room.
- **Disconnect mail, in a browser.** Local mode has no mailbox. Held by tests.
- **Loading, a server error and a denied permission, as geometry.** Not reachable from outside a local build. Held by jsdom tests,
  which prove the words and not the layout.

## Where his record won over her spec

- "One lead card and a count": lines, never boxes. The lead is the first line and the opening sentence.
- "One Home with the Today guide scrolling on": the app opens on the conversation, Needs You is its own page, and the guide's scroll
  starts off by his later word.
- His own exact typed move still saves at once at his level, even into a clash. The flag and the repair come after, with Undo.
- "390 x 844 and smaller": 320 is not a supported width. The smaller pass is 375 x 667.

## Waiting on Alfred

- 0096 `owner_ping_quiet`, after 0092: until it is applied, quiet hours do not reach the server's ping.
- Still waiting from before, in order: 0089 and `ops/knock_doors.sql`; 0090; 0091 and `ops/send_trace_cron.sql`; 0092 and
  `ops/owner_ping_cron.sql`; the web push key pair in Vercel; 0093 and `ops/intake_day_on.sql`; 0094; 0095.

## Not done

- **"Disconnect Money."** Money has no connector. Its balances are typed by him and carry that day.
- A held ping is not summed up in one morning alert.
- A typed line never makes a repeating event, so Just This One and Every One are reached only for events made on the Schedule sheet.
- The day view still draws a series kept in another time zone at its written clock on the weeks the two zones disagree. The clash check
  is right; the drawing is not changed.
- The walk covers the 54 places the map names, not the pages and sheets inside them. The older tool that did (`visual-audit.mjs`)
  finds its way by the tab bar, which is gone. Moving its measurements onto the new walk is owed.

Catalog: checked at 390 in the real app, no drift.
