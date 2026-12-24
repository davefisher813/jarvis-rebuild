// THE RING TRACES THE FIELD'S OWN SHAPE (Dave, 2026-12-19, his photo of the talk bar showed a box drawn inside the pill):
// "The focus outline follows the field's own shape. On a pill it traces the pill's whole perimeter. On a box it traces the box.
// It never draws a rectangle inside a rounded field." Its colour is the palette's Action, the glow faint (Dave 2026-12-20: "ITS NOT TEAL").
//
// A bare input (no fill, no border) is drawn inside something else that IS the field's shape. Every one the stylesheets draw must
// be handed to that shape by the rule in jarvis-design-system.css ("THE RING TRACES THE FIELD'S OWN SHAPE"): a frame (pill or box)
// or a form row. A new bare input fails here until it is placed on one of the lists, or named below as a writing surface.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";

const SRC = join(__dirname, "..");
const cssFiles = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? cssFiles(p) : p.endsWith(".css") ? [p] : []; });

// What each bare input's shape is. The key is the selector the stylesheets draw it with.
const PLACED: Record<string, string> = {
  ".quietHome .compose textarea": "frame: .quietHome .compose (the talk bar's pill)",
  ".search-bar input": "frame: .search-bar",
  ".hdr-search-in": "frame: .hdr-search (Life header search)",
  ".side-search input": "frame: .side-search (the sidebar's search; the talk bar went 2026-12-22)",
  ".xs .xs-input": "row: .row holding an .xs-input",
  ".sheet-form .xs-input": "row: .row holding an .xs-input",
  ".email-compose .xs-input": "row: .row holding an .xs-input",
  ".ruled .set-field": "row: .row holding a .set-field (a .set-field-well has its own fill); in a set box, frame: .se-field",
  // 24 December 2026 (the workout redesign, Dave: "a new design"): the numbers on the workout page have no box to ring, so the line under the
  // number is the field's shape and the ring is drawn there (liveLog.css, .wl-in:focus-visible).
  ".wl-in": "line: under its own number",
  ".xs-pick-in": "row: .row holding a picker's invisible input",
};
// Not fields: a document's writing surface keeps its caret and line mark (components.css, "a document looks like a form").
const WRITING = new Set([".doc-textarea"]);

describe("LAW: the focus ring traces the field's own shape (Dave, 2026-12-19)", () => {
  it("every bare input the stylesheets draw is handed to its frame or its row", () => {
    const bare: string[] = [];
    for (const f of cssFiles(join(SRC, "styles"))) {
      const css = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const sel = m[1]!.trim().replace(/\s+/g, " ");
        const body = m[2]!;
        if (!/\b(input|textarea|select)\b|-(input|field|textarea|in)\b/.test(sel)) continue;
        if (!/background(-color)?\s*:\s*(transparent|none)/.test(body)) continue;
        if (!/border\s*:\s*(0|none)\b/.test(body)) continue;
        if (/opacity\s*:\s*0\b/.test(body) && !sel.includes("xs-pick-in")) continue;
        bare.push(sel);
      }
    }
    const unplaced = bare.filter((s) => !(s in PLACED) && !WRITING.has(s));
    expect(unplaced, "a bare input with no shape to ring: add its frame or row to the rule and to PLACED").toEqual([]);
  });

  it("the rule puts the ring on the frames and the rows, and takes it off the input inside", () => {
    const css = readFileSync(join(SRC, "styles/jarvis-design-system.css"), "utf8");
    const frames = css.match(/:is\(([^)]*)\):has\(:is\(input, textarea, select\):focus\) \{/);
    expect(frames, "the frame rule").toBeTruthy();
    for (const f of [".search-bar", ".quietHome .compose", ".hdr-search", ".side-search", ".se-field"]) expect(frames![1]).toContain(f);
    expect(css).toMatch(/\.row:has\(:is\(\.xs-input, \.xs-pick-in, \.set-field:not\(\.set-field-well\):not\(\.input\)\):focus\) \{\s*outline: 2px solid var\(--focus-ring\) !important;\s*outline-offset: -2px !important;/);
    expect(css).toMatch(/\.card > \.row:first-child:has\([^{]*\{ border-top-left-radius: var\(--r-card\); border-top-right-radius: var\(--r-card\); \}/);
    expect(css).toMatch(/html :is\([^)]*\) :is\(input, textarea, select\):focus,\s*html \.row [^{]*:focus \{\s*outline: none !important;/);
  });
});
