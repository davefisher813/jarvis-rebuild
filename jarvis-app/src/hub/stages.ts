// WHERE A PIECE OF WORK STANDS, IN WORDS (the agent layer, Phase 4, migration 0077). Astra's step 4: "approved, implemented, tested,
// merged, deployed, verified tracked separately; scheduling proposed, approved, written, read back." Dave's balance rule: visible as a
// benefit, invisible as machinery. So a row says one thing, where the work stands ("Live", "Verified") or what failed, in the key's
// warn colour; the stages and their proof are one tap away, on the work's own sheet.

import type { StageName, TrackState } from "./hubClient";
import { titleCase } from "../shared/casing";

export const STAGE_WORDS: Record<StageName, string> = {
  approved: "Approved", implemented: "Built", tested: "Tested", merged: "Merged", deployed: "Live", verified: "Verified",
  proposed: "Proposed", written: "On the Calendar", read_back: "Checked on the Calendar",
};

export const FAILED_WORDS: Record<StageName, string> = {
  approved: "Not Approved", implemented: "Build Failed", tested: "Tests Failed", merged: "Merge Failed", deployed: "Release Failed",
  verified: "Check Failed", proposed: "Proposal Failed", written: "Couldn’t Save to the Calendar", read_back: "Not on the Calendar",
};

/** The stage that comes next on a track, or null when it is complete. */
export function nextStage(t: TrackState): StageName | null {
  if (t.complete) return null;
  const order: StageName[] = t.track === "software"
    ? ["approved", "implemented", "tested", "merged", "deployed", "verified"]
    : ["proposed", "approved", "written", "read_back"];
  if (t.failed) return t.failed.stage;
  return t.reached ? order[order.indexOf(t.reached) + 1] ?? null : order[0]!;
}

/** The stage Dave can give himself next: his approval, or his own check once it is live or written. */
export function hisStage(t: TrackState): "approved" | "verified" | "read_back" | null {
  const n = nextStage(t);
  return n === "approved" || n === "verified" || n === "read_back" ? n : null;
}

/** The track waits on him: only his approval does (a check is something anyone else may also give). */
export const waitsOnHim = (t: TrackState): boolean => nextStage(t) === "approved";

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
