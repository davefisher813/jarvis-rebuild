# The agent layer, Phase 4: verification

HAiGEN code seat, 2026-12-19. Astra's build order, step 4: "approved, implemented, tested, merged, deployed, verified tracked
separately; scheduling proposed, approved, written, read back." Built on Phases 1 to 3 (`AGENT-LAYER-PHASE1.md` to `PHASE3.md`). This is
the last phase in Astra's order. Dave's balance rule governs every surface: "visible as a benefit, invisible as machinery. The user sees
the scoreboard, never the playbook." Astra's addition: a consequential failure or uncertainty is always surfaced.

## What landed

| Part | Where | Proof |
| --- | --- | --- |
| Schema | `jarvis-core/supabase/migrations/0077_agent_verification.sql` (needs 0074, 0075, 0076) | `jarvis-core/supabase/tests/verification.sh`: 47 checks on a local Postgres 16, the whole chain, rollback and forward. `continuity.sh`, `coordination.sh` and `execution.sh` still pass. |
| Rollback | `jarvis-core/supabase/rollback/0077_agent_verification_down.sql` | In `verification.sh`. |
| Gateway | `stage` in `src/substrate/gateway/` (four new refusal codes with their words) | `src/substrate/gateway/verification.test.ts` |
| The Hub | A work row says where it stands or what failed; a tap opens `src/hub/StageSheet.tsx` ("The Proof") | `src/hub/stages.test.tsx` (7), light and dark renders at 390 |
| While You Were Away | `src/today/verifiedWork.ts`, the proof band in `TodayPage.tsx` | `src/today/verifiedWork.test.ts` (5), `src/today/proofAway.test.tsx` (2) |

## Two tracks, each stage its own record

- **The work:** approved, implemented, tested, merged, deployed, verified. On screen: Approved, Built, Tested, Merged, Live, Verified.
- **The calendar:** proposed, approved, written, read back. On screen: Proposed, Approved, On the Calendar, Checked on the Calendar.

Every stage is a row in `work_stage` with its evidence (up to 1000 characters), an optional reference, who recorded it and when. The
table is append-only; the newest record of a stage is the one that counts, so a stage can pass and later fail.

## The rules, in the database

- **In order.** A stage needs the one before it reached (`STAGE_SKIPPED`, with the stage it needs).
- **Approval is Dave's.** An agent records approved only by citing one of his own rulings in force (direct, active) as its reference;
  otherwise `APPROVAL_REQUIRED`, and he gives it himself on the Hub.
- **Nobody checks their own work.** An agent that recorded implemented or deployed (or written) cannot record verified (or read back) on
  the same work (`SELF_VERIFY`). Dave can.
- **Failures stay up.** A failed stage rides on the work, on the Hub, in the warn colour, until that stage is reached.
- **Done means verified.** An item with a track begun cannot be checkpointed done until that track's last stage is reached
  (`NOT_VERIFIED`, saying what it needs).
- **A held item takes no stage; another agent's live lease refuses one** (`HELD`, `CLAIMED`).
- **His own hands:** `stage_record` (signed in, AI switch on) gives approved, verified or read back, and nothing else.

## Where he sees it (the four places, and nothing more)

1. **While You Were Away, as proof.** Work someone else checked in the last day is one row: what it was, and "Verified by" or "Checked
   by" who. A later failed check takes the row away. It opens the AI Hub. Nothing checked, nothing drawn.
