// gate.ledger-append-only: Dave's ledger (src/catalog/dave-ledger.jsonl) is append-only. Each line is one entry, numbered in order, chained
// to the one before by hash (prev), and sealed by the hash of its own content (hash). An override names a rule, a scope, a date and
// Dave's words; an eye entry names a rule, the render he looked at and that render's hash. Every earlier version of the file that git still
// holds must be the start of the file as it is now: nothing written is ever edited or taken out.
//
// What this proves and what it does not: it proves the record was not changed after it was written. It does not prove Dave wrote it; the
// entry says who relayed his words (via), and the commit that adds it says who added it.
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { LEDGER, REPO, rel } from "./_lib.mjs";
import { RULES } from "../../src/catalog/rulesSpec.ts";

const RULE_IDS = new Set(RULES.map((r) => r.id));
const ZERO = "0".repeat(64);
const seal = (e) => { const { hash, ...rest } = e; return createHash("sha256").update(JSON.stringify(rest, Object.keys(rest).sort())).digest("hex"); };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The entries, or the reasons they cannot be trusted. Shared by this check and eye.signed; the gate reads overrides only through it. */
export function readLedger(text) {
  const out = [], bad = [];
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  let prev = ZERO;
  lines.forEach((line, i) => {
    let e;
    try { e = JSON.parse(line); } catch { bad.push(`line ${i + 1} does not parse`); return; }
    const at = `entry ${i + 1}`;
    if (e.seq !== i + 1) bad.push(`${at}: numbered ${e.seq}, expected ${i + 1}`);
    if (e.prev !== prev) bad.push(`${at}: not chained to the entry before it`);
    if (e.hash !== seal(e)) bad.push(`${at}: its content does not match its seal (edited after it was written)`);
    if (!DATE.test(e.date ?? "")) bad.push(`${at}: no date`);
    if (!(typeof e.words === "string" && e.words.trim())) bad.push(`${at}: no words`);
    if (i === 0 && e.kind !== "genesis") bad.push(`${at}: the ledger does not open with its genesis entry`);
    if (i > 0 && e.kind === "genesis") bad.push(`${at}: a second genesis`);
    if (e.kind === "override" || e.kind === "eye") {
      if (e.by !== "Dave") bad.push(`${at}: an ${e.kind} is Dave's alone; this one is by ${e.by}`);
      if (!RULE_IDS.has(e.rule)) bad.push(`${at}: names no rule in the registry (${e.rule})`);
    }
    if (e.kind === "override") {
      if (!(typeof e.scope === "string" && e.scope.trim())) bad.push(`${at}: an override without a scope`);
      if (e.expires != null && !DATE.test(e.expires)) bad.push(`${at}: an expiry that is not a date`);
    } else if (e.kind === "eye") {
      if (!(typeof e.target === "string" && e.target)) bad.push(`${at}: an eye entry that names no render`);
      if (!/^[0-9a-f]{64}$/.test(e.sha ?? "")) bad.push(`${at}: an eye entry without the render's hash`);
    } else if (e.kind !== "genesis") bad.push(`${at}: unknown kind ${e.kind}`);
    prev = e.hash;
    out.push(e);
  });
  if (!lines.length) bad.push("the ledger is empty; it opens with its genesis entry");
  return { entries: out, bad };
}

/** input: { text: the ledger now, earlier: [{ at, text }] every version git holds }. */
function measure({ text, earlier }) {
  const out = readLedger(text).bad;
  for (const v of earlier) if (!text.startsWith(v.text)) out.push(`the ledger as committed at ${v.at} is not the start of the ledger now: an entry was edited or taken out`);
  return out;
}

const make = (entries) => {
  let prev = ZERO;
  return entries.map((e, i) => {
    const x = { seq: i + 1, ...e, prev };
    x.hash = seal(x);
    prev = x.hash;
    return JSON.stringify(x);
  }).join("\n") + "\n";
};
const genesis = { kind: "genesis", date: "2026-12-15", by: "the gate", words: "planted" };
const override = { kind: "override", rule: "walls.missed-once", scope: "client.today--missed--*", date: "2026-12-15", by: "Dave", via: "planted", words: "planted" };
const good = make([genesis, override]);

export default {
  id: "ledger.chain",
  what: "src/catalog/dave-ledger.jsonl as it is now, and every earlier version of it git holds.",
  measure,
  targets() {
    if (!existsSync(LEDGER)) return [{ id: "src/catalog/dave-ledger.jsonl", input: { text: "", earlier: [] } }];
    const path = "jarvis-app/" + rel(LEDGER);
    const git = (...a) => execFileSync("git", a, { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    let earlier = [];
    try {
      earlier = git("log", "--format=%H", "-n", "200", "--", path).split("\n").filter(Boolean).map((h) => ({ at: h.slice(0, 10), text: git("show", `${h}:${path}`) }));
    } catch { earlier = []; /* no history here (a deploy without .git): the chain is still checked */ }
    return [{ id: rel(LEDGER), input: { text: readFileSync(LEDGER, "utf8"), earlier } }];
  },
  faults: [
    { text: good.replace('"words":"planted","prev"', '"words":"edited","prev"').replace(/"scope":"client.today--missed--\*"/, '"scope":"*"'), earlier: [] },
    { text: make([genesis]), earlier: [{ at: "planted", text: good }] },
    { text: make([genesis, { ...override, by: "Alfred" }]), earlier: [] },
  ],
  cleans: [{ text: good, earlier: [{ at: "planted", text: make([genesis]) }] }],
};
