// LAW: THE KIT GATE (Dave's order, relayed by Alfred, 2026-12-14: "gates from day one"). tools/kit-gate.mjs runs before every build; this
// law runs the same checks in the suite, and holds the three lists that keep the gate honest from shrinking into nothing:
//   - the standing faces (the app's faces from before the kit) and the hand-typed debt may only shrink, so their ceilings are written here
//     and growing either is an edit to this law, in a commit, with a reason;
//   - every face the kit registers says what it is for and where its look comes from;
//   - every surface in the book has a renderer, every shared piece names a kit face, so the catalog cannot drift from the kit.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error a node tool, plain JavaScript, no declarations
import { check } from "../../tools/kit-gate.mjs";
import { FACES, STANDING } from "../kit/faces";
import { SURFACES, PIECES } from "../catalog/catalogSpec";

// The day the kit was founded (2026-12-15): 116 standing faces, 709 hand-typed values in 18 files, 2 controls with a computed face.
const STANDING_CEILING = 116;
const HAND_TYPED_CEILING = 709;
const COMPUTED_CEILING = 2;

const SOURCES = new Set(["colourCode", "board", "prefill", "cleanRows", "oneGrey", "speechBox", "voiceLog", "workoutFirst", "healthLanding", "tvGuide", "asis"]);

describe("LAW: the kit gate", () => {
  it("refuses nothing: no hand-typed value over the baseline, no unregistered face, every catalog state named", async () => {
    const { refusals } = await check();
    expect(refusals).toEqual([]);
  }, 120_000);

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
