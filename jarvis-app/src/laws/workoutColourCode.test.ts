import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { posix } from "node:path";

// ---------------------------------------------------------------------------
// LAW: THE WORKOUT COLOUR CODE (Dave 2026-10-16, "like Apple Health").
//
// Every colour has ONE fixed meaning on every workout screen and is never
// decoration: RED is now and action (the Log button, the current set, Start);
// GREEN is done; AMBER is warm-up; BLUE is cool-down; PURPLE is a standing
// best; GOLD is a personal record and nothing else; PERIWINKLE is last time (the
// previous session's numbers). Everything else sits on the warm neutrals.
//
// Before this the Best chip was lime (it read as gold beside the PR), the
// current set was cyan (chosen in September over red, and overruled), the PR
// mark was lime, plates and drop sets and the guard were amber, and the light
// theme neutralised every chip so a meaning said in dark went unsaid in
// light. These assertions read the stylesheets, so a new workout screen
// inherits the code by inheriting the rules.
//
// AMENDED (Dave, 22 December 2026: "where a pick and the current app disagree, the pick wins."
// M091, "Gold number"; M033, "Vertical bars"): a standing BEST is the
// palette's achievement gold, not purple, and the trend is bars. A PR keeps
// its own gold mark (the word PR beside it), so the two stay two things.
// ---------------------------------------------------------------------------

