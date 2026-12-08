// LAW: the catalog's checks, part 2. Plan My Day, the half of it no JARVIS test holds.
//
// The catalog section is "## U. Plan My Day" in jarvis-app/STYLING_CATALOG_V3.md. About half of it is already held by
// PlanDaySheet.test.tsx, planning.test.ts and laws.test.ts (U1, U4, U5's load line, U7's behaviour, U8, U12, U16).
// This file holds what nothing held: U2, U3, U5 (dropping takes the last picks, and the fix sits where the picking
// happens), U6, U9, U10, U11, U13, U14 and U15. Every check is static: it reads the live files, parses source or CSS
// text, and never renders. Each one is shown failing on a planted violation.
//
// Where the live app does not comply, the check is not weakened: the violations are listed in KNOWN_U, and the live
// list must equal it exactly, so a new violation fails and a fixed one must be taken off the list. jarvis-app is
// another seat's lane, so nothing is fixed from here.
//
// Not decidable here, and so not claimed: U7's words. The catalog says "Plan It For Me"; the sheet says "Plan It"
// (renamed 2026-08-26, PlanDaySheet.tsx above the primary) and opens already planned. The behaviour is held by
// PlanDaySheet.test.tsx; whether the catalog's words or the rename stands is Dave's word, not a check's.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, it, expect } from "vitest";

const REPO = resolve(dirname(new URL(import.meta.url).pathname), "../..");
const APP = "jarvis-app/src";
const SHEET = `${APP}/schedule/screens/PlanDaySheet.tsx`;
const PLAN_LOAD = `${APP}/schedule/planLoad.ts`;
const PLAN_CLOCK = `${APP}/schedule/planClock.ts`;
const MAIN = `${APP}/main.tsx`;

const read = (rel: string) => readFileSync(join(REPO, rel), "utf8");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

// ── source helpers ──

/** Source with its comments taken out (block, JSX block and line comments), so words in a comment never count. */
export function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

/** From the "{" at `open`, the text up to and including its matching "}". */
function balanced(src: string, open: number): string {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(open, i + 1);
  }
  return src.slice(open);
}

/** What each control says: a <button>'s children, a RowCtxAction's label prop. Brace-aware, so an arrow in a prop is not the tag's end. */
export function controlLabels(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/<button\b/g)) {
    let depth = 0;
    let i = m.index + 7;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    const end = src.indexOf("</button>", i);
    out.push(src.slice(i + 1, end < 0 ? src.length : end));
  }
  for (const m of src.matchAll(/<RowCtxAction\b/g)) {
    const at = m.index;
    const lit = /label="([^"]*)"/.exec(src.slice(at, at + 400));
    const expr = src.indexOf("label={", at);
    if (lit && (expr < 0 || at + lit.index < expr)) out.push(lit[1] ?? "");
    else if (expr >= 0) out.push(balanced(src, expr + 6));
  }
  return out;
}

// ── the checks: each returns the violations it finds, as short ids ──

