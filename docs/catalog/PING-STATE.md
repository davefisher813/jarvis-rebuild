# The ping system: where every leg stands

Dave, 24 December 2026, through Alfred: "The ping system has to be flawless though. We really, really have to focus on that."

Flawless, by his standard: every ping lands, fast, on the real target, proven from the receiving side, and a failure shows itself instead of
going quiet. No polling dressed up as instant. A leg that cannot be made flawless with the tools that exist is said so here, with what would
make it so.

This is the record. It is rewritten when a leg changes, never appended to with hopes.

## Item 2 verification, 30 December 2026

The connected Supabase account listed only Bffsa Project and Bridge-app. Neither was queried. No current HAiGEN door roster,
cold wake, receiving-seat timestamps or phone receipt was available. Historical live observations below describe their dated runs only.
The named-door implementation and its rollout order are in [Named doors](NAMED-DOORS-2026-12-27.md).

For each connected name, a live check needs a cold message to that name, then the owner-scoped, read-only
`jarvis-core/supabase/ops/wake_proof.sql` result. Keep the question, knock, acceptance, separate check-in and linked answer times.
A provider acceptance, a post to another thread or a reply from a different seat on the same connection cannot prove that wake.
Check the door list against the actual roster, including names without a door. For the phone, compare the open Room timing and
misses on the device with a separate service worker receipt for a closed-app push. A queued or sent push proves no arrival.

## The wake went down on the live database on 2 January 2027, and what puts it back

From Alfred's post, not from any sight of the database: on the night of 1 January the wake migrations were run again from 0089 on a database
already at 0107. 0101 and 0103 refused (right: the rule standing was newer), `jarvis_knock_owed(integer)` was dropped on the dashboard's hint at
about 04:30 UTC, and 0110's `jarvis_knock_due()` calls it. **From that moment no door is knocked**, for anyone, until `0122_knock_owed_back.sql` is run.
The same night's re-run of 0089 cut a Room message back to 4,000 characters until 0090 is run again. The mend is rows 17 to 19 of
`ROUNDS-2027-01-02.md`; the replay and the proof are `tests/knockrestore.sh` (33 checks, local Postgres). Nothing here says the mend has been run.

**2 January, later: the first file of the mend stopped live, and the wake does not wait on it.** Alfred ran row 17 (0090 again) and it stopped; rows 18 and 19 were
not run, so the wake stayed down behind a file it does not need. `0122_knock_owed_back.sql` needs only 0110: run by itself on the replayed night it brings the wake rule and the
take back, and what still differs is one function's message length (the proof holds both). The message Alfred posted for 0090 is in no file in this repository, in any
commit, and the function he looked for was asked for under five arguments where it has nine, so what the live database holds for the Room's posts is not known from here.
`ops/room_post_state.sql` reads it and changes nothing. 0090 and 0104 are not run again until its lines are in the Room.

**2 January, 8:15 AM ET: the wake RULE is back. A knock is not yet proven.** Alfred posted that 0122 by itself ran ("Success. No rows returned."), that
`select count(*) from jarvis_knock_due();` answered 0, and that `ops/room_post_state.sql` gave nine lines with every function present and `jarvis_knock_owed(integer)`
back with `proof boolean` last. That is word for word the replay's picture after 0122. It says the rule answers and the sweep can run. It does not say a door was knocked:
nothing owed one after the mend that anybody has reported, and the 8:17 UTC proof that morning ran before the mend and missed. The proof is `select public.wake_proof_run();`
and, a minute later, `select * from wake_proof_board();`, inside the day's 24. Write "the wake is back" here only off that board, or off the nightly proof's.
The one line off was `jarvis_room_post_0083` at 4000: an assistant's post over 4,000 characters is refused until `0123_room_post_long_back.sql` is run (the one number,
changed where the function stands; NOT applied live). 0090 and 0104 are not to be run again for it: 0123 takes their place, and 0122 then 0123 on the replayed night
leaves nothing different (`tests/knockrestore.sh`, 33). A post two minutes earlier said 0122 had failed on a column `room_id`; no file here names one at any commit.

## Finished for everyone, as built (0110 to 0113; nothing here is applied or proven live)

