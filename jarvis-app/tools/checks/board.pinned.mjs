// preview.text-size-pinned: every page made for Dave to look at on his phone pins its text size, or iOS Safari inflates it to about twice
// what the app draws (CLAUDE.md, 2026-10-05). The pages: the board, and any *-preview.html kept in the book.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { BOOK } from "./_lib.mjs";

/** input: { file, html }. The html rule must set both the prefixed and the plain property to 100%. */
function measure({ file, html }) {
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const htmlRules = [...css.matchAll(/(^|[}\s,])html\s*\{([^}]*)\}/g)].map((m) => m[2]).join(";");
  const has = (p) => new RegExp(`(^|[;\\s])${p}\\s*:\\s*100%`).test(htmlRules);
  const out = [];
  if (!has("-webkit-text-size-adjust")) out.push(`${file}: html does not pin -webkit-text-size-adjust to 100%`);
  if (!has("text-size-adjust")) out.push(`${file}: html does not pin text-size-adjust to 100%`);
  return out;
}

export default {
  id: "board.pinned",
  what: "docs/catalog/board.html and any *-preview.html in docs/catalog, read as written.",
  measure,
  targets: () => (existsSync(BOOK) ? readdirSync(BOOK) : []).filter((f) => f === "board.html" || f.endsWith("-preview.html"))
    .map((f) => ({ id: `docs/catalog/${f}`, input: { file: f, html: readFileSync(join(BOOK, f), "utf8") } })),
  faults: [
    { file: "planted.html", html: "<style>body { margin: 0; }</style>" },
    { file: "planted.html", html: "<style>html { -webkit-text-size-adjust: 100%; }</style>" },
  ],
  cleans: [{ file: "planted.html", html: "<style>html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }</style>" }],
};
