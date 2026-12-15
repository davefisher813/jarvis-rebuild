// type.number-word: a line that leads with a number capitalizes the word behind it ("2 Blocks", never "2 blocks", Dave 2026-10-05).
// Measured on what the browser drew: a line the stylesheet capitalizes or sets in capitals passes as drawn. Units and the small words a
// title keeps lower ("3 of 4", "135 lb", "4 x 8") are not words behind a number.
import { snapshotTargets, page, node } from "./_lib.mjs";

const MINOR = new Set(["of", "to", "per", "x", "a", "an", "and", "or", "in", "at", "on", "by", "for", "vs", "lb", "lbs", "kg", "g", "km", "mi", "m", "ft", "s", "sec", "secs", "min", "mins", "h", "hr", "hrs", "am", "pm", "a.m.", "p.m.", "st", "nd", "rd", "th"]);
const LEAD = /^[+-]?\d[\d,.:/]*\s+([a-z][a-z.'’-]*)/;

function measure(s) {
  const out = [];
  for (const n of s.nodes) {
    if (n.tt === "capitalize" || n.tt === "uppercase") continue;
    const m = LEAD.exec(n.text || "");
    if (m && !MINOR.has(m[1].toLowerCase())) out.push(`${s.key}: "${n.text.slice(0, 40)}" leads with a number and a lowercase word`);
  }
  return out;
}

export default {
  id: "dom.number-word",
  what: "Every line on every captured page that leads with a number, as the browser drew it.",
  measure,
  targets: snapshotTargets,
  faults: [page([node("2 blocks")]), page([node("3 sets left")])],
  cleans: [page([node("2 Blocks"), node("3 of 4 Done"), node("135 lb"), node("4 x 8"), node("2 blocks", { tt: "capitalize" })])],
};
