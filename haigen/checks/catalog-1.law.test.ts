// CATALOG CHECKS, part 1: two rules that had no check citing them.
//
//   catalog R  The Notice Law (V4.7): the Heads Up card's anatomy, opacity,
//              no dead ends, one component.
//   §AW        The quality pass, both themes: finer rendering in a block at
//              the foot of each glass file, same colours, sizes and places.
//
// Every check here is static: it reads the live jarvis-app files, parses CSS
// text or TSX source, and returns a list of violations. Each block also runs
// the same function on a small planted violation and shows it fails, so a
// check that has gone blind is caught the day it goes blind.
//
// Where the live code does not comply today, the violations are listed in a
// KNOWN_ const with a reason, and the live list must EQUAL it: a new
// violation fails, and a fixed one fails until its line is removed here.
// jarvis-app is another seat's lane, so nothing in it is edited from here.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it, expect } from "vitest";

const REPO = decodeURIComponent(new URL("../../", import.meta.url).pathname).replace(/\/$/, "");
const APP_SRC = join(REPO, "jarvis-app/src");
const appPath = (rel: string) => `jarvis-app/src/${rel}`;
const readApp = (rel: string) => readFileSync(join(APP_SRC, rel), "utf8");

interface Violation { file: string; what: string }
interface Known extends Violation { reason: string }
const DEBT = "DEBT: found 2026-12-08, not fixed here (jarvis-app is another seat's lane)";
const ids = (vs: readonly Violation[]) => vs.map((v) => `${v.file} | ${v.what}`).sort();

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// CSS text: comments blanked (offsets kept), rules flattened out of @media.
// ─────────────────────────────────────────────────────────────────────────────

interface CssRule { file: string; offset: number; media: string; selectors: string[]; decls: [string, string][] }

const blankCssComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
const normSel = (s: string) => s.replace(/\s+/g, " ").replace(/'/g, '"').trim();

/** Splits at `sep` outside parentheses, brackets and quoted strings. */
function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let q: string | null = null;
  let cur = "";
  for (const ch of s) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (ch === sep && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function parseCss(file: string, raw: string): CssRule[] {
  const css = blankCssComments(raw);
  const out: CssRule[] = [];
  const run = (from: number, to: number, media: string) => {
    let i = from;
    while (i < to) {
      const open = css.indexOf("{", i);
      if (open < 0 || open >= to) break;
      let depth = 1;
      let j = open + 1;
      while (j < to && depth > 0) {
        const c = css[j];
        if (c === "{") depth++;
        else if (c === "}") depth--;
        j++;
      }
      const head = css.slice(i, open);
      const semi = head.lastIndexOf(";");
      const prelude = (semi >= 0 ? head.slice(semi + 1) : head).trim();
      const offset = open - head.length + head.indexOf(prelude.slice(0, 1) || "{", semi + 1);
      if (prelude.startsWith("@")) {
        if (/^@(media|supports|layer|container)\b/.test(prelude)) run(open + 1, j - 1, media ? `${media} and ${prelude}` : prelude);
      } else if (prelude) {
        const decls = splitTop(css.slice(open + 1, j - 1), ";")
          .map((d): [string, string] => {
            const k = d.indexOf(":");
            return k < 0 ? ["", ""] : [d.slice(0, k).trim().toLowerCase(), d.slice(k + 1).trim()];
          })
          .filter(([p]) => p !== "");
        out.push({ file, offset, media, selectors: splitTop(prelude, ",").map(normSel), decls });
      }
      i = j;
    }
  };
  run(0, css.length, "");
  return out;
}

const declsOf = (r: CssRule, prop: string) => r.decls.filter(([p]) => p === prop).map(([, v]) => v);

/** The classes on a selector's subject (its last compound), read outside any parentheses. */
function subjectClasses(sel: string): string[] {
  let depth = 0;
  let last = 0;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i]!;
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (depth === 0 && (c === " " || c === ">" || c === "+" || c === "~")) last = i + 1;
  }
  let subject = sel.slice(last);
  for (let prev = ""; prev !== subject;) { prev = subject; subject = subject.replace(/\([^()]*\)/g, ""); }
  return [...subject.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!);
}

