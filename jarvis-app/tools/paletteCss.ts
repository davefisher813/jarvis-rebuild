// Turns a palette (twelve roles per mode, palettes.ts) into the CSS that restyles the whole app through the kit's existing tokens.
// One source: the twelve roles are written once per palette and mode as --hg-* custom properties, and every neutral token the kit
// already reads (page, card, ink, secondary, hairline, capsule, action) points at them. No page needs to change to follow a palette.
//
// What is copied from Dave's export and what is derived:
//   COPIED   every --hg-* role value.
//   DERIVED  the structure grey (--tx-4), the switch-off grey, the press and skeleton alphas, and the translucent chrome. Each is a mix
//            of two copied roles, computed here, and src/appearance/palettes.test.ts holds the bars they must clear.
// What a palette does NOT touch: the focus ring (it READS the palette's Action through --focus-ring in jarvis-design-system.css, Dave 2026-12-20; a palette never writes it), the status colors (good, warn, bad
// and their washes, which colourKey.test.ts pins), the hl-* highlights and the six family colors.
import { PALETTES, PALETTE_IDS, type PaletteId, type PaletteMode } from "../src/appearance/palettes";

export const hex2rgb = (h: string): [number, number, number] => {
  const s = h.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];
};
export const rgb2hex = (c: number[]): string =>
  "#" + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("").toUpperCase();