/** U2: the routine is ONE row. Its per-block rows are drawn only inside the fold, and the fold starts closed. */
export function routineFolds(src: string): string[] {
  const code = stripComments(src);
  const out: string[] = [];
  const fold = /\{(\w+) && \(\s*<>\s*\{ranges\.(?:focus|hard|soft)\.map\(/.exec(code);
  if (!fold) return ["U2 the routine blocks are not drawn inside a fold"];
  const name = fold[1] ?? "";
  if (!new RegExp(`const \\[${name}, set\\w+\\] = useState\\(false\\)`).test(code)) out.push("U2 the routine fold does not start closed");
  const block = balanced(code, fold.index);
  const inside = (i: number) => i >= fold.index && i < fold.index + block.length;
  // A row drawn per block is a map that returns JSX; the head's "Around Gym, Dinner" summary maps to words and may stay.
  for (const m of code.matchAll(/ranges\.(?:focus|hard|soft)\.map\(\(\w+\) => \(\s*</g)) if (!inside(m.index)) out.push("U2 a routine block row is drawn outside the fold");
  return out;
}

/** U3: what is already on the day is named, with its count, where the open time is said. */
export function alreadyPlannedNamed(src: string): string[] {
  const code = stripComments(src);
  return /alreadyPlanned\.length[\s\S]{0,120}?Already Planned/.test(code) ? [] : ["U3 the already planned picks are not named with their count"];
}

/** U5, the order: dropping to fit takes the LAST picks. dropToFit walks the picks from the end. */
export function dropsLastPicks(planLoad: string): string[] {
  const code = stripComments(planLoad);
  const at = code.indexOf("export function dropToFit(");
  if (at < 0) return ["U5 dropToFit is gone"];
  const next = code.indexOf("\nexport ", at + 1);
  const body = code.slice(at, next < 0 ? code.length : next);
  return /for \(let (\w+) = (\w+)\.length - 1; \1 >= 0[^;]*; \1--\)/.test(body) ? [] : ["U5 dropToFit does not take the last picks first"];
}

/** U5, the place: the sheet drops by dropToFit, and the drop row sits between the load line and the list, with its one verb. */
export function fixWhereThePickingIs(src: string): string[] {
  const code = stripComments(src);
  const out: string[] = [];
  if (!/dropToFit\(picks\b/.test(code)) out.push("U5 the sheet does not drop by pick order");
  const load = code.indexOf('"facts plan-load"');
  const card = code.indexOf("dropLine(");
  const list = code.indexOf('"p3-list"');
  if (load < 0 || card < 0 || list < 0 || !(load < card && card < list)) out.push("U5 the drop row is not between the load line and the list");
  if (!/<RowCtxAction[^>]*onAct=\{dropOverflow\}/.test(code)) out.push("U5 the drop row has no action of its own");
  return out;
}

/** U6, the words: no failure stat ("2 of 7 picks done same-day") is said anywhere in Schedule's code. */
export function noFailureStat(files: { path: string; text: string }[]): string[] {
  return files.filter((f) => /picks done|same-day/i.test(stripComments(f.text))).map((f) => `U6 a finish stat is said in ${f.path}`);
}

/** U6, the handle: the finish rate is offered, naming its number, on a control. */
export function capOfferHasControl(src: string): string[] {
  const code = stripComments(src);
  const bound = /const (\w+) = [^;\n]*\bcapOffer\(/.exec(code);
  if (!bound) return ["U6 the sheet does not read the finish rate"];
  const name = bound[1] ?? "";
  const names = new RegExp(`\\b${name}\\s*[?!]?\\.n\\b`);
  return controlLabels(code).some((l) => names.test(l)) ? [] : ["U6 the finish rate is never offered on a control"];
}

/** U9: one pick shows its controls at a time. The controls are guarded by ONE id held in a single-value state. */
export function oneControlsOpen(src: string): string[] {
  const code = stripComments(src);
  const guard = /\{([^{}]*?)&&\s*\(\s*<div className="plan-controls"/.exec(code);
  if (!guard) return ["U9 the pick controls are not found"];
  const id = /\b(\w+)\s*===\s*\w+\.id\b/.exec(guard[1] ?? "");
  if (!id) return ["U9 the pick controls are not keyed to one pick"];
  return new RegExp(`const \\[${id[1]}, set\\w+\\] = useState<string \\| null>\\(`).test(code) ? [] : ["U9 more than one pick can hold its controls open"];
}

/** U10: the utility controls (Done By, the add field) sit below the list: after the last pick row in the drawn order. */
export function utilityBelowList(src: string): string[] {
  const code = stripComments(src);
  const lastRow = code.lastIndexOf('"p3-row');
  if (lastRow < 0) return ["U10 the pick rows are not found"];
  const out: string[] = [];
  for (const cls of ["plan-doneby", "plan-add"]) {
    const at = code.search(new RegExp(`className="[^"]*\\b${cls}\\b`));
    if (at >= 0 && at < lastRow) out.push(`U10 .${cls} is drawn above the list`);
  }
  return out;
}

/** U13: a day that worked can be reused. The sheet reads a recorded day shape. */
export function reusesShape(src: string): string[] {
  // A module path is not a reading: the sheet imports planCount from "../dayShape" for the cap's evidence gate.
  const code = stripComments(src).replace(/from\s+(["'])[^"']*\1/g, "from ''");
  return /\b\w*[sS]hape\w*\b/.test(code) ? [] : ["U13 the sheet offers no reuse of a measured day's shape"];
}

/** U14: pick by feel. The three controls are drawn. */
export function pickByFeel(src: string): string[] {
  const code = stripComments(src);
  return ["Something Quick", "The Hard One", "Moves a Goal"].filter((w) => !code.includes(w)).map((w) => `U14 no ${w} control`);
}

/** U15: under an hour left, the sheet says so and points at tomorrow. */
export function deadDaySaysSo(sheet: string, clock: string): string[] {
  const out: string[] = [];
  const c = stripComments(clock);
  const warn = /export const WARN_UNDER = (\d+);/.exec(c);
  if (!warn || Number(warn[1]) !== 60 || !/if \(\w+ >= WARN_UNDER\) return null;/.test(c)) out.push("U15 the clock does not speak under an hour left");
  const s = stripComments(sheet);
  if (!/=\s*isToday \? dayClock\(/.test(s)) out.push("U15 the sheet does not ask the clock about today");
  const at = s.search(/\{clock && onTarget\b/);
  if (at < 0) out.push("U15 the dead-day row is not drawn");
  else {
    const row = balanced(s, at);
    if (!row.includes("{clock.title}")) out.push("U15 the dead-day row does not say how much day is left");
    if (!/rowDoor\(\(\) => \{[^}]*onTarget\("tomorrow"\)/.test(row)) out.push("U15 the dead-day row does not point at tomorrow");
  }
  return out;
}

// ── U11: the CSS, read as the cascade would read it ──

export interface CssRule { selector: string; decls: Record<string, { value: string; important: boolean }>; order: number }

export function cssRules(css: string, start = 0): CssRule[] {
  const out: CssRule[] = [];
  let order = start;
  const parse = (text: string) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) break;
      let depth = 1;
      let j = open + 1;
      for (; j < text.length && depth; j++) {
        if (text[j] === "{") depth++;
        else if (text[j] === "}") depth--;
      }
      const pre = text.slice(i, open);
      const prelude = pre.slice(Math.max(pre.lastIndexOf(";"), pre.lastIndexOf("}")) + 1).trim();
      const body = text.slice(open + 1, j - 1);
      if (prelude.startsWith("@")) {
        if (/^@(media|supports|container|layer)\b/.test(prelude)) parse(body);
      } else {
        const decls: CssRule["decls"] = {};
        for (const d of body.split(";")) {
          const k = d.indexOf(":");
          if (k < 0) continue;
          const prop = d.slice(0, k).trim().toLowerCase();
          let value = d.slice(k + 1).trim();
          const important = /!important$/.test(value);
          value = value.replace(/\s*!important$/, "");
          if (prop) decls[prop] = { value, important };
        }
        for (const sel of splitSelectors(prelude)) out.push({ selector: sel, decls, order: order++ });
      }
      i = j;
    }
  };
  parse(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  return out;
}

function splitSelectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of list) {
    if (c === "(") depth++;
    else if (c === ")") depth--;
    if (c === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const bare = (compound: string) => compound.replace(/:(?:not|has|is|where)\([^)]*\)/g, "");
const classesOf = (compound: string) => [...bare(compound).matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1] ?? "");

function specificity(sel: string): number {
  const s = bare(sel);
  const a = (s.match(/#[A-Za-z0-9_-]+/g) ?? []).length;
  const b = (s.match(/\.[A-Za-z0-9_-]+|\[[^\]]*\]|:(?!:)[A-Za-z-]+/g) ?? []).length;
  const c = (s.replace(/\[[^\]]*\]/g, "").match(/(?:^|[\s>+~])[a-z][a-z0-9]*/g) ?? []).length;
  return a * 10000 + b * 100 + c;
}

/** Does a selector reach an element with `own` classes, whose possible ancestors carry classes from `around`? */
export function reaches(sel: string, own: string[], around: Set<string>): boolean {
  if (sel.includes("::")) return false;
  const parts = sel.split(/\s*[>+~]\s*|\s+/).filter(Boolean);
  const last = parts.pop() ?? "";
  const mine = classesOf(last);
  if (!mine.length || !mine.every((c) => own.includes(c))) return false;
  return parts.every((p) => classesOf(p).every((c) => around.has(c)));
}

/** The value the cascade gives `prop` on that element, or null when no rule sets it. */
export function computed(rules: CssRule[], prop: string, own: string[], around: Set<string>): string | null {
  let win: { rank: [number, number, number]; value: string } | null = null;
  for (const r of rules) {
    if (!reaches(r.selector, own, around)) continue;
    let d = r.decls[prop];
    if (!d && prop === "overflow-x" && r.decls.overflow) d = { ...r.decls.overflow, value: r.decls.overflow.value.split(/\s+/)[0] ?? "" };
    if (!d) continue;
    const rank: [number, number, number] = [d.important ? 1 : 0, specificity(r.selector), r.order];
    if (!win || rank[0] > win.rank[0] || (rank[0] === win.rank[0] && (rank[1] > win.rank[1] || (rank[1] === win.rank[1] && rank[2] > win.rank[2])))) win = { rank, value: d.value };
  }
  return win ? win.value : null;
}

/** U11: the length chips wrap and never scroll. Reads the chips' own classes off the sheet and asks the cascade. */
export function chipsWrap(sheet: string, rules: CssRule[]): string[] {
  const code = stripComments(sheet);
  const own = /className="([^"]*\bplan-durs\b[^"]*)"/.exec(code)?.[1]?.split(/\s+/);
  if (!own) return ["U11 the length chips are not found"];
  const around = new Set([...code.matchAll(/["'`]([a-z][a-z0-9 -]*)["'`]/g)].flatMap((m) => (m[1] ?? "").split(/\s+/)).filter(Boolean));
  const out: string[] = [];
  if (computed(rules, "flex-wrap", own, around) !== "wrap") out.push("U11 the length chips do not wrap");
  if (/^(auto|scroll)$/.test(computed(rules, "overflow-x", own, around) ?? "")) out.push("U11 the length chips scroll");
  return out;
}

/** The app's stylesheets in the order main.tsx loads them, then any a screen imports itself. */
function appRules(): CssRule[] {
  const main = read(MAIN);
  const loaded = [...main.matchAll(/^import "\.\/(styles\/[^"]+\.css)";/gm)].map((m) => `${APP}/${m[1]}`);
  const rest = walk(join(REPO, APP, "styles")).filter((p) => p.endsWith(".css")).map((p) => relative(REPO, p)).filter((p) => !loaded.includes(p)).sort();
  const rules: CssRule[] = [];
  for (const f of [...loaded, ...rest]) rules.push(...cssRules(read(f), rules.length));
  return rules;
}

// ── the debt: what the live app does not do today ──

const DEBT = "DEBT: found 2026-12-08, not fixed here (jarvis-app is another seat's lane)";

export const KNOWN_U: { file: string; id: string; reason: string; note: string }[] = [
  { file: SHEET, id: "U6 the finish rate is never offered on a control", reason: DEBT, note: "the sheet seeds its picks with the cap and says 'Your Usual N, Fits'; planCap.ts says it is an offer, never applied on its own" },
  { file: SHEET, id: "U10 .plan-doneby is drawn above the list", reason: DEBT, note: "the Done By chip opens its row under the chip row at the top of the sheet" },
  { file: SHEET, id: "U13 the sheet offers no reuse of a measured day's shape", reason: DEBT, note: "retired in commit 47173c2 (2026-08-22) per schedule/dayShape.ts; the catalog was never amended; needs Dave's word" },
  { file: SHEET, id: "U14 no Something Quick control", reason: DEBT, note: "the words appear nowhere in jarvis-app/src; dropped or never built, needs Dave's word" },
  { file: SHEET, id: "U14 no The Hard One control", reason: DEBT, note: "as above" },
  { file: SHEET, id: "U14 no Moves a Goal control", reason: DEBT, note: "as above" },
];

const known = (prefix: string) => KNOWN_U.filter((k) => k.id.startsWith(prefix + " ")).map((k) => k.id);

describe("catalog U: Plan My Day, the half no JARVIS test holds", () => {
  const sheet = read(SHEET);
  const schedule = walk(join(REPO, APP, "schedule"))
    .filter((p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p))
    .map((p) => ({ path: relative(REPO, p), text: readFileSync(p, "utf8") }));

  const live = () => [
    ...routineFolds(sheet),
    ...alreadyPlannedNamed(sheet),
    ...dropsLastPicks(read(PLAN_LOAD)),
    ...fixWhereThePickingIs(sheet),
    ...noFailureStat(schedule),
    ...capOfferHasControl(sheet),
    ...oneControlsOpen(sheet),
    ...utilityBelowList(sheet),
    ...chipsWrap(sheet, appRules()),
    ...reusesShape(sheet),
    ...pickByFeel(sheet),
    ...deadDaySaysSo(sheet, read(PLAN_CLOCK)),
  ];

  it("the live violations are exactly KNOWN_U: a new one fails, a fixed one must come off the list", () => {
    expect(live().sort()).toEqual(KNOWN_U.map((k) => k.id).sort());
    for (const k of KNOWN_U) expect(k.reason).toBe(DEBT);
  });

  it("U2: the routine is one row, its blocks only inside a fold that starts closed", () => {
    expect(routineFolds(sheet)).toEqual(known("U2"));
  });
  it("U3: the already planned picks are named, with their count", () => {
    expect(alreadyPlannedNamed(sheet)).toEqual(known("U3"));
  });
  it("U5: dropping takes the last picks, and the fix sits where the picking happens", () => {
    expect([...dropsLastPicks(read(PLAN_LOAD)), ...fixWhereThePickingIs(sheet)]).toEqual(known("U5"));
  });
  it("U6: no finish stat in Schedule's code, and the finish rate is an offer on a control", () => {
    expect([...noFailureStat(schedule), ...capOfferHasControl(sheet)]).toEqual(known("U6"));
  });
  it("U9: one pick shows its controls at a time", () => {
    expect(oneControlsOpen(sheet)).toEqual(known("U9"));
  });
  it("U10: the utility controls sit below the list", () => {
    expect(utilityBelowList(sheet)).toEqual(known("U10"));
  });
  it("U11: the length chips wrap and never scroll, as the cascade reads the app's stylesheets", () => {
    expect(chipsWrap(sheet, appRules())).toEqual(known("U11"));
  });
  it("U13: a measured day's shape can be reused", () => {
    expect(reusesShape(sheet)).toEqual(known("U13"));
  });
  it("U14: pick by feel, three controls", () => {
    expect(pickByFeel(sheet)).toEqual(known("U14"));
  });
  it("U15: under an hour left, the sheet says so and points at tomorrow", () => {
    expect(deadDaySaysSo(sheet, read(PLAN_CLOCK))).toEqual(known("U15"));
  });

  // ── proofs: each check, shown failing on a planted violation and passing its planted fix ──

  it("PROOF U2: a routine block drawn outside the fold, or a fold that starts open, is caught", () => {
    const good = `const [expandRoutine, setExpandRoutine] = useState(false);\n<div>{expandRoutine && (\n<>\n{ranges.focus.map((b) => (\n<div/>))}\n{ranges.hard.map((b) => (\n<div/>))}\n</>)}</div>`;
    expect(routineFolds(good)).toEqual([]);
    const outside = good + `\n{ranges.soft.map((b) => (\n<div/>))}`;
    expect(routineFolds(outside)).toContain("U2 a routine block row is drawn outside the fold");
    expect(routineFolds(good.replace("useState(false)", "useState(true)"))).toContain("U2 the routine fold does not start closed");
    // The head's summary of labels is words, not rows, and stays outside the fold.
    expect(routineFolds(good + `\n{"Around " + ranges.hard.map((b) => b.label).join(", ")}`)).toEqual([]);
    expect(routineFolds(`{ranges.focus.map((b) => (\n<div/>))}`)).toEqual(["U2 the routine blocks are not drawn inside a fold"]);
  });

  it("PROOF U3: a load line that drops the already planned count is caught, and a comment does not count", () => {
    expect(alreadyPlannedNamed(`{alreadyPlanned.length > 0 && <>, <b>{alreadyPlanned.length}</b> Already Planned</>}`)).toEqual([]);
    expect(alreadyPlannedNamed(`<span><b>{hhmm(open)}</b> Open</span>`)).toHaveLength(1);
    expect(alreadyPlannedNamed(`// alreadyPlanned.length Already Planned\n<span>Open</span>`)).toHaveLength(1);
  });

  it("PROOF U5: a dropToFit that takes the first picks, and a drop row below the list or with no action, are caught", () => {
    const last = `export function dropToFit(picks: string[], durOf: (id: string) => number, overMin: number): string[] {\n  for (let i = picks.length - 1; i >= 0 && freed < overMin; i--) {}\n}`;
    expect(dropsLastPicks(last)).toEqual([]);
    const first = `export function dropToFit(picks: string[], durOf: (id: string) => number, overMin: number): string[] {\n  for (let i = 0; i < picks.length && freed < overMin; i++) {}\n}`;
    expect(dropsLastPicks(first)).toEqual(["U5 dropToFit does not take the last picks first"]);
    const good = `const overflow = dropToFit(picks, durFor, over);\n<div className="facts plan-load"/>\n<div>{dropLine(n)}<RowCtxAction when label="Drop It" onAct={dropOverflow} /></div>\n<div className="p3-list"/>`;
    expect(fixWhereThePickingIs(good)).toEqual([]);
    const below = `const overflow = dropToFit(picks, durFor, over);\n<div className="facts plan-load"/>\n<div className="p3-list"/>\n<div>{dropLine(n)}<RowCtxAction when label="Drop It" onAct={dropOverflow} /></div>`;
    expect(fixWhereThePickingIs(below)).toEqual(["U5 the drop row is not between the load line and the list"]);
    expect(fixWhereThePickingIs(good.replace(" onAct={dropOverflow}", ""))).toEqual(["U5 the drop row has no action of its own"]);
    expect(fixWhereThePickingIs(good.replace("dropToFit(picks", "dropToFit(shuffled"))).toEqual(["U5 the sheet does not drop by pick order"]);
  });

  it("PROOF U6: a finish stat in a string is caught (a comment is not), and a cap with no control is caught", () => {
    expect(noFailureStat([{ path: "x.ts", text: `// "Lately, 2 of 7 picks done same-day" went\nconst a = 1;` }])).toEqual([]);
    expect(noFailureStat([{ path: "x.ts", text: `const line = \`Lately, \${d} of \${n} picks done same-day\`;` }])).toEqual(["U6 a finish stat is said in x.ts"]);
    const seededOnly = `const cap = useMemo(() => capOffer(record, n), [record]);\nconst seedCap = cap?.n ?? 3;\n<button onClick={() => { if (cap?.n != null) setUsedUsual(true); }}>Plan It</button>`;
    expect(capOfferHasControl(seededOnly)).toEqual(["U6 the finish rate is never offered on a control"]);
    const offered = seededOnly + `\n<RowCtxAction when label={\`Plan \${cap.n}\`} onAct={() => setCap(cap.n)} />`;
    expect(capOfferHasControl(offered)).toEqual([]);
    const asButton = seededOnly + `\n<button type="button" onClick={() => setCap(cap!.n)}>Want Me to Plan for {cap!.n}?</button>`;
    expect(capOfferHasControl(asButton)).toEqual([]);
  });

  it("PROOF U9: controls opened by a set of picks, or under every pick, are caught", () => {
    const one = `const [tuning, setTuning] = useState<string | null>(null);\n{on && tuning === t.id && (\n<div className="plan-controls">x</div>)}`;
    expect(oneControlsOpen(one)).toEqual([]);
    const many = `const [open, setOpen] = useState<string[]>([]);\n{on && open.includes(t.id) && (\n<div className="plan-controls">x</div>)}`;
    expect(oneControlsOpen(many)).toEqual(["U9 the pick controls are not keyed to one pick"]);
    const record = `const [tuning, setTuning] = useState<Record<string, string>>({});\n{on && tuning === t.id && (\n<div className="plan-controls">x</div>)}`;
    expect(oneControlsOpen(record)).toEqual(["U9 more than one pick can hold its controls open"]);
    expect(oneControlsOpen(`{on && (\n<div className="plan-controls">x</div>)}`)).toEqual(["U9 the pick controls are not keyed to one pick"]);
  });

  it("PROOF U10: a Done By row or an add field above the pick rows is caught", () => {
    expect(utilityBelowList(`<div className={"p3-row" + on}/>\n<div className="row plan-doneby"/>\n<div className="row plan-add"/>`)).toEqual([]);
    expect(utilityBelowList(`<div className="row plan-doneby"/>\n<div className={"p3-row" + on}/>\n<div className="row plan-add"/>`)).toEqual(["U10 .plan-doneby is drawn above the list"]);
    expect(utilityBelowList(`<div className="row plan-add"/>\n<div className={"p3-row" + on}/>`)).toEqual(["U10 .plan-add is drawn above the list"]);
  });

  it("PROOF U11: chips that keep the base row's scroll, or a later rule that unwraps them, are caught", () => {
    const sheetSrc = `<div className="sheet-form"><div className="plan-controls"><div className="chip-row plan-durs"/></div></div>`;
    const base = `.chip-row { display: flex; overflow-x: auto; }\n.chip-row > .chip { flex-shrink: 0; }\n.chip-row::-webkit-scrollbar { display: none; }`;
    expect(chipsWrap(sheetSrc, cssRules(base))).toEqual(["U11 the length chips do not wrap", "U11 the length chips scroll"]);
    const fixed = base + `\n.plan-durs { flex-wrap: wrap; overflow-x: visible; }`;
    expect(chipsWrap(sheetSrc, cssRules(fixed))).toEqual([]);
    // A rule scoped to another surface does not reach the sheet; one scoped to the sheet does.
    expect(chipsWrap(sheetSrc, cssRules(fixed + `\n.draft-edit-body .plan-durs { flex-wrap: nowrap; overflow-x: auto; }`))).toEqual([]);
    expect(chipsWrap(sheetSrc, cssRules(fixed + `\n.plan-controls .plan-durs { flex-wrap: nowrap; }`))).toEqual(["U11 the length chips do not wrap"]);
    expect(chipsWrap(sheetSrc, cssRules(fixed + `\n@media (max-width: 400px) { .sheet-form .chip-row { overflow: scroll hidden; } }`))).toEqual(["U11 the length chips scroll"]);
    // A less specific rule declared later still loses; !important wins.
    expect(chipsWrap(sheetSrc, cssRules(`.plan-controls .plan-durs { flex-wrap: wrap; }\n.chip-row { flex-wrap: nowrap; }`))).toEqual([]);
    expect(chipsWrap(sheetSrc, cssRules(`.plan-controls .plan-durs { flex-wrap: wrap; }\n.chip-row { flex-wrap: nowrap !important; }`))).toEqual(["U11 the length chips do not wrap"]);
  });

  it("PROOF U13: a sheet with no day shape in its code is caught; the word in a comment does not count", () => {
    expect(reusesShape(`// PLAN IT LIKE A DAY THAT WORKED, retired; the shape half went\nconst a = 1;`)).toHaveLength(1);
    expect(reusesShape(`import { planCount } from "../dayShape";\nconst n = planCount(log);`)).toHaveLength(1);
    expect(reusesShape(`const offer = shapeOffer(loadShapes(), date);`)).toEqual([]);
  });

  it("PROOF U14: a missing pick-by-feel control is caught, one per word; a comment does not count", () => {
    expect(pickByFeel(`<button>Something Quick</button><button>The Hard One</button><button>Moves a Goal</button>`)).toEqual([]);
    expect(pickByFeel(`<button>Something Quick</button>{/* The Hard One, Moves a Goal */}`)).toEqual(["U14 no The Hard One control", "U14 no Moves a Goal control"]);
  });

  it("PROOF U15: a clock that stays quiet under an hour, and a dead-day row that does not point at tomorrow, are caught", () => {
    const clock = `export const WARN_UNDER = 60;\nexport function dayClock(s: number, e: number) {\n  const left = e - s;\n  if (left >= WARN_UNDER) return null;\n}`;
    const row = `const clock = isToday ? dayClock(startMin, effEnd) : null;\n{clock && onTarget && (\n<div className="row" {...rowDoor(() => { hide("clock"); onTarget("tomorrow"); })}>{clock.title}</div>)}`;
    expect(deadDaySaysSo(row, clock)).toEqual([]);
    expect(deadDaySaysSo(row, clock.replace("= 60", "= 30"))).toEqual(["U15 the clock does not speak under an hour left"]);
    expect(deadDaySaysSo(row.replace('onTarget("tomorrow")', 'onTarget("today")'), clock)).toEqual(["U15 the dead-day row does not point at tomorrow"]);
    expect(deadDaySaysSo(row.replace("{clock.title}", "Plan Tomorrow"), clock)).toEqual(["U15 the dead-day row does not say how much day is left"]);
    expect(deadDaySaysSo(`const clock = isToday ? dayClock(startMin, effEnd) : null;`, clock)).toEqual(["U15 the dead-day row is not drawn"]);
  });
});