/** True when a background value lets what is under it show through. var() is not resolved: a token is taken as opaque. */
function isTranslucent(value: string): boolean {
  const s = value.replace(/!important/i, "").trim().toLowerCase();
  if (/\btransparent\b/.test(s)) return true;
  if (/^(none|initial|unset|revert)\b/.test(s)) return true;
  for (const m of s.matchAll(/\b(rgba?|hsla?)\(((?:[^()]|\([^()]*\))*)\)/g)) {
    const args = m[2]!;
    let alpha: string | undefined;
    if (args.includes("/")) alpha = args.split("/")[1]?.trim();
    else {
      const commas = splitTop(args, ",");
      if (commas.length >= 2 && (m[1] === "rgba" || m[1] === "hsla" || commas.length === 4)) alpha = commas[commas.length - 1];
    }
    if (alpha !== undefined) {
      const n = alpha.endsWith("%") ? parseFloat(alpha) / 100 : parseFloat(alpha);
      if (Number.isFinite(n) && n < 1) return true;
    }
  }
  for (const m of s.matchAll(/#([0-9a-f]{8}|[0-9a-f]{4})\b/g)) {
    const h = m[1]!;
    const a = h.length === 8 ? h.slice(6) : h[3]! + h[3]!;
    if (parseInt(a, 16) < 255) return true;
  }
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// TSX source: comments blanked (offsets kept), a small JSX element reader.
// ─────────────────────────────────────────────────────────────────────────────

function blankTsComments(src: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, " ");
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .split("\n")
    .map((l) => l.replace(/(^|[^:"'\\])\/\/.*$/, (m, pre: string) => pre + blank(m.slice(pre.length))))
    .join("\n");
}

/** The index just past the `>` that ends the tag opening at `lt`, and whether it closes itself. */
function tagEnd(src: string, lt: number): { end: number; selfClosing: boolean } {
  let depth = 0;
  let q: string | null = null;
  for (let i = lt + 1; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === q) q = null; continue; }
    if (depth === 0 && (c === '"' || c === "'")) { q = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth === 0) return { end: i + 1, selfClosing: src[i - 1] === "/" };
  }
  return { end: src.length, selfClosing: true };
}

interface JsxEl { name: string; cls: string; start: number; innerStart: number; innerEnd: number; end: number }

function elementAt(src: string, lt: number): JsxEl {
  const name = /^<([A-Za-z][\w.]*)/.exec(src.slice(lt))?.[1] ?? "";
  const open = tagEnd(src, lt);
  const tag = src.slice(lt, open.end);
  const cls = /\bclassName=(?:"([^"]*)"|\{\s*"([^"]*)")/.exec(tag);
  const base = { name, cls: (cls?.[1] ?? cls?.[2] ?? "").trim(), start: lt, innerStart: open.end };
  if (open.selfClosing) return { ...base, innerEnd: open.end, end: open.end };
  const re = new RegExp(`<(/?)${name.replace(/\./g, "\\.")}(?=[\\s>/])`, "g");
  re.lastIndex = open.end;
  let depth = 1;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m[1] === "/") {
      depth--;
      if (depth === 0) return { ...base, innerEnd: m.index, end: src.indexOf(">", m.index) + 1 };
    } else if (!tagEnd(src, m.index).selfClosing) depth++;
  }
  return { ...base, innerEnd: src.length, end: src.length };
}

function matchBrace(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (depth === 0) return i; }
  }
  return src.length;
}

type JsxChild = { kind: "el"; el: JsxEl } | { kind: "expr"; text: string; start: number; end: number };

/** The children between `from` and `to`: elements and `{...}` expressions; text is skipped. */
function jsxChildren(src: string, from: number, to: number): JsxChild[] {
  const out: JsxChild[] = [];
  let i = from;
  while (i < to) {
    const c = src[i];
    if (c === "{") {
      const j = matchBrace(src, i);
      const text = src.slice(i + 1, j).trim();
      if (text) out.push({ kind: "expr", text, start: i + 1, end: j });
      i = j + 1;
    } else if (c === "<" && /[A-Za-z]/.test(src[i + 1] ?? "")) {
      const el = elementAt(src, i);
      out.push({ kind: "el", el });
      i = el.end;
    } else i++;
  }
  return out;
}

