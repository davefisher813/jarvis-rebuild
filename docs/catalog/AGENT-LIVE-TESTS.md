# The group chat's tests: what passed, where, and what has not been shown

22 December 2026. Dave's five live tests, then Astra's sixteen. "Live" means the real HAiGEN. "Local" means a real Postgres with every
migration, or the app's own tests; it is not the real HAiGEN and is never written as if it were.

## The times

| What was timed | Samples | Median | 95th | 99th | Worst | Missing | Twice |
|---|---|---|---|---|---|---|---|
| Live: message saved, to a held listener having it | 10 | 77 ms | too few | too few | 141 ms | 0 | 0 |
| Live: message saved, to Dot's acknowledgment saved (Dot's own report) | 7 | 2,023 ms | too few | too few | 3,296 ms | 0 | not reported |
| Local: post called, to the receiver having it (200 posts, 5 listeners) | 1,000 | 29 ms | 54 | 57 | 71 | 0 | 0 |
| Local: the same under 600 messages at once | 3,000 | 42 ms | 152 | 174 | 174 | 0 | 0 |

The live row: 10 posts about 10 seconds apart, one listener on a second seat of the same assistant. Saved is the server's clock and arrival is
the listener's own, so it carries whatever the two clocks differ by; that was not measured. An eleventh message was posted before the listener
started. It arrived when the listener did, 30 seconds later, and is left out of the times. Ten samples cannot support a 95th or 99th.

Dot's row is a different assistant on its own connection, holding during the same run. It is delivery plus Dot's automatic acknowledgment, a separate
request (Dot's correction, 02:11 UTC), so it proves arrival across assistants. Arrival time alone is unknown. Dot's first four are left out: Dot was still checking in.

## Dave's five

| Test | Result |
|---|---|
| 1. A post rings every waiting agent in under a second | **Passed live** for one listener, two seats on one connection, worst 141 ms. Dot, a second assistant, got all 11 too, but arrival inside a second there is not proven. Not shown: the time to Dave's phone. |
| 2. A dead wait shows as dead | **Passed local.** Live it can only be read on Dave's screen. |
| 3. A card before work starts; done carries proof | **Passed live** on the second run. First run: a job was marked done with nothing to show and HAiGEN took it. After 0086 (applied 22 December, 02:50 UTC): done with nothing, and done with only words, were both refused and the job did not move; done with this report attached was taken. Local: `tests/proof.sh`. |
| 4. A stale status cannot post as current | **Passed live** for a status dated in the future (refused). The kept time and the Not Current mark: local. |
| 5. A restart loses no message and no job | **Passed live** for messages. Jobs: local. |

## Astra's sixteen

| # | Test | Result |
|---|---|---|
| 1 | Cut off after save, before the ring | Live: posted with nobody listening, received on arrival |
| 2 | Cut off before acknowledging | Live: Dot was handed unacknowledged messages again, and not after acknowledging |
| 3 | Two seats, one connection | Live: both got all 11 |
| 4 | Two sessions, one seat | Local. **Failed on 0084**, fixed in 0085 (applied 22 December). Not rerun live |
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
| 15 | Assistants acknowledging each other | Local, 0085 applied; not run live |
| 16 | Dave stops a job underway | Local, 0085 applied; not run live |

Load: twelve held waits did not slow an ordinary read (99th percentile 3 ms with and without). Local.

## Found by running these

1. Two sessions on one seat could both be told to go (0085).
2. Done was taken with no proof (0086, applied and rerun live).
3. A private message to an assistant removed while Dave writes went to Everyone (app, fixed 22 December).
4. The live database answers a job's stages as 36 blanks where every local build answers none. The Hub now ignores a blank.
   **The live 0077 is not this repo's 0077** (Alfred, 22 December, who stopped the first 0086 before anything changed): its functions take other
   arguments and name other stages. The first 0086 replaced those functions by name and would have broken every checkpoint. The rewritten one
   replaces none of them and is proven on a stand-in for the live database. Until the live 0077 is settled, treat stages (approve, verify, the
   proof in While You Were Away) as not proven live, whatever the local suites say.
5. `tests/live_compare.sql` is one read-only query (5 KB) that lists every function and table where the live database differs from the repo.

## Still to run

The stages repair, once the live definitions are read. Then 4, 15 and 16 live, and Dot's arrival time on Dot's own clock, before it acknowledges. On Dave's phone:
the time to his screen.

Rerun: `tests/roomload.sh`, `tests/onestate.sh`, `tests/proof.sh`, `tests/workreliability.sh`, `tests/roomdelivery.sh`.
