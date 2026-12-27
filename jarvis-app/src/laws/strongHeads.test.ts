import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// STRONG HEADS AND THE FULL DAY FOLD (26 December 2026). Dave, in the Room: "What happened to the visual suggestions you all came up with for
// Haigen?" and to this seat: "finish brainstorming then apply all of them". The team's pick of the three drawn directions was Strong Heads for
// the app and Open One at a Time for Full Day alone. Both live in the kit's last rules, so one edit there moves every page; this law holds
// what makes them what they are. Record: docs/catalog/STRONG-HEADS-2026-12-26.md.

const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");
const kit = src("styles/haigen-kit.css");
const rule = (from: string, to: string) => { const a = kit.indexOf(from), b = kit.indexOf(to, a + 1); expect(a, from).toBeGreaterThan(-1); return kit.slice(a, b === -1 ? undefined : b); };

describe("a section head is a strong head on every page", () => {
  const heads = rule("/* 15. STRONG HEADS", "/* 16.");

  it("one rule covers the three ways a page draws a head", () => {
    for (const sel of [".sh2:not(", "> .core-secthead", ".quietHome .sect >"]) expect(heads, sel).toContain(sel);
  });

  it("a head is a 2px line in ink and its name at 24 bold, never a box, a fill or a colour", () => {
    expect(heads).toContain("border-top: 2px solid var(--hg-ink)");
    expect(heads).toMatch(/font-size: calc\(24px \* var\(--type-scale, 1\)\); font-weight: 700/);
    expect(heads).not.toMatch(/background|box-shadow|border-radius/);
  });

  it("the gap between sections stays his own 20: the rule sets no margin and no section gap", () => {
    expect(heads).not.toMatch(/--section-gap\s*:/);
    expect(heads).not.toMatch(/margin-top/);
  });

  it("a sheet, a card and the workout pages keep their own heads", () => {
    for (const out of [".card .sh2", ".sheet-scrim .sh2", ".wl-page .sh2", ".sheet-scrim .core-sect", ".wl-page .core-sect"]) expect(heads, out).toContain(out);
  });

  it("these rules come after every other look in the kit, so no older rule wins by standing later", () => {
    expect(kit.indexOf("/* 15. STRONG HEADS")).toBeGreaterThan(kit.indexOf("/* 14."));
  });
});

describe("Full Day opens one section at a time", () => {
  const fold = rule("/* 16. FULL DAY OPENS ONE SECTION AT A TIME", "/* 17.");

  it("what is under a shut head is out of view and still on the page", () => {
    expect(fold).toMatch(/\[data-folded\]\s*\{\s*display: none !important;\s*\}/);
  });

  it("a shut head says its number and its sentence from the head's own words, in the page's inks", () => {
    expect(fold).toContain("content: attr(data-say)");
    expect(fold).toContain("content: attr(data-mark)");
    for (const tone of ["late", "due", "good"]) expect(fold).toContain(`[data-tone="${tone}"]`);
  });

  it("Full Day is the one page that folds, and the fold touches no line of the frozen guide", () => {
    expect(src("today/TodayPage.tsx")).toContain("useOneOpen(foldRoot)");
    const day = src("today/YourDay.tsx");
    const frozen = day.slice(day.indexOf("TV GUIDE, FROZEN"), day.indexOf("END TV GUIDE"));
    expect(frozen.length).toBeGreaterThan(100);
    expect(frozen).not.toMatch(/foldSays|data-fold|daySays/);
    const users = ["today/QuietHome.tsx", "brain/CategoryDetail.tsx", "money/MoneyFlow.tsx", "life/tabs/AreasTab.tsx"].filter((f) => src(f).includes("useOneOpen"));
    expect(users).toEqual([]);
  });
});

describe("his three findings on his phone, 26 December 2026", () => {
  const kit = readFileSync(resolve(__dirname, "../styles/haigen-kit.css"), "utf8");
  const page = readFileSync(resolve(__dirname, "../today/briefing/StuckOrMoving.tsx"), "utf8");

  it("the last line of a section on Needs You draws no line under it: the next head's line is the divider", () => {
    // "That little divider line, the thin one, that's right next to the main one, we don't need that."
    const rule = kit.slice(kit.indexOf("/* 20. ONE LINE BETWEEN TWO SECTIONS"));
    expect(rule).toContain(".quietHome .sect > .hg-line:not(:has(~ .hg-line, ~ .hg-group))");
    expect(rule).toContain(".quietHome .sect > .hg-group:not(:has(~ .hg-group, ~ .hg-line)) > .hg-line:not(:has(~ .hg-line))");
    expect(rule).toMatch(/border-bottom-color:\s*transparent/);
    // Every other list already ends without one.
    expect(readFileSync(resolve(__dirname, "../styles/corePage.css"), "utf8")).toContain(".core-line:last-child { border-bottom: 0; }");
  });

  it("how far along is a short meter under its count, never a bar the width of a row", () => {
    // "on the progress bars, those actually look like divider lines. They don't look like progress bars."
    expect(kit).not.toContain(".hg-bar");
    expect(kit).not.toContain(".hg-line-barred");
    expect(page).not.toContain("hg-bar");
    const meter = kit.match(/^\.hg-meter \{([^}]*)\}/m)![1]!;
    expect(meter).toMatch(/width:\s*64px/);
    expect(meter).toContain("border-radius: var(--r-pill)");
    expect(meter).not.toMatch(/position:\s*absolute|left:\s*0|right:\s*0/);
    expect(kit.match(/^\.hg-meter > i \{([^}]*)\}/m)![1]).toContain("var(--good-fill)");
    // It sits in the count's own column.
    expect(page).toMatch(/className="hg-line-right">[\s\S]*className="hg-meter"/);
  });

  it("Holding Steady never runs its names together: past two it is one line that opens", () => {
    // "That's a huge eyesore. We can't render something like that on a page."
    expect(page).toContain("steady.length <= 2");
    expect(page).toContain("steady.length > 2");
    expect(page).toMatch(/\{shown && steady\.map/);
  });
});
