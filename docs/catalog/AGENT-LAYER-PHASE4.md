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
