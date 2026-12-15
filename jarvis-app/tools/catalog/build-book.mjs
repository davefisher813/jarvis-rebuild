// THE BOOK'S PRINTER (Dave's order, 2026-12-14: "one book ... statuses generated from the code wherever a machine can check, never kept
// true by hand"; "one home: the book lives in the repo; the visual board is one page Dave can open on his phone").
//
// Reads what a person wrote (src/catalog/catalogSpec.ts: surfaces, states, sources, pieces, picks; src/kit/faces.ts) and what a machine
// measured (docs/catalog/renders.json, written by tools/catalog/render.mjs; the kit's token blocks; git), and prints docs/catalog:
//
//   README.md     what the book is and how to keep it
//   LEDGER.md     one line per surface: its renders, whether they are current, the faces and kit names they use, the debt on them
//   surfaces/     one entry per surface: what it is, its states with their renders, its sources, what it measured
//   PIECES.md     the shared pieces, each cut from a real render
//   KIT.md        the kit: every token by name with its values in both themes, the faces, the module's own styles
//   NEEDS-DAVE.md the picks, each tied to its renders
//   board.html    the visual board: every render, by door, labelled surface and state; styled with the kit's own tokens only
//
//   node tools/catalog/build-book.mjs
import postcss from "postcss";
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { SURFACES, PIECES, NEEDS_DAVE } from "../../src/catalog/catalogSpec.ts";
import { FACES, STANDING } from "../../src/kit/faces.ts";
import { handTypedInCss } from "../checks/_source.mjs";
import { RULES } from "../../src/catalog/rulesSpec.ts";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(APP, "..");
const OUT = join(REPO, "docs", "catalog");
const manifest = JSON.parse(readFileSync(join(OUT, "renders.json"), "utf8")).renders;
const THEMES = ["dark", "light"];
const DOORS = [
  { id: "coach", name: "The Coach's Door", what: "Dave as a coach: his clients, their plans, what they did." },
  { id: "client", name: "The Client's Door", what: "A client of Dave's: their plan, their workout, their own record." },
  { id: "dave", name: "Dave's Door", what: "Dave's own training on the same module. Where a surface is the client's, the entry says so instead of rendering it twice." },
];

// ------------------------------------------------------------------ what a machine can check

