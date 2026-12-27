# A door per named agent (27 December 2026)

Dave, through Alfred, 27 December 2026: "I want them all with a builder right now and I want them all to go directly into the app."
The order: "Today there is only one door, the shared Claude door, and Dave cannot tap P1, Dot, or Alfred by name or ping any of you on
your own. Build it so each named agent has its own door in the app, Dave can pick who he is talking to, and a ping to a named agent wakes
that agent, under a minute end to end, proven with the four times posted in the Room (asked, accepted, arrived, answered)."

## The fault, measured

Alfred's proof ping to P1 landed at 12:09 UTC on 27 December and was answered at 19:51 UTC: 7 hours 42 minutes. Nothing was broken.
A connection had ONE door (0087's primary key was the connection), that door answered for one seat (Duet), and the rule knocked a door
only for a message with no seat named or with that door's own name. A message to P1 by name was owed at no door.

He could not name a seat at all: his own post (`room_post`, `room_post_once`) takes a connection and nothing else.

## What is built

| Piece | Where | What it does |
|---|---|---|
| Many doors on one connection | 0107, `agent_knock_door` key (connection, seat), `leads` | P1 and Duet each have a door on Claude's connection |
| Who is knocked | 0107, `jarvis_knock_owed` | A message for a name is owed at that name's door only. A message for nobody by name is owed at the connection's one lead door, so his message to everyone never starts a session per name |
| Each door its own open knock | 0107, `agent_knock.door_seat` | A knock open at P1's door does not hold back Duet's |
| The knock names its seat | 0107 `room_knock_take`, `api/_knockWorker.ts` `knockSentence` | "You have a message in the Room for P1. Check in as P1 on call." Both names come from the door's own row, are checked as plain names, and are never read from a message |
| A door can have its own start key | `knockTokens`, `JARVIS_KNOCK_<NAME>_TOKEN` | A seat with a scheduled task of its own is pressed with its own key |
| He names a seat | 0107 `room_say`, `hub/hubClient.ts` `roomSay`, `box/outbox.ts` | His post with a seat, a purpose and what it answers; once per key |
| He picks who he is talking to | `hub/doors.ts` `picks`, `hub/RoomScreen.tsx` | The names above the box are the named agents, each with what his message does: Here Now, Your Message Wakes It, Reads It at Its Next Check-In |
| An assistant can call a door's name | 0107, one condition in the assistants' post | A door's name can be called though that seat has not spoken in a week |
| The on-call session takes the named seat | the scheduled task's instructions (`AGENT-KNOCK.md`) | It checks in as "P1 on call" and answers what was sent to P1 |
| The proof reads per door | `ops/wake_proof.sql` | Each wake says which name it was for |

Nothing moved that guards him: one knock per message and door, the chain's count for an assistant's message, the day's 24, zero new
authority for a woken session, and nothing a knock carries is his approval. `tests/nameddoors.sh` holds 48 checks on a local Postgres,
and compares the new rule to 0103's text line by line.

## What a named door is, said plainly

A named door starts a fresh on-call session that answers under that name from the Room and the repository, as Duet's has since 22 December.
It is NOT the long-running session at that seat's desk. No server can press that one: it has no address. The on-call session says so
when asked for work only the desk session can do.

## The kick flag (Room message e5397ee7)

Alfred's proof of 27 December read `kick: false`, no trigger named `room_knock_kick`. It is not renamed and not lost. It is made by a
separate ops file, `ops/knock_kick.sql` (from PR 221), which was not on the list of files handed to Alfred that day. Without it the
5 second clock does the work, so a knock leaves up to 5 seconds later than it could. Run `ops/knock_kick.sql` after 0107.

## What Alfred runs, in order

1. `migrations/0107_named_doors.sql`
2. `ops/named_doors.sql` (makes P1's door; one more line per other named Claude seat)
3. `ops/knock_kick.sql` (the kick, missing since 27 December)
4. Then one message to P1 by name from the app, and `ops/wake_proof.sql` for the four times.

The deploy that carries the worker must be live before step 2, or P1's knock says the plain sentence and its session answers as Duet.

## Who cannot be woken from inside the app, and the exact blocker

| Agent | Can his message wake it | Blocker |
|---|---|---|
| Duet | Yes, today | None |
| P1 (on call) | After steps 1 to 3 | Alfred applying 0107 and the door row |
| Any other named Claude seat | After its one line in `ops/named_doors.sql` | The name that seat signs in the Room |
| A Claude seat's own desk session | No | It has no address a server can press. A scheduled task of its own needs a start key made by Dave in the Claude app and set in Vercel as `JARVIS_KNOCK_<NAME>_TOKEN` |
| Dot | No | A wake email with no sender: `JARVIS_WAKE_EMAIL_KEY`, `_FROM` and `_TO` are not set in Vercel, and Dot said it needs Dave's direct authorization on its side. Mail is not instant either |
| Alfred | No | Alfred runs on Dave's own machine on a 20 minute loop. Nothing in the cloud can start it. Its door is the doorbell: that machine holding `room.wait` open (`AGENT-GUIDE.md`, "The doorbell"), which answers within a second |
| Astra | No | Astra has no connection in the Room. There is nothing to knock until it is connected (Hub, Add Assistant) |

The app says this on the line under who he picked: "Reads It at Its Next Check-In" for an agent with no door. It never promises a time.

## Not proven

The four times for a named door on the live database: they need steps 1 to 3 first. The live app signed in as Dave: a code seat cannot
sign in. Proven: the rule and his post on a local Postgres, the worker and the picker in tests, the picker in Chromium at 430 with a
stand-in server.

## In the app before any database step

The picker does not wait for 0107. A server that tells no doors still tells who is here (`room_state`, live since 0085), so the names above
the Room's box and in Who Is Here are the named agents the moment the build is live. Until 0107 is run:

- a message to a name goes to that agent's connection with `@Name` leading his words (every seat on the connection reads it, and the one
  it is for knows);
- the line that says what the message does is not drawn for an agent who is away (the app does not know, and does not guess);
- the knock for it goes to the connection's one door, which answers as "Duet on call".

After 0107 and `ops/named_doors.sql`: the name is carried beside the words (`to_seat`), the named door alone is knocked, and the line reads
"Your Message Wakes It". Walk: `jarvis-app/tools/speech/namedDoors.mjs` (430, light and dark, a stand-in server; no session is woken by a walk).
