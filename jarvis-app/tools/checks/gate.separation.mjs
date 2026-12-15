// gate.checker-separate: a check never grades its own work. Every file in tools/checks may import only node's own modules, the two parsers
// (typescript, postcss), each other, and the registries (what a person decided: src/kit/faces.ts, src/catalog/catalogSpec.ts,
// src/catalog/rulesSpec.ts). It may not import the app, the camera, the printer or the gate, and may not hand any of the builder's files (the
// camera's measurements in renders.json, its code in tools/catalog, the gate) to a call. Read with the TypeScript parser, so the words
// inside a check's own planted faults are words, not imports.
import ts from "typescript";
import { readFileSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";
import { APP } from "./_lib.mjs";

const REGISTRIES = new Set(["src/kit/faces.ts", "src/catalog/catalogSpec.ts", "src/catalog/rulesSpec.ts"]);
const PACKAGES = new Set(["typescript", "postcss"]);
const BUILDER = /renders\.json|tools\/catalog|measure\.mjs|render\.mjs|snapshot\.mjs|build-book|kit-gate/;
const FIXTURES = new Set(["faults", "cleans"]);

/** input: { file: app-relative path of a check file, text }. */
function measure({ file, text }) {
  const out = [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const imported = (spec) => {
    if (spec.startsWith("node:") || PACKAGES.has(spec)) return;
    if (!spec.startsWith(".")) { out.push(`${file} imports the package ${spec}`); return; }
    const target = posix.normalize(posix.join(posix.dirname(file), spec));
    if (target.startsWith("tools/checks/") && !target.slice(13).includes("/")) return;
    if (!REGISTRIES.has(target)) out.push(`${file} imports ${target}, which is not a registry`);
  };
  const visit = (n) => {
    // A check's planted faults and clean cases are data it measures, never what it reads.
    if (ts.isPropertyAssignment(n) && FIXTURES.has(n.name.getText(sf))) return;
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) imported(n.moduleSpecifier.text);
    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText(sf);
      const a = n.arguments[0];
      if ((n.expression.kind === ts.SyntaxKind.ImportKeyword || callee === "require") && a) {
        if (ts.isStringLiteral(a)) imported(a.text);
        // The worker is the one file that loads a check by name, the name the gate hands it; no check may.
        else if (file !== "tools/checks/_worker.mjs") out.push(`${file} imports a module whose name is computed; the gate cannot see what it reads`);
      }
      for (const arg of n.arguments) if ((ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) && BUILDER.test(arg.text)) out.push(`${file} hands the builder's ${BUILDER.exec(arg.text)[0]} to ${callee}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

export default {
  id: "gate.separation",
  what: "Every file in tools/checks, parsed, against the list of what a check may import and read.",
  measure,
  targets: () => readdirSync(join(APP, "tools", "checks")).filter((f) => f.endsWith(".mjs")).sort()
    .map((f) => ({ id: `tools/checks/${f}`, input: { file: `tools/checks/${f}`, text: readFileSync(join(APP, "tools", "checks", f), "utf8") } })),
  faults: [
    { file: "tools/checks/planted.mjs", text: 'import { measurePage } from "../catalog/measure.mjs";' },
    { file: "tools/checks/planted.mjs", text: 'import { classifyLine } from "../../src/paste/deterministic.ts";' },
    { file: "tools/checks/planted.mjs", text: 'const m = JSON.parse(readFileSync(join(BOOK, "renders.json"), "utf8"));' },
    { file: "tools/checks/planted.mjs", text: "const m = await import(name);" },
  ],
  cleans: [{ file: "tools/checks/planted.mjs", text: 'import ts from "typescript";\nimport { snapshots } from "./_lib.mjs";\nimport { FACES } from "../../src/kit/faces.ts";\n// not renders.json\nconst t = `import x from "../catalog/measure.mjs"`;\nexport default { faults: [join("renders.json")] };\n' }],
};
