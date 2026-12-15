// DAVE'S LEDGER: the one record of the authority above a rule (Dave's order, relayed by Alfred, 2026-12-14, guarantee 4: "Dave is the
// only authority above a rule; his overrides go in an append-only ledger in the book, scoped and dated, and print on the manifest").
//
// src/catalog/dave-ledger.jsonl, one entry per line, each numbered, dated, chained to the one before it by hash and sealed by its own.
// This tool only ever appends. tools/checks/ledger.chain.mjs checks the chain on every build, and that every version git holds is the
// start of the file now, so an edit or a removal fails the build. Write an entry only with Dave's own words, the day he gave them, and
// who relayed them; an entry is never written for him.
//
//   node tools/dave-ledger.mjs override --rule walls.missed-once --scope "client.today--missed--*" --words "..." --via Alfred [--date YYYY-MM-DD] [--expires YYYY-MM-DD]
//   node tools/dave-ledger.mjs eye --rule look.high-end --target client.today--normal--dark --words "..." --via Alfred [--date YYYY-MM-DD]
//   node tools/dave-ledger.mjs list
import { readFileSync, appendFileSync, existsSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(APP, "src", "catalog", "dave-ledger.jsonl");
const seal = (e) => createHash("sha256").update(JSON.stringify(e, Object.keys(e).sort())).digest("hex");
const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : undefined; };
const lines = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l)) : []);
const kind = process.argv[2];

if (kind === "list") {
  for (const e of lines()) console.log(`${e.seq}  ${e.date}  ${e.kind}${e.rule ? "  " + e.rule : ""}${e.scope ? "  scope " + e.scope : ""}${e.target ? "  " + e.target : ""}${e.expires ? "  until " + e.expires : ""}\n     "${e.words}"${e.via ? " (via " + e.via + ")" : ""}`);
  process.exit(0);
}
if (kind === "genesis") {
  if (existsSync(FILE) && lines().length) { console.error("REFUSED: the ledger has its genesis already."); process.exit(1); }
  const e = { seq: 1, kind: "genesis", date: arg("date") ?? new Date().toISOString().slice(0, 10), by: "the gate", words: "Opened under Dave's order of 2026-12-14 (relayed by Alfred): Dave is the only authority above a rule; his overrides are written here, scoped and dated, and never edited or removed.", prev: "0".repeat(64) };
  writeFileSync(FILE, JSON.stringify({ ...e, hash: seal(e) }) + "\n");
  process.exit(0);
}
if (kind !== "override" && kind !== "eye") { console.error("usage: override | eye | list (see the head of this file)"); process.exit(2); }
const all = lines();
if (!all.length) { console.error("REFUSED: no ledger to append to."); process.exit(1); }
const words = arg("words"), rule = arg("rule"), via = arg("via");
if (!words || !rule || !via) { console.error("REFUSED: an entry needs --rule, Dave's --words, and --via (who relayed them)."); process.exit(1); }
const last = all[all.length - 1];
const e = { seq: last.seq + 1, kind, rule, date: arg("date") ?? new Date().toISOString().slice(0, 10), by: "Dave", via, words };
if (kind === "override") {
  e.scope = arg("scope");
  if (!e.scope) { console.error("REFUSED: an override needs a --scope (a target, or a pattern with *)."); process.exit(1); }
  if (arg("expires")) e.expires = arg("expires");
} else {
  e.target = arg("target");
  const p = join(APP, "..", "docs", "catalog", "renders", `${e.target}.jpg`);
  if (!e.target || !existsSync(p)) { console.error("REFUSED: an eye entry names a render on file (--target <surface>--<state>--<theme>)."); process.exit(1); }
  e.sha = createHash("sha256").update(readFileSync(p)).digest("hex");
}
e.prev = last.hash;
appendFileSync(FILE, JSON.stringify({ ...e, hash: seal(e) }) + "\n");
console.log(`appended entry ${e.seq}`);