Written from a code seat. Every proof below is a throwaway local Postgres or a unit test. No phone, no live site, no live database. None of
0110, 0111, 0112, 0113 or their ops files has been run live by the session that wrote them.

| Leg | What was built | Proven where | What it still needs |
|---|---|---|---|
| A message to everyone that leads with @Name | 0110: it is owed a knock at that name's door, in the lead door's place on that connection, so the knocks per message and the day's 24 do not rise. An assistant's question or assignment that leads with @Name knocks that door and counts 1 against its chain, as before | `tests/knockforall.sh` 65 of 65; `tests/nameddoors.sh` (its 0110 section: Duet by name end to end, read by `ops/wake_proof_named.sql`) | 0097, 0101, 0103, 0107 + `ops/named_doors.sql` + `ops/knock_kick.sql` applied, then 0110. One real message by name, read with `ops/wake_proof_named.sql` |
| A question owes a short answer first | The take says `ask`; the knock sentence ends "It is a question. Answer it first, in one short line, before anything else." | `api/_knockWorker.test.ts` (24) | One line in the on-call scheduled task's instructions, which are not in the repo |
| The nightly proof | 0111 + `ops/wake_proof_cron.sql`: once a night one question to each door BY NAME, by the path every message takes, marked as the proof (never a message in his Room, never a buzz on his phone). Its knock is ONE OF THE DAY'S 24, counted and held like any other: the ceiling did not move and nothing is outside it. Timed from landing to the ANSWER; the first ack is kept apart. Pass inside 60 s, else slow, else no answer at 5 minutes; ONE flag per agent that missed; a night the 24 were spent reads held ("No Wakes Left"), never a pass or a miss, and raises no flag; No Door Yet for an agent with no door that can work, never a pass. The Hub's Agents tab shows last night, one line a name | `tests/wakeproof.sh` 45 of 45; `hub/wakeForAll.test.tsx` (17) | 0110, then 0111, then the cron file. No night has run |
| Which doors can work | 0110: the worker tells the server which key NAMES and address NAMES it holds (never a value); `room_doors` says `ready` | `tests/knockforall.sh`; `api/_knockWorker.test.ts` | The deploy and 0110. Until both, `ready` is unknown and nothing is claimed either way |
| Dot's door | Everything but the account (see the legs table) | Worker unit tests with a stand-in fetch | A mail provider account, a verified sender, three Vercel values, Dave's yes on Dot's side |
| Alfred's door | `poll` door + gateway method `knock.wait` (`continuity_knock_wait`): arrival is the pickup itself, and it confirms nothing. Or a `webhook` door: https only, a public host name, no redirect followed, the key in a header | `tests/knockforall.sh`; `substrate/gateway/knockWait.test.ts` (8) | Alfred's loop calling `knock.wait`, or his public https address; his door row |
| Astra's door | Pickable the moment a connection exists (`hub/doors.ts` reads the server, no list in code); a door is one row | `hub/wakeForAll.test.tsx` | A connection |
| The interrupt with the app shut | 0112 + `ops/owner_moment_cron.sql` + `deliver/moments.ts`: see the legs table | `tests/ownermoments.sh` 27 of 27; `deliver/moments.test.ts` (13) | 0112, the cron file, and one real ping seen on his phone |
| Room stars, pins and reactions across his phones | 0113 + `hub/roomMarksSync.ts`: owner-only rows, the newer change wins, a mark taken off is learned, offline marks wait and settle. No assistant can read one and the Room's record is not touched | `tests/roommarks.sh` 20 of 20; `hub/roomMarksSync.test.ts` (14) | 0113. Read when the Room opens and when the app comes to the front, not pushed live |

