// catalog.named-states: the catalog's renderers are typed by the book, so a renderer that draws a state the book does not name does not
// compile. This check type-checks the catalog program as written (src/bench/catalogBench.tsx and all it imports) and refuses any error in
// the module's files. The planted fault and the clean case are small programs held in memory beside the real book: a renderer that tests
// for a state the book does not name, and the same renderer testing for one it does.
import ts from "typescript";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { APP, rel } from "./_lib.mjs";
import { SURFACES } from "../../src/catalog/catalogSpec.ts";

const MODULE = /^src\/(bench\/catalog|catalog\/|doors\/|kit\/)/;
let options = null;
function compilerOptions() {
  if (options) return options;
  const cfg = ts.readConfigFile(join(APP, "tsconfig.json"), ts.sys.readFile);
  options = { ...ts.parseJsonConfigFileContent(cfg.config, ts.sys, APP).options, noEmit: true };
  return options;
}

/** input: { roots: app-relative files to check; virtual: app-relative path to text, files that exist only for this run }. */
function measure({ roots, virtual = {} }) {
  const opts = compilerOptions();
  const host = ts.createCompilerHost(opts, true);
  const abs = Object.fromEntries(Object.entries(virtual).map(([k, v]) => [join(APP, k), v]));
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (f, lang, ...rest) => (f in abs ? ts.createSourceFile(f, abs[f], lang, true, f.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS) : getSourceFile(f, lang, ...rest));
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (f) => f in abs || fileExists(f);
  const readFile = host.readFile.bind(host);
  host.readFile = (f) => (f in abs ? abs[f] : readFile(f));
  const program = ts.createProgram(roots.map((r) => join(APP, r)), opts, host);
  return ts.getPreEmitDiagnostics(program)
    .filter((d) => d.file && MODULE.test(rel(d.file.fileName)))
    .map((d) => {
      const { line } = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
      return `${rel(d.file.fileName)}:${line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`;
    });
}

const surface = SURFACES[0];
const named = surface.states[0].id;
const renderer = (state) => `import type { CatalogState } from "../catalog/catalogSpec";\nexport const draw = (state: CatalogState<"${surface.id}">) => (state === "${state}" ? 1 : 0);\n`;
const PLANT = "src/bench/catalogPlanted.ts";

export default {
  id: "catalog.states",
  what: "The catalog program (src/bench/catalogBench.tsx and what it imports), type-checked as written; any error in the module's files is refused.",
  timeoutMs: 240_000,
  measure,
  targets() {
    const root = "src/bench/catalogBench.tsx";
    return existsSync(join(APP, root)) ? [{ id: root, input: { roots: [root] } }] : [];
  },
  faults: [{ roots: [PLANT], virtual: { [PLANT]: renderer("celebrating") } }],
  cleans: [{ roots: [PLANT], virtual: { [PLANT]: renderer(named) } }],
};
