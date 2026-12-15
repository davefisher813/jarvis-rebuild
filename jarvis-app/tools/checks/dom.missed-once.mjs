// walls.missed-once: a missed workout is said once, plainly. On every captured page: no streak, no shaming words; and no single row (a
// control) or line says "missed" more than once.
import { snapshotTargets, words, page, node } from "./_lib.mjs";

const SHAME = /\bstreaks?\b|\bin a row\b|\byou failed\b|\byou missed\b|\bbroke your\b|\bdon[’']?t break\b|\bslack(ing|er)\b|\bno excuses?\b|\bget back on track\b|\bfell off\b|\blazy\b/i;
// A control's whole text runs its parts together ("WednesdayMissed"), so a capital Missed counts wherever it starts.
const count = (t) => (t.match(/Missed|MISSED|(?<![A-Za-z])missed/g) ?? []).length;

function measure(s) {
  const out = [];
  for (const n of s.nodes) {
    const t = words(n);
    const m = SHAME.exec(t);
    if (m) out.push(`${s.key}: "${t.slice(0, 50)}" says "${m[0]}"`);
    if (count(t) > 1) out.push(`${s.key}: "${t.slice(0, 50)}" says missed ${count(t)} times`);
  }
  return out;
}

export default {
  id: "dom.missed-once",
  what: "Every word on every captured page, and every control's whole text, against the shame words and a second missed.",
  measure,
  targets: snapshotTargets,
  faults: [
    page([node("Don't break your streak")]),
    page([node("Missed Wednesday · Missed Friday", { tag: "button", control: true, full: "Missed Wednesday Missed Friday" })]),
  ],
  cleans: [page([node("Upper A"), node("Missed"), node("Upper A Wednesday Missed", { tag: "button", cls: "row", control: true, full: "Upper A Wednesday Missed" })])],
};
