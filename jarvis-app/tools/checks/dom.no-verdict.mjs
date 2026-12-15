// walls.no-verdict: no surface shows a readiness or recovery score, or tells the person what their body is ready for.
import { snapshotTargets, words, page, node } from "./_lib.mjs";

const VERDICT = /\breadiness\b|\brecovery score\b|\bbody battery\b|\bstrain score\b|\b(you(?:'re| are)|body is) (?:ready|not ready|recovered|under-?recovered)\b|\byou should (?:rest|train|skip)\b|\byour body (?:needs|wants)\b/i;
// "Ready to Train" alone is the eyebrow over the next workout's Start card on Dave's Health page (src/brain/HealthBody.tsx): it says the
// workout is set, not that the body is ready. A sentence about the person ("you're ready to train") is a verdict and is refused.

export default {
  id: "dom.no-verdict",
  what: "Every word on every captured page, against the words of a readiness score or a verdict on the body.",
  measure: (s) => s.nodes.map((n) => [n, VERDICT.exec(words(n))]).filter(([, m]) => m).map(([n, m]) => `${s.key}: "${words(n).slice(0, 50)}" says "${m[0]}"`),
  targets: snapshotTargets,
  faults: [page([node("Readiness 82")]), page([node("You're ready to train hard today")])],
  cleans: [page([node("Ready to Train", { cls: "h-eyebrow" }), node("Upper A"), node("Last Time 135 × 8"), node("Ready When You Are", { tag: "button", control: true, full: "Ready When You Are" })])],
};
