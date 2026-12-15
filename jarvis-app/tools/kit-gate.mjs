// THE GATE (Dave's orders, relayed by Alfred, 2026-12-14). Runs before every build (package.json "build") and as a law
// (src/laws/kitGate.test.ts). It enforces the rule registry, src/catalog/rulesSpec.ts, under the four guarantees of the second order:
//
//  1. ONE REGISTRY, EVERY RULE ACCOUNTED FOR. Every rule names its kind and its check. A rule with no working check must say so in its
//     `unenforced` mark, and the book and every release manifest print it. A rule unenforced and unmarked fails the build.
//  2. THE CHECKER IS SEPARATE. The checks live in tools/checks and read only the finished surface and the registries (gate.separation holds
//     them to it). This file runs them and reads their answers; it measures nothing itself.
//  3. EVERY CHECK PROVES IT IS ALIVE. Each check runs alone in its own thread and first measures its planted faults (each must be refused)
//     and its clean cases (each must pass), then the real book. A check that lets a fault through is dead: its rule counts as unenforced.
//     A check that refuses its clean case, or refuses every real target it measures, is sick, and a sick check blocks the build.
//  4. THE GATE FAILS SHUT, AND OVERRIDES ARE ON THE RECORD. A missing check, a check that throws, or one that runs past its time is a
//     refusal; there is no flag that skips a check. The only authority above a rule is Dave, through his ledger
//     (src/catalog/dave-ledger.jsonl, append-only, checked by ledger.chain): an override waives the findings in its scope until it expires,
//     and only while the ledger's chain holds. A passing run writes the manifest; `--stamp` copies it into the release, and refuses to
//     when there is none.
//
//   node tools/kit-gate.mjs                  run every check; exit 1 on any refusal
//   node tools/kit-gate.mjs --json           the same, the evaluation as JSON on stdout (the book's printer and the law read this)
//   node tools/kit-gate.mjs --stamp          after the build: put the manifest in dist/release-manifest.json and print it
//   node tools/kit-gate.mjs --inventory      every control face in the source and its count
//   node tools/kit-gate.mjs --write-baseline rewrite the debt baseline; refused if any file's debt would grow
import { Worker } from "node:worker_threads";
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

export const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHECKS = join(APP, "tools", "checks");
const CACHE = join(APP, "node_modules", ".cache", "haigen-gate");
export const MANIFEST = join(CACHE, "manifest.json");
const RELEASE = join(APP, "dist", "release-manifest.json");
const BASELINE = join(APP, "src", "kit", "gate-baseline.json");

/** How long a check may run before the gate stops it and refuses. A type-check of the catalog program is the slow one. */
const TIME = { default: 120_000, "catalog.states": 300_000 };
/** A check that refuses every one of at least this many real targets is sick, not strict. */
const SICK_AT = 3;

function runCheck(file, id) {
  const limit = TIME[id] ?? TIME.default;
  return new Promise((resolve) => {
    const w = new Worker(join(CHECKS, "_worker.mjs"), { workerData: { file: pathToFileURL(file).href } });
    const timer = setTimeout(() => { w.terminate(); resolve({ id, error: `ran past its ${limit / 1000}s` , timedOut: true }); }, limit);
    w.once("message", (m) => { clearTimeout(timer); w.terminate(); resolve(m); });
    w.once("error", (e) => { clearTimeout(timer); resolve({ id, error: String(e?.stack ?? e) }); });
    w.once("exit", (code) => { clearTimeout(timer); resolve({ id, error: `stopped (exit ${code}) without an answer` }); });
  });
}

