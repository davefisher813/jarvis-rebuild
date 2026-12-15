// colour.gold-pr-only: anything the browser drew in the kit's gold says PR. The gold is read from the page's own resolved kit values
// (--hl-gold, --hl-gold-ink on the root, as the browser held them in that theme), and each word on the page is compared by the colour and
// the background the browser resolved for it.
import { snapshotTargets, rgba, sameColour, words, page, node } from "./_lib.mjs";

const PR = /\bPRs?\b|\bPersonal Records?\b/i;

function measure(s) {
  const golds = ["--hl-gold", "--hl-gold-ink"].map((k) => rgba(s.root?.[k])).filter(Boolean);
  if (!golds.length) return [`${s.key}: the page has no gold in its kit values to measure against`];
  const out = [];
  for (const n of s.nodes) {
    const t = words(n);
    if (!t) continue;
    for (const [what, v] of [["text", n.color], ["background", n.bg]]) {
      const c = rgba(v);
      if (golds.some((g) => sameColour(c, g)) && !PR.test(t)) out.push(`${s.key}: "${t.slice(0, 40)}" is drawn in gold (${what}) and is not a PR`);
    }
  }
  return out;
}

const root = { "--hl-gold": "#FFD60A", "--hl-gold-ink": "#FFD60A" };
export default {
  id: "dom.gold-pr",
  what: "Every word on every captured page, by the colour and background the browser resolved, against the page's own gold.",
  measure,
  targets: snapshotTargets,
  faults: [
    page([node("Warm-Up", { color: "rgb(255, 214, 10)" })], root),
    page([node("Best Week", { bg: "rgb(255, 214, 10)" })], root),
  ],
  cleans: [page([node("6 PRs", { color: "rgb(255, 214, 10)" }), node("PR", { bg: "rgb(255, 214, 10)" }), node("Warm-Up", { color: "rgb(255, 159, 10)" })], root)],
};
