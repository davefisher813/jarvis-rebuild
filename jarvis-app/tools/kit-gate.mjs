// THE KIT GATE (Dave's order, relayed by Alfred, 2026-12-14: "gates from day one: the build refuses automatically: a hand-typed design value
// outside the kit; a control whose face is not a registered kit face; a surface rendering in a state the catalog does not name").
//
// Runs before every build (package.json "build") and as a law (src/laws/kitGate.test.ts). Three checks:
//
//  1. HAND-TYPED VALUES. The kit is the token blocks of src/styles/jarvis-design-system.css (:root and the two themes) and nothing else. Any
//     other stylesheet rule that types a colour, a length or a weight by hand, and any colour or pixel length typed in a .ts/.tsx string, is
//     a hand-typed design value. The app carries debt from before the kit; src/kit/gate-baseline.json records it per file and may only
//     shrink. A file over its count, or a new file with any, is refused. The module's own files (the kit, the doors, the book, the catalog
//     bench) carry none and may never carry any.
//  2. CONTROL FACES. Every control drawn in JSX (button, input, textarea, select, anything with role="button") wears a face: the first class
//     in its className. The face must be registered in src/kit/faces.ts. The faces the app wore on the day the kit was founded are registered
//     there as STANDING (as it stands today, may only shrink); a new face is a kit decision, made in that file, not in a screen.
//  3. NAMED STATES. The catalog's renderers are typed by the book (src/catalog/catalogSpec.ts) so that each surface takes only the states the book
//     names; the gate type-checks the catalog program, so a renderer that draws an unnamed state fails the build. The catalog bench and
//     tools/catalog/render.mjs refuse one at run time too.
//
//   node tools/kit-gate.mjs                  check, exit 1 on any refusal
//   node tools/kit-gate.mjs --inventory      print every control face and its count (how the standing list was taken)
//   node tools/kit-gate.mjs --write-baseline rewrite the debt baseline; refused if any file's count would grow
import ts from "typescript";
import postcss from "postcss";
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(APP, "src");
const BASELINE = join(SRC, "kit", "gate-baseline.json");