const glob = (scope) => new RegExp("^" + scope.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");

export async function evaluate() {
  const t0 = Date.now();
  const { RULES } = await import("../src/catalog/rulesSpec.ts");
  const { readLedger } = await import("./checks/ledger.chain.mjs");
  const today = new Date().toISOString().slice(0, 10);
  const refusals = [];

  // The checks on disk, and every check a rule names.
  const onDisk = Object.fromEntries(readdirSync(CHECKS).filter((f) => f.endsWith(".mjs") && !f.startsWith("_")).map((f) => [f.slice(0, -4), join(CHECKS, f)]));
  const named = new Set(RULES.map((r) => r.check).filter(Boolean));
  for (const id of Object.keys(onDisk)) if (!named.has(id)) refusals.push(`ORPHAN CHECK: tools/checks/${id}.mjs enforces no rule in src/catalog/rulesSpec.ts. A check belongs to a rule.`);
  const ids = [...named].filter((id) => onDisk[id]);
  const results = Object.fromEntries((await Promise.all(ids.map((id) => runCheck(onDisk[id], id)))).map((r, i) => [ids[i], r]));

  // Dave's overrides, only from a ledger whose chain holds.
  const ledgerText = existsSync(join(APP, "src", "catalog", "dave-ledger.jsonl")) ? readFileSync(join(APP, "src", "catalog", "dave-ledger.jsonl"), "utf8") : "";
  const ledger = readLedger(ledgerText);
  const overrides = ledger.bad.length ? [] : ledger.entries.filter((e) => e.kind === "override");
  const live = overrides.filter((o) => !o.expires || o.expires >= today);

  const rules = [];
  for (const rule of RULES) {
    const out = { id: rule.id, kind: rule.kind, name: rule.name, check: rule.check, marked: rule.unenforced ?? null, status: null, why: [], findings: [], waived: [], targets: 0 };
    rules.push(out);
    const fail = (why) => { out.status = "REFUSED"; out.why.push(why); refusals.push(`${rule.id}: ${why}`); };
    const unenforced = (why) => {
      if (rule.unenforced) { out.status = "UNENFORCED"; out.why.push(why); }
      else fail(`UNENFORCED AND UNMARKED: ${why}. Make the check work, or mark the rule unenforced in src/catalog/rulesSpec.ts with the reason.`);
    };
    if (!rule.check) { unenforced("no check enforces it"); continue; }
    const r = results[rule.check];
    if (!onDisk[rule.check] || !r) { fail(`MISSING CHECK: tools/checks/${rule.check}.mjs is not there. The gate fails shut.`); continue; }
    if (r.timedOut) { fail(`TIMED OUT: ${rule.check} ${r.error}. The gate fails shut.`); continue; }
    if (r.error) { fail(`BROKEN CHECK: ${rule.check} threw: ${r.error.split("\n").slice(0, 3).join(" ")}. The gate fails shut.`); continue; }
    if (r.id !== rule.check) { fail(`BROKEN CHECK: tools/checks/${rule.check}.mjs calls itself ${r.id}.`); continue; }
    out.ms = r.ms;
    out.what = r.what;
    out.proof = { faults: r.faults.length, faultsRefused: r.faults.filter((n) => n > 0).length, cleans: r.cleans.length, cleansPassed: r.cleans.filter((f) => !f.length).length };
    const sickClean = r.cleans.map((f, i) => (f.length ? `clean case ${i + 1}: ${f[0]}` : null)).filter(Boolean);
    if (sickClean.length) { fail(`SICK CHECK: ${rule.check} refuses its own clean case (${sickClean.join("; ")}). A check that refuses what is right blocks the build until it is fixed.`); continue; }
    const dead = r.faults.map((n, i) => (n ? null : i + 1)).filter(Boolean);
    if (dead.length) { unenforced(`DEAD CHECK: ${rule.check} let planted fault ${dead.join(", ")} through`); continue; }
    out.targets = r.targets.length;
    if (!r.targets.length) { unenforced(`${rule.check} found nothing to measure`); continue; }
    const failing = r.targets.filter((t) => t.findings.length);
    if (rule.kind !== "eye" && r.targets.length >= SICK_AT && failing.length === r.targets.length) {
      fail(`SICK CHECK: ${rule.check} refuses every one of the ${r.targets.length} things it measured (first: ${failing[0].findings[0]}). A check that fails everything is treated as broken, never as news; if every one really is wrong, they are fixed before anything ships.`);
      continue;
    }
    for (const t of failing) {
      const o = live.find((x) => x.rule === rule.id && glob(x.scope).test(t.id));
      if (o) out.waived.push({ target: t.id, findings: t.findings, seq: o.seq, date: o.date, scope: o.scope, expires: o.expires ?? null, words: o.words, via: o.via });
      else out.findings.push(...t.findings);
    }
    if (out.findings.length) {
      if (rule.kind === "eye" && rule.unenforced) { out.status = "UNENFORCED"; out.why.push(`${out.findings.length} of ${r.targets.length} not yet signed`); continue; }
      fail(`${out.findings.length} finding(s) on the real book${rule.unenforced ? " (an unenforced mark cannot excuse what an alive check finds; only Dave can, in his ledger)" : ""}:\n` + out.findings.slice(0, 12).map((f) => "    " + f).join("\n") + (out.findings.length > 12 ? `\n    ... and ${out.findings.length - 12} more` : ""));
      continue;
    }
    if (rule.unenforced) { fail(`STALE MARK: the check is alive and passes on all ${r.targets.length} targets, yet the rule is marked unenforced. Take the mark off in src/catalog/rulesSpec.ts.`); continue; }
    out.status = out.waived.length ? "WAIVED" : "ENFORCED";
  }
  if (ledger.bad.length && !rules.some((r) => r.check === "ledger.chain" && r.status === "REFUSED")) refusals.push(`DAVE'S LEDGER: ${ledger.bad.join("; ")}`);

  return { at: new Date().toISOString(), ms: Date.now() - t0, passed: refusals.length === 0, refusals, rules, ledger: { entries: ledger.entries.length, trusted: !ledger.bad.length, overrides: overrides.map((o) => ({ seq: o.seq, rule: o.rule, scope: o.scope, date: o.date, expires: o.expires ?? null, live: !o.expires || o.expires >= today })) } };
}

/** The short manifest a release carries: which rules held, which are unenforced and why, and every override in force, from the ledger. */
export function shortManifest(ev) {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA ?? (() => { try { return execFileSync("git", ["rev-parse", "HEAD"], { cwd: APP, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } })();
  return {
    release: { gated: ev.at, commit },
    rules: ev.rules.length,
    enforced: ev.rules.filter((r) => r.status === "ENFORCED" || r.status === "WAIVED").map((r) => r.id),
    unenforced: ev.rules.filter((r) => r.status === "UNENFORCED").map((r) => ({ id: r.id, name: r.name })),
    overrides: ev.rules.flatMap((r) => r.waived.map((w) => ({ rule: r.id, target: w.target, scope: w.scope, date: w.date, expires: w.expires, ledgerEntry: w.seq }))),
  };
}

export function printManifest(m) {
  const L = [`RELEASE MANIFEST  ${m.release.commit ? m.release.commit.slice(0, 10) : "(no commit)"}  gated ${m.release.gated}`, `  ${m.enforced.length} of ${m.rules} rules enforced and alive`];
  L.push(m.unenforced.length ? `  UNENFORCED (${m.unenforced.length}):` : "  UNENFORCED: none");
  for (const u of m.unenforced) L.push(`    - ${u.id}  ${u.name}`);
  L.push(m.overrides.length ? `  DAVE'S OVERRIDES IN FORCE (${m.overrides.length}):` : "  DAVE'S OVERRIDES IN FORCE: none");
  for (const o of m.overrides) L.push(`    - ${o.rule} on ${o.target} (ledger entry ${o.ledgerEntry}, ${o.date}, scope ${o.scope}${o.expires ? ", until " + o.expires : ""})`);
  return L.join("\n");
}

// ------------------------------------------------------------------ the source scans' maintenance commands

async function inventory() {
  const { walk, rel, isTest } = await import("./checks/_lib.mjs");
  const { facesInTsx, parseTs } = await import("./checks/_source.mjs");
  const c = {};
  for (const p of walk(join(APP, "src"))) {
    const r = rel(p);
    if (isTest(r) || !r.endsWith(".tsx")) continue;
    for (const f of facesInTsx(r, parseTs(r, readFileSync(p, "utf8")))) c[f.face] = (c[f.face] ?? 0) + 1;
  }
  for (const [k, v] of Object.entries(c).sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(5), k);
}

async function writeBaseline() {
  const { walk, rel, isTest } = await import("./checks/_lib.mjs");
  const { handTypedInCss, handTypedInTs, facesInTsx, parseTs, isClean } = await import("./checks/_source.mjs");
  const handTyped = {}, computed = {};
  for (const p of walk(join(APP, "src"))) {
    const r = rel(p);
    if (isTest(r) || isClean(r)) continue;
    const text = () => readFileSync(p, "utf8");
    let found = [];
    if (r.endsWith(".css")) found = handTypedInCss(r, text());
    else if (/\.tsx?$/.test(r) && !r.endsWith(".d.ts")) {
      const sf = parseTs(r, text());
      found = handTypedInTs(r, sf);
      if (r.endsWith(".tsx")) { const n = facesInTsx(r, sf).filter((f) => f.face === "(computed)").length; if (n) computed[r] = n; }
    }
    if (found.length) handTyped[r] = found.map((h) => h.what).sort();
  }
  const old = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : null;
  if (old) {
    const grew = [];
    for (const [f, list] of Object.entries(handTyped)) {
      const owed = [...(old.handTyped[f] ?? [])];
      for (const w of list) { const i = owed.indexOf(w); if (i >= 0) owed.splice(i, 1); else grew.push(`${f}: ${w}`); }
    }
    for (const [f, n] of Object.entries(computed)) if (n > (old.computedFaces[f] ?? 0)) grew.push(`computed faces ${f}: ${old.computedFaces[f] ?? 0} -> ${n}`);
    if (grew.length) { console.error("REFUSED: the baseline may only shrink.\n" + grew.join("\n")); process.exit(1); }
  }
  const sum = (o) => Object.values(o).reduce((a, b) => a + (Array.isArray(b) ? b.length : b), 0);
  writeFileSync(BASELINE, JSON.stringify({ note: "Kit debt from before the kit (2026-12-15): each file's hand-typed values, by rule and property. May only shrink: tools/kit-gate.mjs refuses any value not listed here. Rewrite with --write-baseline after paying some down.", totals: { handTyped: sum(handTyped), computedFaces: sum(computed) }, handTyped, computedFaces: computed }, null, 1) + "\n");
  console.log(`baseline written: ${sum(handTyped)} hand-typed values in ${Object.keys(handTyped).length} files, ${sum(computed)} computed faces`);
}

// ------------------------------------------------------------------ the run

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const flag = (f) => process.argv.includes(f);
  if (flag("--inventory")) { await inventory(); process.exit(0); }
  if (flag("--write-baseline")) { await writeBaseline(); process.exit(0); }
  if (flag("--stamp")) {
    // Fail shut: no manifest from a passing gate run, no release.
    if (!existsSync(MANIFEST)) { console.error("STAMP REFUSED: no manifest from a passing gate run. Run the gate (npm run build runs it first); nothing is released without it."); process.exit(1); }
    const ev = JSON.parse(readFileSync(MANIFEST, "utf8"));
    if (!ev.passed) { console.error("STAMP REFUSED: the manifest is from a gate run that did not pass."); process.exit(1); }
    if (!existsSync(join(APP, "dist"))) { console.error("STAMP REFUSED: no build to stamp (dist is missing)."); process.exit(1); }
    const m = shortManifest(ev);
    writeFileSync(RELEASE, JSON.stringify(m, null, 1) + "\n");
    console.log(printManifest(m));
    process.exit(0);
  }
  // A manifest is only ever the answer of the run that wrote it: the last one goes before this run starts.
  rmSync(MANIFEST, { force: true });
  const ev = await evaluate();
  if (ev.passed) { mkdirSync(CACHE, { recursive: true }); writeFileSync(MANIFEST, JSON.stringify(ev, null, 1) + "\n"); }
  if (flag("--json")) { process.stdout.write(JSON.stringify(ev) + "\n"); process.exit(ev.passed ? 0 : 1); }
  const secs = (ev.ms / 1000).toFixed(1);
  const n = (s) => ev.rules.filter((r) => r.status === s).length;
  const line = `${ev.rules.length} rules: ${n("ENFORCED")} enforced, ${n("WAIVED")} waived by Dave, ${n("UNENFORCED")} unenforced (marked), ${n("REFUSED")} refused`;
  if (!ev.passed) { console.error(`\nGATE: REFUSED (${ev.refusals.length})  ${line}\n\n` + ev.refusals.join("\n\n") + "\n"); process.exit(1); }
  console.log(`gate: passed in ${secs}s. ${line}. Every check proved alive (faults refused, clean cases passed).`);
  console.log(printManifest(shortManifest(ev)));
}
