// WHERE A PIECE OF WORK STANDS, IN WORDS (the agent layer, Phase 4, migration 0077). Astra's step 4: "approved, implemented, tested,
// merged, deployed, verified tracked separately; scheduling proposed, approved, written, read back." Dave's balance rule: visible as a
// benefit, invisible as machinery. So a row says one thing, where the work stands ("Live", "Verified") or what failed, in the key's
// warn colour; the stages and their proof are one tap away, on the work's own sheet.

import { tracksFor, type ContinuityOverview, type StageName, type TrackState, type WorkItem } from "./hubClient";
import { titleCase } from "../shared/casing";

export const STAGE_WORDS: Record<StageName, string> = {
  approved: "Approved", implemented: "Built", tested: "Tested", merged: "Merged", deployed: "Live", verified: "Verified",
  proposed: "Proposed", written: "On the Calendar", read_back: "Checked on the Calendar",
};

export const FAILED_WORDS: Record<StageName, string> = {
  approved: "Not Approved", implemented: "Build Failed", tested: "Tests Failed", merged: "Merge Failed", deployed: "Release Failed",
  verified: "Check Failed", proposed: "Proposal Failed", written: "Couldn’t Save to the Calendar", read_back: "Not on the Calendar",
};

const orderOf = (t: TrackState): StageName[] => t.track === "software"
  ? ["approved", "implemented", "tested", "merged", "deployed", "verified"]
  : ["proposed", "approved", "written", "read_back"];

/** The stage that comes next on a track, or null when it is complete. */
export function nextStage(t: TrackState): StageName | null {
  if (t.complete) return null;
  const order = orderOf(t);
  if (t.failed) return t.failed.stage;
  return t.reached ? order[order.indexOf(t.reached) + 1] ?? null : order[0]!;
}

// THE PROGRESS TRACKER (Dave, in the Room, 26 December 2026: "We should make it so users automatically get progress trackers for builds", "Design
// the visuals and functions/features"). The team's design, Dot's and Duet's: one tracker per job, read from the job's own stage records and
// nothing else, steps done of steps in all and never a percent, the step in hand by name, and only what waits on him is loud. Every job with a
// track gets one with nothing for anyone to set up. It is drawn on the Hub, which is one of the four places work may show (his balance rule).

/** The step in hand: what is being done now, which is the stage after the last one reached. */
export const DOING_WORDS: Record<StageName, string> = {
  approved: "Waiting on Your Approval", implemented: "Building", tested: "Testing", merged: "Merging", deployed: "Going Live", verified: "Live, Not Checked Yet",
  proposed: "Being Proposed", written: "Going on the Calendar", read_back: "On the Calendar, Not Checked Yet",
};

/** A build whose first step is the assistant's own (he set it free to start builds, 0102): nothing waits on him, so it says so. */
export const STARTING = "Starting";
/** The first step is the assistant's own: a job that said it is a build, with no stage yet, opened by an assistant he set free. */
const startsItself = (t: TrackState): boolean => t.track === "software" && t.reached === null && !t.failed && t.starts === "free";

export interface TrackProgress { done: number; total: number; /** The step in hand, or null when the track is complete or a step failed. */ now: string | null }
/** How far a track is: stages reached, of the stages it has. A failed step is not counted and names no step in hand: its own line says what failed. */
export function trackProgress(t: TrackState): TrackProgress {
  const order = orderOf(t), next = nextStage(t);
  return { done: t.complete ? order.length : t.reached ? order.indexOf(t.reached) + 1 : 0, total: order.length, now: t.failed || !next ? null : startsItself(t) ? STARTING : DOING_WORDS[next] };
}

/** The stage Dave can give himself next: his approval, or his own check once it is live or written. */
export function hisStage(t: TrackState): "approved" | "verified" | "read_back" | null {
  if (startsItself(t)) return null;
  const n = nextStage(t);
  return n === "approved" || n === "verified" || n === "read_back" ? n : null;
}

/** The track waits on him: only his approval does (a check is something anyone else may also give), and not where the first step is
 *  the assistant's own. */
export const waitsOnHim = (t: TrackState): boolean => nextStage(t) === "approved" && !startsItself(t);

export const isYours = (w: WorkItem) => w.next_owner.trim().toLowerCase() === "dave";
export interface JobSides { yours: WorkItem[]; inHand: WorkItem[]; tracksOf(w: WorkItem): TrackState[] }
/** The open jobs, by whose the next step is: his, or an assistant's. One rule for the Assistants page and for the conversation, so neither says nothing
 *  waits on him while the other shows it. One that waits on a question of his is that question, and is not said twice. */
export function jobSides(work: Pick<ContinuityOverview, "items" | "questions" | "stages" | "tracks">): JobSides {
  const asked = new Set((work.questions ?? []).flatMap((q) => [q.work_item_id, ...q.blocked_work]).filter((x): x is string => !!x));
  // Its stage records, or, for a job that said it is a build and has none yet, that track at nothing of six (0102). A job its assistant
  // put in front of him waits on him whatever that assistant's switch says: the line says so and its sheet gives him Approve.
  const tracksOf = (w: WorkItem): TrackState[] => tracksFor(work, w.id).map((t) => (t.starts === "free" && isYours(w) ? { ...t, starts: "ask" as const } : t));
  // A track waiting on his approval is his, whoever owns the next step otherwise.
  const his = (w: WorkItem) => isYours(w) || tracksOf(w).some(waitsOnHim);
  return { yours: work.items.filter((w) => his(w) && !(w.status === "waiting" && asked.has(w.id))), inHand: work.items.filter((w) => !his(w)), tracksOf };
}

/** What is recorded when he approves with a tap and no words of his own. It says what happened and puts no words in his mouth. */
export const APPROVED_BY_TAP = "Your tap on this job";
/** The mark the database writes on an approval an assistant gave itself under his switch (0102). Never a ruling's id. */
export const STANDING_REF = "standing";

/** The one fact a row says about a track: what failed (warn), or where it stands. */
export function trackFact(t: TrackState): { text: string; tone?: "warn" } | null {
  if (t.failed) return { text: FAILED_WORDS[t.failed.stage], tone: "warn" };
  return t.reached ? { text: STAGE_WORDS[t.reached] } : null;
}

/** The words on his save, for the stage he gives. */
export const HIS_SAVE: Record<"approved" | "verified" | "read_back", string> = {
  approved: "Approve", verified: "It Works", read_back: "It’s There",
};

/** Proof reads as words in Title Case, but an identifier in it (a commit, a file, an address, a number with letters) is evidence and
 *  keeps the exact shape it was given: "Commit 8def165" never becomes "8Def165". */
export function proofCase(text: string): string {
  const raw = text.trim().split(/\s+/);
  const cased = titleCase(text).split(" ");
  if (cased.length !== raw.length) return cased.join(" ");
  return cased.map((w, i) => (/\d|[./:#@_]\S/.test(raw[i]!) ? raw[i]! : w)).join(" ");
}