const git = (...a) => { try { return execFileSync("git", a, { cwd: REPO, encoding: "utf8" }).trim(); } catch { return ""; } };
/** A render is current when the component files it was taken of (by hash, in its page record) are the files as they are now. The gate's
 *  book.current check holds the same on every build, measured on its own. */
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const snapOf = (key) => { const p = join(OUT, "snapshots", key + ".json"); return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")).of ?? null : null; };

function status(s) {
  const files = s.component.split(/,\s*/);
  const missing = files.filter((f) => !existsSync(join(APP, f)));
  const now = Object.fromEntries(files.map((f) => [f, existsSync(join(APP, f)) ? sha(join(APP, f)) : null]));
  const renders = [];
  for (const st of s.states) for (const t of THEMES) {
    const key = `${s.id}--${st.id}--${t}`;
    const m = manifest[key];
    const file = m && existsSync(join(OUT, m.file));
    renders.push({ st, t, key, m, ok: !!file, current: !!file && ((of) => !!of && files.every((f) => of[f] === now[f]))(snapOf(key)) });
  }
  const faces = {}, tokens = new Set(), hand = new Set(), errors = [];
  for (const r of renders) if (r.m) {
    for (const [f, n] of Object.entries(r.m.faces ?? {})) faces[f] = Math.max(faces[f] ?? 0, n);
    for (const x of r.m.tokens ?? []) tokens.add(x);
    for (const x of r.m.handTyped ?? []) hand.add(x);
    errors.push(...(r.m.errors ?? []));
  }
  const kitIds = new Set(FACES.map((f) => f.id));
  const strange = Object.keys(faces).filter((f) => !kitIds.has(f));
  return { missing, renders, faces, strange, tokens: [...tokens].sort(), hand: [...hand].sort(), errors };
}

// ------------------------------------------------------------------ the kit, read from its one file

function kitTokens() {
  const text = readFileSync(join(APP, "src/styles/jarvis-design-system.css"), "utf8");
  const root = postcss.parse(text);
  const map = new Map();
  const blocks = { ":root": "root", '[data-theme="dark"]': "dark", '[data-theme="light"]': "light" };
  const css = [];
  root.walkRules((r) => {
    const b = blocks[r.selector.trim()];
    if (!b || r.parent.type !== "root") return;
    css.push(r.toString());
    r.walkDecls((d) => {
      if (!d.prop.startsWith("--")) return;
      const e = map.get(d.prop) ?? { name: d.prop };
      e[b] = d.value.replace(/\s+/g, " ").trim();
      map.set(d.prop, e);
    });
  });
  return { tokens: [...map.values()], css: css.join("\n") };
}
const GROUPS = [
  ["Type Faces", /^--f(-|$)/], ["Type Sizes", /^--t-|^--type-scale$/], ["Weights", /^--w-/], ["Tracking", /^--track-/], ["Line Heights", /^--lh-/],
  ["Spacing", /^--s-/], ["Radii", /^--r-/], ["Text Colours", /^--tx-/], ["Grounds and Surfaces", /^--(bg|surface|card|bar|ground|glass|chrome|press|rim|capsule|sheet)/],
  ["Meaning Colours", /^--(good|warn|sys-|red|late|danger|tint|accent|on-|sel|check|yellow|blue|progress)/], ["Health and Workout Hues", /^--hl-/],
  ["Shadows", /^--shadow/], ["Motion", /^--(dur|ease)/],
];
const groupOf = (n) => (GROUPS.find(([, re]) => re.test(n)) ?? ["Everything Else"])[0];

// ------------------------------------------------------------------ writing

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const md = (s) => String(s).replace(/\|/g, "\\|");
const srcLine = (x) => x.kind === "ruling" ? `Dave's ruling, ${x.date}: "${x.words}" (${x.ref})` : x.kind === "order" ? `Dave's order, ${x.date}: "${x.words}"` : "As it stands today (not yet picked)";
const surfaceById = Object.fromEntries(SURFACES.map((s) => [s.id, s]));
const STAT = Object.fromEntries(SURFACES.map((s) => [s.id, status(s)]));
const today = new Date().toISOString().slice(0, 10);
const GEN = `<!-- Generated by jarvis-app/tools/catalog/build-book.mjs. Do not edit by hand: change src/catalog/catalogSpec.ts or src/kit/faces.ts, re-render, re-run. -->`;

rmSync(join(OUT, "surfaces"), { recursive: true, force: true });
mkdirSync(join(OUT, "surfaces"), { recursive: true });

// The ledger.
{
  const L = [GEN, "", "# The Ledger", "", `Printed ${today}. Every column but the first four is measured, not written: renders from \`renders.json\`, current when the component files hash as they did when the render was taken, faces and kit names off the real DOM and the real stylesheets in the browser.`, "",
    "| # | Surface | Door | Kind | States | Renders | Current | Faces (kit) | Kit Names Used | Hand-Typed Values Drawing It | Source |",
    "|---|---|---|---|---|---|---|---|---|---|---|"];
  for (const s of SURFACES) {
    const st = STAT[s.id];
    const ok = st.renders.filter((r) => r.ok).length, cur = st.renders.filter((r) => r.current).length;
    const src = s.sources.map((x) => x.kind === "as-is" ? "as is" : `${x.kind} ${x.date}`).join(", ");
    L.push(`| ${s.num ?? ""} | [${md(s.name)}](surfaces/${s.id}.md) | ${s.door} | ${s.kind} | ${s.states.length} | ${ok} of ${st.renders.length}${st.missing.length ? " (component missing)" : ""} | ${cur === st.renders.length ? "yes" : `${cur} of ${st.renders.length}`} | ${Object.keys(st.faces).length}${st.strange.length ? ` (${st.strange.length} not in the kit)` : " (all in the kit)"} | ${st.tokens.length} | ${st.hand.length} | ${src} |`);
  }
  const totalR = SURFACES.reduce((a, s) => a + STAT[s.id].renders.length, 0), okR = SURFACES.reduce((a, s) => a + STAT[s.id].renders.filter((r) => r.ok).length, 0);
  L.push("", `${SURFACES.length} surfaces, ${SURFACES.reduce((a, s) => a + s.states.length, 0)} states, ${okR} of ${totalR} renders on file. ${PIECES.length} shared pieces. ${NEEDS_DAVE.filter((p) => !("picked" in p)).length} picks waiting on Dave.`);
  L.push("", "Hand-typed values drawing it: the literal colours, sizes, weights and spaces in the app's stylesheet rules that draw the surface, debt from before the kit. The kit gate holds that debt to its baseline; it can only shrink. The module's own files carry none.");
  writeFileSync(join(OUT, "LEDGER.md"), L.join("\n") + "\n");
}

// One entry per surface.
for (const s of SURFACES) {
  const st = STAT[s.id];
  const L = [GEN, "", `# ${s.num ? s.num + ". " : ""}${s.name}`, "", `**Door:** ${DOORS.find((d) => d.id === s.door).name}. **Kind:** ${s.kind === "live" ? "live: the app draws this today; the render is the real screen" : "preview: new, built as a real component; the app does not open it yet"}. **Component:** \`jarvis-app/${s.component.split(/,\s*/).join("`, `jarvis-app/")}\`.`, "", s.what, ""];
  if (s.sameAs) L.push(`**The same as the client's door:** ${s.sameAs.map((id) => `[${surfaceById[id].name}](${id}.md)`).join(", ")}. Dave opens the same components; they are rendered once, there.`, "");
  L.push("## Sources", "", ...s.sources.map((x) => `- ${srcLine(x)}`), "", "## States", "");
  for (const x of s.states) {
    L.push(`### ${x.name} (\`${x.id}\`)`, "", x.what, "");
    const pair = THEMES.map((t) => st.renders.find((r) => r.st.id === x.id && r.t === t)).filter((r) => r?.ok);
    L.push(pair.length ? pair.map((r) => `<img src="../${r.m.file}" alt="${esc(s.name + ", " + x.name + ", " + r.t)}" width="300">`).join(" ") : "_No render on file._", "");
  }
  L.push("## Measured", "", `- Faces worn: ${Object.entries(st.faces).map(([f, n]) => `\`${f}\` ${n}`).join(", ") || "none"}${st.strange.length ? `. **Not in the kit: ${st.strange.join(", ")}**` : ". All are kit faces."}`,
    `- Kit names used: ${st.tokens.length ? st.tokens.map((t) => `\`${t}\``).join(" ") : "none recorded"}`,
    `- Hand-typed values in the rules drawing it (${st.hand.length}): ${st.hand.length ? "" : "none"}`, ...st.hand.map((h) => `  - \`${h}\``));
  if (st.errors.length) L.push(`- Page errors while rendering: ${st.errors.map((e) => "`" + e + "`").join(", ")}`);
  writeFileSync(join(OUT, "surfaces", s.id + ".md"), L.join("\n") + "\n");
}

