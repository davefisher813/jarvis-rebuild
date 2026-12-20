// The four palettes (Dave's final picks, quiet-5, 2026-12-18) held to the bars the picks were judged at.
// Text pairs 4.5:1, the action and the area marks 3:1 (non-text), the focus ring 3:1 on every ground in every palette.
// The focus ring IS the palette's Action colour (Dave 2026-12-20: "ITS NOT TEAL. USE AN APP COLOR."), so it is held here per palette.
// Area colors are MARKS ONLY (3px edge marks, dots): several fail 4.5:1 as text in light palettes, so no label may be set in them.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PALETTES, PALETTE_IDS, DEFAULT_PALETTE } from "./palettes";
import { buildPaletteCss, contrast, structureGrey } from "../../tools/paletteCss";


describe("palettes.css", () => {
  it("is exactly what the generator writes (run: npm run gen:palettes)", () => {
    const onDisk = readFileSync(new URL("../styles/palettes.css", import.meta.url), "utf8");
    expect(onDisk).toBe(buildPaletteCss());
  });
  it("defaults to Champagne, on <html> at first paint", () => {
    expect(DEFAULT_PALETTE).toBe("champagne");
    expect(readFileSync(new URL("../../index.html", import.meta.url), "utf8")).toContain('data-palette="champagne"');
  });
  it("never writes a focus-ring or a status color: those are not a palette's to set", () => {
    const css = buildPaletteCss();
    expect(css).not.toMatch(/--focus-ring|--focus-glow|--good|--warn|--bad|--red/);
  });
});

for (const id of PALETTE_IDS) for (const mode of ["light", "dark"] as const) {
  describe(`${id} ${mode}`, () => {
    const m = PALETTES[id][mode];
    const grounds = { Canvas: m.Canvas, Card: m.Card, "Quiet button": m["Quiet button"] };
    for (const [gn, g] of Object.entries(grounds)) {
      it(`Ink on ${gn} is 4.5:1`, () => expect(contrast(m.Ink, g)).toBeGreaterThanOrEqual(4.5));
      it(`Secondary on ${gn} is 4.5:1`, () => expect(contrast(m.Secondary, g)).toBeGreaterThanOrEqual(4.5));
      it(`the structure grey on ${gn} is 3:1`, () => expect(contrast(structureGrey(m), g)).toBeGreaterThanOrEqual(3));
      it(`the focus ring (Action) on ${gn} is 3:1`, () => expect(contrast(m.Action, g)).toBeGreaterThanOrEqual(3));
    }
    it("On action on Action is 4.5:1", () => expect(contrast(m["On action"], m.Action)).toBeGreaterThanOrEqual(4.5));
    it("Action on Canvas and Card is 3:1", () => {
      expect(contrast(m.Action, m.Canvas)).toBeGreaterThanOrEqual(3);
      expect(contrast(m.Action, m.Card)).toBeGreaterThanOrEqual(3);
    });
    for (const a of ["Training", "Foundation", "Personal", "Signal"] as const) {
      it(`${a} mark on Canvas and Card is 3:1`, () => {
        expect(contrast(m[a], m.Canvas)).toBeGreaterThanOrEqual(3);
        expect(contrast(m[a], m.Card)).toBeGreaterThanOrEqual(3);
      });
    }
  });
}
