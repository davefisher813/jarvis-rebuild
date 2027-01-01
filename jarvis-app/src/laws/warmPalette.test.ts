import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { approved, roles, variants } from "../../tools/approvedPalettes";
import { rgba, structureGrey } from "../../tools/paletteCss";

const STYLES = join(__dirname, "..", "styles");
const read = (f: string) => readFileSync(join(STYLES, f), "utf8");
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const DS = strip(read("jarvis-design-system.css"));
const SHEETS = ["components.css", "ruled.css", "uniformity.css", "jarvis-design-system.css", "editor.css", "email.css", "hub.css", "mail-rows.css"];

// A theme block is `[data-theme="x"] { ... }` at the top level of the file.
function block(theme: "dark" | "light"): string {
  const m = new RegExp("\\[data-theme=\"" + theme + "\"\\]\\s*\\{([\\s\\S]*?)\\n\\}").exec(DS);
  if (!m) throw new Error("no " + theme + " block");
  return m[1]!;
}
const rootBlock = /:root\s*\{([\s\S]*?)\n\}/.exec(DS)![1]!;
const tok = (b: string, name: string): string => {
  const m = new RegExp("(?:^|[;\\s])" + name.replace(/-/g, "\\-") + ":\\s*([^;]+);").exec(b);
  if (!m) throw new Error(name + " is not declared");
  return m[1]!.trim();
};

