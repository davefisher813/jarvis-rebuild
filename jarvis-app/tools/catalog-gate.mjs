// THE CATALOG GATE (Dave's order of 22 December 2026: his signed picks recorded as orders, the kit built from them, the gate checking pages
// against the kit). It reads every component in src as real code, not as text, and refuses a page that does not wear his signed picks:
//   D3 A  a screen that opens without the kit's own head, or a small title in the bar
//   D4 A  a section named in small capitals or given its own look
//   D5 B  a line that says no kind (a check is not a kind: a line that can be ticked wears its icon beside the check), unless core/exceptions.ts names it as no thing at all (a control, a label and value, a message)
// and an order the kit does not draw. It runs in `npm run build`, so a page off the system cannot deploy, and in laws/signedLook.test.ts
// with planted pages it must refuse. `node tools/catalog-gate.mjs --report` prints the counts for each pick.
import ts from "typescript";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { refuseBar } from "./bar-gate.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n);
  return statSync(p).isDirectory() ? (n === "bench" || n === "testpanel" ? [] : walk(p)) : /\.tsx$/.test(n) && !/\.test\./.test(n) ? [p] : []; });
/** A plain data module (orders, exceptions), read without a build. */
async function data(file) {
  const js = ts.transpileModule(readFileSync(join(ROOT, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
}

const isEl = (n) => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n);
const open = (n) => (ts.isJsxElement(n) ? n.openingElement : n);
const tag = (n) => open(n).tagName.getText();
const attr = (n, k) => open(n).attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === k);
const words = (n) => { const o = []; const v = (x) => { if (ts.isStringLiteralLike(x) || ts.isTemplateHead(x) || ts.isTemplateMiddleOrTemplateTail(x)) o.push(x.text); ts.forEachChild(x, v); }; v(n); return o.join(" "); };
const cls = (n) => { const a = attr(n, "className"); return a?.initializer ? words(a.initializer).split(/\s+/).filter(Boolean) : []; };
const find = (n, p) => { let r = null; const v = (x) => { if (r) return; if (isEl(x) && p(x)) { r = x; return; } ts.forEachChild(x, v); }; ts.forEachChild(n, v); return r; };
const inner = (n) => (ts.isJsxElement(n) ? n.children.map((c) => c.getText()).join("") : "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\s+/g, " ").trim().slice(0, 70);

const HEAD = /^(PageHeader|LargeTitleNav|CorePage|PageHero)$/;
const SHEET = /^(FormSheet|CoreSheet|SheetShell|Group)$/;
// What counts as an icon, a check (the pick numbers in Plan My Day and Fit to Time included) or a portrait. Only these do: a shape the gate has never seen is refused, not waved through.
const MARK_TAG = /^(KindGlyph|LineGlyph|StripGlyph|RowMark|Tile|CoreGlyph|RowIcon|RowStar|EntityStar)$/;
const MARK_CLS = /^(ic|core-line-glyph|task-check-tap|task-check|cat-dot|proj-icon|sec-ico|row-ico|lib-ico|row-glyph|av|sel-box|cb|h-log-ico|mt-dot|sched-bar|ob-swatch|sig-pic|email-today-ic|lead-ink|mlead|p3-num|fit-no)$/;
// WIDENED 22 December 2026, Alfred's live check: a check alone passed as an icon ("only plain round checkboxes, no icons"), and a settings line
// drawn by the kit was never read ("none of its list lines have icons"). Both are refused now.
const CHECK_CLS = /^(task-check-tap|task-check|cb)$/;
const KIT_ROW = /^(Row|Switch|Menu|DangerRow)$/;
const NOTE = /^(email-note|conn-strip|conn-banner-title)$/;
const ROW = /^(row|task-row|offer-row|hg-line|p3-row|lib-row|rem-row|skipped-row|core-line)$/;
const ROW_TAG = /^(MoneyRow|GymSwipeRow)$/;
const NAME = /^(task-name|skipped-t|conn-name|dup-name|conn-meta|money-amt|dec-old|xs-label|hub-text)$/;
const CTRL_TAG = /^(Stepper|Switch|HeadMenu|input|select|textarea|PickValue)$/;
const CTRL_CLS = /^(switch|segmented|input|xs-input|stepper|sel-box|chip-row|radio|cb)$/;
const KICKER = /(^|-)eyebrow$/;
const LIST_PART = /^(Row|SheetRow)$/;

/** Everything one file draws that a signed pick speaks to. */
export function read(name, code) {
  const sf = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const at = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  const kit = /from "(\.\.\/settings|\.)\/kit"/.test(code) || /from "\.\.\/\.\.\/settings\/kit"/.test(code);
  const out = { screens: [], heads: [], lines: [], off: [] };
  const visit = (n, sheet) => {
    if (isEl(n)) {
      const c = cls(n), t = tag(n);
      const inSheet = sheet || SHEET.test(t) || c.includes("sheet-scrim");
      if (c[0] === "screen" && ts.isJsxElement(n) && n.children.some((x) => !ts.isJsxText(x) || x.text.trim()))
        out.screens.push({ at: at(n), ok: !!find(n, (x) => HEAD.test(tag(x)) || cls(x).includes("core-title")) });
      if (HEAD.test(t) && t !== "PageHero") out.screens.push({ at: at(n), ok: true, part: true });
      if (c.includes("nav-title") && !attr(n, "aria-hidden") && inner(n)) out.off.push({ pick: "d3", at: at(n), what: "a small centred title in the bar" });
      if (c.includes("nav-large")) out.off.push({ pick: "d3", at: at(n), what: "the old large title, with no sentence" });
      if (t === "h2" && c[0] !== "core-h2" && name !== "today/QuietHome.tsx") out.off.push({ pick: "d4", at: at(n), what: "a section head drawn outside the kit" });
      if (c[0] === "sh2" || t === "CoreSection") {
        const own = c[0] === "sh2" && !!attr(n, "style");
        out.heads.push({ at: at(n), ok: !own });
        if (own) out.off.push({ pick: "d4", at: at(n), what: "a section head with its own look" });
      } else if (c.some((x) => KICKER.test(x)) && !inSheet) out.heads.push({ at: at(n), ok: false, kicker: inner(n) });
      if (ROW.test(c[0] ?? "") || ROW_TAG.test(t)) {
        const kids = []; const w = (x) => { if (isEl(x)) { if (cls(x).includes("row-press")) ts.forEachChild(x, w); else kids.push(x); return; } ts.forEachChild(x, w); };
        if (ts.isJsxElement(n)) n.children.forEach(w);
        // Some shapes wrap their first part in another line (a swipe, a disclosure): the mark is the first part inside it.
        let lead = kids[0]; while (lead && ts.isJsxElement(lead) && ROW.test(cls(lead)[0] ?? "")) lead = find(lead, () => true);
        const isMark = (x) => !!x && (MARK_TAG.test(tag(x)) || (cls(x).some((y) => MARK_CLS.test(y)) && !cls(x).some((y) => CHECK_CLS.test(y))));
        const checked = !!lead && cls(lead).some((x) => CHECK_CLS.test(x));
        // A check that holds the thing's own icon (a portrait, a picked glyph) says the kind itself; any other check needs one beside it.
        // A swipe around a CoreLine is that line, and the line is read by its own rule below.
        const marked = isMark(lead) || (!!lead && tag(lead) === "CoreLine") || (checked && (isMark(kids[1]) || (isMark(kids[2]) && CHECK_CLS.test(cls(kids[1])[0] ?? "")) || !!find(lead, (x) => MARK_TAG.test(tag(x)) || cls(x).includes("av") || (cls(x).includes("ic") && tag(x) !== "Check") || cls(x).includes("gm-slot") || /Glyph$|^ProjectPie$/.test(tag(x)))));
        // A setting inside a sheet or a form is no thing. The same shape drawn from a list still has to be named: a list can be his.
        const control = !attr(n, "key") && !!find(n, (x) => CTRL_TAG.test(tag(x)) || cls(x).some((y) => CTRL_CLS.test(y)));
        const label = find(n, (x) => cls(x).some((y) => NAME.test(y)));
        out.lines.push({ at: at(n), marked, control, words: label ? inner(label) : inner(n) });
      } else if (t === "CoreLine") {
        const m = attr(n, "mark");
        out.lines.push({ at: at(n), marked: !!m && m.initializer?.getText() !== "{null}", words: attr(n, "title")?.initializer?.getText().replace(/^"|"$/g, "") ?? "" });
      } else if (NOTE.test(c[0] ?? "") && /^(email\/(EmailFlow|ConnectionBanner)|today\/ProblemRow)\.tsx$/.test(name)) {
        out.lines.push({ at: at(n), marked: !!find(n, (x) => MARK_TAG.test(tag(x))), words: inner(n) });
      } else if (KIT_ROW.test(t) && kit) {
        const l = attr(n, "label")?.initializer?.getText().replace(/\s+/g, " ").replace(/^"|"$/g, "") ?? inner(n);
        out.lines.push({ at: at(n), marked: !!(attr(n, "icon") || attr(n, "lead")), words: l.slice(0, 70) });
      } else if (LIST_PART.test(t) && attr(n, "key")) {
        const l = attr(n, "label")?.initializer?.getText().replace(/\s+/g, " ").replace(/^"|"$/g, "") ?? inner(n);
        out.lines.push({ at: at(n), marked: !!(attr(n, "lead") || attr(n, "glyph")), control: !!attr(n, "plain"), words: l.slice(0, 70) });
      }
      ts.forEachChild(n, (x) => visit(x, inSheet));
      return;
    }
    ts.forEachChild(n, (x) => visit(x, sheet));
  };
  visit(sf, /(Sheet|Sheets|sheets)\.tsx$/.test(name));
  return out;
}

/** What the gate refuses in one file, after the reasons named in the registry are taken out. */
export function refuse(name, code, reg) {
  const r = read(name, code), bad = [];
  const excused = new Set([...reg.NOT_MOVED.flatMap((x) => x.files), ...reg.FRAMES]).has(name);
  const say = (pick, at, what) => bad.push({ pick, name, at, what });
  if (!excused && name !== "core/CorePage.tsx") { for (const s of r.screens) if (!s.ok) say("d3", s.at, "a screen that opens without its name large and one sentence"); }
  for (const o of r.off) if (!(excused && o.pick === "d3")) say(o.pick, o.at, o.what);
  const take = (list, w) => { const i = list.indexOf(w); if (i < 0) return false; list.splice(i, 1); return true; };
  const kick = [...(reg.IN_CARD[name] ?? [])], rows = Object.values(reg.NOT_A_THING[name] ?? {}).flat();
  for (const h of r.heads) if (h.kicker !== undefined && !take(kick, h.kicker)) say("d4", h.at, `a section named in small capitals: ${h.kicker}`);
  for (const l of r.lines) if (!l.marked && !l.control && !take(rows, l.words)) say("d5", l.at, `a line with no icon for its kind: ${l.words}`);
  for (const w of kick) say("d4", 0, `named in the registry but no longer there: ${w}`);
  for (const w of rows) say("d5", 0, `named in the registry but no longer there: ${w}`);
  return bad;
}

export async function gate() {
  const reg = await data("src/core/exceptions.ts"), { ORDERS } = await data("src/core/orders.ts");
  const files = walk(join(ROOT, "src")).map((f) => ({ name: relative(join(ROOT, "src"), f).replace(/\\/g, "/"), code: readFileSync(f, "utf8") }));
  const bad = files.flatMap((f) => refuse(f.name, f.code, reg));
  // His top bar, sharp for good (bar-gate.mjs).
  const text = (f) => readFileSync(join(ROOT, f), "utf8");
  bad.push(...refuseBar({ html: text("index.html"), sheets: readdirSync(join(ROOT, "src/styles")).filter((n) => n.endsWith(".css")).map((n) => ({ name: "styles/" + n, css: text("src/styles/" + n) })),
    code: ["src/shell/TopBar.tsx", "src/shell/FrontSwitch.tsx"].map((n) => ({ name: n, code: text(n) })) }));
  // The kit draws the orders and nothing else, and every order is a whole ruling.
  const kit = files.find((f) => f.name === "core/CorePage.tsx").code;
  if (!/LOOK_NOW: CoreLook = \{ head: ordered\("head"\), sect: ordered\("sect"\)[^,]*, line: ordered\("line"\) \}/.test(kit)) bad.push({ pick: "kit", name: "core/CorePage.tsx", at: 0, what: "the kit's look is not read from the signed orders" });
  for (const o of ORDERS) if (!/^[0-9a-f-]{36}$/.test(o.rulingId) || !o.words.startsWith(o.option + ", ") || Number.isNaN(Date.parse(o.signedAt))) bad.push({ pick: "kit", name: "core/orders.ts", at: 0, what: `an order with no whole ruling behind it: ${o.scope}` });
  const all = files.map((f) => ({ name: f.name, r: read(f.name, f.code) }));
  const excused = new Set([...reg.NOT_MOVED.flatMap((x) => x.files), ...reg.FRAMES]);
  const screens = all.flatMap((f) => f.r.screens.map((s) => ({ ...s, name: f.name }))), heads = all.flatMap((f) => f.r.heads), lines = all.flatMap((f) => f.r.lines);
  const screenFiles = [...new Set(screens.map((s) => s.name))];
  const by = {}; for (const f of Object.values(reg.NOT_A_THING)) for (const [k, l] of Object.entries(f)) by[k] = (by[k] ?? 0) + l.length;
  return { bad, orders: ORDERS, counts: {
    d3: { files: screenFiles.length, kept: screenFiles.filter((n) => excused.has(n)).length },
    d4: { heads: heads.filter((h) => h.ok).length, inCard: heads.filter((h) => h.kicker !== undefined).length },
    d5: { lines: lines.length, icon: lines.filter((l) => l.marked).length, control: lines.filter((l) => !l.marked && l.control).length, named: by },
  } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const g = await gate();
  if (process.argv.includes("--report")) console.log(JSON.stringify({ orders: g.orders.map((o) => `${o.scope} ${o.words} (${o.rulingId})`), ...g.counts }, null, 1));
  if (g.bad.length) { console.error(`CATALOG GATE: refused, ${g.bad.length} off his signed picks and orders\n` + g.bad.map((b) => `  ${b.pick}  ${b.name}${b.at ? ":" + b.at : ""}  ${b.what}`).join("\n")); process.exit(1); }
  console.log("Catalog gate: every page is on the signed picks, or named with its reason.");
}