const { join } = posix;
const SRC = join(process.cwd().replace(/\\/g, "/"), "src");
const read = (f: string) => readFileSync(join(SRC, f), "utf8");
const RULED = read("styles/ruled.css").replace(/\/\*[\s\S]*?\*\//g, "");
const COMPONENTS = read("styles/components.css").replace(/\/\*[\s\S]*?\*\//g, "");
const TOKENS = read("styles/jarvis-design-system.css");

/** The body of the first rule whose selector list contains `sel` exactly (as one comma-separated selector). */
function body(css: string, sel: string): string {
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const sels = m[1]!.split(",").map((x) => x.replace(/\s+/g, " ").trim());
    if (sels.includes(sel)) return m[2]!;
  }
  throw new Error(`no rule for ${sel}`);
}
const colour = (css: string, sel: string) => /(^|[;\s])color:\s*([^;]+)/.exec(body(css, sel))?.[2]?.trim() ?? "";
const background = (css: string, sel: string) => /background(?:-color)?:\s*([^;]+)/.exec(body(css, sel))?.[1]?.trim() ?? "";

describe("LAW: the workout colour code", () => {
  it("the two meanings the ramp had no slot for have tokens in both themes, apart from the equipment violet", () => {
    const blocks = { dark: TOKENS.indexOf('[data-theme="dark"] {'), light: TOKENS.indexOf('[data-theme="light"] {') };
    for (const [theme, at] of Object.entries(blocks)) {
      expect(at, `${theme} block`).toBeGreaterThan(-1);
      const block = TOKENS.slice(at, TOKENS.indexOf("\n}", at));
      for (const t of ["--hl-best:", "--hl-best-tint:", "--hl-best-ink:", "--hl-gold:", "--hl-gold-tint:", "--hl-gold-ink:"]) {
        expect(block, `${theme} ${t}`).toContain(t);
      }
      expect(block, "best is the palette's achievement tone (M091)").toMatch(/--hl-best:\s*var\(--tone-achievement, #\w{6}\);/);
      // In dark the ink is the palette's own gold. In light it is ONE gold, set here and nowhere else (Dave, 26 December 2026, on his live
      // workout: "This should be more gold. That's brown."): the palette's tone had been darkened to pass 4.5:1, and that made it brown.
      if (theme === "dark") expect(block).toMatch(/--hl-best-ink:\s*var\(--tone-achievement-ink, #\w{6}\);/);
      else expect(block).toMatch(/--hl-best-ink:\s*#\w{6};/);
      expect(block, "a PR's words and a new best are one gold").toMatch(/--hl-gold-ink:\s*var\(--hl-best-ink\);/);
      expect(block, "a wash of it drops the ink under 4.5:1, so there is none").toMatch(/--hl-best-tint:\s*transparent;/);
    }
  });

  it("the best's gold: 4.5:1 in dark on every palette's grounds; in light it is gold before it is dark, and never brown or orange", () => {
    const css = read("styles/palettes.css");
    const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      .reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i]!, 0);
    const ratio = (a: string, b: string) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05); };
    const grounds = (theme: string, palette: string) => {
      const at = css.indexOf(`html[data-theme="${theme}"][data-palette="${palette}"] {`);
      const base = css.slice(at, css.indexOf("}", at));
      return ["canvas", "card", "quiet"].map((g) => [g, new RegExp(`--hg-${g}:\\s*(#\\w{6})`).exec(base)![1]!] as const);
    };
    // DARK: the palette's achievement ink, readable as any words are.
    let n = 0;
    for (const m of css.matchAll(/html\[data-theme="dark"\]\[data-palette="(\w+)"\]\[data-accents="(\w+)"\] \{([^}]*)\}/g)) {
      const ink = /--tone-achievement-ink:\s*(#\w{6})/.exec(m[3]!)![1]!;
      for (const [ground, bg] of grounds("dark", m[1]!)) { expect(ratio(ink, bg), `dark ${m[1]} ${m[2]} on ${ground}`).toBeGreaterThanOrEqual(4.5); n++; }
    }
    expect(n, "4 palettes, 4 accent sets, 3 grounds, in dark").toBe(48);
    // LIGHT (Dave, 26 December 2026: "This should be more gold. That's brown."). A gold dark enough for 4.5:1 on a light page is brown:
    // #895A0B was. So the light ink is held to BEING GOLD: its hue between 42 and 50 (below is orange, above is green-yellow), fully
    // saturated, and light enough that it cannot drift back to brown. And it is held to a floor on every light ground, so it cannot
    // be brightened until it is gone either. The floor is under 4.5:1 on purpose; the words "New Best" stand beside the number.
    const at = TOKENS.indexOf('[data-theme="light"] {');
    const gold = /--hl-best-ink:\s*(#\w{6});/.exec(TOKENS.slice(at, TOKENS.indexOf("\n}", at)))![1]!;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(gold.slice(i, i + 2), 16) / 255) as [number, number, number];
    const max = Math.max(r, g, b), min = Math.min(r, g, b), light = (max + min) / 2, sat = (max - min) / (1 - Math.abs(2 * light - 1));
    const hue = 60 * (max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4);
    expect(hue, "gold, not orange and not brown's orange hue").toBeGreaterThanOrEqual(42);
    expect(hue, "gold, not a green yellow").toBeLessThanOrEqual(50);
    expect(sat, "a clear gold, not a muddy one").toBeGreaterThanOrEqual(0.85);
    expect(light, "bright enough to be gold: the brown he sent back was 0.29").toBeGreaterThanOrEqual(0.34);
    expect(light, "and never so light it stops being words").toBeLessThanOrEqual(0.4);
    let m = 0;
    for (const palette of ["champagne", "sage", "carbon", "glacier"]) for (const [ground, bg] of grounds("light", palette)) {
      expect(ratio(gold, bg), `light ${palette} on ${ground}`).toBeGreaterThanOrEqual(2.6); m++;
    }
    expect(m, "4 palettes, 3 grounds, in light").toBe(12);
    // Every record marker on the training pages reads that one ink, by one of its two names.
    expect(read("styles/selection.css"), "Coach and Client's Best").toMatch(/\.training-best \{color:var\(--hl-best-ink\)\}/);
  });

  it("BEST is gold (M091): the standing best chip and fact", () => {
    expect(colour(RULED, ".ruled.health-ruled .se-chip-best")).toBe("var(--hl-best-ink)");
    expect(background(RULED, ".ruled.health-ruled .se-chip-best")).toBe("var(--hl-best-tint)");
    expect(colour(RULED, ".ruled.health-ruled .fact.best")).toBe("var(--hl-best-ink)");
    // And best no longer shares a rule with done.
    expect(RULED).not.toMatch(/\.se-chip-best,\s*\.ruled\.health-ruled \.se-chip-done/);
  });

  it("GOLD is a PR and nothing else: the PR mark, the PR count, the PR fact", () => {
    expect(background(RULED, ".ruled.health-ruled .se-pr")).toBe("var(--hl-gold)");
    expect(colour(RULED, ".ruled.health-ruled .se-chip-pr")).toBe("var(--hl-gold-ink)");
    expect(colour(RULED, ".ruled.health-ruled .fact.pr")).toBe("var(--hl-gold-ink)");
    const goldUsers = [...RULED.matchAll(/([^{}]+)\{[^}]*--hl-gold[^}]*\}/g)].map((m) => m[1]!.replace(/\s+/g, " ").trim());
    for (const sel of goldUsers) expect(sel, "gold is worn only by a PR rule").toMatch(/se-pr\b|se-chip-pr|fact\.pr/);
    // The PR count on the exercise page is a PR chip, and the PR mark in its sessions list is the gold mark.
    const lift = read("gym/LiftDetailScreen.tsx");
    expect(lift).toContain('className="se-chip se-chip-pr"');
    expect(lift).not.toContain('className="pill pill-good">PR');
  });

  // AMENDED 24 December 2026 (the workout redesign, Dave: "a new design"): the page he logs on left this code's dots, count and Now pill
  // behind. There the set he is on wears the palette's one gold, a saved set the green, and a button that erases the red (last case).
  it("RED is now, where the strip is still drawn: the current set's ring and kicker", () => {
    expect(body(RULED, ".ruled.health-ruled .setrow-now")).toMatch(/box-shadow:\s*inset 0 0 0 1\.5px var\(--sys-red\)/);
    expect(colour(RULED, ".ruled.health-ruled .se-kick.now")).toBe("var(--sys-red)");
    expect(colour(RULED, ".ruled.health-ruled .fact.now")).toBe("var(--sys-red)");
    // Nothing that means now wears the September cyan any more.
    for (const sel of [".ruled.health-ruled .setrow-now", ".ruled.health-ruled .se-kick.now"]) {
      expect(body(RULED, sel), sel).not.toMatch(/--hl-cyan/);
    }
  });

  it("GREEN is done: the done chip, the done kicker, the Done pill", () => {
    expect(colour(RULED, ".ruled.health-ruled .se-chip-done")).toBe("var(--hl-lime-ink)");
    expect(colour(RULED, ".ruled.health-ruled .se-kick.done")).toBe("var(--hl-lime-ink)");
    expect(colour(RULED, ".ruled.health-ruled .pill-good")).toBe("var(--hl-lime-ink)");
    // A count of sessions is not done: History's session count is the key's white, not the done pill.
    expect(read("gym/HistoryScreen.tsx")).not.toContain('className="pill pill-good">{r.sessions}');
  });

  it("PERIWINKLE is last time, and only last time", () => {
    expect(colour(RULED, ".ruled.health-ruled .se-chip-last")).toBe("var(--hl-cyan-ink)");
    expect(colour(RULED, ".ruled.health-ruled .fact.cyan")).toBe("var(--hl-cyan-ink)");
    // The base chip is neutral; the projected finish is an estimate (sky); the rest clock and the meta emphasis are white.
    expect(colour(RULED, ".ruled.health-ruled .se-chip")).toBe("var(--tx-2)");
    expect(colour(RULED, ".ruled.health-ruled .se-chip-time")).toBe("var(--est-ink)");
    expect(colour(RULED, ".ruled.health-ruled .conn-meta b")).toBe("var(--tx-1)");
    expect(colour(RULED, ".ruled.health-ruled .se-kick")).toBe("var(--tx-2)");
    // Every rule in the health block that reads the cyan token is a last-time rule or the fact variant that carries it.
    const start = RULED.indexOf(".ruled.health-ruled .btn-primary");
    const health = RULED.slice(start);
    const cyanUsers = [...health.matchAll(/([^{}]+)\{[^}]*--hl-cyan[^}]*\}/g)].map((m) => m[1]!.replace(/\s+/g, " ").trim());
    for (const sel of cyanUsers) {
      expect(sel, "periwinkle is worn only by last time").toMatch(/se-chip-last|fact\.cyan|fact\.st\.cyan|stat-tile|ex-bar|ex-row|ex-check|ins-bar-track|hue-hl-cyan/);
    }
  });

  it("the page he logs on: gold is the set he is on and a new best, green a set that is saved, and every colour is a role", () => {
    const LIVE = read("styles/liveLog.css").replace(/\/\*[\s\S]*?\*\//g, "");
    // AMENDED 31 December 2026: the set he is on wears the same gold as a new best. The palette's signal is #805616 in light, and brown is what
    // he sent back on the 26th ("This should be more gold. That's brown.").
    expect(LIVE).toContain("--wl-gold: var(--hl-best-ink);");
    expect(LIVE, "the brown is gone from the page").not.toContain("--hg-signal");
    expect(background(LIVE, ".wl-marks u.n")).toBe("var(--wl-gold)");
    expect(body(LIVE, ".wl-field")).toMatch(/border:\s*2px solid var\(--wl-gold\)/);
    expect(colour(LIVE, ".wl-v.best"), "M091, the palette's achievement gold").toBe("var(--hl-best-ink)");
    expect(colour(LIVE, ".wl-ok")).toBe("var(--good)");
    expect(LIVE, "no colour of its own").not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

  it("AMBER is warm-up, and only warm-up, on the set strip and the session", () => {
    // The warm-up card and its eyebrow keep the amber.
    expect(body(RULED, ".ruled.health-ruled .eyebrow.eyebrow-warn")).toMatch(/--hl-amber-ink/);
    expect(body(RULED, ".ruled.health-ruled .card.banner-warn:has(.eyebrow-warn)")).toMatch(/--hl-amber-tint/);
    // Nothing that is not warm-up wears it: the drop kicker, the up-next kicker, the plates, the guard, the grind, the over chip.
    for (const sel of [".ruled.health-ruled .se-kick.drop", ".ruled.health-ruled .se-kick.se-kick-next",
      ".ruled.health-ruled .se-plate", ".ruled.health-ruled .se-guard", ".ruled.health-ruled .se-guard em", ".ruled.health-ruled .chip.mv.mv-grind",
      ".ruled.health-ruled .chip.mv.mv-grind.active", ".ruled.health-ruled .se-chip-over"]) {
      expect(body(RULED, sel), sel).not.toMatch(/--hl-amber/);
    }
    expect(body(COMPONENTS, ".sheet-scrim > .card .fit-over"), "the fit sheet's over-budget read").not.toMatch(/--hl-amber|--warn\)/);
    expect(body(COMPONENTS, ".sheet-scrim > .card .fit-under"), "nor its under-budget read in the done green").not.toMatch(/--hl-lime/);
  });

  it("AMBER on the Now card's Warm-Up segment label, and the active segment keeps its face", () => {
    expect(colour(RULED, ".ruled.health-ruled .se-mode .seg:not(.active):last-child")).toBe("var(--hl-amber-ink)");
    const strip = read("gym/SetStrip.tsx");
    expect(strip, "the control the rule names").toContain('className="segmented se-mode"');
    expect(strip, "and Warm-Up is its last segment").toMatch(/className=\{"seg" \+ \(nowWarm \? " active" : ""\)\}[^\n]*>Warm-Up<\/button>/);
  });

  it("BLUE is cool-down: the cool-down card and its eyebrow", () => {
    expect(body(RULED, ".ruled.health-ruled .banner-cool")).toMatch(/--hl-blue-tint/);
    expect(colour(RULED, ".ruled.health-ruled .eyebrow.eyebrow-cool")).toBe("var(--hl-blue-ink)");
  });

  it("light says what dark says: no light rule neutralises a meaning chip", () => {
    for (const m of RULED.matchAll(/\[data-theme="light"\][^{}]*\{[^}]*\}/g)) {
      const rule = m[0];
      if (!/se-chip-(best|done|last|time|pr|est|over|budget|pair)|\.fact\.(lime|cyan|best|pr|now)/.test(rule)) continue;
      expect(rule, "a light rule strips a chip of its meaning").not.toMatch(/color:\s*var\(--tx-[1-4]\)/);
    }
  });
});

