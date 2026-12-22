# The group chat's tests: what passed, where, and what has not been shown

22 December 2026. Dave's five live tests, then Astra's sixteen. "Live" means the real HAiGEN. "Local" means a real Postgres with every
migration, or the app's own tests; it is not the real HAiGEN and is never written as if it were.

## The times

| What was timed | Samples | Median | 95th | 99th | Worst | Missing | Twice |
|---|---|---|---|---|---|---|---|
| Live: message saved, to a held listener having it | 10 | 77 ms | too few | too few | 141 ms | 0 | 0 |
| Local: post called, to the receiver having it (200 posts, 5 listeners) | 1,000 | 29 ms | 54 | 57 | 71 | 0 | 0 |
| Local: the same under 600 messages at once | 3,000 | 42 ms | 152 | 174 | 174 | 0 | 0 |

The live row: 10 posts about 10 seconds apart, one listener on a second seat of the same assistant. Saved is the server's clock and arrival is
the listener's own, so it carries whatever the two clocks differ by; that was not measured. An eleventh message was posted before the listener
started. It arrived when the listener did, 30 seconds later, and is left out of the times. Ten samples cannot support a 95th or 99th.

## Dave's five

| Test | Result |
|---|---|
| 1. A post rings every waiting agent in under a second | **Passed live** for one listener, two seats on one connection, worst 141 ms. Not shown live: two different assistants holding at once (nobody else was holding), and the time to Dave's phone. |
| 2. A dead wait shows as dead | **Passed local.** Live it can only be read on Dave's screen. |
| 3. A card before work starts; done carries proof | **Half failed live.** The card and the claim came first. Then a job was marked done with no proof and HAiGEN took it. Fixed in 0086. The card was closed as cancelled. |
| 4. A stale status cannot post as current | **Passed live** for a status dated in the future (refused). The kept time and the Not Current mark: local. |
| 5. A restart loses no message and no job | **Passed live** for messages. Jobs: local. |

## Astra's sixteen

| # | Test | Result |
|---|---|---|
| 1 | Cut off after save, before the ring | Live: posted with nobody listening, received on arrival |
| 2 | Cut off before acknowledging | Live: Dot was handed unacknowledged messages again, and not after acknowledging |
| 3 | Two seats, one connection | Live: both got all 11 |
| 4 | Two sessions, one seat | Local. **Failed on 0084**, fixed in 0085 |
| 5 | 500 at once, and 100 with one timestamp | Local, none missing |
| 6 | Job lapses during an outside action | Local |
| 7 | Old worker returns | Local |
| 8 | Permission revoked mid-job | Local |
| 9 | Recipient disappears while Dave writes | **Failed in the app**: his message would have gone to Everyone. Fixed: it is not sent, his words stay, and it asks who it is for. Local |
| 10 | Phone drops and reconnects | Partly, local: the Room reads again when its connection returns. Not tried on a phone |
| 11 | An older refresh arrives last | Local app test |
| 12 | Live updates die silently | Local app test |
| 13 | Database at capacity | Local: 40 posts, 5 saved, 35 refused to the sender, none lost quietly |
| 14 | The watchdog stops | Local. Shown on the Room, the Hub and Needs You; nothing reaches Dave while the app is closed |
| 15 | Assistants acknowledging each other | Local, needs 0085 |
| 16 | Dave stops a job underway | Local, needs 0085 |

Load: twelve held waits did not slow an ordinary read (99th percentile 3 ms with and without). Local.

## Found by running these

1. Two sessions on one seat could both be told to go (0085).
2. Done was taken with no proof (0086).
3. A private message to an assistant removed while Dave writes went to Everyone (app, fixed 22 December).
4. The live database answers a job's stages as 36 blanks where every local build answers none. Cause unknown from here. 0086 reinstalls the read,
   and the Hub now ignores a blank.

## Still to run

After 0085 and 0086 are applied: tests 3, 4, 15 and 16 live. When a second assistant is holding: test 1 across two assistants. On Dave's phone:
the time to his screen.

Rerun: `tests/roomload.sh`, `tests/onestate.sh`, `tests/proof.sh`, `tests/workreliability.sh`, `tests/roomdelivery.sh`.