// Pieces.
{
  const L = [GEN, "", "# The Shared Pieces", "", "Each is cut from a real render of the surface it names, never drawn on its own.", ""];
  for (const p of PIECES) {
    const face = "face" in p ? FACES.find((f) => f.id === p.face) : null;
    L.push(`## ${p.name} (\`${p.id}\`)`, "", p.what, "", `- Face: ${face ? `\`${face.id}\` (${face.kind}): ${face.what}` : "not a control"}`, `- Cut from: [${surfaceById[p.foundIn.surface].name}](surfaces/${p.foundIn.surface}.md), ${p.foundIn.state}, by \`${p.select}\``, ...p.sources.map((x) => `- Source: ${srcLine(x)}`), "",
      THEMES.map((t) => manifest[`piece--${p.id}--${t}`]).filter(Boolean).map((m) => `<img src="${m.file}" alt="${esc(p.name + ", " + m.theme)}" width="300">`).join(" ") || "_No cut on file._", "");
  }
  writeFileSync(join(OUT, "PIECES.md"), L.join("\n") + "\n");
}

// The kit.
const { tokens, css: tokenCss } = kitTokens();
{
  const L = [GEN, "", "# The Kit", "", "Every colour, size, weight, space and radius the module draws with is one of these names. The values live in one file, `jarvis-app/src/styles/jarvis-design-system.css` (its `:root` block and its two theme blocks), and nowhere else; this page is printed from it.", "",
    "Sacred (ALFRED-ORDERS rule 9): the app's font and its card and surface colours. The kit names them; nothing here changes them.", ""];
  const byGroup = new Map();
  for (const t of tokens) { const g = groupOf(t.name); byGroup.set(g, [...(byGroup.get(g) ?? []), t]); }
  for (const [g] of [...GROUPS, ["Everything Else"]]) {
    const list = byGroup.get(g);
    if (!list) continue;
    L.push(`## ${g} (${list.length})`, "", "| Name | Value | Dark | Light |", "|---|---|---|---|", ...list.map((t) => `| \`${t.name}\` | ${t.root ? "`" + md(t.root) + "`" : ""} | ${t.dark ? "`" + md(t.dark) + "`" : ""} | ${t.light ? "`" + md(t.light) + "`" : ""} |`), "");
  }
  L.push("## Faces", "", "A control's face is the first class it wears. The kit's own are below; the gate refuses any control in the source, and any control on a render, that wears a face not registered (`jarvis-app/src/kit/faces.ts`).", "",
    "| Face | Kind | What It Is For | Source | Piece |", "|---|---|---|---|---|", ...FACES.map((f) => `| \`${f.id}\` | ${f.kind} | ${md(f.what)} | ${f.source === "asis" ? "as it stands today" : f.source} | ${f.piece ?? ""} |`), "",
    `Standing faces: ${STANDING.length}, the rest of the app's, registered as they stood on 2026-12-15 and not yet catalogued. The list may only shrink.`, "");
  const kitCss = readFileSync(join(APP, "src/kit/kit.css"), "utf8");
  const classes = [...new Set([...kitCss.matchAll(/\.(k-[a-z-]+|cat-[a-z-]+)/g)].map((m) => m[1]))];
  L.push("## The Module's Own Styles", "", "`jarvis-app/src/kit/kit.css`, kit names only (the gate allows it no hand-typed value): " + classes.map((c) => "`." + c + "`").join(", ") + ".", "");
  writeFileSync(join(OUT, "KIT.md"), L.join("\n") + "\n");
}

