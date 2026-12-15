// tv.frozen: the Today TV guide is byte-identical to what Dave approved (2026-09-27, amended only on his word). Measured on its own: the
// region between the frozen markers, hashed here, against the approved hashes as the law records them (src/laws/tvGuide.test.ts, read as
// text for the two values; none of its code runs).
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { APP } from "./_lib.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const REGIONS = [
  { file: "src/today/YourDay.tsx", start: "  // === TV GUIDE, FROZEN (Dave 2026-09-27) ===", end: "  // === END TV GUIDE ===", name: "FROZEN_YOURDAY" },
  { file: "src/styles/components.css", start: "/* === TV GUIDE, FROZEN (Dave 2026-09-27)", end: "/* === END TV GUIDE === */", name: "FROZEN_CSS" },
];

/** input: { file, text, start, end, approved }. */
function measure({ file, text, start, end, approved }) {
  if (!/^[0-9a-f]{64}$/.test(approved ?? "")) return [`${file}: no approved hash on record to measure against`];
  const a = text.indexOf(start), b = text.indexOf(end);
  if (a < 0 || b < 0 || b < a) return [`${file}: the frozen markers are missing or out of order`];
  return sha(text.slice(a, b + end.length)) === approved ? [] : [`${file}: the TV guide was edited; only Dave can unfreeze it`];
}

const body = "a\n// === START ===\nthe guide\n// === END ===\nb\n";
const ok = sha("// === START ===\nthe guide\n// === END ===");
const plant = { file: "planted", start: "// === START ===", end: "// === END ===" };
export default {
  id: "tv.frozen",
  what: "The two frozen regions of the Today TV guide, hashed, against the approved hashes in src/laws/tvGuide.test.ts.",
  measure,
  targets() {
    const law = readFileSync(join(APP, "src", "laws", "tvGuide.test.ts"), "utf8");
    return REGIONS.map((r) => ({ id: r.file, input: { file: r.file, text: readFileSync(join(APP, r.file), "utf8"), start: r.start, end: r.end, approved: new RegExp(`const ${r.name} = "([0-9a-f]{64})"`).exec(law)?.[1] } }));
  },
  faults: [
    { ...plant, text: body.replace("the guide", "the guide, improved"), approved: ok },
    { ...plant, text: "no markers", approved: ok },
  ],
  cleans: [{ ...plant, text: body, approved: ok }],
};