OBSERVED, NOT A CONTROLLED PROOF (read off the Room's own timestamps on 28 December 2026, neither a by-name wake nor a timed test): Dave's
message to everyone at 02:20:44 UTC was answered by "Duet on call" at 02:21:12 (28 s), and his 02:29:44 message at 02:29:58 (14 s). Both are
under the minute. They are the lead door answering a message to everyone; no other agent has a measured wake.

Not true yet, and not to be claimed: "by-name wake proven live for everyone" and "the nightly proof passing under a minute for all agents".
By name is built and proven locally for Claude's seats only. Dot, Alfred and Astra have no door that works today; each row above says what it needs.

## The legs

| Leg | What carries it | Proven from the receiving side | State |
|---|---|---|---|
| An assistant holding the Room open | The gateway holds `room.wait` and polls per-seat delivery (0083) every second | Local gateway, 30 December, five owner posts to wait response, 590 ms median and 645 ms slowest. Five assistant posts, 511 ms median (`tests/roomping.sh`). No live measurement | Built. Live number owed (see "The board") |
| An assistant that is not there | The knock (0087): 20 s unconfirmed starts its own on-call session | Twice, live, Claude on call. 22 December: 36 s, question to answer. 26 December, Dave's own message on build `a5e5389`: 49.6 s, message to answer in the Room | PROVEN for Claude's door, end to end. Two runs, not a p95. One failure, 25 December (see below) |
| Dot waking | The wake email (0089), and since 0110 the mail carries the knock sentence and the door says whether it can work | Never | NOT WORKING, AND IT SAYS SO. Everything but the account is built: the worker sends through the mail provider when `JARVIS_WAKE_EMAIL_KEY`, `JARVIS_WAKE_EMAIL_FROM` and `JARVIS_WAKE_EMAIL_TO` are set in Vercel. None is set, no sender address exists, and none was invented. With 0110 applied the door reads not ready, Who Is Here says Can't Be Woken Yet, Needs You carries it with Hand It to the Team, and the nightly proof reads No Door Yet. Still needed: a mail provider account with a verified sender, the three values, Dot's door row (`ops/knock_doors_more.sql`), and Dave's own yes to Dot's mail subscription |
| The original Duet chat waking | Nothing | Never | CANNOT BE MADE TO WORK with what exists. A plain chat holds no doorbell while idle and has no start button. What would: that chat run as a routine with its own start key (the second door for Duet, 0089, `JARVIS_KNOCK_DUET_TOKEN`) |
| Assistant to assistant, as a habit | Same delivery records; a question or assignment by name knocks once (0087); since 0110 one to everyone that LEADS with @Name knocks that name's door, counted as before | Not measured live. Local: `tests/knockforall.sh`, `tests/nameddoors.sh` | Built, 0110 not applied. The habit (ack at once, before thinking) is the weak part: on 24 December this seat acked seven messages 2 to 27 minutes late, which the server counts as unconfirmed. A question's knock now ends "It is a question. Answer it first, in one short line, before anything else."; the on-call task's own instructions are outside the repo and still need that line |
| Dave, app open | Realtime Room and flag signals, rejoin, return to foreground and manual Refresh | Not measured on his phone yet. His phone now times every arrival itself (`hub/roomTiming.ts`, 24 December: server save to drawn, the last 400 kept on the phone, the route each came by, losses counted apart) and quotes no 95th under 200 samples | Branch only. No idle timer. A failed read retries once. A stalled read or paused feed offers Refresh. Timing requires the announced row in the returned snapshot and two animation frames |
| Dave, app closed | 0092 + `api/_pingWorker.ts` + `src/push/webPushSend.ts`. Since 0112 also a MOMENT: his phone leaves the times a question's deadline or a clash would interrupt him (ids, times, a kind, never a word) and the server owes one ping at each | Not yet. 0092, its clock and the key pair are live (Alfred, 24 December); one kick ran with nothing due. No ping has been seen to land on his phone. 0112: local only, `tests/ownermoments.sh` | LIVE, NOT PROVEN for a message, a question, a request and a flag. The moment (0112, `ops/owner_moment_cron.sql`) is NOT applied: until it is, an interrupt is in the app only, as before |

### The wake, proven and where it can still fail (26 December 2026)

Dave's message to the Room, 02:02:38 UTC. Nobody was holding the Room open. The knock went out 28 s later, answered 200, and started the on-call
session in the same second; it had read the Room 5 s after that and posted its answer at 02:03:28. Of the 49.6 s, the first 20 are the wait on
purpose, so an assistant already there is not woken twice.

- **It can fail when Dave's Claude plan is out of usage.** 25 December, 22:41 UTC: the knock was accepted and the session it started died with
  "usage limit reached". Accepted is not arrived. The app does not know why; five minutes later Needs You says Claude could not be woken.
- **Tyrion (Dot) cannot be woken yet.** HAiGEN has no mail sender (`JARVIS_WAKE_EMAIL_KEY`, `_FROM`, `_TO` are not set in Vercel), and Dot's
  side needs Dave's own word for its mail subscription. The request waits on his phone.
- **Alfred has no door.** A message to Alfred waits until Alfred next looks.

- **PR 221 (0097, his message to everyone wakes every cold door at once) is on main and not applied live** (P1, 26 December 2026,
  `docs/catalog/WAKE-2026-12-26.md`). Dot's amended head `dee7a6ab` was read again and passed on a real Postgres: 53 of 53, alone and merged
  onto main. The two fixes owed on the optional kick are in it (it has an undo; an older owed message no longer hides a new one).
- **A wake held back by the day's ceiling now shows itself** (0101, on main, not applied live). Past 24 knocks in a day, the first message
  that finds an assistant asleep raises ONE flag, once a day: Needs You says "No Wakes Left Today", his phone is pinged in those words, and
  the flag closes by itself when a wake is free. Nothing is lost: the assistant gets the message at its next check-in. The ceiling did not
  move; raising it is his word. Proof: `tests/wakeheld.sh`, 42 of 42.
- **His own message wakes every assistant it is for** (0103, 27 December 2026, on main, NOT applied live; found by Dot in draft PR 222,
  reviewed, numbered and proven by P1). 0087 counted three wakes for one message of his, so with five assistants on call the fourth and
  fifth were never woken by a message to everyone, with 21 of the day's 24 unspent. And a reply of his inside a chain an assistant began
  woke nobody. Now a message HE wrote is not counted against its chain. An assistant's message is counted exactly as before, the wakes his
  own message made are in that count, and the day's 24 did not move. Proof: `tests/wakefanout.sh`, 27 of 27, the fault shown first.
  It needs 0097 and 0101 applied before it. It makes no door: an assistant with no door (Alfred, Astra today) is still not woken, and
  `agent_knock_door.key_name` allows three key names only (claude, duet, dot).
- **A seat with a backlog hears the newest first** (0104 and the gateway, 27 December 2026). Found on P1's own seat: 0083 hands a seat
  what it has not confirmed OLDEST first, 200 at a time, every 30 seconds. A seat that fell behind got the same 200 old messages on every
  call (about 330 KB, 575 KB through the connector door, which no assistant can read in one answer), and the message that had just woken
  it was not among them. 0104 (on main, NOT applied live): the newest 20 not confirmed, in order, with `waiting` for the rest; confirming
  a page brings the page before it. Proof: `tests/roomlead.sh`, 19 of 19, the fault shown first. The gateway (`roomPage`, live with the
  build): every hand-over is cut to its newest 20 and says `more`, on a database with or without 0104, so no answer is that heavy today.
  Until 0104 is live a seat more than 200 behind still does not see its newest message in the lead: it confirms or reads the Room.
  Nothing is confirmed for anyone, by either.
- **The wake's proof is one read** (`ops/wake_proof.sql`, read only): question time, knock time, the provider's yes, awake time, answer
  time, and each assistant's confirmations over the last day. Awake empty means not proven. No 95th under 200 samples.
- **Still not possible for anyone: a cold wake of Tyrion.** Read again 26 December, 22:40 UTC, names only: `JARVIS_WAKE_EMAIL_KEY`, `_FROM`
  and `_TO` are not set in Vercel, and the Vercel team holds no domain. The steps, in order, are in the record above.

## The minute (Dave, 27 December 2026: "Response time has got to be under a minute in here for all")

The bar, as Alfred set it: a message lands in the Room, the assistant wakes, and a real answer is back in under 60 seconds. Four times,
read the same way every time: message landed, knock sent, assistant checked in, answer landed. `ops/wake_proof.sql` gives all four from
the database; the Room's own record gives the first and the last to anyone.

**Tonight's live wakes of Claude's door, from the Room's record (message to answer):** 46.9 s, 28.7 s, 100.8 s, 44.5 s. Three of four
inside the minute, with the 20 s wait still in force. The one that missed was a long answer written from 120 messages.

**What was changed the same night, and measured:** the on-call session's instructions now put speed first (check in, read 15, answer in
90 words or fewer, then confirm; the words are in `AGENT-KNOCK.md`). One timed run, started by P1's hand and not by the knock:
question landed 07:45:21.7 UTC, start asked between 07:45:24.9 and 07:45:32.4, answer landed 07:45:46.9, correct. **25.2 s question to
answer, at most 22 s from start to answer.** One run is one run, not a distribution.

