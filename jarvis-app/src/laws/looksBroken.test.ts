// WHAT LOOKED BROKEN, HELD FIXED (25 December 2026, the visual critique's items 7 to 12). The blurred page behind a sheet is refused by the
// build itself (tools/bar-gate.mjs, laws/topBarSharp.test.ts); these are the rest of them, read from the sheets that draw them.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const at = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const body = (css: string, sel: string): string => {
  const i = css.indexOf("\n" + sel + " {");
  expect(i, "no rule for " + sel).toBeGreaterThan(-1);
  return css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i));
};

describe("what looked broken stays fixed", () => {
  it("an arrow keeps its point inside the list that clips it", () => {
    expect(body(at("styles/haigen-kit.css"), "html .screen.screen .card .chev.chev")).toMatch(/margin-right:\s*var\(--s-1\)/);
  });

  it("a row slid open leaves the verb to its tray, so nothing reads Start Now Start Now", () => {
    expect(body(at("styles/components.css"), '[style*="translateX(-"] .row-ctx')).toMatch(/visibility:\s*hidden/);
  });

  it("Permissions is plain lines: no box, no card, no inset", () => {
    const kit = at("styles/haigen-kit.css");
    expect(kit).not.toMatch(/\.hg-freedom-grp\s*\{[^}]*(border-radius|box-shadow|background)/);
    for (const sel of [".hg-freedom-acct", ".hg-freedom-none"]) expect(body(kit, sel)).toMatch(/padding:\s*0 0 /);
  });

  it("a sheet's title and its lines start on one edge", () => {
    const css = at("styles/components.css");
    expect(body(css, ".opt-bar")).toMatch(/padding:\s*var\(--s-2\) var\(--screen-x\)/);
    expect(body(css, ".sheet-scrim > .card > .opt-bar ~ .pad-x .list-card-ruled > .row")).toMatch(/padding-left:\s*0/);
  });

  it("Quick Capture opens a sheet called Quick Capture", () => {
    expect(at("capture/QuickCapture.tsx")).toMatch(/<div className="eyebrow">[^\n]*"Quick Capture"/);
  });
});
