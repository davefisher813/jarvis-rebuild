// The four palettes (Dave's final picks, quiet-5, 2026-12-18) held to the bars the picks were judged at.
// Text pairs 4.5:1, the action and the area marks 3:1 (non-text), the focus ring 3:1 on every ground in every palette.
// The focus ring IS the palette's Action colour (Dave 2026-12-20: "ITS NOT TEAL. USE AN APP COLOR."), so it is held here per palette.
// Area colors are MARKS ONLY (3px edge marks, dots): several fail 4.5:1 as text in light palettes, so no label may be set in them.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PALETTES, PALETTE_IDS, DEFAULT_PALETTE } from "./palettes";
import { buildPaletteCss, contrast, hex2rgb, structureGrey } from "../../tools/paletteCss";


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

describe("the default and saved themes", () => {
  it("keeps the default page, text and primary controls black and white in either order", () => {
    const { light, dark } = PALETTES[DEFAULT_PALETTE];
    for (const [m, page, ink] of [[light, "#FFFFFF", "#000000"], [dark, "#000000", "#FFFFFF"]] as const) {
      expect([m.Canvas, m.Ink, m.Action, m["On action"]]).toEqual([page, ink, ink, page]);
      for (const c of [m.Card, m.Border, m.Secondary, m["Quiet button"]]) expect(c).toMatch(/^#([A-F0-9]{2})\1\1$/);
    }
    expect([light.Signal, dark.Signal]).toEqual(["#B88A00", "#F3CB76"]);
  });

  it("keeps teal out of the generated themes, accent mixes, saved slots and chart tokens", () => {
    const styles = [buildPaletteCss(), ...["components", "jarvis-design-system"].map(name =>
      readFileSync(new URL(`../styles/${name}.css`, import.meta.url), "utf8"))];
    const found = new Set<string>();
    for (const css of styles) {
      const live = css.replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of live.matchAll(/#([\da-f]{6})\b|rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/gi)) {
        const [r, g, b] = m[1] ? hex2rgb(m[1]) : [Number(m[2]), Number(m[3]), Number(m[4])] as const;
        // Green-blue hues from 155 to 194 degrees, excluding near-neutral greys.
        const spread = Math.max(g, b) - r;
        if (spread < 12 || Math.min(g, b) <= r) continue;
        const hue = g >= b ? 120 + 60 * (b - r) / spread : 240 - 60 * (g - r) / spread;
        if (hue >= 155 && hue <= 194) found.add(m[0]);
      }
    }
    expect([...found]).toEqual([]);
  });
});
