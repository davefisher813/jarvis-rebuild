// kit.no-hand-typed: every stylesheet and code file, as shipped, against the kit. A value the kit does not name is refused unless the
// file's debt from before the kit lists it (src/kit/gate-baseline.json, which may only shrink); the module's own files may carry none.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { APP, walk, rel, isTest } from "./_lib.mjs";
import { handTypedInCss, handTypedInTs, parseTs, isClean } from "./_source.mjs";

const BASELINE = join(APP, "src", "kit", "gate-baseline.json");

function measure({ file, text, owed }) {
  const found = file.endsWith(".css") ? handTypedInCss(file, text) : handTypedInTs(file, parseTs(file, text));
  const left = [...(isClean(file) ? [] : owed)];
  const fresh = [];
  for (const h of found) {
    const i = left.indexOf(h.what);
    if (i >= 0) left.splice(i, 1);
    else fresh.push(`${file}:${h.line} ${h.why} ${h.what}${isClean(file) ? " (this file may carry none)" : " (over its baseline)"}`);
  }
  return fresh;
}

export default {
  id: "kit.hand-typed",
  what: "Every stylesheet and code file in src, parsed as written, against the kit's token blocks and the debt baseline.",
  measure,
  targets() {
    const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")).handTyped : {};
    return walk(join(APP, "src")).map((p) => ({ p, r: rel(p) }))
      .filter(({ r }) => !isTest(r) && (r.endsWith(".css") || (/\.tsx?$/.test(r) && !r.endsWith(".d.ts"))))
      .map(({ p, r }) => ({ id: r, input: { file: r, text: readFileSync(p, "utf8"), owed: base[r] ?? [] } }));
  },
  faults: [
    { file: "src/doors/planted.css", text: ".k-planted { color: #123456; padding: 13px; }", owed: [] },
    { file: "src/styles/components.css", text: ".k-planted-app { margin-top: 13px; }", owed: [] },
    { file: "src/doors/Planted.tsx", text: 'export const c = "#FF00AA";', owed: [] },
  ],
  cleans: [
    { file: "src/doors/planted.css", text: ".k-planted { color: var(--label); padding: var(--s-2); }", owed: [] },
    { file: "src/styles/components.css", text: ".k-planted-app { margin-top: 13px; }", owed: [".k-planted-app { margin-top: 13px }"] },
  ],
};
