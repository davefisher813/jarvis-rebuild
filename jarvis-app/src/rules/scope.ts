import type { LearnedRuleData } from "./types";
import { DRAFT_EDIT_SCOPE } from "../brain/writingProposals";
import { TUNING_SCOPE_PREFIX } from "./tuning";
import { SPELLING_SCOPE } from "./spelling";

// WHERE A RULE APPLIES, IN WORDS (M2 "Show scope before acceptance"; Dave, 22 December 2026: where a pick and the current app disagree, the
// pick wins). A rule has always been kept to its scope; nothing said which one.
export function scopeWords(scope: string): string {
  if (scope === "capture.category") return "When You Capture";
  if (scope === SPELLING_SCOPE) return "When You Say a Name";
  if (scope.startsWith("plan.")) return "When You Plan";
  if (scope === DRAFT_EDIT_SCOPE || scope.startsWith("voice.")) return "When You Write Email";
  if (scope.startsWith(TUNING_SCOPE_PREFIX)) return "On the Cards HAiGEN Shows";
  return "Only Where You Corrected It";
}

// NINETY DAYS, THEN IT ASKS (M3 "Suspend use 90 days after acceptance or renewal. Offer Keep or Forget once in memory review"). Only what
// was worked out from his corrections: a rule he made with one deliberate tap carries one line of evidence and never lapses.
export const REVIEW_AFTER_DAYS = 90;
export const inferred = (d: Pick<LearnedRuleData, "evidence">): boolean => d.evidence.length > 1;
export function needsReview(d: LearnedRuleData, now: number = Date.now()): boolean {
  const since = Date.parse(d.renewedAt ?? d.createdAt);
  return inferred(d) && Number.isFinite(since) && now - since >= REVIEW_AFTER_DAYS * 86_400_000;
}
