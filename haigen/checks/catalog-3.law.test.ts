// LAW: the catalog's checks, part 3. The L2.X capsule backstop, in both themes.
//
// The catalog section is "## L2. Light, The Second Sun" in jarvis-app/STYLING_CATALOG_V3.md. Only its last line, L2.X,
// is still live and mechanical: "The BASE .btn is a capsule (press fill, tint label): a button that forgets its variant
// fails safe instead of rendering naked words." The rest of L2 is light-mode values that later sections replaced:
// the AQ section ("Supersedes the light values in L2 to L6"), the AT section and the AY section (page cream, white
// cards, one shadow and none at rest), which take over the cool paper ground, the two-layer card shadow and the 8 and
// 13 percent press fills. Those are not claimed here.
//
// No JARVIS law named L2.X before this file. The check is static: it reads the six stylesheets the app loads for its
// controls, strips the comments, opens @media and @supports, and reads every rule whose WHOLE selector (one entry of a
// comma list) is the bare .btn, themed or not. It is shown failing on planted violations.
//
// Where the live app does not comply, the check is not weakened: the violations go in KNOWN_L2, and the live list must
// equal it exactly, so a new one fails and a fixed one must be taken off the list. jarvis-app is another seat's lane,
// so nothing is fixed from here. On 2026-12-08 the live sheets comply and KNOWN_L2 is empty.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it, expect } from "vitest";

const REPO = resolve(dirname(new URL(import.meta.url).pathname), "../..");
const STYLES = "jarvis-app/src/styles";
export const L2_SHEETS = ["components.css", "ruled.css", "jarvis-design-system.css", "uniformity.css", "editor.css", "mail-rows.css"].map(
  (f) => `${STYLES}/${f}`,
);

const read = (rel: string) => readFileSync(join(REPO, rel), "utf8");

// ── the CSS reader: rules with the line they start on ──

export interface LinedRule {
  file: string;
  line: number;
  selector: string;
  decls: { prop: string; value: string }[];
}

/** Comments blanked to spaces, newlines kept, so every offset still points at its own line. */
function blankComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
}

