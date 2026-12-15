// book.real-renders: every surface, in every state the book names, in both themes, has its picture (a real JPEG, not an empty file) and its
// page record (parseable, of the right surface and state, with something drawn on it) on file in docs/catalog.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { RENDERS, SNAPSHOTS } from "./_lib.mjs";
import { SURFACES } from "../../src/catalog/catalogSpec.ts";

const THEMES = ["dark", "light"];

/** input: { key, surface, state, jpg: first bytes and size of the picture or null, snap: the page record's text or null }. */
function measure({ key, surface, state, jpg, snap }) {
  const out = [];
  if (!jpg) out.push(`${key}: no picture on file`);
  else if (jpg.size < 2000 || jpg.head[0] !== 0xff || jpg.head[1] !== 0xd8) out.push(`${key}: the picture is not a real JPEG (${jpg.size} bytes)`);
  if (snap == null) out.push(`${key}: no page record on file`);
  else {
    let s = null;
    try { s = JSON.parse(snap); } catch { out.push(`${key}: the page record does not parse`); }
    if (s && (s.surface !== surface || s.state !== state)) out.push(`${key}: the page record is of ${s.surface} ${s.state}`);
    if (s && !(s.nodes?.length > 0)) out.push(`${key}: the page record has nothing drawn on it`);
  }
  return out;
}

const realJpg = { size: 40_000, head: [0xff, 0xd8] };
const realSnap = JSON.stringify({ surface: "a", state: "b", nodes: [{ text: "x" }] });

export default {
  id: "book.whole",
  what: "docs/catalog/renders and docs/catalog/snapshots, against every surface, state and theme in the book.",
  measure,
  targets() {
    const out = [];
    for (const s of SURFACES) for (const st of s.states) for (const t of THEMES) {
      const key = `${s.id}--${st.id}--${t}`;
      const jp = join(RENDERS, key + ".jpg"), sp = join(SNAPSHOTS, key + ".json");
      const jpg = existsSync(jp) ? { size: statSync(jp).size, head: [...readFileSync(jp).subarray(0, 2)] } : null;
      out.push({ id: key, input: { key, surface: s.id, state: st.id, jpg, snap: existsSync(sp) ? readFileSync(sp, "utf8") : null } });
    }
    return out;
  },
  faults: [
    { key: "a--b--dark", surface: "a", state: "b", jpg: null, snap: realSnap },
    { key: "a--b--dark", surface: "a", state: "b", jpg: realJpg, snap: null },
    { key: "a--b--dark", surface: "a", state: "b", jpg: { size: 10, head: [0, 0] }, snap: realSnap },
  ],
  cleans: [{ key: "a--b--dark", surface: "a", state: "b", jpg: realJpg, snap: realSnap }],
};
