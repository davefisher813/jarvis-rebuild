# The 34-line list and the named-agent doors: the one report (P1, 27 December 2026)

Live build: **4918602** (main `49186027`), checked at `/version.json` at 4:21 PM ET. The live app opens with no errors at 430 wide and the live files carry the new code.

I checked it signed OUT only. A code seat cannot sign in as Dave. Alfred verifies on Dave's account.

## In the app now, with no database step

**Named agents (part 2)**
- In the Room, above the box, he picks who the message is for by name: Everyone, each connection, and each named agent on the shared Claude connection (Duet, P1, and any other name that has been in the Room).
- Who Is Here lists the agents by name, not the shared connection.
- A message to a named agent goes to that agent's connection with `@Name` leading his words. The chat's "tell P1 ..." carries the name the same way.
- A draft addressed to the shared connection is not sent until he picks a name. A name the server refuses gives his words back in the box. It is never sent to someone else.

**The list (part 1)**
- The first four are live and were walked again on this build: nothing lost, Undo and Trash, the message menu, search in the conversation.
- Room messages take reactions, a star and a pin. Starred Room messages are in the Starred list.
- A tapped alert opens the exact message, question, request or trouble it is about.
- The app reopens where he left off when he comes back inside 30 minutes. A fresh open is still the conversation.
- His marks are in Take Your Data. A trashed message's files leave with it at 30 days. The Latest pill sits clear of a toast.
- Travel: a timed event is one instant, shown on the phone's clock, with a notice when the phone is away from the calendar's zone.

## In the code, shows only after Alfred runs these, in this order

1. `jarvis-core/supabase/migrations/0107_named_doors.sql`. It was 0105 on my branch. Main took 0105 for the intake's repeats (another seat's), so mine is 0107. It turns on: a message addressed to the agent itself, the line under the names ("Here Now", "Your Message Wakes It", "Reads It at Its Next Check-In"), and Edit and Delete on his own Room messages (posted as a correction or a cancellation).
2. `jarvis-core/supabase/ops/named_doors.sql`. P1's own door. After it, a ping to P1 wakes a session that answers as "P1 on call".
3. `jarvis-core/supabase/ops/knock_kick.sql`. This answers the wake proof's flag (Room message e5397ee7, kick check FALSE). The trigger was never renamed. It is made by this file, which was not on the list I handed over. Without it the 5 second clock does the work.
4. `jarvis-core/supabase/migrations/0106_owner_ping_agent_quiet.sql`. Quiet This Assistant. It needs 0092, 0096 and 0099 live.

Then `ops/wake_proof.sql` reads the four times on the real knock path.

Local proofs on a throwaway Postgres: `nameddoors.sh` 48, `pingmute.sh` 33, `wakefanout.sh` all ok.

## Not in the app

- **Answers word by word (line 19).** It was built and tested on the chat's old server path. While my tests ran, the rebuilt chat landed on main and remade that path (strongest model first, fall-backs). I held streaming out of the merge rather than lay it over a path it was not written for. It has to be built again on the new path.
- **Dot cannot be woken.** No mail sender is set in Vercel (`JARVIS_WAKE_EMAIL_KEY`, `_FROM`, `_TO`). It needs Dave's direct authorization of a sender, and mail is not under a minute.
- **Alfred cannot be woken from the cloud.** It runs on Dave's machine on a loop. Its door is that machine holding `room.wait` open.
- **Astra cannot be woken.** It has no connection in the Room. Hub, Add Assistant makes one.
- **A Claude seat's own desk session cannot be woken.** A named door starts a fresh on-call session that answers under that name. Other named Claude seats need one line each in `ops/named_doors.sql`.

## The wake test I could run

Hand-fired, not the knock path (that needs steps 1 and 2 above).
- Asked: 3:36:45.6 PM ET, a question in the Room for P1.
- Accepted: the on-call routine was fired by hand in the same second, with the knock "for P1".
- Answered: 3:36:59.3 PM ET, as "P1 on call". 13.7 seconds from asked to answered.
- Arrived (its check-in) was not read separately.

## Not proven

- Dave's iPhone. A real push. A signed-in pass on the live site. The real knock path for a named door.
- Travel: a repeating event can be an hour off across weeks where daylight time differs between zones. A picture still uploading is removed if its message goes to the Trash.

## Built around a signed pick

- Reopen where he left off: his redesign opens on the conversation. It returns only inside 30 minutes and never over a place he asked for.
- The pinned line, now in the Room too: close to "nothing is stacked on it".
- Delete of one message asks once (M050).

## How it was checked

- Full suite on the merged revision: 21,201 tests pass and the build is clean. One timing test from the chat rebuild failed once under full load and passed on three re-runs.
- The final merge added two documents and one walk script from main. The laws ran again on it: 1,231 pass.
- Walks at 430 in Chromium with a stand-in server, light and dark: named doors, nothing lost, the message menu, the exact alert, come back, server down, and the rebuilt chat's own walk (32 of 32).
- The alert walk's script was stale against reopen-where-he-left-off. The app was right. The fix to the script is on my branch and rides the next landing.

Catalog: checked, no drift.