// ---------------------------------------------------------------------------
// ADDED 2026-10-17 (Alfred's production check of 96604de, and Dave on the day
// page: "There's no color"). Three more places the code reaches, pinned so a
// chip or a dot cannot slide back to a hue that means something else.
// ---------------------------------------------------------------------------
describe("LAW: the workout colour code, on the program page, the day page and the chart", () => {
  // AMENDED 24 December 2026 (the workout redesign, Dave: "a new design"): the Up Next card is gone; Training is the next workout, and last time stands
  // where he acts on it, on the day's own list below and on the page he logs on. No line of Training wears a colour.
  it("Training's lines are in the page's ink: no hue on a count or a number", () => {
    expect(read("gym/TrainingHome.tsx")).not.toMatch(/se-chip|cyan|lime|amber|\bbest\b/);
    expect(read("gym/GymFlow.tsx"), "and the last-time periwinkle is never the done green").not.toMatch(/se-chip-done"><em>Last<\/em>/);
  });

  it("PERIWINKLE is last time on the day page's list: each row's Last fact, after the grey prescription", () => {
    const flow = read("gym/GymFlow.tsx");
    expect(flow).toMatch(/\{last && <span className="fact cyan">\{`Last \$\{last\}`\}<\/span>\}/);
    // The read is the session's own (prs.lastSessionFor), this day's session first.
    expect(flow).toMatch(/lastSessionFor\(workouts, e, e\.kind, \{ preferDayId: openDay\.id \}\)/);
  });

  it("GOLD on the progress chart is a PR point and nothing else", () => {
    const lift = read("gym/LiftDetailScreen.tsx");
    const golds = [...lift.matchAll(/--hl-gold/g)];
    expect(golds, "one gold fill on the page's chart").toHaveLength(1);
    const lines = lift.split("\n");
    const at = lines.findIndex((l) => l.includes("--hl-gold"));
    expect(lines.slice(at - 1, at + 1).join("\n"), "and it is drawn only where prIndexes says a record fell").toMatch(/prs\.has\(start \+ i\) \? "var\(--hl-gold\)"/);
    // The tapped point is the key's white, never gold.
    expect(lift).toMatch(/sel === start \+ i \? "var\(--tx-1\)" : prs/);
  });
});

// ---------------------------------------------------------------------------
// ADDED 2026-10-17 (the production click-through of 96604de: the biggest-gain
// value on Health Insights drew in the done green). A comparable gain is a
// standing best, "+10 lb at 5 reps"; it wears the best purple, never lime,
// which on these screens means logged or done. Both gain facts are pinned:
// the overview card's headline and the per-exercise card's own.
// ---------------------------------------------------------------------------
describe("LAW: the workout colour code, on Health Insights", () => {
  it("THE BEST TONE is a standing best: the comparable-gain facts wear .fact.best, never the done green", () => {
    const page = read("insights/InsightsPage.tsx");
    expect(page, "the overview card's headline gain").toMatch(/<span className="fact best">\{gainLine\(headline, "sign"\)\}<\/span>/);
    expect(page, "the per-exercise card's gain").toMatch(/<span className="fact best">\{lineCase\(`\$\{sign\(g\.delta\)\} \$\{lift\.unit \?\? "lb"\} at \$\{g\.reps\} reps`\)\}<\/span>/);
    expect(page, "no gain is drawn in lime").not.toMatch(/fact lime">\{gainLine\(/);
    expect(page, "no gain is drawn in lime").not.toMatch(/fact lime">\{lineCase\(`\$\{sign\(g\.delta\)\}/);
    // The best hue the fact wears is the one the colour code defines, in the scope these cards render in.
    expect(colour(RULED, ".ruled.health-ruled .fact.best")).toBe("var(--hl-best-ink)");
  });

  // Alfred's verification of 7fa0e64 (2026-10-17): the facts went purple but the big value above them ("360 Lb × 3") and the
  // chart line were still lime. The value is the biggest gain, a standing best: purple. The line is the sessions behind it,
  // the exercise page's periwinkle. Lime draws nothing on this card.
  it("THE BEST TONE is the biggest gain's own value, and the trend line is the exercise page's periwinkle, never lime", () => {
    const page = read("insights/InsightsPage.tsx");
    expect(page, "the headline value wears best").toMatch(/<div className="ins-big best">\{lineCase\(`\$\{headline\.to\.w\}/);
    expect(page, "no big value on the gain card is lime").not.toMatch(/ins-big lime">\{lineCase\(`\$\{headline/);
    expect(page, "the trend line is periwinkle").toMatch(/<path d=\{path\} fill="none" stroke="var\(--hl-cyan\)"/);
    expect(page, "the trend line is never lime").not.toMatch(/stroke="var\(--hl-lime\)"/);
    // Its points too (the second pass): a dot on the line wears the line's periwinkle, never the done green.
    expect(page, "the points wear the line's periwinkle").toMatch(/<circle cx=\{p\.x\} cy=\{p\.y\} r=\{4\} fill="var\(--hl-cyan\)" \/>/);
    expect(page, "no point is lime").not.toMatch(/<circle[^>]*fill="var\(--hl-lime\)"/);
    expect(colour(RULED, ".ruled.health-ruled .ins-big.best")).toBe("var(--hl-best)");
    expect(colour(RULED, '[data-theme="light"] .ruled.health-ruled .ins-big.best')).toBe("var(--hl-best-ink)");
  });
});