2. **The AI Hub.** A row says one thing about a track: where it stands ("Live"), or what failed ("Tests Failed: ..." in the warn
   colour). A track waiting on his approval puts the work in Waiting on You. The sheet lists each stage with its proof, who gave it and
   the day; when the next stage is his, it takes his words and saves it (Approve, It Works, It's There).
3. **The rare earned line.** At three or more pieces of work verified in the week, one quiet line under the AI switch: "3 Pieces of Work
   Verified This Week". Below three, nothing.
4. Onboarding's one mention of the benefit is unchanged.

Evidence is shown in Title Case, but an identifier in it (a commit, a file name, an address) keeps the exact shape it was given
(`proofCase` in `hub/stages.ts`): "Commit 8def165", never "8Def165".

## Found and fixed while building

- A variable named `id` in the write function was ambiguous with the work item's column; renamed.
- A check that would have stopped a revoked connection's stage rows from keeping their history (the connection is set null on delete)
  was taken out.

## Not done here

- 0074, 0075, 0076 and 0077 are not applied to the live database. Whoever holds it applies them in order after a backup (Alfred's
  lane), then mints agent tokens. Until then the Hub shows no stages, While You Were Away shows no proof, and the gateway's `stage`
  answers unavailable.
- With this phase, Astra's four steps are built. Nothing in the agent layer widens Dave's 18 December grant or turns on remote writers.

## The live repair (0088, 22 December 2026)

The live comparison showed the live database had another version of this: stages named setup, data, code, integrate, run and verify, functions
with other arguments, and none of the approval or self-verify rules. The app and the gateway call the version above, so every stage call failed
live. `0088_stage_repair.sql` replaces it with this one in a single transaction. It drops the old table only if it is empty; otherwise it is kept
as `work_stage_before_0088`, readable by nobody signed in. If it finds something it does not recognise it stops with nothing changed.

Also in that comparison: thirteen functions differ only in comments and one only in line breaks. `email_account` has five live-only columns, and
there are seven live-only email and cron functions. 0088 touches none of these.

Status: built and proved locally (`tests/stagerepair.sh`). Not applied live.

**Applied live.** P1 said so in the Room on 22 December 2026 ("0088 is in, so stages can be used on live jobs again"), Alfred relayed it on
27 December, and that day the live door refused an assistant's Approved with `APPROVAL_REQUIRED`, which is this migration's own rule.
The same day showed what the rule means in practice: only three direct rulings exist (D3, D4, D5), so on any other build no assistant can
record the first stage. His own Approve on a job with no step yet starts it (`hub/StageSheet.tsx`); `AGENT-GUIDE.md`, "A build is a job".

## A build says it is a build (0102, 27 December 2026)

Status: built and proved locally (`tests/buildtrack.sh`, 95 checks on a real local Postgres 16). **NOT applied live** by the session
that wrote it. Applying it is Alfred's step, below.

**Why.** Dave, in the Room, 26 December: "We should make it so users automatically get progress trackers for builds." On 27 December
the app was given an Approve on every open job with no step yet, so a build could start its track at all. Dot reviewed that change the
same day and found four things, each confirmed against 0088's own text and now against a real database:

1. The sheet offered a build's first step on ANY open job, so work that was no build could be given a build's tracker.
2. `done` only looked at tracks that existed, so a build with no stage was done on a link.
3. An assistant's Approved counted under ANY direct ruling of his in force, not one that covers the job.
4. A first stage that failed left `complete` null, and `not null` is not true, so the job was let through as done.

Then Dave, 27 December, in reply to a report asking for his approval of one job: "I approve".

**What 0102 does.**
- A job says what it is, once, when it opens: `work_item.track` (`software` or `schedule`) and, where it is done under a ruling,
  `work_item.scope`. Both ride on `checkpoint`'s update. A different word later, or any word after the first stage, is `TRACK_SET`. A
  stage on the other track is `TRACK_MISMATCH`, from an assistant or from his own hand.
- The Hub's read (`continuity_overview`) carries `tracks`: every open job that said what it is, and whose its first step is. The app
  draws such a job's tracker at nothing of six before any stage exists (`hub/hubClient.ts` `tracksFor`). That is the "automatically".
- **Whose the first step is, is his setting, per assistant** (`build_grant`, `build_grant_set`, `build_grants`; "Start a Build" on the
  assistant's page, beside the tiers and the day switch). Ask Me for every assistant on every account until the owner moves it: the job
  waits under Waiting on You and his Approve is one tap, words optional. You're Free: the assistant's own Approved is taken, the record's
  `evidence_ref` is `standing` whatever it cited, and the sheet says "Free to Start Builds" on that stage. Never: it opens no build and
  records no build step. The migration gives Free to nobody. The calendar track is not touched by the switch: its approval is his alone.
- **Citing a ruling approves nothing** (hole 3, and Dot's second review). The first form of this file bound a cited ruling to the
  job's `scope`; but the scope is the assistant's own word, so an assistant could open any job, a calendar job included, under
  `design.d3` and approve it itself. Now an assistant's Approved is taken one way only: on a build, under his switch, on a job that
  assistant has (`owner_connection_id`, else the one that opened it) and has not put to him (`next_owner` is not Dave). The Hub's
  `starts` follows the same rule, so the screen and the database never disagree about whose step it is. `scope` stays as a label.
  This is a change from 0088, where "cited from his ruling" approved: after 0102 it does not.
- **A job is never named and done in one call** (Dot's second review): a new job with `track` and `status: done`, a plain job
  given both at once, and a job already done given `track`, each answer `NOT_VERIFIED` and write nothing. The done gate reads the
  job's row, and the word was not on the row yet. A job already done is opened again in the call that names it.
- A job that said it is a build is never done until its track is finished, stage or no stage (hole 2). `complete` is never null, and the gate reads "is not true" (hole 4). The
  sheet offers Approve only on a job that said it is a build (hole 1); against a database without 0102 it offers it only on a job the
  assistant put in front of him (`StageSheet`'s `startsHere`), which is how the one live job stands today.
- An assistant is told its own tier: `checkpoint` answers `build` when it opens a build, and `resume` carries `track`, `scope`, `build`.

**What it replaces.** Three of 0088's functions (`jarvis_track_json`, `jarvis_stage_write`, `jarvis_checkpoint_0085`), in place, and it
wraps three doors by renaming what is live to `jarvis_checkpoint_0101`, `jarvis_resume_0101` and `jarvis_overview_0101`. If 0088 is
ever run again, run 0102 again after it. The rollback (`rollback/0102_build_track_down.sql`) puts all six back word for word (the
proof compares them) and removes what 0102 added, as every rollback here does: it deletes each assistant's build switch and each
job's declared track. Stages already recorded stay.

**His own level.** `ops/build_free_on.sql` sets ONE account's assistants free, by sign-in email, and never changes a choice he already
made. It is run only on his own order for it, in his own words, by whoever holds that order. His two words on 27 December are quoted
above as he gave them; reading them as that order is a reading, and the script was not run on it by the session that wrote it.

**Not done, said plainly.** Nothing here was run against the live database. The job opened live on 27 December
(`042e30bd`, "Start a Build's Tracker With One Tap") has no track, because the live door does not know the word yet; it still waits on
his tap. A tracker in the chat thread or on Projects is not built (his balance rule names four places).

### Alfred's step for 0102

After 0086 and 0088. Run `jarvis-core/supabase/migrations/0102_build_track.sql` in the SQL Editor. It stops with "0102 stopped,
nothing changed" if either is missing, and it is safe to run twice. Then:

```sql
select
  (select count(*) from information_schema.columns where table_name = 'work_item' and column_name in ('track', 'scope')) as job_says_what_it_is,
  to_regclass('public.build_grant') is not null as his_switch_exists,
  (select count(*) from build_grant) as nobody_given_free_by_it,
  (select prosrc like '%standing%' from pg_proc where proname = 'jarvis_stage_write') as free_is_marked,
  (select prosrc like '%is distinct from true%' from pg_proc where proname = 'jarvis_checkpoint_0085') as done_gate_closed,
  to_regprocedure('public.jarvis_overview_0101()') is not null as old_read_kept,
  has_function_privilege('authenticated', 'build_grant_set(uuid,text)', 'execute') as he_can_set_it,
  not has_function_privilege('service_role', 'build_grant_set(uuid,text)', 'execute') as the_server_cannot,
  (select prosrc not like '%source_kind%' from pg_proc where proname = 'jarvis_stage_write') as citing_approves_nothing,
  (select prosrc like '%here and w.track is null%' from pg_proc where proname = 'continuity_checkpoint') as named_and_done_refused;
```

Expected: 2, true, 0, true, true, true, true, true, true, true. Do not run it until Dot has passed the file: the first form of it was
merged with four holes Dot then found, and the sha256 of the file to run is the one posted in the Room after that review. Then record it in `schema_migrations` as the others are.

`ops/build_free_on.sql` is a separate step and only on Dave's own order for it.
