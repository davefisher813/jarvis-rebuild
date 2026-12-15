// book.renders-current: each page record carries the hash of the component files it was taken of; the files as they are now must hash the
// same. A component changed since its render needs a new render (npm run catalog). What this does not see: a change in a shared stylesheet
// or a shared component the surface's own files import; the book names only the surface's own files.
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { APP, snapshots } from "./_lib.mjs";
import { SURFACES } from "../../src/catalog/catalogSpec.ts";

const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

/** input: { key, files: the surface's files, taken: hash per file the record says it was taken of, now: hash per file today (null if gone) }. */
function measure({ key, files, taken, now }) {
  if (!taken) return [`${key}: the page record does not say what it was taken of; re-render`];
  return files.filter((f) => taken[f] !== now[f]).map((f) => (now[f] == null ? `${key}: ${f} no longer exists` : `${key}: ${f} changed since this render; re-render (npm run catalog)`));
}

const a = "a".repeat(64), b = "b".repeat(64);
export default {
  id: "book.current",
  what: "Each page record's component hashes (docs/catalog/snapshots, field of) against the component files as they are now.",
  measure,
  targets() {
    const byId = Object.fromEntries(SURFACES.map((s) => [s.id, s.component.split(/,\s*/)]));
    return snapshots().filter((s) => byId[s.surface]).map((s) => {
      const files = byId[s.surface];
      const now = Object.fromEntries(files.map((f) => [f, existsSync(join(APP, f)) ? sha(join(APP, f)) : null]));
      return { id: s.key, input: { key: s.key, files, taken: s.of ?? null, now } };
    });
  },
  faults: [
    { key: "k", files: ["src/x.tsx"], taken: { "src/x.tsx": a }, now: { "src/x.tsx": b } },
    { key: "k", files: ["src/x.tsx"], taken: null, now: { "src/x.tsx": a } },
  ],
  cleans: [{ key: "k", files: ["src/x.tsx"], taken: { "src/x.tsx": a }, now: { "src/x.tsx": a } }],
};