/** Files of the module the kit was founded with. They may never carry a hand-typed value or an unregistered face. */
export const CLEAN = [/^src\/kit\//, /^src\/doors\//, /^src\/catalog\//, /^src\/bench\/catalog/];
const isClean = (rel) => CLEAN.some((r) => r.test(rel));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const rel = (p) => relative(APP, p).split(sep).join("/");
const isTest = (r) => /\.test\.tsx?$/.test(r) || /\/test\//.test(r) || /setupTests/.test(r);

// ------------------------------------------------------------------ 1. hand-typed values

/** The properties that carry design: colour, type, space, radius, shadow. Layout geometry (width, height, top, flex-basis) is not gated. */
export const DESIGN = /^(color|background|background-color|border-color|border(-top|-right|-bottom|-left)?-color|outline-color|fill|stroke|box-shadow|text-shadow|font-size|font-weight|letter-spacing|padding(-top|-right|-bottom|-left|-inline|-block)?(-start|-end)?|margin(-top|-right|-bottom|-left|-inline|-block)?(-start|-end)?|gap|row-gap|column-gap|border-radius|border-(top|bottom)-(left|right)-radius|caret-color|accent-color|text-decoration-color)$/;
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(\s*[0-9.]/;
const LENGTH = /(^|[\s(,*/+-])(?!0(px|rem|em|pt)?\b)[0-9]*\.?[0-9]+(px|rem|em|pt)\b/;
const WEIGHT = /^\s*[1-9]00\s*$|^\s*(bold|bolder|lighter)\s*$/;

/** The kit: the token blocks of the design system. A custom property declared there is a kit value; nowhere else. */
const KIT_FILE = "src/styles/jarvis-design-system.css";
const KIT_BLOCK = /^(:root|\[data-theme="?(dark|light)"?\])$/;

export function handTypedInCss(r, text) {
  const out = [];
  const root = postcss.parse(text, { from: r });
  root.walkDecls((d) => {
    const sel = d.parent?.type === "rule" ? d.parent.selector : "";
    if (r === KIT_FILE && KIT_BLOCK.test(sel.trim())) return;
    const prop = d.prop.toLowerCase();
    const custom = prop.startsWith("--");
    if (!custom && !DESIGN.test(prop)) return;
    const v = d.value;
    let why = null;
    if (COLOUR.test(v)) why = "colour";
    else if (prop === "font-weight" && WEIGHT.test(v)) why = "weight";
    else if (LENGTH.test(v)) why = "length";
    // A custom property outside the kit holding a literal is a design value typed outside the kit, however it is named.
    if (why) out.push({ file: r, line: d.source?.start?.line ?? 0, what: `${sel.slice(0, 60)} { ${d.prop}: ${v.slice(0, 50)} }`, why });
  });
  return out;
}

export function handTypedInTs(r, sf) {
  const out = [];
  const visit = (n) => {
    if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && !ts.isImportDeclaration(n.parent) && !ts.isExportDeclaration(n.parent)) {
      const t = n.text;
      // A colour or a pixel length as a whole string (or a CSS-ish fragment), not prose that happens to contain "#1".
      if (/^\s*(#[0-9a-fA-F]{3,8}|(rgba?|hsla?)\([^)]*\))\s*$/.test(t) || /^\s*-?[0-9.]+px(\s+-?[0-9.]+px)*\s*$/.test(t)) {
        const { line } = sf.getLineAndCharacterOfPosition(n.getStart(sf));
        out.push({ file: r, line: line + 1, what: JSON.stringify(t), why: /px/.test(t) ? "length" : "colour" });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

// ------------------------------------------------------------------ 2. control faces

const CONTROL_TAGS = new Set(["button", "input", "textarea", "select"]);

/** The face(s) a className expression can wear: the first class of each string it can be. */
function facesOf(expr) {
  if (!expr) return [];
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return [expr.text.trim().split(/\s+/)[0] || null];
  if (ts.isJsxExpression(expr)) return facesOf(expr.expression);
  if (ts.isParenthesizedExpression(expr)) return facesOf(expr.expression);
  if (ts.isTemplateExpression(expr)) {
    const head = expr.head.text.trim();
    return [head ? head.split(/\s+/)[0] : null];
  }
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) return facesOf(expr.left);
  if (ts.isConditionalExpression(expr)) return [...facesOf(expr.whenTrue), ...facesOf(expr.whenFalse)];
  if (ts.isCallExpression(expr) && expr.expression.getText() === "[...].join" ) return [null];
  if (ts.isCallExpression(expr) && ts.isPropertyAccessExpression(expr.expression) && expr.expression.name.text === "join" && ts.isArrayLiteralExpression(expr.expression.expression)) {
    return facesOf(expr.expression.expression.elements[0]);
  }
  return [null];
}

export function facesInTsx(r, sf) {
  const out = [];
  const visit = (n) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const tag = n.tagName.getText(sf);
      const attrs = n.attributes.properties;
      const attr = (name) => attrs.find((a) => ts.isJsxAttribute(a) && a.name.getText(sf) === name);
      const role = attr("role");
      const isButtonRole = role && role.initializer && ts.isStringLiteral(role.initializer) && role.initializer.text === "button";
      const typeAttr = attr("type");
      const hidden = typeAttr?.initializer && ts.isStringLiteral(typeAttr.initializer) && /^(hidden|file)$/.test(typeAttr.initializer.text);
      if ((CONTROL_TAGS.has(tag) && !hidden) || isButtonRole) {
        const cls = attr("className");
        const faces = cls ? facesOf(cls.initializer) : [`(bare ${tag})`];
        const { line } = sf.getLineAndCharacterOfPosition(n.getStart(sf));
        for (const f of faces) out.push({ file: r, line: line + 1, tag, face: f ?? "(computed)" });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

// ------------------------------------------------------------------ 3. named states

/** Type-checks the catalog bench program (the book, the renderers, the previews, and what they import). */
export function stateErrors() {
  const cfgPath = join(APP, "tsconfig.json");
  const cfg = ts.readConfigFile(cfgPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, APP);
  const roots = [join(SRC, "bench", "catalogBench.tsx")].filter(existsSync);
  const program = ts.createProgram(roots, { ...parsed.options, noEmit: true });
  return ts.getPreEmitDiagnostics(program)
    .filter((d) => d.file && /src\/(bench\/catalog|catalog\/|doors\/|kit\/)/.test(rel(d.file.fileName)))
    .map((d) => {
      const { line } = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
      return { file: rel(d.file.fileName), line: line + 1, what: ts.flattenDiagnosticMessageText(d.messageText, " ") };
    });
}

// ------------------------------------------------------------------ the run

export async function scan() {
  const files = walk(SRC).map((p) => ({ p, r: rel(p) })).filter(({ r }) => !isTest(r));
  const handTyped = [];
  const faces = [];
  for (const { p, r } of files) {
    if (r.endsWith(".css")) handTyped.push(...handTypedInCss(r, readFileSync(p, "utf8")));
    else if (/\.(ts|tsx)$/.test(r) && !r.endsWith(".d.ts")) {
      const sf = ts.createSourceFile(p, readFileSync(p, "utf8"), ts.ScriptTarget.Latest, true, r.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      handTyped.push(...handTypedInTs(r, sf));
      if (r.endsWith(".tsx")) faces.push(...facesInTsx(r, sf));
    }
  }
  return { handTyped, faces };
}

const countBy = (list) => list.reduce((m, x) => ((m[x.file] = (m[x.file] ?? 0) + 1), m), {});

export async function check({ states = true } = {}) {
  const { FACES, STANDING } = await import("../src/kit/faces.ts");
  const registered = new Set([...FACES.map((f) => f.id), ...STANDING]);
  const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : { handTyped: {}, computedFaces: {} };
  const { handTyped, faces } = await scan();
  const refusals = [];

  // The baseline holds each file's debt as the values themselves (rule and property, not line numbers), so a refusal names the new value.
  const byFile = countBy(handTyped);
  for (const file of Object.keys(byFile)) {
    const owed = [...(isClean(file) ? [] : baseline.handTyped[file] ?? [])];
    const fresh = [];
    for (const h of handTyped.filter((x) => x.file === file)) {
      const i = owed.indexOf(h.what);
      if (i >= 0) owed.splice(i, 1);
      else fresh.push(h);
    }
    if (fresh.length) refusals.push(`HAND-TYPED VALUE: ${file} types ${fresh.length} design value(s) by hand that the kit does not allow${isClean(file) ? " (this file may carry none)" : " (over its baseline)"}. Use a kit name.\n` + fresh.map((h) => `    ${h.file}:${h.line}  ${h.why}  ${h.what}`).join("\n"));
  }
  const computed = countBy(faces.filter((f) => f.face === "(computed)"));
  for (const f of faces) {
    if (f.face === "(computed)") continue;
    if (!registered.has(f.face)) refusals.push(`UNREGISTERED FACE: <${f.tag} className="${f.face} ..."> at ${f.file}:${f.line}. Register it in src/kit/faces.ts, or wear a kit face.`);
  }
  for (const [file, n] of Object.entries(computed)) {
    const allowed = isClean(file) ? 0 : baseline.computedFaces[file] ?? 0;
    if (n > allowed) refusals.push(`UNREADABLE FACE: ${file} has ${n} control(s) whose face is computed, the kit allows ${allowed}. A control's first class is written out so the gate can read it.`);
  }
  if (states) for (const e of stateErrors()) refusals.push(`UNNAMED STATE OR TYPE ERROR IN THE CATALOG: ${e.file}:${e.line}  ${e.what}`);
  return { refusals, handTyped, faces, byFile, computed, registered };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const t0 = Date.now();
  if (process.argv.includes("--inventory")) {
    const { faces } = await scan();
    const c = {};
    for (const f of faces) c[f.face] = (c[f.face] ?? 0) + 1;
    for (const [k, v] of Object.entries(c).sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(5), k);
    process.exit(0);
  }
  if (process.argv.includes("--write-baseline")) {
    const { handTyped, faces } = await scan();
    const listBy = (list) => list.reduce((m, x) => ((m[x.file] ??= []).push(x.what), m), {});
    const next = { handTyped: listBy(handTyped.filter((h) => !isClean(h.file))), computedFaces: countBy(faces.filter((f) => f.face === "(computed)" && !isClean(f.file))) };
    for (const k of Object.keys(next.handTyped)) next.handTyped[k].sort();
    const old = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : null;
    if (old) {
      const grew = [];
      for (const [f, list] of Object.entries(next.handTyped)) {
        const owed = [...(old.handTyped[f] ?? [])];
        for (const w of list) { const i = owed.indexOf(w); if (i >= 0) owed.splice(i, 1); else grew.push(`${f}: ${w}`); }
      }
      for (const [f, n] of Object.entries(next.computedFaces)) if (n > (old.computedFaces[f] ?? 0)) grew.push(`computed faces ${f}: ${old.computedFaces[f] ?? 0} -> ${n}`);
      if (grew.length) { console.error("REFUSED: the baseline may only shrink.\n" + grew.join("\n")); process.exit(1); }
    }
    const sum = (o) => Object.values(o).reduce((a, b) => a + (Array.isArray(b) ? b.length : b), 0);
    writeFileSync(BASELINE, JSON.stringify({ note: "Kit debt from before the kit (2026-12-15): each file's hand-typed values, by rule and property. May only shrink: tools/kit-gate.mjs refuses any value not listed here. Rewrite with --write-baseline after paying some down.", totals: { handTyped: sum(next.handTyped), computedFaces: sum(next.computedFaces) }, ...next }, null, 1) + "\n");
    console.log(`baseline written: ${sum(next.handTyped)} hand-typed values in ${Object.keys(next.handTyped).length} files, ${sum(next.computedFaces)} computed faces`);
    process.exit(0);
  }
  const { refusals, handTyped, faces, registered } = await check();
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (refusals.length) {
    console.error(`\nKIT GATE: REFUSED (${refusals.length})\n\n` + refusals.join("\n\n") + "\n");
    process.exit(1);
  }
  console.log(`kit gate: passed in ${secs}s. ${faces.length} controls, all on ${registered.size} registered faces; ${handTyped.length} hand-typed values, none over the baseline; catalog states all named.`);
}