// Needs Dave.
{
  const L = [GEN, "", "# Needs Dave", "", "Plain choices, each tied to the real renders it is about. The first choice is always how it is built or drawn today. Nothing here is picked until Dave says so; his pick is filed in `jarvis-app/src/catalog/catalogSpec.ts` with its date and his words.", ""];
  NEEDS_DAVE.forEach((p, i) => {
    L.push(`## ${i + 1}. ${p.question}`, "", p.why, "", ...p.choices.map((c, j) => `${String.fromCharCode(65 + j)}. ${c}`), "", `Look at: ${p.see.map((x) => `[${surfaceById[x.surface].name}, ${x.state}](surfaces/${x.surface}.md)`).join("; ")}`, "",
      p.see.map((x) => manifest[`${x.surface}--${x.state}--dark`]).filter(Boolean).map((m) => `<img src="${m.file}" alt="${esc(m.surface + " " + m.state)}" width="260">`).join(" "), "");
    if ("picked" in p && p.picked) L.push(`**Picked ${p.picked.date}:** ${String.fromCharCode(65 + p.picked.choice)}. "${p.picked.words}"`, "");
  });
  writeFileSync(join(OUT, "NEEDS-DAVE.md"), L.join("\n") + "\n");
}

// The board: one page for the phone. Its own style uses the kit's names only, and the printer refuses it otherwise.
{
  const BOARD_CSS = `
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--tx-1); font-family: var(--f); }
.b-wrap { max-width: 520px; margin: 0 auto; padding: var(--s-6) var(--s-4) var(--s-8); }
.b-title { font-family: var(--f-display); font-size: var(--t-h1); font-weight: var(--w-bold); letter-spacing: var(--track-h1); margin: 0; }
.b-sub { color: var(--tx-2); font-size: var(--t-body); line-height: var(--lh-relaxed); margin: var(--s-2) 0 var(--s-4); }
.b-switch { position: sticky; top: 0; z-index: 2; display: flex; gap: var(--s-2); padding: var(--s-3) 0; background: var(--bg); }
.b-switch button, .b-nav a { font: inherit; font-size: var(--t-meta); font-weight: var(--w-semi); color: var(--tx-1); background: var(--press-3); border: 0; border-radius: var(--r-pill); padding: var(--s-2) var(--s-4); text-decoration: none; }
.b-switch button[aria-pressed="true"] { background: var(--tx-1); color: var(--bg); }
.b-nav { display: flex; flex-wrap: wrap; gap: var(--s-2); margin: 0 0 var(--s-4); }
.b-door { margin-top: var(--s-8); }
.b-door-t { font-size: var(--t-h2); font-weight: var(--w-bold); margin: 0; }
.b-door-w { color: var(--tx-2); font-size: var(--t-meta); margin: var(--s-1) 0 0; }
.b-surface { margin-top: var(--s-6); }
.b-s-t { font-size: var(--t-h3); font-weight: var(--w-semi); margin: 0; }
.b-s-w { color: var(--tx-2); font-size: var(--t-meta); line-height: var(--lh-relaxed); margin: var(--s-1) 0 0; }
.b-tag { display: inline-block; font-size: var(--t-micro); font-weight: var(--w-semi); letter-spacing: var(--track-eyebrow); text-transform: uppercase; color: var(--tx-3); margin-left: var(--s-2); }
.b-state { margin-top: var(--s-4); background: var(--surface-1); border-radius: var(--r-lg); overflow: hidden; }
.b-label { padding: var(--s-3) var(--s-4); font-size: var(--t-meta); font-weight: var(--w-semi); color: var(--tx-1); }
.b-label span { color: var(--tx-3); font-weight: var(--w-normal); }
.b-state img { display: block; width: 100%; height: auto; }
.b-same { margin-top: var(--s-4); color: var(--tx-2); font-size: var(--t-meta); line-height: var(--lh-relaxed); }
.b-pick { margin-top: var(--s-4); background: var(--surface-1); border-radius: var(--r-lg); padding: var(--s-4); }
.b-pick-q { font-size: var(--t-h3); font-weight: var(--w-semi); margin: 0; }
.b-pick-w { color: var(--tx-2); font-size: var(--t-meta); line-height: var(--lh-relaxed); margin: var(--s-2) 0; }
.b-pick ol { margin: var(--s-2) 0; padding-left: var(--s-6); font-size: var(--t-body); line-height: var(--lh-relaxed); }
.b-pick-see { display: flex; gap: var(--s-2); overflow-x: auto; margin-top: var(--s-3); }
.b-pick-see img { width: 46%; flex: 0 0 auto; border-radius: var(--r-md); }
[data-show="dark"] .b-light, [data-show="light"] .b-dark { display: none; }
`;
  // The board's own style may name only the kit: the printer runs the gate's own check on it.
  const bad = handTypedInCss("docs/catalog/board.html", BOARD_CSS);
  if (bad.length) { console.error("REFUSED: the board's style types a design value by hand:\n" + bad.map((b) => "  " + b.what).join("\n")); process.exit(1); }
  const img = (m, label) => m ? `<img class="b-${m.theme}" src="${m.file}" alt="${esc(label)}" loading="lazy">` : "";
  const pair = (prefix, label) => THEMES.map((t) => img(manifest[`${prefix}--${t}`], label + ", " + t)).join("");
  const H = [];
  H.push(`<!DOCTYPE html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HAiGEN Workout Catalog</title><meta name="claude:search" content="A visual catalog of a workout app module: phone screenshots of every screen and state, grouped by coach, client and owner, each labelled. Dark and light switch, a list of open design choices at the top, shared interface pieces at the foot. A design catalog or screen inventory.">`,
    `<style>\n/* The kit, printed from jarvis-app/src/styles/jarvis-design-system.css */\n${tokenCss}\n/* The board: kit names only */${BOARD_CSS}</style></head><body data-show="dark"><div class="b-wrap">`,
    `<h1 class="b-title">Workout Catalog</h1>`,
    `<p class="b-sub">Every surface of the workout module, rendered from the real components at a phone's width. Each picture is labelled surface and state. Printed ${today}.</p>`,
    `<div class="b-switch" role="group" aria-label="Theme"><button type="button" aria-pressed="true" data-t="dark">Dark</button><button type="button" aria-pressed="false" data-t="light">Light</button></div>`,
    `<nav class="b-nav"><a href="#needs">Needs Dave</a>${DOORS.map((d) => `<a href="#${d.id}">${esc(d.name)}</a>`).join("")}<a href="#pieces">Pieces</a></nav>`);
  H.push(`<section class="b-door" id="needs"><h2 class="b-door-t">Needs Dave</h2><p class="b-door-w">Plain choices. The first is how it is today. Nothing is picked until you say so.</p>`);
  NEEDS_DAVE.forEach((p, i) => {
    H.push(`<div class="b-pick"><p class="b-pick-q">${i + 1}. ${esc(p.question)}</p><p class="b-pick-w">${esc(p.why)}</p><ol type="A">${p.choices.map((c) => `<li>${esc(c)}</li>`).join("")}</ol><div class="b-pick-see">${p.see.map((x) => pair(`${x.surface}--${x.state}`, `${surfaceById[x.surface].name}, ${x.state}`)).join("")}</div></div>`);
  });
  H.push(`</section>`);
  for (const d of DOORS) {
    H.push(`<section class="b-door" id="${d.id}"><h2 class="b-door-t">${esc(d.name)}</h2><p class="b-door-w">${esc(d.what)}</p>`);
    for (const s of SURFACES.filter((x) => x.door === d.id)) {
      H.push(`<div class="b-surface" id="${s.id}"><h3 class="b-s-t">${s.num ? s.num + ". " : ""}${esc(s.name)}<span class="b-tag">${s.kind === "live" ? "Live" : "Preview"}</span></h3><p class="b-s-w">${esc(s.what)}</p>`);
      for (const st of s.states) H.push(`<div class="b-state"><div class="b-label">${esc(s.name)} <span>· ${esc(st.name)}</span></div>${pair(`${s.id}--${st.id}`, `${s.name}, ${st.name}`)}</div>`);
      if (s.sameAs) H.push(`<p class="b-same">The same as the client's door, rendered once there: ${s.sameAs.map((id) => `<a href="#${id}">${esc(surfaceById[id].name)}</a>`).join(", ")}.</p>`);
      H.push(`</div>`);
    }
    H.push(`</section>`);
  }
  H.push(`<section class="b-door" id="pieces"><h2 class="b-door-t">The Shared Pieces</h2><p class="b-door-w">Each cut from a real render.</p>`);
  for (const p of PIECES) H.push(`<div class="b-state"><div class="b-label">${esc(p.name)} <span>· ${esc(p.what)}</span></div>${pair(`piece--${p.id}`, p.name)}</div>`);
  H.push(`</section></div><script>for (const b of document.querySelectorAll(".b-switch button")) b.addEventListener("click", () => { document.body.dataset.show = b.dataset.t; document.documentElement.dataset.theme = b.dataset.t; for (const o of document.querySelectorAll(".b-switch button")) o.setAttribute("aria-pressed", String(o === b)); });</script></body></html>`);
  writeFileSync(join(OUT, "board.html"), H.join("\n") + "\n");
}

