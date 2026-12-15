// look.high-end: only Dave's eye judges it. This check holds him to the exact picture he looked at: each render of a surface the rule
// names is signed only by an eye entry in his ledger whose hash is that picture's hash now. A render changed after he signed it is
// unsigned again. Until every render is signed, the rule is UNENFORCED in the book and on every release manifest.
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { RENDERS, LEDGER } from "./_lib.mjs";
import { readLedger } from "./ledger.chain.mjs";
import { RULES } from "../../src/catalog/rulesSpec.ts";
import { SURFACES } from "../../src/catalog/catalogSpec.ts";

const RULE = "look.high-end";
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

/** input: { key, sha: the picture's hash now (null if missing), signed: the hashes Dave's eye entries record for this render }. */
const measure = ({ key, sha: now, signed }) => (!now ? [`${key}: no picture to sign`] : signed.includes(now) ? [] : [`${key}: ${signed.length ? "changed since Dave signed it" : "not yet signed by Dave"}`]);

export default {
  id: "eye.signed",
  what: "Each render of the surfaces look.high-end names, hashed, against the eye entries in Dave's ledger.",
  measure,
  targets() {
    const rule = RULES.find((r) => r.id === RULE);
    const { entries, bad } = existsSync(LEDGER) ? readLedger(readFileSync(LEDGER, "utf8")) : { entries: [], bad: ["no ledger"] };
    // A ledger that cannot be trusted signs nothing.
    const eyes = bad.length ? [] : entries.filter((e) => e.kind === "eye" && e.rule === RULE);
    const out = [];
    for (const s of SURFACES) {
      if (!rule?.surfaces?.includes(s.id)) continue;
      for (const st of s.states) for (const t of ["dark", "light"]) {
        const key = `${s.id}--${st.id}--${t}`;
        const p = join(RENDERS, key + ".jpg");
        out.push({ id: key, input: { key, sha: existsSync(p) ? sha(p) : null, signed: eyes.filter((e) => e.target === key).map((e) => e.sha) } });
      }
    }
    return out;
  },
  faults: [{ key: "k", sha: "a".repeat(64), signed: [] }, { key: "k", sha: "a".repeat(64), signed: ["b".repeat(64)] }],
  cleans: [{ key: "k", sha: "a".repeat(64), signed: ["a".repeat(64)] }],
};