/** A selector list split on its top-level commas (a comma inside :is() or [attr] is not a split). */
function splitSelectors(prelude: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of prelude) {
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    if (c === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Every style rule in a sheet, one per selector in its list, with @media, @supports, @container and @layer opened. */
export function linedRules(file: string, css: string): LinedRule[] {
  const text = blankComments(css);
  const lineAt = (i: number) => text.slice(0, i).split("\n").length;
  const out: LinedRule[] = [];
  const parse = (from: number, to: number) => {
    let i = from;
    while (i < to) {
      const open = text.indexOf("{", i);
      if (open < 0 || open >= to) break;
      let depth = 1;
      let j = open + 1;
      for (; j < to && depth; j++) {
        if (text[j] === "{") depth++;
        else if (text[j] === "}") depth--;
      }
      const pre = text.slice(i, open);
      const cut = Math.max(pre.lastIndexOf(";"), pre.lastIndexOf("}")) + 1;
      const prelude = pre.slice(cut).trim();
      const startsAt = i + cut + (pre.slice(cut).length - pre.slice(cut).trimStart().length);
      if (prelude.startsWith("@")) {
        if (/^@(media|supports|container|layer)\b/.test(prelude)) parse(open + 1, j - 1);
      } else if (prelude) {
        const decls: LinedRule["decls"] = [];
        for (const d of text.slice(open + 1, j - 1).split(";")) {
          const k = d.indexOf(":");
          if (k < 0) continue;
          const prop = d.slice(0, k).trim().toLowerCase();
          const value = d.slice(k + 1).trim().replace(/\s*!important$/, "");
          if (prop) decls.push({ prop, value });
        }
        for (const selector of splitSelectors(prelude)) out.push({ file, line: lineAt(startsAt), selector, decls });
      }
      i = j;
    }
  };
  parse(0, text.length);
  return out;
}

// ── catalog L2: the check ──

/** A selector with its whitespace collapsed and its attribute quotes dropped, so [data-theme=light] and [data-theme="light"] read alike. */
const norm = (sel: string) => sel.replace(/\s+/g, " ").replace(/["']/g, "").trim();

/** What theme a whole-.btn selector is for: "base" for the bare .btn, the theme name for a themed one, null for anything else. */
export function btnScope(selector: string): string | null {
  const s = norm(selector);
  if (s === ".btn") return "base";
  const themed = /^(?:html|:root)?\[data-theme(?:=([a-z-]+))?\] \.btn$/.exec(s);
  return themed ? (themed[1] ?? "any") : null;
}

/** A background that draws nothing: the capsule would be naked words. */
export const isNakedFill = (value: string) => /^(transparent|none|0|initial|unset)$/i.test(value.trim());

/** The tap-red tokens a capsule's label may wear. */
const TAP_RED = new Set(["var(--tint)", "var(--on-light-red)", "var(--tint-on-sheet)"]);
const tidy = (v: string) => v.replace(/\s+/g, "").toLowerCase();

/** L2.X over a set of sheets: the violations as "file:line what". Empty means the backstop holds in both themes. */
export function capsuleBackstop(sheets: { file: string; css: string }[]): string[] {
  const rules = sheets.flatMap((s) => linedRules(s.file, s.css)).filter((r) => btnScope(r.selector) !== null);
  const out: string[] = [];
  const at = (r: LinedRule) => `${r.file}:${r.line}`;
  const base = rules.filter((r) => btnScope(r.selector) === "base");
  if (!base.length) out.push("L2.X no rule's whole selector is .btn");
  let baseFill = false;
  let baseTint = false;
  for (const r of rules) {
    const scope = btnScope(r.selector);
    for (const d of r.decls) {
      if (d.prop === "background" || d.prop === "background-color") {
        if (isNakedFill(d.value)) out.push(`${at(r)} L2.X ${r.selector} sets ${d.prop}: ${d.value}, a naked capsule`);
        else if (scope === "base") baseFill = true;
      } else if (d.prop === "color") {
        if (scope === "base") {
          if (tidy(d.value) === "var(--tint)") baseTint = true;
          else out.push(`${at(r)} L2.X the base .btn label is ${d.value}, not var(--tint)`);
        } else if (!TAP_RED.has(tidy(d.value))) out.push(`${at(r)} L2.X ${r.selector} label is ${d.value}, not a tap-red token`);
      }
    }
  }
  if (base.length && !baseFill) out.push(`${at(base[0]!)} L2.X the base .btn has no press fill`);
  if (base.length && !baseTint) out.push(`${at(base[0]!)} L2.X the base .btn label is not var(--tint)`);
  return out;
}

// ── the known debt ──

const DEBT = "DEBT: found 2026-12-08, not fixed here (jarvis-app is another seat's lane)";

/** Live L2.X violations on 2026-12-08. None: the base .btn is var(--press-3) on var(--tint), and light's is the capsule fill on light red. */
export const KNOWN_L2: { file: string; id: string; reason: string }[] = [];

const liveSheets = () => L2_SHEETS.map((file) => ({ file, css: read(file) }));

describe("catalog L2: the L2.X capsule backstop, both themes (the rest of L2 is superseded by the AQ, AT and AY sections)", () => {
  it("every one of the six sheets is there to read", () => {
    for (const f of L2_SHEETS) expect(read(f).length, f).toBeGreaterThan(0);
  });

  it("the reader finds the base .btn rule and the light one where they live", () => {
    const rules = liveSheets().flatMap((s) => linedRules(s.file, s.css)).filter((r) => btnScope(r.selector) !== null);
    expect(rules.some((r) => btnScope(r.selector) === "base")).toBe(true);
    expect(rules.some((r) => btnScope(r.selector) === "light")).toBe(true);
  });

  it("the live violations are exactly KNOWN_L2: a new one fails, a fixed one must come off the list", () => {
    expect(capsuleBackstop(liveSheets()).sort()).toEqual(KNOWN_L2.map((k) => k.id).sort());
    for (const k of KNOWN_L2) expect(k.reason).toBe(DEBT);
  });

  it("PROOF L2.X: a base .btn with no fill, or a transparent one, is caught with its file and line", () => {
    const noFill = capsuleBackstop([{ file: "x.css", css: "/* note */\n.btn { color: var(--tint); }" }]);
    expect(noFill).toEqual(["x.css:2 L2.X the base .btn has no press fill"]);
    const naked = capsuleBackstop([{ file: "x.css", css: ".btn { background: var(--press-3); color: var(--tint); }\n\n.btn { background: transparent; }" }]);
    expect(naked).toEqual(["x.css:3 L2.X .btn sets background: transparent, a naked capsule"]);
    const inList = capsuleBackstop([{ file: "x.css", css: ".btn { background: var(--press-3); color: var(--tint); }\n.chip, .btn { background-color: none; }" }]);
    expect(inList).toEqual(["x.css:2 L2.X .btn sets background-color: none, a naked capsule"]);
  });

  it("PROOF L2.X: a base .btn label that is not var(--tint) is caught", () => {
    expect(capsuleBackstop([{ file: "x.css", css: ".btn { background: var(--press-3); color: var(--label); }" }])).toEqual([
      "x.css:1 L2.X the base .btn label is var(--label), not var(--tint)",
      "x.css:1 L2.X the base .btn label is not var(--tint)",
    ]);
  });

  it("PROOF L2.X: a themed .btn made naked or given a non-red label is caught, inside @media too, quoted or not", () => {
    const base = ".btn { background: var(--press-3); color: var(--tint); }\n";
    expect(capsuleBackstop([{ file: "x.css", css: base + '[data-theme="light"] .btn { background-color: transparent; }' }])).toEqual([
      'x.css:2 L2.X [data-theme="light"] .btn sets background-color: transparent, a naked capsule',
    ]);
    expect(capsuleBackstop([{ file: "x.css", css: base + "@media (prefers-contrast: more) {\n  [data-theme=dark] .btn { color: var(--label-2); }\n}" }])).toEqual([
      "x.css:3 L2.X [data-theme=dark] .btn label is var(--label-2), not a tap-red token",
    ]);
  });

  it("PROOF L2.X: the compliant forms pass, a comment does not count, and a variant is not the base", () => {
    const ok = [
      ".btn { background: var(--press-3); color: var(--tint); }",
      '[data-theme="light"] .btn { background-color: var(--capsule-fill); color: var(--on-light-red); }',
      '[data-theme="dark"] .btn { color: var(--tint-on-sheet); }',
      "/* .btn { background: transparent; } */",
      ".btn-ghost { background: transparent; color: var(--label); }",
      ".btn.btn-quiet { background: none; }",
      ":is(.pill-act, .btn) { background: transparent; }",
    ].join("\n");
    expect(capsuleBackstop([{ file: "x.css", css: ok }])).toEqual([]);
    expect(capsuleBackstop([{ file: "x.css", css: ".btn-primary { background: var(--tint); }" }])).toEqual(["L2.X no rule's whole selector is .btn"]);
  });
});