const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe("Dave’s four selected palettes", () => {
  it("has exactly eight appearances, with every approved role pinned", () => {
    expect(variants.map(v => v.name)).toEqual(Object.keys(approved).flatMap(id => [id + " light", id + " dark"]));
    for (const {id, mode, m, declarations: d} of variants) {
      const values = approved[id][mode].split(" ").map(x => "#" + x);
      expect(roles.map(role => m[role])).toEqual(values);
      expect("canvas card ink secondary border action on-action quiet training foundation personal signal".split(" ").map(k => d["--hg-" + k])).toEqual(values);
      for (const [token, role] of Object.entries({
        bg:"canvas", "surface-1":"card", "surface-2":"card", "surface-3":"quiet", well:"quiet",
        "tx-1":"ink", "tx-2":"secondary", "tx-3":"secondary", "tx-quiet":"secondary",
        "tx-4":"structure", "field-bd":"border", divider:"border", "chrome-bg":mode === "dark" ? "card" : "canvas",
        "accent-fill":"action", "accent-glyph":"action", "on-accent-fill":"on-action", "accent-chrome":"link",
      })) expect(d["--"+token], id+" "+mode+" "+token).toBe("var(--hg-"+role+")");
      expect(d["--card-bd"]).toBe("transparent");
      expect(tok(block(mode), "--card-fill")).toBe("var(--surface-2)");
      if (mode === "dark") {
        if (id === "champagne") expect(m.Canvas).toBe("#000000");
        else expect(m.Canvas).not.toBe("#000000");
        for (const c of [m.Card, m["Quiet button"]]) expect(c).not.toBe("#000000");
      }
    }
  });

  it("the page uses the chosen canvas from first paint", () => {
    expect(DS).toMatch(/html\[data-theme="dark"\], html\[data-theme="dark"\] body \{ background-color: var\(--bg\) !important; \}/);
    expect(DS).toMatch(/html\[data-theme="light"\], html\[data-theme="light"\] body \{ background-color: var\(--bg\) !important; \}/);
  });

  it("no cool grey is left painting anything, in any stylesheet", () => {
    const COOL = /#(F5F6F8|F0F1F4|E1E4E9|111318|363A43|515661|737985|1C1C1E|2C2C2E|3A3A3C|17171A|D2D2D6|84848A)\b|rgba\(\s*(20,\s*20,\s*30|17,\s*18,\s*26|235,\s*235,\s*245|242,\s*242,\s*247)\b/i;
    const hits: string[] = [];
    for (const f of SHEETS) {
      strip(read(f)).split("\n").forEach((line, i) => { if (COOL.test(line)) hits.push(f + ":" + (i + 1) + " " + line.trim().slice(0, 90)); });
    }
    expect(hits, "a cool grey, stated as a literal").toEqual([]);
  });

  it("no pure black paints a surface, border, shadow or overlay (masks, the photo viewer and on-colours are not paint)", () => {
    const hits: string[] = [];
    for (const f of SHEETS) {
      const css = strip(read(f));
      for (const m of css.matchAll(/([a-z-]*(?:background|shadow|border|stroke|fill)[a-z-]*)\s*:\s*([^;}]*(?:#000\b|#000000|rgba\(\s*0,\s*0,\s*0\b)[^;}]*)/gi)) {
        const prop = m[1]!.toLowerCase();
        if (prop.includes("mask")) continue;
        const where = css.slice(Math.max(0, css.lastIndexOf("\n", m.index) - 120), m.index);
        if (/photo-viewer/.test(where + m[0])) continue;
        // a transparent black stop in a gradient interpolates to nothing; the
        // item-card scrim and the album art are media overlays, not surfaces
        if (/rgba\(0,\s*0,\s*0,\s*0\)/.test(m[2]!) && !/rgba\(0,\s*0,\s*0,\s*0\.\d/.test(m[2]!)) continue;
        // Media overlays darken a PHOTO under white text (a shelf card's image
        // scrim, an album-art tile); the colour of the ink on a fill is a token
        // (--on-fill-dark, held by the palette law). Neither is a surface.
        if (/linear-gradient\(/.test(m[2]!) && /rgba\(\s*0,\s*0,\s*0,\s*0?\.\d+\)/.test(m[2]!)) continue;
        if (prop === "--on-fill-dark") continue;
        hits.push(f + " " + m[0].trim().slice(0, 110));
      }
    }
    expect(hits).toEqual([]);
  });
});

describe("action roles and status colors", () => {
  it("keeps the retired action reds out of every variant", () => {
    for (const {m} of variants) expect(m.Action).not.toMatch(/^#(FF2B3C|FA233B|E2051E|D12416)$/i);
  });

  it("the semantic colours are unchanged: amber due, red late, green done", () => {
    const D = block("dark");
    const L = block("light");
    // (the system red is what red means now: late, destructive, an error; the action is Mono)
    expect([tok(D, "--warn"), tok(D, "--good"), tok(D, "--sys-red")]).toEqual(["#FF9F0A", "#30D158", "#FF453A"]);
    expect([tok(L, "--warn"), tok(L, "--good"), tok(L, "--sys-red")]).toEqual(["#9A5305", "#037134", "#D12416"]);
  });
});

describe("contrast on the actual palette grounds", () => {
  for (const {name, m, declarations: d} of variants) {
    it(name + " keeps text, control outlines and action labels legible", () => {
      const grounds = [m.Canvas,m.Card,m["Quiet button"]];
      for (const g of grounds) {
        for (const ink of [m.Ink,m.Secondary]) expect(ratio(ink,g)).toBeGreaterThanOrEqual(4.5);
        for (const role of ["action","signal"]) {
          const color = role === "action" ? m.Action : m.Signal;
          const key = role === "action" ? "--hg-link" : "--hg-signal-text";
          const legal = grounds.every(bg => ratio(color,bg) >= 4.5);
          expect(d[key]).toBe(legal ? "var(--hg-"+role+")" : "var(--hg-ink)");
          expect(ratio(legal ? color : m.Ink,g)).toBeGreaterThanOrEqual(4.5);
        }
        expect(ratio(structureGrey(m),g)).toBeGreaterThanOrEqual(3);
      }
      expect(d["--ctl-outline"]).toBe("var(--hg-structure)");
      expect(ratio(m["On action"],m.Action)).toBeGreaterThanOrEqual(4.5);
    });
  }

  for (const {id,mode,m} of variants) if (mode === "dark") it(id + " late labels clear both washes and the sheet", () => {
    const grounds = { dark: {page:m.Canvas,card:m.Card,raised:m["Quiet button"]} };
    const D = block("dark");
    const raisedDanger = tok(strip(read("haigen-kit.css")), "--danger-tx-raised");
    const wash = Number(/rgba\(255,43,60,([\d.]+)\)/.exec(tok(D, "--red-tint"))![1]);
    const over = (fg: string, a: number, bg: string) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(fg.slice(i, i + 2), 16) * a + parseInt(bg.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, "0")).join("");
    for (const g of [grounds.dark.page, grounds.dark.card]) {
      expect(ratio((id === "glacier" ? raisedDanger : tok(D, "--sys-red")), over("#FF2B3C", wash, g)), "--sys-red on --red-tint over " + g).toBeGreaterThanOrEqual(4.5);
    }
    // the late-red chip's wash is a token, 14% in light and 6% in dark (8% until ruling 7's flat #202020 card), and every late chip reads it
    const late = Number(/([\d.]+)%/.exec(tok(D, "--late-wash"))![1]) / 100;
    for (const g of [grounds.dark.page, grounds.dark.card]) {
      expect(ratio((id === "glacier" ? raisedDanger : tok(D, "--sys-red")), over((id === "glacier" ? raisedDanger : tok(D, "--sys-red")), late, g)), "--sys-red on its own late wash over " + g).toBeGreaterThanOrEqual(4.5);
    }
    expect(tok(block("light"), "--late-wash")).toBe("14%");
    const sheets = SHEETS.map((f) => strip(read(f))).join("\n");
    expect(sheets).not.toMatch(/color-mix\(in srgb, var\(--sys-red\) 1\d%, transparent\)/);
    // and the late red on a sheet's grouped card (the raised grey) clears too: "Oct 3" in the task sheet
    expect(ratio((id === "glacier" ? raisedDanger : tok(D, "--sys-red-on-sheet")), grounds.dark.raised), "late red on the raised group").toBeGreaterThanOrEqual(4.5);
    // and the card carries no sheen, which took the brand red on it to 4.41:1
    expect(tok(D, "--card-sheen")).toBe("transparent");
  });

  for (const {name,m} of variants) it(name + " capsule text clears its fill", () => {
    expect(ratio(m.Ink,m["Quiet button"])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(m["Quiet button"],m.Card)).toBeGreaterThan(1.05);
    const edge = m.Canvas === m["Quiet button"] ? m.Border : m["Quiet button"];
    expect(ratio(edge,m.Canvas)).toBeGreaterThan(1.06);
  });
});

describe("one radius language, an 8pt grid with air, one shadow, one display face", () => {
  it("cards 16, fields and chips 16, pill buttons fully round, and the old names map onto it (ruling 4, \"Catalog 16\": cards were 24)", () => {
    expect(tok(rootBlock, "--r-card")).toBe("16px");
    expect(tok(rootBlock, "--r-field")).toBe("16px");
    expect(tok(rootBlock, "--r-pill")).toBe("999px");
    expect([tok(rootBlock, "--r-lg"), tok(rootBlock, "--r-xl")], "both card names are the card radius").toEqual(["16px", "16px"]);
    expect(tok(rootBlock, "--r-md"), "the field radius").toBe("16px");
    expect(tok(rootBlock, "--r-inner"), "a card inside a card: still 16, no longer concentric with a 24 outside; not part of the ruling").toBe("16px");
  });

  it("every card rule wears the card radius", () => {
    expect(DS).toMatch(/\.card \{[^}]*border-radius: var\(--r-card\)/);
    expect(strip(read("ruled.css"))).toMatch(/\.ruled \.card \{[^}]*border-radius: var\(--r-card\)/);
  });

  it("the grid: 8, 12, 20 (card padding), 20 (section gap); the screen margin is 22 (ruling 1, \"Catalog 22\": it was 20)", () => {
    expect([tok(rootBlock, "--s-2"), tok(rootBlock, "--s-3"), tok(rootBlock, "--s-4"), tok(rootBlock, "--s-7"), tok(rootBlock, "--s-8")])
      .toEqual(["8px", "12px", "20px", "24px", "32px"]);
    expect(tok(rootBlock, "--screen-x")).toBe("22px");
    expect(tok(rootBlock, "--card-pad")).toBe("var(--s-4)");
    expect(tok(rootBlock, "--section-gap")).toBe("var(--s-5)"); // M016 and M112, his picks in the build (2026-12-22): 20, it was 32
  });

  it("ONE shadow recipe: neutral, y 8, blur 24, for what floats; a card at rest has none", () => {
    expect(tok(block("light"), "--shadow-float")).toBe("0 8px 24px rgba(32,32,32,0.08)");
    expect(tok(block("dark"), "--shadow-float")).toMatch(/^0 8px 24px rgba\(8,8,8,0\.\d+\)$/);
    expect(tok(block("light"), "--shadow-card")).toBe("none");
    expect(tok(block("dark"), "--shadow-card")).toBe("none");
  });

  it("no stylesheet draws a second shadow: only the recipe, a hairline ring, a glow of its own token, or none", () => {
    const bad: string[] = [];
    for (const f of SHEETS) {
      for (const m of strip(read(f)).matchAll(/box-shadow\s*:\s*([^;}]+)/g)) {
        const v = m[1]!.trim();
        // split on top-level commas
        const parts: string[] = []; let depth = 0; let cur = "";
        for (const ch of v) { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && depth === 0) { parts.push(cur.trim()); cur = ""; } else cur += ch; }
        parts.push(cur.trim());
        for (const p of parts) {
          if (p === "none" || /^var\(--shadow-(float|card)\)$/.test(p)) continue;
          if (/^inset\b/.test(p) || /\binset$/.test(p)) continue;               // an inner edge, not elevation
          if (/^0 0 0 [\d.]+(px)? /.test(p) || /^0 [\d.]+px 0 var\(--divider\)$/.test(p)) continue; // a ring or a hairline
          if (/^0 0 [\d.]+px var\(--[a-z-]+\)$/.test(p)) continue;               // a glow of a dot's own token
          bad.push(f + ": " + p);
        }
      }
    }
    expect(bad, "a harsh or second shadow").toEqual([]);
  });

  it("the typeface is Poppins (H1, Dave 2026-12-17, ruling 6), the display face falls back to the rounded system face, and both fall back to the system face", () => {
    const fd = tok(rootBlock, "--f-display");
    expect(fd).toMatch(/^"Poppins", ui-rounded, "SF Pro Rounded", /);
    expect(fd).toMatch(/system-ui, sans-serif$/);
    expect(tok(rootBlock, "--f")).toBe('"Poppins", -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", system-ui, sans-serif');
    for (const cls of [".pagehead-title", ".nav-large", ".hero-num", ".money-hero-total"]) {
      expect(DS, cls + " wears the display face").toContain(cls);
    }
    expect(DS).toMatch(/font-family: var\(--f-display\);/);
  });

  it("times, money and counts are tabular", () => {
    expect(DS).toMatch(/\.sched-time[^{]*\.money-amt[^{]*\{ font-variant-numeric: tabular-nums; \}/);
  });
});

describe("motion: springy press feedback, entries, and Reduce Motion removes every transform", () => {
  it("the tokens: .97 on a spring over 100 to 200 ms, entries 160 ms ease-out", () => {
    expect(tok(rootBlock, "--press-scale")).toBe("0.97");
    expect(tok(rootBlock, "--ease-press")).toBe("cubic-bezier(0.34, 1.56, 0.64, 1)");
    const press = parseInt(tok(rootBlock, "--dur-press"), 10);
    const enter = parseInt(tok(rootBlock, "--dur-enter"), 10);
    expect(press).toBeGreaterThanOrEqual(100); expect(press).toBeLessThanOrEqual(200);
    expect(enter, "M017, his pick: 160 (2026-12-22; it was 200 to 300)").toBe(160);
    expect(strip(read("components.css"))).toMatch(/\.sheet-scrim > \.card \{ animation: sheetIn var\(--dur-enter\) var\(--ease-out\); \}/);
  });

  const craft = DS.slice(DS.indexOf(".pagehead-title, .nav-large"));
  const pressStart = craft.indexOf("@media (prefers-reduced-motion: no-preference)");

  it("the press feedback reaches the capsule family, the checkbox, the tab and the tappable row", () => {
    const m = craft.slice(pressStart);
    for (const cls of [".pill-act", ".row-act", ".btn-sm", ".see-all", ".cb", ".tab-bar .tab", ".task-row"]) {
      expect(m, cls).toContain(cls);
    }
    expect(m).toMatch(/scale: var\(--press-scale\)/);
  });

  it("every press rule sits inside prefers-reduced-motion: no-preference, so Reduce Motion gets no transform and no bounce", () => {
    expect(pressStart, "the press block is inside a no-preference query").toBeGreaterThan(-1);
    // Everything that declares scale: or the spring curve lives at or after the query opens
    const before = craft.slice(0, pressStart);
    expect(before).not.toMatch(/\bscale:/);
    expect(before).not.toContain("--ease-press");
    // and the in-app Reduce Motion setting is honoured as well as the phone's
    expect(craft.slice(pressStart)).toContain('html:not([data-motion="reduce"])');
  });

  it("the press uses the individual scale property, so a swipe's inline transform on the same row is never overwritten", () => {
    const m = craft.slice(pressStart);
    expect(m).not.toMatch(/transform:\s*scale\(/);
  });
});

describe("the chrome is a faint warm material, not a layout change", () => {
  const css = strip(read("components.css"));
  it("the tab bar keeps its blur and gains a hairline highlight, with no shadow", () => {
    const m = /\.tab-bar \{ -webkit-backdrop-filter: blur\(22px\) saturate\(160%\); backdrop-filter:[^}]*\}/.exec(css);
    expect(m, "the tab bar material rule").toBeTruthy();
    expect(m![0]).toContain("border-top-color: var(--chrome-hairline)");
    expect(m![0]).toContain("inset 0 0.5px 0 var(--rim-card)");
    expect(m![0]).not.toMatch(/0 [1-9]\d*px [1-9]/);
  });
  for (const {name,mode,m,declarations} of variants) it(name + " nav uses the translucent canvas", () => {
    expect(declarations["--nav-bg"]).toBe(rgba(m.Canvas,mode === "light" ? 0.9 : 0.78));
  });

  it("a sheet is an opaque warm surface with a hairline rim", () => {
    expect(css).toMatch(/\.sheet-scrim > \.card \{ background: var\(--surface-2\); border: 0\.5px solid var\(--card-bd\);/);
    expect(css).not.toMatch(/\.sheet-scrim > \.card \{ background: color-mix/);
  });
});
