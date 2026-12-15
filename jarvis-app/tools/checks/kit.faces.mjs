// kit.faces-registered: every control written in the source (button, input, textarea, select, role="button") wears a face, its first
// class, registered in src/kit/faces.ts (the kit's faces and the standing faces from before the kit). A face the parser cannot read is
// allowed only where the debt baseline lists it, and never in the module's own files.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { APP, walk, rel, isTest } from "./_lib.mjs";
import { facesInTsx, parseTs, isClean } from "./_source.mjs";
import { FACES, STANDING } from "../../src/kit/faces.ts";

const BASELINE = join(APP, "src", "kit", "gate-baseline.json");
const REGISTERED = new Set([...FACES.map((f) => f.id), ...STANDING]);

function measure({ file, text, computedAllowed }) {
  const out = [];
  const faces = facesInTsx(file, parseTs(file, text));
  for (const f of faces) if (f.face !== "(computed)" && !REGISTERED.has(f.face)) out.push(`${file}:${f.line} <${f.tag} className="${f.face} ..."> wears a face src/kit/faces.ts does not register`);
  const computed = faces.filter((f) => f.face === "(computed)").length;
  const allowed = isClean(file) ? 0 : computedAllowed;
  if (computed > allowed) out.push(`${file}: ${computed} control(s) whose face is computed, the kit allows ${allowed}; write the first class out so it can be read`);
  return out;
}

export default {
  id: "kit.faces",
  what: "Every control in every .tsx file in src, parsed as written, against the face registry.",
  measure,
  targets() {
    const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")).computedFaces : {};
    return walk(join(APP, "src")).map((p) => ({ p, r: rel(p) })).filter(({ r }) => !isTest(r) && r.endsWith(".tsx"))
      .map(({ p, r }) => ({ id: r, input: { file: r, text: readFileSync(p, "utf8"), computedAllowed: base[r] ?? 0 } }));
  },
  faults: [
    { file: "src/doors/Planted.tsx", text: 'export const P = () => <button className="glow-btn">Go</button>;', computedAllowed: 0 },
    { file: "src/doors/Planted.tsx", text: "export const P = (c: string) => <button className={c}>Go</button>;", computedAllowed: 0 },
  ],
  cleans: [
    { file: "src/doors/Planted.tsx", text: 'export const P = () => <button className="btn btn-primary">Go</button>;', computedAllowed: 0 },
  ],
};
