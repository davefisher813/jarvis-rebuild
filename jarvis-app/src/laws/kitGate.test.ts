// LAW: THE KIT GATE (Dave's orders, relayed by Alfred, 2026-12-14: "gates from day one"; the four guarantees). tools/kit-gate.mjs runs
// before every build; this law runs the same gate in the suite (as its own process, exactly as the build does), holds the build to it with
// no way around it, and holds the lists that keep the gate honest from shrinking into nothing:
//   - every rule in the registry names a check that exists, or says in words why it has none;
//   - the standing faces (the app's faces from before the kit) and the hand-typed debt may only shrink, so their ceilings are written here
//     and growing either is an edit to this law, in a commit, with a reason;
//   - every face the kit registers says what it is for and where its look comes from;
//   - every surface in the book has a renderer, every shared piece names a kit face, so the catalog cannot drift from the kit.
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { RULES } from "../catalog/rulesSpec";
import { FACES, STANDING } from "../kit/faces";
import { SURFACES, PIECES } from "../catalog/catalogSpec";

// The day the kit was founded (2026-12-15): 116 standing faces, 709 hand-typed values in 18 files, 2 controls with a computed face.
const STANDING_CEILING = 116;
const HAND_TYPED_CEILING = 709;
const COMPUTED_CEILING = 2;

const SOURCES = new Set(["colourCode", "board", "prefill", "cleanRows", "oneGrey", "speechBox", "voiceLog", "workoutFirst", "healthLanding", "tvGuide", "asis"]);

describe("LAW: the kit gate", () => {
  it("the gate passes: every rule enforced by a check proved alive this run, or marked unenforced in plain sight, none refused", () => {
    let raw = "";
    try { raw = execFileSync(process.execPath, ["tools/kit-gate.mjs", "--json"], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 }); }
    catch (e) { raw = String((e as { stdout?: string }).stdout ?? ""); }
    const ev = JSON.parse(raw.trim().split("\n").pop() ?? "null") as { passed: boolean; refusals: string[]; rules: { id: string; status: string }[] } | null;
    expect(ev, "the gate gave no answer").toBeTruthy();
    expect(ev!.refusals).toEqual([]);
    expect(ev!.passed).toBe(true);
    for (const r of ev!.rules) expect(["ENFORCED", "WAIVED", "UNENFORCED"], r.id).toContain(r.status);
  }, 600_000);

  it("the build cannot ship around the gate: it runs first, stamps the release last, and has no flag that skips a check", () => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8"));
    expect(pkg.scripts.build).toBe("node tools/kit-gate.mjs && vite build && node tools/kit-gate.mjs --stamp");
    const gate = readFileSync(join(process.cwd(), "tools/kit-gate.mjs"), "utf8");
    const flags = new Set([...gate.matchAll(/flag\("(--[\w-]+)"\)/g)].map((m) => m[1]));
    expect([...flags].sort()).toEqual(["--inventory", "--json", "--stamp", "--write-baseline"]);
    expect(gate).not.toMatch(/process\.env\.(?!VERCEL_GIT_COMMIT_SHA)/);
  });

  it("every rule is accounted for: a kind, a source, and a check on disk or a reason in words for having none", () => {
    const checks = new Set(readdirSync(join(process.cwd(), "tools/checks")).filter((f) => f.endsWith(".mjs") && !f.startsWith("_")).map((f) => f.slice(0, -4)));
    const ids = RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RULES as readonly { id: string; kind: string; check: string | null; unenforced?: string; says: string }[]) {
      expect(["number", "shape", "eye"], r.id).toContain(r.kind);
      expect(r.says.length, r.id).toBeGreaterThan(20);
      if (r.check) expect(checks.has(r.check), `${r.id}: tools/checks/${r.check}.mjs`).toBe(true);
      else expect((r.unenforced ?? "").length, `${r.id}: no check and no reason`).toBeGreaterThan(20);
    }
    expect(existsSync(join(process.cwd(), "src/catalog/dave-ledger.jsonl")), "Dave's ledger").toBe(true);
  });

  it("the debt only shrinks", () => {
    const base = JSON.parse(readFileSync(join(process.cwd(), "src/kit/gate-baseline.json"), "utf8"));
    expect(base.totals.handTyped).toBeLessThanOrEqual(HAND_TYPED_CEILING);
    expect(base.totals.computedFaces).toBeLessThanOrEqual(COMPUTED_CEILING);
    expect(STANDING.length).toBeLessThanOrEqual(STANDING_CEILING);
  });

  it("a kit face is never also a standing face, and each says what it is for and where its look comes from", () => {
    const ids = FACES.map((f) => f.id);
    expect(ids.filter((id) => STANDING.includes(id))).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FACES) {
      expect(f.what.length, f.id).toBeGreaterThan(10);
      expect(SOURCES.has(f.source), `${f.id}: unknown source ${f.source}`).toBe(true);
    }
  });

  it("every shared piece in the book is a kit face, and every piece a face names is in the book", () => {
    for (const p of PIECES) if ("face" in p) expect(FACES.some((f) => f.id === p.face), p.id).toBe(true);
    for (const f of FACES) if (f.piece) expect(PIECES.some((p) => p.id === f.piece), f.id).toBe(true);
    for (const p of PIECES) {
      const s = SURFACES.find((x) => x.id === p.foundIn.surface);
      expect(s, p.id).toBeTruthy();
      expect(s!.states.some((st) => st.id === p.foundIn.state), p.id).toBe(true);
    }
  });

  it("every surface in the book has a renderer in the catalog bench", () => {
    const bench = ["src/bench/catalogRenderers.tsx", "src/bench/catalogPreviews.tsx"].map((f) => readFileSync(join(process.cwd(), f), "utf8")).join("\n");
    for (const s of SURFACES) expect(bench.includes(`"${s.id}": (`), s.id).toBe(true);
  });
});