/** The outermost JSX elements an expression can evaluate to (after `(`, `?`, `:`, `&&`, `||`, `=>`, `return`). */
function rootTags(text: string): JsxEl[] {
  const out: JsxEl[] = [];
  let lastEnd = -1;
  for (const m of text.matchAll(/(?:^|[?:(&|]|=>|\breturn)\s*<(?=[A-Za-z])/g)) {
    const lt = m.index! + m[0].length - 1;
    if (lt < lastEnd) continue;
    const el = elementAt(text, lt);
    out.push(el);
    lastEnd = el.end;
  }
  return out;
}

/** The expression a `const name =` binds, up to its `;` at depth 0. */
function constExpr(src: string, name: string): string | null {
  const m = new RegExp(`\\bconst ${name}\\b[^=]*=(?!=)`).exec(src);
  if (!m) return null;
  let depth = 0;
  for (let i = m.index + m[0].length; i < src.length; i++) {
    const c = src[i];
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") depth--;
    else if (c === ";" && depth === 0) return src.slice(m.index + m[0].length, i).trim();
  }
  return null;
}

/** The expression a JSX prop `name={...}` passes. */
function propExpr(src: string, name: string): string | null {
  const m = new RegExp(`\\b${name}=\\{`).exec(src);
  if (!m) return null;
  const open = m.index + m[0].length - 1;
  return src.slice(open + 1, matchBrace(src, open)).trim();
}

/** The elements of an array literal (the text starts with `[`). */
function arrayElements(expr: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 1; i < expr.length; i++) {
    const c = expr[i]!;
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") {
      if (depth === 0) break;
      depth--;
    }
    if (c === "," && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

interface Mount { file: string; key: string; text: string }

/** Every `<NoticeCard` element: split on the tag, cut at the first line that is only `/>`, comments stripped. */
function noticeMounts(file: string, src: string): Mount[] {
  return blankTsComments(src).split(/<NoticeCard\b/).slice(1).map((part) => {
    const lines = part.split("\n");
    const cut = lines.findIndex((l) => l.trim() === "/>");
    const text = lines.slice(0, cut < 0 ? lines.length : cut + 1).join("\n");
    const k = /\bkey=(?:"([^"]*)"|\{([^}]*)\})/.exec(text);
    return { file, key: k ? (k[1] ?? k[2] ?? "").trim() : "(no key)", text };
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// catalog R: THE NOTICE LAW
// ═════════════════════════════════════════════════════════════════════════════
//
// Already held elsewhere, and not repeated here: R2 (no corner dismiss,
// laws.test.ts), R3 (the alt rides the reveal, NoticeCard.test.tsx), R6 (two
// line titles, browserWalk.test.ts) and R7 for the Email tab's three offers
// (email.test.ts). This block holds R1, R4, R5 and R7 for the Today page.
//
// SCOPE. The Notice Law governs Heads Up, so R1, R4 and R7 read the files that
// build the Today stream: today/TodayFlow.tsx, today/TodayPage.tsx (its own
// stream members, the bill card and Fresh Start, are mounted there) and
// today/MailNotices.tsx. NoticeCard is also mounted off Today
// (today/TodaySuggestions.tsx on the Strands page; email/EmailFlow.tsx), where
// a visible Dismiss and a statement-only card exist today; whether the Notice
// Law reaches those pages is a scope call for Dave, not made here.

const TODAY_STREAM_FILES = ["today/TodayFlow.tsx", "today/TodayPage.tsx", "today/MailNotices.tsx"];

// ── R5: the card is opaque and above its own reveal ──

const NOTICE_CLASS = /^notice-card(-[\w-]+)?$/;
const BASE_SHEET = appPath("styles/components.css");

function noticeCardOpacity(sheets: { file: string; text: string }[]): Violation[] {
  const out: Violation[] = [];
  const base = new Map<string, string>();
  for (const sh of sheets) {
    for (const r of parseCss(sh.file, sh.text)) {
      if (sh.file === BASE_SHEET && r.media === "" && r.selectors.length === 1 && r.selectors[0] === ".notice-card") {
        for (const [p, v] of r.decls) base.set(p, v);
        continue;
      }
      for (const sel of r.selectors) {
        if (!subjectClasses(sel).some((c) => NOTICE_CLASS.test(c))) continue;
        for (const [p, v] of r.decls) {
          if ((p === "background" || p === "background-color") && isTranslucent(v)) out.push({ file: sh.file, what: `${sel} sets ${p}: ${v}` });
          if (p === "z-index" && (v === "auto" || !(Number(v) >= 1))) out.push({ file: sh.file, what: `${sel} sets z-index: ${v}` });
        }
      }
    }
  }
  if (base.get("z-index") !== "1") out.push({ file: BASE_SHEET, what: `.notice-card declares z-index: ${base.get("z-index") ?? "(none)"}, not 1` });
  if (base.get("background-color") !== "var(--surface-1)") {
    out.push({ file: BASE_SHEET, what: `.notice-card declares background-color: ${base.get("background-color") ?? "(none)"}, not var(--surface-1)` });
  }
  return out;
}

const KNOWN_R5: Known[] = [
  // ruled.css: inside a ruled glass card the notice row is see-through at rest and its reveal is hidden with visibility
  // instead (the row turns --surface-1 once it moves). That may be a ruled substitute for R5; the spec as written refuses it.
  { file: appPath("styles/ruled.css"), what: ".ruled .card .notice-card sets background: transparent", reason: DEBT },
  { file: appPath("styles/ruled.css"), what: ".ruled .card .notice-card-row sets background: transparent", reason: DEBT },
];

// ── R4: no dead ends ──

/** A Today notice that has no way out, keyed by its `key=`, with why it may stand. Empty: none may. */
const R4_EXEMPT: Record<string, string> = {};

function deadEndNotices(mounts: Mount[], exempt: Record<string, string>): Violation[] {
  return mounts
    .filter((m) => !/\baction=/.test(m.text) && !/\bonOpen=/.test(m.text) && !(m.key in exempt))
    .map((m) => ({ file: m.file, what: `<NoticeCard key=${m.key}> passes neither action= nor onOpen=` }));
}

const KNOWN_R4: Known[] = [];

// ── R1: exactly one control on the visible line ──

const CONTROL = /\bpill-act\b|<RowCtxAction\b|className="chev"/g;

/** Splits a ternary chain at its `:` branches (outside brackets and double-quoted strings). */
function ternaryBranches(expr: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let q = false;
  let cur = "";
  for (const c of expr) {
    if (c === '"') q = !q;
    if (!q) {
      if (c === "(" || c === "{" || c === "[") depth++;
      else if (c === ")" || c === "}" || c === "]") depth--;
      else if (c === ":" && depth === 0) { out.push(cur); cur = ""; continue; }
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/**
 * In NoticeCard, each row that carries the notice's glyph (`notice-disc`) draws its control from ONE child, and when that
 * child is a ternary chain, no branch draws two. The Dismiss `.notice-x` (`xButton`) is not counted here: it is drawn only
 * with `dismissButton`, which the Today stream never passes (the check below).
 */
function rowControls(file: string, src: string): { rows: number; violations: Violation[] } {
  const s = blankTsComments(src);
  const out: Violation[] = [];
  let rows = 0;
  for (const m of s.matchAll(/<div\b/g)) {
    const el = elementAt(s, m.index!);
    if (!el.cls.split(/\s+/).includes("row")) continue;
    const inner = s.slice(el.innerStart, el.innerEnd);
    if (!inner.includes("notice-disc")) continue;
    rows++;
    const label = `the row "${el.cls}"`;
    const sites = jsxChildren(s, el.innerStart, el.innerEnd).filter((ch) => {
      const t = ch.kind === "el" ? s.slice(ch.el.start, ch.el.end) : ch.text;
      return t.search(CONTROL) >= 0;
    });
    if (sites.length > 1) out.push({ file, what: `${label} draws controls from ${sites.length} places` });
    for (const site of sites) {
      if (site.kind !== "expr") continue;
      for (const b of ternaryBranches(site.text)) {
        const n = b.match(CONTROL)?.length ?? 0;
        if (n > 1) out.push({ file, what: `${label} has a branch drawing ${n} controls` });
      }
    }
  }
  return { rows, violations: out };
}

function visibleDismiss(mounts: Mount[]): Violation[] {
  return mounts.filter((m) => /\bdismissButton\b/.test(m.text)).map((m) => ({ file: m.file, what: `<NoticeCard key=${m.key}> passes dismissButton` }));
}

const KNOWN_R1: Known[] = [];

// ── R7: one component; no Heads Up member hand-built out of divs ──

/** Components that may stand in a `.heads-up-stream` besides NoticeCard and MailNotices, each with why. */
const R7_COMPONENTS: Record<string, string> = {
  WeatherOfferRow: "weather/WeatherLine.tsx; it renders a NoticeCard (checked below)",
  TaskRow: "the app's one task row: the Today's Tasks band and the dealt task are tasks, not notices",
  MoveHeadliner: "the headliner (C-24): the dealt task's head of the Your Move card, a task, not a notice",
};
/** Plain elements that may stand there, as tag.class, each with why. */
const R7_ELEMENTS: Record<string, string> = {
  "button.receipt-line": "the stream's one-line receipt (rankStream's receipt lane, or a band's fold): it reports and does not ask",
};

interface StreamSources { page: string; flow: string; weather: string }

function headsUpMembers(src: StreamSources, seen: string[] = []): Violation[] {
  const PAGE = appPath("today/TodayPage.tsx");
  const FLOW = appPath("today/TodayFlow.tsx");
  const page = blankTsComments(src.page);
  const flow = blankTsComments(src.flow);
  const out: Violation[] = [];
  let headsUpUsed = false;

  const tagOk = (el: JsxEl, file: string, from: string) => {
    seen.push(/^[A-Z]/.test(el.name) ? el.name : `${el.name}.${el.cls.split(/\s+/)[0] ?? ""}`);
    if (el.name === "NoticeCard" || el.name === "MailNotices") return;
    if (/^[A-Z]/.test(el.name)) {
      if (!(el.name in R7_COMPONENTS)) out.push({ file, what: `<${el.name}> stands in the stream (from ${from})` });
      return;
    }
    const key = `${el.name}.${el.cls.split(/\s+/)[0] ?? ""}`;
    if (!(key in R7_ELEMENTS)) out.push({ file, what: `hand-built <${el.name} className="${el.cls}"> stands in the stream (from ${from})` });
  };

  // An identifier child: bound in the page, or a prop the flow passes the page.
  const resolveIdent = (name: string) => {
    const local = constExpr(page, name);
    if (local !== null) { for (const el of rootTags(local)) tagOk(el, PAGE, name); return; }
    const passed = propExpr(flow, name);
    if (passed === null) { out.push({ file: PAGE, what: `{${name}} stands in the stream and is bound nowhere this check can read` }); return; }
    const bound = /^[\w$]+$/.test(passed) ? constExpr(flow, passed) : passed;
    const roots = bound === null ? [] : rootTags(bound);
    if (!roots.length) out.push({ file: FLOW, what: `{${name}} stands in the stream and draws no element this check can read` });
    for (const el of roots) tagOk(el, FLOW, name);
  };

  const members = (from: number, to: number) => {
    for (const ch of jsxChildren(page, from, to)) {
      if (ch.kind === "el") {
        if (ch.el.cls.split(/\s+/).includes("stream-card")) members(ch.el.innerStart, ch.el.innerEnd);
        else tagOk(ch.el, PAGE, `<${ch.el.name}>`);
        continue;
      }
      const head = ch.text.split(/[(\s]/)[0] ?? ch.text;
      if (/^[\w$]+$/.test(ch.text)) { resolveIdent(ch.text); continue; }
      if (/^shownRows\.map\(/.test(ch.text) || ch.text === "ranked.receipts") { headsUpUsed = true; continue; }
      const roots = rootTags(ch.text);
      if (!roots.length) { out.push({ file: PAGE, what: `{${head}} stands in the stream and draws no element this check can read` }); continue; }
      for (const el of roots) {
        if (el.cls.split(/\s+/).includes("stream-card")) members(ch.start + el.innerStart, ch.start + el.innerEnd);
        else tagOk(el, PAGE, head);
      }
    }
  };

  for (const m of page.matchAll(/<div\b/g)) {
    const el = elementAt(page, m.index!);
    if (el.cls.split(/\s+/).includes("heads-up-stream")) members(el.innerStart, el.innerEnd);
  }

  // The ranked rows (and receipts) are the page's headsUp array: its own members, then the flow's notices.
  if (headsUpUsed) {
    if (!/rankStream\(\s*\[\s*\.\.\.headsUp\s*\]\s*\)/.test(page)) out.push({ file: PAGE, what: "the ranked stream is not built from headsUp" });
    const element = (text: string, file: string, from: string, scope: string) => {
      if (/^(null|false|undefined)$/.test(text)) return;
      if (text.startsWith("...")) {
        const name = text.slice(3).trim();
        const arr = constExpr(scope, name) ?? (scope === page ? constExpr(flow, propExpr(flow, name) ?? name) : null);
        const inFlow = constExpr(scope, name) === null && scope === page;
        if (arr === null || !arr.startsWith("[")) { out.push({ file, what: `...${name} spreads into the stream and is no array this check can read` }); return; }
        for (const e of arrayElements(arr)) element(e, inFlow ? FLOW : file, name, inFlow ? flow : scope);
        return;
      }
      if (/^[\w$]+$/.test(text)) {
        const bound = constExpr(scope, text);
        if (bound === null) { out.push({ file, what: `${text} joins the stream and is bound nowhere this check can read` }); return; }
        if (bound.startsWith("[")) { for (const e of arrayElements(bound)) element(e, file, text, scope); return; }
        const roots = rootTags(bound);
        if (!roots.length) out.push({ file, what: `${text} joins the stream and draws no element this check can read` });
        for (const el of roots) tagOk(el, file, text);
        return;
      }
      const roots = rootTags(text);
      if (!roots.length) { out.push({ file, what: `a member of ${from} draws no element this check can read` }); return; }
      for (const el of roots) tagOk(el, file, from);
    };
    const headsUp = constExpr(page, "headsUp");
    if (headsUp === null || !headsUp.startsWith("[")) out.push({ file: PAGE, what: "no headsUp array to read" });
    else for (const e of arrayElements(headsUp)) element(e, PAGE, "headsUp", page);
  }

  // A roster component must itself be built of the one component where it claims to be.
  const weatherFn = /function WeatherOfferRow\b[\s\S]*?\n\}/.exec(blankTsComments(src.weather))?.[0] ?? "";
  if (!/<NoticeCard\b/.test(weatherFn)) out.push({ file: appPath("weather/WeatherLine.tsx"), what: "WeatherOfferRow does not render a NoticeCard" });
  return out;
}

const KNOWN_R7: Known[] = [
  // The Birthday band wears the stream's class and builds its row by hand (a .row in a SwipeShell).
  { file: appPath("today/TodayPage.tsx"), what: 'hand-built <div className="pad-x"> stands in the stream (from birthdays.map)', reason: DEBT },
  // The mail band's unified form (unifiedEmail) is EmailToday, a list of hand-built .row rows; MailNotices is the other branch.
  { file: appPath("today/TodayFlow.tsx"), what: "<EmailToday> stands in the stream (from mail)", reason: DEBT },
];

describe("catalog R: The Notice Law (R1, R4, R5, R7 on Today; R2, R3, R6 and the Email tab's R7 are held elsewhere)", () => {
  const mounts = TODAY_STREAM_FILES.flatMap((f) => noticeMounts(appPath(f), readApp(f)));
  const sheets = walk(APP_SRC).filter((p) => p.endsWith(".css")).map((p) => ({ file: relative(REPO, p), text: readFileSync(p, "utf8") }));

  it("reads the Today stream's notices (not a vacuous pass)", () => {
    expect(mounts.length).toBeGreaterThanOrEqual(10);
    expect(sheets.some((s) => s.file === BASE_SHEET)).toBe(true);
  });

  it("R5: .notice-card is z-index 1 on solid --surface-1, and no other notice rule is translucent or lower", () => {
    expect(ids(noticeCardOpacity(sheets))).toEqual(ids(KNOWN_R5));
  });

  it("PROOF R5: a translucent notice rule, a lowered one, and a base rule without its z-index are all caught", () => {
    const planted = [
      { file: BASE_SHEET, text: ".notice-card { position: relative; background-color: var(--surface-1); }" },
      { file: "planted.css", text: ".x .notice-card { background: rgba(0, 0, 0, 0.5); }\n@media (min-width: 1px) { .y .notice-card-row { z-index: 0; } }" },
    ];
    expect(ids(noticeCardOpacity(planted))).toEqual(ids([
      { file: BASE_SHEET, what: ".notice-card declares z-index: (none), not 1" },
      { file: "planted.css", what: ".x .notice-card sets background: rgba(0, 0, 0, 0.5)" },
      { file: "planted.css", what: ".y .notice-card-row sets z-index: 0" },
    ]));
    const fine = [{ file: BASE_SHEET, text: ".notice-card { z-index: 1; background-color: var(--surface-1); }\n.a .notice-card-row { background: var(--surface-1); }" }];
    expect(noticeCardOpacity(fine)).toEqual([]);
  });

  it("R4: every Today notice passes action= or onOpen= (exemptions keyed and reasoned)", () => {
    expect(ids(deadEndNotices(mounts, R4_EXEMPT))).toEqual(ids(KNOWN_R4));
    for (const [key, why] of Object.entries(R4_EXEMPT)) expect(why.length, `exemption ${key} needs a reason`).toBeGreaterThan(10);
  });

  it("PROOF R4: a notice with only a dismiss is a dead end, unless it is exempted by key", () => {
    const src = `const a = (\n  <NoticeCard\n    key="dead"\n    title="Only Words"\n    onDismiss={() => hide()}\n  />\n);`;
    const planted = noticeMounts("planted.tsx", src);
    expect(ids(deadEndNotices(planted, {}))).toEqual(["planted.tsx | <NoticeCard key=dead> passes neither action= nor onOpen="]);
    expect(deadEndNotices(planted, { dead: "a planted exemption with its reason" })).toEqual([]);
  });

  it("R1: NoticeCard draws one visible control per row, and the Today stream never passes dismissButton", () => {
    const rows = rowControls(appPath("today/NoticeCard.tsx"), readApp("today/NoticeCard.tsx"));
    expect(rows.rows, "the row form and the card form's row").toBe(2);
    expect(ids([...rows.violations, ...visibleDismiss(mounts)])).toEqual(ids(KNOWN_R1));
  });

  it("PROOF R1: two control sites on a row, a branch with two controls, and a visible Dismiss are all caught", () => {
    const row = (controls: string) =>
      `const inner = (\n  <div className="row" onClick={go}>\n    <div className={"row-glyph notice-disc " + tone}>{icon}</div>\n    <div className="row-grow">{title}</div>\n${controls}\n  </div>\n);`;
    const two = rowControls("planted.tsx", row(`    {action && <button className="pill-act" onClick={action.onClick}>{action.label}</button>}\n    {onOpen && <div className="chev" />}`));
    expect(two.violations.map((v) => v.what)).toEqual(['the row "row" draws controls from 2 places']);
    const both = rowControls("planted.tsx", row(`    {action ? (<><button className="pill-act" /><div className="chev" /></>) : null}`));
    expect(both.violations.map((v) => v.what)).toEqual(['the row "row" has a branch drawing 2 controls']);
    const one = rowControls("planted.tsx", row(`    {action ? (<button className={"pill-act" + (go ? " pill-go" : "")} />) : due ? (<RowCtxAction when />) : (<div className="chev" />)}`));
    expect(one).toEqual({ rows: 1, violations: [] });
    const x = noticeMounts("planted.tsx", `<NoticeCard\n  key="x"\n  action={a}\n  dismissButton\n/>`);
    expect(ids(visibleDismiss(x))).toEqual(["planted.tsx | <NoticeCard key=x> passes dismissButton"]);
  });

  it("R7: every member of a .heads-up-stream on Today is a NoticeCard, MailNotices, or on the named roster", () => {
    const seen: string[] = [];
    const live = headsUpMembers({ page: readApp("today/TodayPage.tsx"), flow: readApp("today/TodayFlow.tsx"), weather: readApp("weather/WeatherLine.tsx") }, seen);
    expect(ids(live)).toEqual(ids(KNOWN_R7));
    // Not a vacuous pass: the check reached every kind of member the stream holds today.
    expect([...new Set(seen)].sort()).toEqual(["EmailToday", "MailNotices", "MoveHeadliner", "NoticeCard", "TaskRow", "WeatherOfferRow", "button.receipt-line", "div.pad-x"]);
    expect(seen.filter((s) => s === "NoticeCard").length).toBeGreaterThanOrEqual(12);
    for (const why of [...Object.values(R7_COMPONENTS), ...Object.values(R7_ELEMENTS)]) expect(why.length).toBeGreaterThan(10);
  });

  it("PROOF R7: a hand-built notice in the headsUp array, a hand-built row in a stream, and an unknown component are caught", () => {
    const page = `
      const headsUp: ReactNode[] = [
        ...notices,
        promo ? (<div className="promo-card">Hand Built</div>) : null,
      ].filter(Boolean);
      const ranked = rankStream([...headsUp]);
      return (<>
        <div className="heads-up-stream stream-grouped"><div className="card stream-card">{shownRows.map((r) => r)}</div></div>
        <div className="heads-up-stream"><div className="row">Hand Built Too</div>{other}</div>
      </>);`;
    const flow = `
      const odd = x && (<OddCard key="odd" />);
      const fine = y && (<NoticeCard key="fine" action={a} />);
      const notices = [fine, odd].filter(Boolean);
      return <TodayPage notices={notices} other={<NoticeCard key="o" action={a} />} />;`;
    const weather = "export function WeatherOfferRow() {\n  return <NoticeCard action={a} />;\n}\n";
    expect(ids(headsUpMembers({ page, flow, weather }))).toEqual(ids([
      { file: appPath("today/TodayPage.tsx"), what: 'hand-built <div className="promo-card"> stands in the stream (from headsUp)' },
      { file: appPath("today/TodayPage.tsx"), what: 'hand-built <div className="row"> stands in the stream (from <div>)' },
      { file: appPath("today/TodayFlow.tsx"), what: "<OddCard> stands in the stream (from odd)" },
    ]));
    expect(ids(headsUpMembers({ page, flow, weather: "export function WeatherOfferRow() {\n  return <div />;\n}\n" })))
      .toContain(`${appPath("weather/WeatherLine.tsx")} | WeatherOfferRow does not render a NoticeCard`);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// §AW: THE QUALITY PASS, BOTH THEMES
// ═════════════════════════════════════════════════════════════════════════════
//
// Six items, in a block at the foot of each glass file, and "same colours,
// sizes and places". Read from glass-light.css and glass-dark.css, with the
// ground resolved through the --ground token in jarvis-design-system.css.
//
// Item 1 is read as "every glow": each radial-gradient in the theme's glass
// file and in its --ground (the card highlight and the sheet's corner glow are
// glows too), not only the ground's, because the block's own note says "so
// none has an edge". Item 4's specular band is read as a background-image
// gradient on every red button (the 2026-10-11 Primary Red Button gradient
// counts); its hairline of depth is a text-shadow on the button, which the
// label inherits.

type Theme = "light" | "dark";
const BANNED_IN_PASS = /^(color|background-color|font-size|width|height|margin(-[a-z-]+)?|padding(-[a-z-]+)?|top|left|position)$/;

function radialArgs(value: string): string[] {
  const out: string[] = [];
  for (const m of value.matchAll(/radial-gradient\(/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    const from = i;
    for (; i < value.length && depth > 0; i++) {
      if (value[i] === "(") depth++;
      else if (value[i] === ")") depth--;
    }
    out.push(value.slice(from, i - 1));
  }
  return out;
}

function stopCount(args: string): number {
  const parts = splitTop(args, ",");
  const first = parts[0] ?? "";
  const geometry = !/^(#|rgba?\(|hsla?\(|color-mix\(|var\(|transparent|white|black|currentcolor)/i.test(first);
  return geometry ? parts.length - 1 : parts.length;
}

function shadows(value: string): { inset: boolean; lens: number[]; raw: string }[] {
  return splitTop(value, ",").map((raw) => {
    const bare = raw.replace(/[\w-]+\((?:[^()]|\([^()]*\))*\)/g, " ").replace(/\binset\b/g, " ");
    const lens = bare.split(/\s+/).filter((t) => /^-?(\d*\.)?\d+(px)?$/.test(t)).map((t) => parseFloat(t));
    return { inset: /\binset\b/.test(raw), lens, raw: raw.trim() };
  });
}

function qualityPass(theme: Theme, glassFile: string, glassRaw: string, dsRaw: string): Violation[] {
  const out: Violation[] = [];
  const add = (what: string) => out.push({ file: glassFile, what });
  const T = `html[data-theme="${theme}"]`;
  const rules = parseCss(glassFile, glassRaw);
  const top = rules.filter((r) => r.media === "");
  const has = (r: CssRule, sel: string) => r.selectors.includes(normSel(sel));

  // (a) the block, after the card rules.
  const marker = glassRaw.indexOf("QUALITY PASS");
  const firstCard = top.find((r) => has(r, `${T} .card`));
  let block: CssRule[] = [];
  if (marker < 0) add("no QUALITY PASS block");
  else {
    if (!firstCard || firstCard.offset > marker) add("the QUALITY PASS block does not follow the card rules");
    const from = glassRaw.indexOf("*/", marker);
    const next = glassRaw.indexOf("/*", from);
    const to = next < 0 ? glassRaw.length : next;
    block = rules.filter((r) => r.offset > from && r.offset < to);
    if (!block.length) add("the QUALITY PASS block holds no rules");
  }

  // (b) glows over six stops: every radial in the glass file, and in this theme's --ground.
  for (const r of rules) {
    for (const [p, v] of r.decls) {
      for (const a of radialArgs(v)) {
        const n = stopCount(a);
        if (n < 6) add(`${r.selectors[0]} ${p}: a radial-gradient with ${n} stops, not six`);
      }
    }
  }
  const dsRules = parseCss("jarvis-design-system.css", dsRaw).filter((r) => r.selectors.some((s) => s.includes(`[data-theme="${theme}"]`)) && declsOf(r, "--ground").length);
  const ground = dsRules.length ? declsOf(dsRules[dsRules.length - 1]!, "--ground").pop() ?? "" : null;
  if (ground === null) add(`no --ground token for ${theme}`);
  else for (const a of radialArgs(ground)) {
    const n = stopCount(a);
    if (n < 6) add(`--ground: a radial-gradient with ${n} stops, not six`);
  }

  // (c) grain at twice the density, shown at half size.
  const grain = block.find((r) => has(r, `${T} .app-shell::after`));
  if (!grain) add("the pass does not redraw the grain (.app-shell::after)");
  else {
    if (!declsOf(grain, "background-image").some((v) => /width=["']360["']/.test(v) && /height=["']360["']/.test(v))) add("the grain is not drawn at 360 by 360");
    if (!declsOf(grain, "background-size").includes("180px 180px")) add("the grain is not shown at 180px 180px");
  }

  // (d) on retina, every lit edge is 0.5px.
  const retina = rules.filter((r) => /min-resolution:\s*2dppx/.test(r.media));
  const cardEdge = retina.find((r) => has(r, `${T} .card`) && declsOf(r, "box-shadow").length);
  if (!cardEdge) add(`no min-resolution: 2dppx rule redraws ${T} .card's box-shadow`);
  else if (!declsOf(cardEdge, "box-shadow").some((v) => shadows(v).some((s) => s.inset && (s.lens[2] ?? 0) === 0))) add("the retina card shadow has no lit edge");
  for (const r of retina) {
    for (const v of declsOf(r, "box-shadow")) {
      for (const s of shadows(v)) {
        if (!s.inset || (s.lens[2] ?? 0) !== 0) continue;
        if (s.lens.slice(0, 2).some((x) => Math.abs(x) !== 0 && Math.abs(x) !== 0.5)) add(`retina ${r.selectors[0]}: lit edge "${s.raw}" is not 0.5px`);
      }
    }
  }

  // (e) and (f): the red family's specular band, word hairline, and press.
  const red = [...new Set(top.filter((r) => declsOf(r, "background-color").includes("var(--accent-fill)")).flatMap((r) => r.selectors))];
  if (!red.length) add("no red family (background-color: var(--accent-fill)) to read");
  for (const sel of red) {
    const own = top.filter((r) => r.selectors.includes(sel));
    if (!own.some((r) => declsOf(r, "background-image").some((v) => /gradient\(/.test(v)))) add(`${sel}: no specular gradient`);
    if (!own.some((r) => declsOf(r, "text-shadow").some((v) => v !== "none"))) add(`${sel}: no text-shadow under its words`);
    const press = top.filter((r) => r.selectors.includes(`${sel}:active`)).flatMap((r) => declsOf(r, "filter"));
    if (!press.some((v) => [...v.matchAll(/brightness\(\s*([\d.]+)\s*\)/g)].some((m) => parseFloat(m[1]!) < 1))) add(`${sel}: no :active press that dims (brightness below 1)`);
  }

  // (g) the Today title, optical kerning.
  const title = rules.filter((r) => has(r, `${T} .today-title`));
  if (!title.some((r) => declsOf(r, "font-kerning").includes("normal"))) add(".today-title: no font-kerning: normal");
  if (!title.some((r) => declsOf(r, "text-rendering").includes("optimizeLegibility"))) add(".today-title: no text-rendering: optimizeLegibility");

  // Same colours, sizes and places.
  for (const r of block) for (const [p] of r.decls) if (BANNED_IN_PASS.test(p)) add(`the QUALITY PASS block sets ${p} on ${r.selectors[0]}`);
  return out;
}

const RED_LIGHT = [
  ".btn-primary", ".ruled.health-ruled .btn-primary", ".ruled .card .pill-act.pill-go", ".pill-act.pill-go", ".plan-cta:not(.plan-cta-ghost)",
  ".mode-hero .mode-go", ".hdr-controls .tasks-focus", ".convo-send", ".ruled .h-hero .pill-act", ".voice-mic", ".sheet-bar-save:not(.dim)", ".bench-act.prim",
];
const glass = (t: Theme) => appPath(`styles/glass-${t}.css`);
const debtFor = (t: Theme, whats: string[]): Known[] => whats.map((what) => ({ file: glass(t), what, reason: DEBT }));

const KNOWN_AW: Known[] = [
  // Item 1: the card highlight (both themes), the dark sheet's corner glow and the dark ember in --ground are two-stop radials.
  // Light's --ground has no radial since the 2026-10-11 haze removal, so it has nothing to ease.
  ...debtFor("light", ['html[data-theme="light"] .card background: a radial-gradient with 2 stops, not six']),
  ...debtFor("dark", [
    'html[data-theme="dark"] .card background: a radial-gradient with 2 stops, not six',
    'html[data-theme="dark"] .sheet-scrim > .card background: a radial-gradient with 2 stops, not six',
    "--ground: a radial-gradient with 2 stops, not six",
  ]),
  // Item 4: no red button in either theme carries a text-shadow (the 2026-10-11 Primary Red Button restyle kept the gradient only).
  ...debtFor("light", RED_LIGHT.map((s) => `html[data-theme="light"] ${s}: no text-shadow under its words`)),
  ...debtFor("dark", RED_LIGHT.map((s) => `html[data-theme="dark"] ${s}: no text-shadow under its words`)),
  // Item 5: these red buttons have no :active rule of their own that dims.
  ...debtFor("light", [".ruled.health-ruled .btn-primary", ".ruled .h-hero .pill-act", ".voice-mic", ".sheet-bar-save:not(.dim)", ".bench-act.prim"]
    .map((s) => `html[data-theme="light"] ${s}: no :active press that dims (brightness below 1)`)),
  ...debtFor("dark", [".ruled.health-ruled .btn-primary", ".voice-mic", ".sheet-bar-save:not(.dim)", ".bench-act.prim"]
    .map((s) => `html[data-theme="dark"] ${s}: no :active press that dims (brightness below 1)`)),
];

/** A glass file that keeps every item, for the proofs. */
const PASS_FIXTURE = `
html[data-theme="light"] .card { box-shadow: inset 1px 1px 0 #fff; }
/* QUALITY PASS: the planted fixture */
html[data-theme="light"] .app-shell::before { background: var(--ground); }
html[data-theme="light"] .app-shell::after { background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='360' height='360'></svg>"); background-size: 180px 180px; }
html[data-theme="light"] .today-title { text-rendering: optimizeLegibility; font-kerning: normal; }
/* the buttons */
html[data-theme="light"] .btn-primary { background-color: var(--accent-fill); background-image: linear-gradient(#f66, #f00); text-shadow: 0 0.5px 0 rgba(0, 0, 0, 0.2); }
html[data-theme="light"] .btn-primary:active { filter: brightness(0.94); }
@media (min-resolution: 2dppx) {
  html[data-theme="light"] .card { box-shadow: inset 0.5px 0.5px 0 #fff, inset 0 -10px 18px -12px rgba(0, 0, 0, 0.1), 0 4px 10px rgba(0, 0, 0, 0.1); }
}
`;
const DS_FIXTURE = `[data-theme="light"] { --ground: radial-gradient(400px 200px at 0 0, #f00 0%, #f00c 20%, #f008 40%, #f004 60%, #f002 80%, #f000 100%), linear-gradient(#fff, #eee); }`;

describe("§AW: Quality pass, both themes (glows over six stops, grain at 360/180, retina 0.5px edges, red band and hairline, press dims, kerning)", () => {
  const ds = readApp("styles/jarvis-design-system.css");

  it("both glass files keep the pass, with today's debts listed and nothing else", () => {
    const live = (["light", "dark"] as Theme[]).flatMap((t) => qualityPass(t, glass(t), readApp(`styles/glass-${t}.css`), ds));
    expect(ids(live)).toEqual(ids(KNOWN_AW));
  });

  it("PROOF: the planted fixture keeps all six items, so the check can pass", () => {
    expect(qualityPass("light", "f.css", PASS_FIXTURE, DS_FIXTURE)).toEqual([]);
  });

  it("PROOF: each item, broken in the fixture, is caught", () => {
    const run = (css: string, dsText = DS_FIXTURE) => qualityPass("light", "f.css", css, dsText).map((v) => v.what);
    expect(run(PASS_FIXTURE.replace("QUALITY PASS", "FINISH"))).toContain("no QUALITY PASS block");
    expect(run(PASS_FIXTURE, DS_FIXTURE.replace(/, #f004 60%, #f002 80%/, ""))).toContain("--ground: a radial-gradient with 4 stops, not six");
    expect(run(PASS_FIXTURE.replace("box-shadow: inset 1px 1px 0 #fff;", "background: radial-gradient(520px 220px at 6% 0%, #fff, #fff0 70%);")))
      .toContain('html[data-theme="light"] .card background: a radial-gradient with 2 stops, not six');
    expect(run(PASS_FIXTURE.replace("width='360' height='360'", "width='180' height='180'"))).toContain("the grain is not drawn at 360 by 360");
    expect(run(PASS_FIXTURE.replace("background-size: 180px 180px", "background-size: 360px 360px"))).toContain("the grain is not shown at 180px 180px");
    expect(run(PASS_FIXTURE.replace("inset 0.5px 0.5px 0 #fff", "inset 1px 1px 0 #fff")))
      .toContain('retina html[data-theme="light"] .card: lit edge "inset 1px 1px 0 #fff" is not 0.5px');
    expect(run(PASS_FIXTURE.replace(/@media \(min-resolution: 2dppx\)[\s\S]*$/, "")))
      .toContain('no min-resolution: 2dppx rule redraws html[data-theme="light"] .card\'s box-shadow');
    expect(run(PASS_FIXTURE.replace(" text-shadow: 0 0.5px 0 rgba(0, 0, 0, 0.2);", ""))).toContain('html[data-theme="light"] .btn-primary: no text-shadow under its words');
    expect(run(PASS_FIXTURE.replace(" background-image: linear-gradient(#f66, #f00);", ""))).toContain('html[data-theme="light"] .btn-primary: no specular gradient');
    expect(run(PASS_FIXTURE.replace("brightness(0.94)", "brightness(1)"))).toContain('html[data-theme="light"] .btn-primary: no :active press that dims (brightness below 1)');
    expect(run(PASS_FIXTURE.replace(" font-kerning: normal;", ""))).toContain(".today-title: no font-kerning: normal");
    expect(run(PASS_FIXTURE.replace("background-size: 180px 180px; }", "background-size: 180px 180px; color: #000; }")))
      .toContain('the QUALITY PASS block sets color on html[data-theme="light"] .app-shell::after');
  });
});
