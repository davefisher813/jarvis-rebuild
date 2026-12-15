// board.kit-only: the visual board's own style names kit values only. The board prints the kit's token blocks so it can stand alone; each
// of those must say exactly what the kit's own block says (each property and its value). Every other rule is held to the same test as the app's stylesheets.
import postcss from "postcss";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { APP, BOOK } from "./_lib.mjs";
import { handTypedInCss, KIT_FILE } from "./_source.mjs";

const KIT_BLOCK = /^(:root|\[data-theme="?(dark|light)"?\])$/;
const norm = (sel) => sel.replace(/\s+/g, " ").replace(/"/g, "").trim();
function blocks(css) {
  const out = {};
  postcss.parse(css).walkDecls((d) => {
    const sel = d.parent?.type === "rule" ? norm(d.parent.selector) : "";
    if (KIT_BLOCK.test(sel)) (out[sel] ??= {})[d.prop] = d.value.replace(/\s+/g, " ").trim();
  });
  return out;
}
const styleOf = (html) => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");

/** input: { html: the board, kit: the kit stylesheet's text }. */
function measure({ html, kit }) {
  const css = styleOf(html);
  if (!css.trim()) return ["the board carries no style to check"];
  const out = [];
  const k = blocks(kit);
  const root = postcss.parse(css);
  root.walkRules((r) => {
    if (!KIT_BLOCK.test(norm(r.selector))) return;
    const sel = norm(r.selector);
    r.walkDecls((d) => {
      if (k[sel]?.[d.prop] !== d.value.replace(/\s+/g, " ").trim()) out.push(`board: ${sel} { ${d.prop}: ${d.value.slice(0, 40)} } is not what the kit says`);
    });
    r.remove();
  });
  for (const h of handTypedInCss("docs/catalog/board.html", root.toString())) out.push(`board: ${h.why} ${h.what}`);
  return out;
}

const kitText = ':root { --s-2: 8px; }\n[data-theme="dark"] { --bg: #1C1917; }\n';
export default {
  id: "board.kit-only",
  what: "docs/catalog/board.html's style, against the kit stylesheet's token blocks.",
  measure,
  targets: () => [{ id: "docs/catalog/board.html", input: { html: existsSync(join(BOOK, "board.html")) ? readFileSync(join(BOOK, "board.html"), "utf8") : "", kit: readFileSync(join(APP, KIT_FILE), "utf8") } }],
  faults: [
    { html: "<style>:root { --s-2: 8px; }\n.b-x { padding: 13px; }</style>", kit: kitText },
    { html: '<style>[data-theme="dark"] { --bg: #000000; }\n.b-x { padding: var(--s-2); }</style>', kit: kitText },
  ],
  cleans: [{ html: '<style>:root { --s-2: 8px; }\n[data-theme="dark"] { --bg: #1C1917; }\n.b-x { padding: var(--s-2); color: var(--bg); }</style>', kit: kitText }],
};