/** t = 0 gives a, t = 1 gives b. */
export const mix = (a: string, b: string, t: number): string => {
  const x = hex2rgb(a), y = hex2rgb(b);
  return rgb2hex(x.map((v, i) => v + ((y[i] ?? v) - v) * t));
};
export const rgba = (h: string, a: number): string => {
  const [r, g, b] = hex2rgb(h);
  return `rgba(${r},${g},${b},${a})`;
};
const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const lum = (h: string): number => { const [r, g, b] = hex2rgb(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
export const contrast = (a: string, b: string): number => {
  const [x = 0, y = 0] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** The structure grey (dividers' neighbours, empty rings, chevrons): Secondary faded toward the page, as far as it still clears 3:1 on
 *  the page, the card and the quiet button. DERIVED. */
export function structureGrey(m: PaletteMode): string {
  const grounds = [m.Canvas, m.Card, m["Quiet button"]];
  for (let t = 0.6; t >= 0; t -= 0.05) {
    const c = mix(m.Secondary, m.Canvas, t);
    if (grounds.every((g) => contrast(c, g) >= 3.05)) return c;
  }
  return m.Secondary;
}

function modeBlock(id: PaletteId, mode: "light" | "dark"): string {
  const m = PALETTES[id][mode];
  const dark = mode === "dark";
  const t4 = structureGrey(m);
  // A colored glyph can pass 3:1 while text in the same color fails 4.5:1 (Sage light).
  const words = (role: "action" | "signal", value: string) =>
    [m.Canvas, m.Card, m["Quiet button"]].every(bg => contrast(value, bg) >= 4.5) ? "var(--hg-" + role + ")" : "var(--hg-ink)";
  const link = words("action", m.Action);
  const L = [
    `/* ${id} ${mode} */`,
    `html[data-theme="${mode}"][data-palette="${id}"] {`,
    // The twelve roles, copied from the export.
    `  --hg-canvas: ${m.Canvas}; --hg-card: ${m.Card}; --hg-ink: ${m.Ink}; --hg-secondary: ${m.Secondary}; --hg-border: ${m.Border};`,
    `  --hg-action: ${m.Action}; --hg-on-action: ${m["On action"]}; --hg-quiet: ${m["Quiet button"]};`,
    `  --hg-training: ${m.Training}; --hg-foundation: ${m.Foundation}; --hg-personal: ${m.Personal}; --hg-signal: ${m.Signal};`,
    `  --hg-structure: ${t4}; --hg-link: ${link}; --hg-signal-text: ${words("signal", m.Signal)};`,
    // Page, card and the steps between them.
    `  --bg: var(--hg-canvas); --surface-1: var(--hg-card); --surface-2: var(--hg-card); --surface-3: var(--hg-quiet); --well: var(--hg-quiet);`,
    `  --chrome-bg: var(--hg-${dark ? "card" : "canvas"}); --chrome-hairline: var(--hg-border); --nav-bg: ${rgba(m.Canvas, dark ? 0.78 : 0.9)}; --glass-bg: ${rgba(m.Card, dark ? 0.92 : 0.78)};`,
    `  --capsule-fill: var(--hg-quiet); --card-bd: transparent; --field-bd: var(--hg-border); --divider: var(--hg-border); --progress-track: var(--hg-border);`,
    // Ink ramp: primary, one secondary, structure.
    `  --tx-1: var(--hg-ink); --tx-2: var(--hg-secondary); --tx-3: var(--hg-secondary); --tx-4: var(--hg-structure); --tx-quiet: var(--hg-secondary);`,
    `  --sys-gray: var(--hg-secondary); --ctl-outline: var(--hg-structure); --check-bd: var(--hg-structure); --switch-off: ${mix(m.Secondary, m.Canvas, 0.5)};`,
    `  --press-1: ${rgba(m.Ink, dark ? 0.04 : 0.05)}; --press-3: ${rgba(m.Ink, dark ? 0.06 : 0.08)}; --press-5: ${rgba(m.Ink, dark ? 0.14 : 0.13)};`,
    `  --skel: ${rgba(m.Ink, dark ? 0.06 : 0.06)}; --skel-shim: ${rgba(m.Ink, 0.12)}; --kicker-rule: ${rgba(m.Ink, 0.2)};`,
    `  --chip-fill: var(--hg-quiet); --chip-ring: var(--hg-border); --chip-hi: transparent;`,
    `  --check-fill: var(--hg-card); --check-hi: transparent; --sel-bg: var(--hg-ink); --sel-fg: var(--hg-canvas);`,
    // The action: one fill, one ink on it.
    `  --accent: var(--hg-action); --accent-fill: var(--hg-action); --accent-glyph: var(--hg-action); --accent-grad: linear-gradient(180deg, var(--hg-action), var(--hg-action));`,
    `  --tint: var(--hg-link); --accent-tx: var(--hg-link); --accent-chrome: var(--hg-link); --accent-chip-bd: var(--hg-action); --accent-chip-tx: var(--hg-link);`,
    `  --on-accent-fill: var(--hg-on-action);`,
    // Area marks (Dave pick 2, Edge marks): the mark carries the color, the label stays in ink.
    `  --area-training: var(--hg-training); --area-foundation: var(--hg-foundation); --area-personal: var(--hg-personal); --signal: var(--hg-signal);`,
    `}`,
  ];
  return L.join("\n");
}

// Class rules in the stylesheets that wrote a literal where a token belonged. They are lifted onto the roles for a palette only; the base
// sheets are fallback styles for documents without a palette.
const CLASS_PATCHES = `/* Literal fills in glass-light.css and the card capsule, lifted onto the roles. */
html[data-theme="light"][data-palette] .card { --capsule-fill: var(--hg-quiet); }
html[data-theme="light"][data-palette] .sheet-scrim > .card { --capsule-fill: var(--hg-quiet); }
html[data-theme="light"][data-palette] .tab-bar .tab.active { background: var(--hg-quiet); box-shadow: none; }
html[data-theme="light"][data-palette] .row-act,
html[data-theme="light"][data-palette] .ruled .card .row.row-act,
html[data-theme="light"][data-palette] .btn-sm:not(.btn-primary):not(.btn-danger):not(.btn-secondary),
html[data-theme="light"][data-palette] .hdr-add,
html[data-theme="light"][data-palette] .pagehead-acts .tasks-focus,
html[data-theme="light"][data-palette] .see-all.pill-action,
html[data-theme="light"][data-palette] .pill-act:not(.pill-go) {
  background-image: none;
  background-color: var(--hg-quiet);
  box-shadow: inset 0 0 0 1px var(--hg-border);
}
`;

export function buildPaletteCss(): string {
  const head = `/* GENERATED by tools/gen-palettes.mjs from src/appearance/palettes.ts. Do not edit by hand: src/appearance/palettes.test.ts fails if this file drifts.
   Dave's final picks, edition quiet-5, 2026-12-18. Default palette is Champagne (set on <html data-palette>). */`;
  const blocks: string[] = [];
  for (const id of PALETTE_IDS) for (const mode of ["light", "dark"] as const) blocks.push(modeBlock(id, mode));
  return [head, ...blocks, CLASS_PATCHES, accentCss()].join("\n\n") + "\n";
}

import { accents, accentRoles, swatches } from "../src/appearance/accents";

// A swatch retains its catalog hue. Text and small glyphs have a separate contrast-safe variant.
export function accentCss(): string {
  const rules: string[] = [];
  for (const id of PALETTE_IDS) for (const mode of ["light","dark"] as const) {
    for (const family of accents) {
      const m = PALETTES[id][mode];
      const values = swatches(id, mode, family);
      rules.push(`html[data-theme="${mode}"][data-palette="${id}"][data-accents="${family}"] {`);
      accentRoles.forEach((role,i) => {
        const raw = values[i]!;
        const grounds = [m.Canvas, m.Card, m["Quiet button"]];
        let ink = raw;
        for (let n=1; n<=20 && grounds.some(g => contrast(ink,g)<4.5); n++) ink=mix(raw,m.Ink,n/20);
        rules.push(`  --tone-${role}: ${raw}; --tone-${role}-ink: ${ink};`);
      });
      rules.push("  --hg-training: var(--tone-training-ink); --hg-foundation: var(--tone-intelligence-ink); --hg-personal: var(--tone-creative-ink);","}");
    }
  }
  return rules.join("\n") + "\n";
}