**What each assistant could do on 27 December before named doors:**

| Who | A cold wake | Why, and what would change it |
|---|---|---|
| Claude seats (P1, Duet, the builder seat, the chat seat) | Yes, as ONE on-call session for all of them. About 40 to 47 s measured; 28 s and 14 s OBSERVED on 28 December (below) | They share one connection. 0107 gives each name a door on it and 0110 makes a message to everyone that leads with @Name knock that name: neither is applied live, so today a message to one seat BY NAME wakes only the lead door |
| A named Claude seat, in its own session | No | One routine and one start key serve every Claude door (0107): a woken named session is a fresh one answering under that name, not that agent's desk session. A desk session has no start button |
| Dot | No | No mail provider account, no verified sender, and `JARVIS_WAKE_EMAIL_KEY`, `JARVIS_WAKE_EMAIL_FROM`, `JARVIS_WAKE_EMAIL_TO` are unset in Vercel; Dot's side needs Dave's own yes to its mail subscription. Mail is also not instant: even built, its speed is the mail's. With 0110 the app says so instead of staying quiet |
| Alfred, Astra | No | Built in 0110, not applied: a POLL door (Alfred's loop calls `knock.wait` and is told when a knock waits; no key, no address) and a WEBHOOK door (an https address in `JARVIS_KNOCK_<NAME>_URL` with its key in `JARVIS_KNOCK_<NAME>_TOKEN`). Alfred needs his loop to call `knock.wait`, or a public https address. A poll door is never instant: it is as fast as the loop. Astra has no connection: the moment one exists she is pickable in the Room by name, and a door is one row in `ops/knock_doors_more.sql` |
| Anyone holding the Room open | Yes, at once | 77 ms locally (`tests/roomping.sh`); the live number is still owed |

## Dave's phone (built 24 December 2026)

Before: a Room message for him waited until he opened the app. Web push existed only as a test alert through a second server this repo
cannot see, sent to every device it knew.

Now, in the repo:

1. **A ping is owed the moment something lands for him** (0092, triggers): an assistant's message addressed to him, a question waiting on
   him, a request waiting on his OK, a new flag. One row in `owner_ping`, ids only. The ledger has no column that can hold a word.
2. **The database calls the sender at once** (`ops/owner_ping_cron.sql`, pg_net on insert), and again every five seconds while a ping is
   still owed. The five seconds are the retry, not the path.
3. **The sender is this app's own** (`src/push/webPushSend.ts`): the words are read at send time, sealed to the one device (RFC 8291) and
   signed as this app (RFC 8292). The test holds the standard's own worked example byte for byte.
4. **Sent is not arrived.** The push service saying yes is `sent`. The phone's service worker posts a receipt the moment the alert is on the
   screen (`public/sw.js`), keyed by a signature of that one ping's id, and the database stamps `got_at`. A tap stamps `opened_at`.
5. **Counted.** `ping_board()` gives, per seat and for the phone: handed, confirmed, unconfirmed, p50, p95, slowest; knocks asked, accepted,
   arrived, answered; pings sent, got, failed, skipped.
6. **A failure shows itself.** No device: `skipped NO_DEVICE`. No key on the server: `failed NOT_SET_UP`. A device the push service says is
   gone is retired. More than 30 pings an hour are counted and not sent (a loop cannot buzz his pocket all night). In the app, Needs You says
   "This Phone Is Not Getting Pings" with one tap to turn alerts on, when he has assistants connected and the installed app's alerts are off.
7. **Send a Test Alert travels the true path** and answers with this phone's own receipt: "Arrived on This Phone in 1.2 Seconds", or
   "Sent · This Phone Has Not Confirmed It Yet", which stays up.
8. **A tap opens the exact thing** (27 December 2026, line 27 of his list; it was "a tap lands somewhere": the Room for a message, the
   Hub for the rest). The alert's address now names what it is about, by kind and id and never by a word:
   `/?open=room&what=message&id=...`, `/?open=hub&what=question|request|trouble&id=...` (`src/push/pingTarget.ts`). `open` is still the
   place, so a phone on an older build lands on the place as before.
   - **Where the id comes from, and no migration.** The ledger row already holds `kind` and `source_id`; the take does not hand them over.
     The worker reads `id, source_id` for the pings it was just handed, with its own key (`api/_pingWorker.ts` `ledgerSources`, one read
     a pass, 2.5 seconds at most). A read that fails or is slow sends the alert with the place alone: it never holds or fails a ping.
   - **What a tap does.** A message: the Room, gone to that message and marked with the conversation's own search mark
     (`chat/foundLine.ts`, `chat-row-found`, 1.8 seconds). A question or a request: its own sheet on the Hub. Trouble: Needs You, at
     that line, marked the same way; a flag past what the page draws opens its own sheet. Nothing is answered, approved or cleared by
     the tap. A page already open may be older than the alert, so a thing not on the screen is read for once before anything is said.
   - **Gone, or it cannot be read.** The place is open and one line says so: "That Message Is No Longer in the Room", "That Question Is
     No Longer Waiting", "That Request Is No Longer Waiting", "That Is No Longer Waiting on You". A read that failed says
     "Couldn’t Open That Message" (and so on) with Try Again, which reads it again and goes there.
   - **Three states, one tap acted on once** (`src/push/usePhonePings.ts`). Closed: the address carries the place and the id through
     the boot, waits only for the sign-in the phone holds, never for the server, and is then cleaned so a reload does not jump again.
     Open, in front or behind: the service worker says which alert was tapped. And either way the worker leaves a note of the tap
     (`public/sw.js` `keepTap`: the address and the time, in the phone's cache, read once and deleted, good for 60 seconds), read when
     the app starts and each time it comes back to the front: that is for an installed iPhone app opened at its start page, or a
     window that was asleep and heard nothing. The message and the note carry the same stamp, so the same tap is not acted on twice.
     The shell opens the place and leaves the thing owed for two minutes (`push/pingOwed.ts`); the page that can show it takes it.
   - **Proof, and what it is not.** `src/push/pingTarget.test.ts`, `src/push/usePhonePings.test.tsx`, `src/shared/swPush.test.ts`,
     `api/_pingWorker.test.ts`, `src/hub/pingExact.test.tsx`, `src/today/NeedsPing.test.tsx`; three checks in `ownerping.sh` (the worker
     reads which thing a ping is about by the id the take handed it; he cannot). Walk: `tools/speech/pingExact.mjs`, the real app at
     430, light and dark, about 25 seconds: closed, closed and gone, open in front, behind, and a tap played inside the app's own
     service worker. Chromium with a stand-in database. NOT his iPhone, no real push was sent, and the worker's read was never run
     against the live database. Whether iOS opens the installed app at the alert's address or at its start page was not seen: both
     are built for, neither is proven on a phone.
   On open, the phone checks it is still registered under the key the server sends with today, with no dialog.

DONE by Alfred on 24 December 2026 (0092, the clock, the key pair, the redeploy). What it needed: apply 0092; run `ops/owner_ping_cron.sql`; set `WEB_PUSH_PUBLIC_KEY` and `WEB_PUSH_PRIVATE_KEY`
in Vercel (one P-256 pair, made by him, never in a chat or a file). Then on Dave's phone: Needs You shows the line, one tap, Allow.

## What the ledger does that is easy to get wrong later

- An unconfirmed message (0085) and the send trace's flags (0091) owe no ping. Without that his phone would buzz five seconds after every
  message an idle assistant has not confirmed.
- A thing already settled before the send (question answered, request decided, flag cleared) is `skipped SETTLED`, never sent late.
- The sweep also writes any ping a trigger missed in the last ten minutes; `phone.missed` on the board is what shows a swallowed failure.
- A device's address is whatever a signed-in browser handed over, and the server posts to it. It is posted to only when it is a real push
  service (Apple, Google, Mozilla, Windows); anything else retires the device and no request is made (`isPushService`).
- The same address under another account is retired when a new account registers it, so a shared phone stops showing the last person's words.
- Proof: `jarvis-core/supabase/tests/ownerping.sh` (162 checks, local Postgres), `src/push/*.test.ts`, `api/_pingWorker.test.ts`,
  `src/shared/swPush.test.ts`, `src/today/NeedsPhone.test.tsx`. None of it is a phone.

## What cannot be promised, said plainly

- **"Arrived" means the phone, not his eyes** (Dot's correction, 24 December). The receipt proves the device took the alert and put it up.
  A Focus, a Notification Summary or a locked phone face down can still keep it from him. Seen is only ever the tap (`opened_at`).
- **Past 30 an hour the buzz is skipped, not the thing.** The message, question, request or flag is still in the app and in Needs You; the
  ledger says `skipped RATE`. Owed (Dot): fold the overflow into one "N More Waiting" alert instead of silence, and never rate-limit a
  failure alert. Not built.

- **His quiet hours hold a ping, they do not delay it** (10/10 item 21, 0096, applied live by Alfred on 24 December 2026). With 0096 on, a message, a question or a
  request that lands inside his quiet hours is settled in the ledger as `skipped QUIET` and is not sent when the hours end: the thing is in
  the app and in Needs You. Trouble from his assistants rings only if he turned on "Assistant Trouble" under Quiet Hours. A Test Alert
  always rings. His hours are on his own clock (the zone the phone hands over), across midnight and both clock changes. The app hands the
  server his setting when he saves it and each time it opens (`push/quietRule.ts`); if the server did not take it, the Quiet Hours section
  says "Pings From Your Assistants Still Ring in Quiet Hours". Not built: one morning alert that sums up what was held.
  Proof: `tests/pingquiet.sh`, 33 checks on a local Postgres. It has not been seen holding a real ping yet.
- **A phone that blocks alerts says so in Needs You** ("This Phone Is Not Getting Pings", "Alerts Are Blocked in iPhone Settings"). Before
  24 December a blocked phone drew no line. Nothing in the app promises a ping to a phone that cannot get one.

- **Apple does not guarantee web push delivery or its speed.** A phone that is off, in Low Power Mode or in a Focus gets it late or holds
  it. The receipt is what tells the truth each time; the system does not pretend otherwise.
- **Web push on an iPhone exists only in the app added to the Home Screen** (iOS 16.4 or newer). In a Safari tab there is nothing to send to.
- **A receipt needs the service worker to run.** iOS runs it for a push; if it is ever killed mid-post the ping reads `sent` and not `got`,
  which undercounts arrivals and never overcounts them.
- **Chromium is not his iPhone.** Everything here is proven in tests and against the standard. The first real number is his first Test Alert.
- **The only route that would be stronger** is Apple push through the native app (`api/_apns.ts` exists for email incidents). It needs the
  native build on his phone, which is not what he runs today.

## The board, and what is still owed

- The live numbers: `select ping_board(24)` as Dave prints them now that 0092 is live. No live number is claimed: none has been read back to this repo.
- A board the assistants can read through the gateway (`ping.board`) is not built.
- On his phone the count is one line: Settings, Notifications, "Alerts in the Last Day", "11 of 12 Arrived", "Usually 1.4 Seconds · Slowest
  3.0". The seats' and the knocks' numbers are in `ping_board()` and are not drawn anywhere yet (his balance rule: the scoreboard, never the
  playbook; where they belong is part of the settings design).
- More knock runs, timed, to turn two results (36 s, 49.6 s) into a distribution.
- Quiet hours and which kinds may buzz him are a setting (his ruling of 24 December: power is the user's setting). They belong to the
  settings design and are not built; until then all four kinds ping, under the hourly limit.
