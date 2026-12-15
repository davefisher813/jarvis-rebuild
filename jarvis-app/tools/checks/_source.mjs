// Reading the shipped source for the kit's two source checks (kit.hand-typed, kit.faces) and the board's (board.kit-only). It parses the
// files as written (postcss for stylesheets, the TypeScript parser for code); it runs none of them.
import ts from "typescript";
import postcss from "postcss";

// ------------------------------------------------------------------ hand-typed values

/** The properties that carry design: colour, type, space, radius, shadow. Layout geometry (width, height, top, flex-basis) is not gated. */
export const DESIGN = /^(color|background|background-color|border-color|border(-top|-right|-bottom|-left)?-color|outline-color|fill|stroke|box-shadow|text-shadow|font-size|font-weight|letter-spacing|padding(-top|-right|-bottom|-left|-inline|-block)?(-start|-end)?|margin(-top|-right|-bottom|-left|-inline|-block)?(-start|-end)?|gap|row-gap|column-gap|border-radius|border-(top|bottom)-(left|right)-radius|caret-color|accent-color|text-decoration-color)$/;
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(\s*[0-9.]/;
const LENGTH = /(^|[\s(,*/+-])(?!0(px|rem|em|pt)?\b)[0-9]*\.?[0-9]+(px|rem|em|pt)\b/;
const WEIGHT = /^\s*[1-9]00\s*$|^\s*(bold|bolder|lighter)\s*$/;

/** The kit: the token blocks of the design system. A custom property declared there is a kit value; nowhere else. */
export const KIT_FILE = "src/styles/jarvis-design-system.css";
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

export const parseTs = (r, text) => ts.createSourceFile(r, text, ts.ScriptTarget.Latest, true, r.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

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

// ------------------------------------------------------------------ control faces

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

/** Files of the module the kit was founded with. They may never carry a hand-typed value or an unregistered face. */
export const CLEAN = [/^src\/kit\//, /^src\/doors\//, /^src\/catalog\//, /^src\/bench\/catalog/];
export const isClean = (r) => CLEAN.some((x) => x.test(r));