// The front page.
{
  const L = [GEN, "", "# HAiGEN Visual Catalog", "", "Dave's order, relayed by Alfred, 2026-12-14: build the visual catalog and its system first, starting with the workout module. This folder is the book.", "",
    "- [The Ledger](LEDGER.md): every surface, its renders and its measured status, in one table.",
    "- [Needs Dave](NEEDS-DAVE.md): the picks waiting on him, each tied to its renders.",
    "- [The Kit](KIT.md): every design value by name, and the faces.",
    "- [The Shared Pieces](PIECES.md): buttons, card, rows, field, chip, capture bar, cut from real renders.",
    "- [The Rules](RULES.md): every rule, its kind, the check that enforces it and that check's proof; the UNENFORCED ones in plain sight.",
    "- [Dave's Ledger](OVERRIDES.md): the append-only record of Dave's overrides and signatures.",
    "- [The Board](board.html): every render on one page, by door, for the phone.",
    "- [The Foundation Report](FOUNDATION-REPORT.md): what was built, the gate proof, what is not covered.", "",
    "## The System", "",
    "1. **One kit.** Every colour, size, weight, space and radius is a named token in `jarvis-app/src/styles/jarvis-design-system.css`. Every control face is registered in `jarvis-app/src/kit/faces.ts`. The module's own styles are `jarvis-app/src/kit/kit.css`, tokens only.",
    "2. **One book.** `jarvis-app/src/catalog/catalogSpec.ts` holds what a person decides (surfaces, states, sources, pieces, picks). Everything a machine can check is measured and printed here by `tools/catalog/build-book.mjs`.",
    "3. **Real renders only.** `tools/catalog/render.mjs` opens the real components (live screens through their real flows, previews from `jarvis-app/src/doors`) through the real stylesheets in Chromium at 390 wide, both themes, on one fixed clock (Friday, Dec 18, 2026, 10:30 AM).",
    "4. **Gates.** `tools/kit-gate.mjs` runs before every build and as `src/laws/kitGate.test.ts`. It enforces every rule in `jarvis-app/src/catalog/rulesSpec.ts` through a separate check in `jarvis-app/tools/checks`, each proved alive on every run (its planted fault refused, its clean case passed); see [The Rules](RULES.md). It fails shut, and only Dave's ledger sits above a rule.",
    "5. **Picks as picture pages.** Anything needing Dave's eye is a plain choice in Needs Dave, tied to its renders. None is invented.",
    "6. **One home.** This folder. The board is one page.", "",
    "## Keeping It", "", "```bash\ncd jarvis-app && CHROMIUM_PATH=/opt/pw-browsers/chromium npm run catalog\n```", "",
    "Renders the book (both themes), then prints it. To render one surface: `node tools/catalog/render.mjs client.today`, then `node tools/catalog/build-book.mjs`."];
  writeFileSync(join(OUT, "README.md"), L.join("\n") + "\n");
}
// The rules and Dave's ledger, printed from the gate's own answer (it runs every check, so this takes as long as the gate).
let gate = null;
{
  let raw = "";
  try { raw = execFileSync(process.execPath, [join(APP, "tools", "kit-gate.mjs"), "--json"], { cwd: APP, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 }); }
  catch (e) { raw = String(e.stdout ?? ""); }
  try { gate = JSON.parse(raw.trim().split("\n").pop()); } catch { gate = null; }
  const ruleSrc = (x) => x.kind === "ruling" ? `Dave's ruling, ${x.date}: "${x.words}" (${x.ref})` : x.kind === "order" ? `Dave's order, ${x.date}: "${x.words}"` : `On the record, ${x.date}: ${x.ref}`;
  const KIND = { number: "Number", shape: "Shape and Look", eye: "Dave's Eye" };
  const L = [GEN, "", "# The Rules", ""];
  if (!gate) L.push("**The gate gave no answer when this page was printed. Every rule below is unproven. Run `node tools/kit-gate.mjs` and print again.**", "");
  else L.push(`Printed ${today} from the gate's own run (\`tools/kit-gate.mjs\`): ${gate.passed ? "**the gate passed**" : `**the gate REFUSED (${gate.refusals.length})**`}. Every status below is what the run measured, not what anyone wrote.`, "");
  L.push("Dave's order of 2026-12-14 (relayed by Alfred), the four guarantees:", "",
    "1. **One registry.** Every rule is in `jarvis-app/src/catalog/rulesSpec.ts` with its kind and its check. A rule with no working check is marked UNENFORCED, below, in plain sight. A rule unenforced and unmarked fails the build.",
    "2. **The checker is separate.** Each check (`jarvis-app/tools/checks`) re-measures the finished surface: the page records and pictures the camera captured, the shipped files, and the registries. None imports the app, the camera, the printer or the camera's own measurements (rule `gate.checker-separate` holds them to it).",
    "3. **Every check proves it is alive.** On every run, each check must refuse each of its planted faults and pass each of its clean cases, or its rule counts as unenforced. A check that refuses its clean case, or every real thing it measures, is sick and blocks the build.",
    "4. **The gate fails shut.** A missing, broken or timed-out check blocks the build; no flag skips one. Every release carries a short manifest (`dist/release-manifest.json`) naming the UNENFORCED rules and Dave's overrides in force. Dave is the only authority above a rule: [his ledger](OVERRIDES.md).", "");
  const byId = Object.fromEntries((gate?.rules ?? []).map((r) => [r.id, r]));
  const unenf = RULES.filter((r) => byId[r.id]?.status === "UNENFORCED" || (!gate && r.unenforced));
  L.push(`## UNENFORCED (${unenf.length})`, "");
  if (!unenf.length) L.push("None.", "");
  for (const r of unenf) L.push(`- **${md(r.name)}** (\`${r.id}\`, ${KIND[r.kind]}): ${md(r.unenforced ?? "")}${byId[r.id]?.why?.length ? ` Measured: ${md(byId[r.id].why.join("; "))}.` : ""}`);
  L.push("", "## Every Rule", "", "| Rule | Kind | Check | Proof This Run | Measured | Status |", "|---|---|---|---|---|---|");
  for (const r of RULES) {
    const g = byId[r.id];
    const proof = g?.proof ? `${g.proof.faultsRefused} of ${g.proof.faults} faults refused, ${g.proof.cleansPassed} of ${g.proof.cleans} clean cases passed` : r.check ? "not run" : "no check";
    L.push(`| ${md(r.name)} (\`${r.id}\`) | ${KIND[r.kind]} | ${r.check ? `\`${r.check}\`` : "none"} | ${proof} | ${g?.targets ?? 0} | ${g?.status ?? "UNPROVEN"}${g?.waived?.length ? `, ${g.waived.length} waived by Dave` : ""} |`);
  }
  L.push("");
  for (const r of RULES) {
    const g = byId[r.id];
    L.push(`### ${md(r.name)}`, "", `\`${r.id}\` · ${KIND[r.kind]} · ${g?.status ?? "UNPROVEN"}`, "", r.says, "", `Source: ${ruleSrc(r.source)}`, "");
    if (r.check) L.push(`Check: \`tools/checks/${r.check}.mjs\`. ${g?.what ?? ""}`, "");
    if (r.unenforced) L.push(`**UNENFORCED:** ${r.unenforced}`, "");
    if (g?.why?.length && g.status !== "UNENFORCED") L.push("Refused: " + g.why.map((w) => w.split("\n")[0]).join("; "), "");
  }
  writeFileSync(join(OUT, "RULES.md"), L.join("\n") + "\n");

  const ledgerPath = join(APP, "src", "catalog", "dave-ledger.jsonl");
  const entries = existsSync(ledgerPath) ? readFileSync(ledgerPath, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l)) : [];
  const O = [GEN, "", "# Dave's Ledger", "", "The one record of the authority above a rule (Dave's order, 2026-12-14). Append-only: each entry is numbered, dated, chained to the one before it by hash and sealed by its own; the gate checks the chain and every earlier version git holds on every build (rule `gate.ledger-append-only`), so an edit or a removal fails the build. An override waives the findings in its scope until it expires; an eye entry signs one render, by that picture's hash. The file is `jarvis-app/src/catalog/dave-ledger.jsonl`; the only way to write it is `node tools/dave-ledger.mjs`, with Dave's own words and who relayed them.", "",
    "What the chain proves: nothing written was changed or taken out. What it cannot prove: that Dave said it. Each entry names who relayed his words, and the commit that adds it names who added it.", "",
    `Ledger: ${entries.length} ${entries.length === 1 ? "entry" : "entries"}, chain ${gate ? (gate.ledger.trusted ? "holds" : "BROKEN: no override is honoured") : "not checked"}.`, "",
    "| # | Date | Kind | Rule | Scope or Render | Until | Words | Relayed By |", "|---|---|---|---|---|---|---|---|"];
  for (const e of entries) O.push(`| ${e.seq} | ${e.date} | ${e.kind} | ${e.rule ?? ""} | ${md(e.scope ?? e.target ?? "")} | ${e.expires ?? ""} | ${md(e.words)} | ${e.via ?? e.by} |`);
  const waived = (gate?.rules ?? []).flatMap((r) => r.waived.map((w) => ({ ...w, rule: r.id })));
  O.push("", `## In Force This Run (${waived.length})`, "", waived.length ? waived.map((w) => `- \`${w.rule}\` on ${w.target}: entry ${w.seq}, ${w.date}${w.expires ? `, until ${w.expires}` : ""}. Waived: ${md(w.findings.join("; "))}`).join("\n") : "None. Every rule the gate enforces held without one.");
  writeFileSync(join(OUT, "OVERRIDES.md"), O.join("\n") + "\n");
}
console.log(`book printed: ${RULES.length} rules (gate ${gate ? (gate.passed ? "passed" : "REFUSED") : "gave no answer"}), ${SURFACES.length} surfaces, ${PIECES.length} pieces, ${NEEDS_DAVE.length} picks, ${tokens.length} kit names`);
