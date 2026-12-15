// What every check shares, and nothing else: where the finished surfaces are, and how to read them. Nothing here imports the app, the
// camera (tools/catalog/render.mjs, snapshot.mjs, measure.mjs), the printer, or the camera's manifest (renders.json): a check reads the
// capture itself (Dave's order, 2026-12-14, guarantee 2). gate.separation holds every file in this folder to that.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const APP = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const REPO = join(APP, "..");
export const BOOK = join(REPO, "docs", "catalog");
export const SNAPSHOTS = join(BOOK, "snapshots");
export const RENDERS = join(BOOK, "renders");
export const LEDGER = join(APP, "src", "catalog", "dave-ledger.jsonl");

export function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
export const rel = (p) => relative(APP, p).split(sep).join("/");
export const isTest = (r) => /\.test\.tsx?$/.test(r) || /\/test\//.test(r) || /setupTests/.test(r);

/** Every page record the camera wrote, as it wrote it. */
export function snapshots() {
  if (!existsSync(SNAPSHOTS)) return [];
  return readdirSync(SNAPSHOTS).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(SNAPSHOTS, f), "utf8")));
}
/** The snapshots as a check's targets: one per page, named by its key. */
export const snapshotTargets = () => snapshots().map((s) => ({ id: s.key, input: s }));

/** A colour as the browser resolved it, or as the kit types it, to [r, g, b, a]; null when it is not a plain colour. */
export function rgba(v) {
  if (!v) return null;
  const s = String(v).trim();
  const h = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (h) {
    let x = h[1];
    if (x.length <= 4) x = [...x].map((c) => c + c).join("");
    const n = [0, 2, 4, 6].map((i) => (i < x.length ? parseInt(x.slice(i, i + 2), 16) : 255));
    return [n[0], n[1], n[2], n[3] / 255];
  }
  const m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (!m) return null;
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
}
export const sameColour = (a, b, tol = 2) => !!a && !!b && a[3] > 0 && b[3] > 0 && [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) <= tol);

/** A node's words: its own text, or for a control the whole of what it says. */
export const words = (n) => n.full || n.text || "";

/** A small page record for a check's planted fault and clean case. */
export const page = (nodes, root = {}) => ({ key: "planted", surface: "planted", state: "planted", theme: "dark", width: 390, root, nodes });
export const node = (text, extra = {}) => ({ tag: "span", cls: "t", text, color: "rgb(255, 255, 255)", bg: "rgba(0, 0, 0, 0)", fs: "16px", fw: "400", box: [16, 100, 200, 20], ...extra });
