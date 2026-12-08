// The full page list, read from the code. Every place the app draws a page or a
// sheet is named here, so the coverage law can hold the page list in
// pages.json to the code both ways: nothing drawn is missing from the list,
// and nothing in the list is gone from the code.
//
// What counts as a page, by where the code declares it:
//   tab        a destination in shell/destinations.tsx (the bar and More)
//   more       a MoreRoute in more/MorePage.tsx (the settings pages)
//   flow       a *Flow.tsx module (an area's own navigator)
//   screen     a component under a screens/ folder
//   kind       a `kind: "..."` member of a flow's `type Screen` union
//   key        a member of a flow's string union of screens (Notes, Health)
//   sheet      a non-test .tsx that draws a sheet (FormSheet, Sheet, .sheet)

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export type PageKind = "tab" | "more" | "flow" | "screen" | "kind" | "key" | "sheet";

export interface CodePage {
  /** Unique: "<kind>:<area>/<name>". */
  id: string;
  kind: PageKind;
  /** The top folder under jarvis-app/src it lives in. */
  area: string;
  name: string;
  /** The file that declares it, from the repo root. */
  file: string;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const isTest = (p: string) => /\.(test|catalog\.test)\.tsx?$/.test(p) || /\/(bench|testpanel)\//.test(p) || /testMain\.tsx$/.test(p);

/** The union body that follows `type <Name> =` up to the first `;` at depth 0. */
function unionBody(raw: string, name: string): string | null {
  // Comments first: a comment inside a union ("(migration 0059); Undo ...") would end it early.
  const text = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const m = new RegExp(`type ${name}\\s*=`).exec(text);
  if (!m) return null;
  let depth = 0;
  for (let i = m.index + m[0].length; i < text.length; i++) {
    const c = text[i];
    if (c === "{" || c === "(" || c === "<") depth++;
    else if (c === "}" || c === ")" || c === ">") depth--;
    else if (c === ";" && depth === 0) return text.slice(m.index + m[0].length, i);
  }
  return null;
}

export function codePages(repo: string): CodePage[] {
  const src = join(repo, "jarvis-app/src");
  const rel = (p: string) => relative(repo, p);
  const areaOf = (p: string) => relative(src, p).split("/")[0] ?? "";
  const pages: CodePage[] = [];
  const add = (kind: PageKind, area: string, name: string, file: string) => pages.push({ id: `${kind}:${area}/${name}`, kind, area, name, file });

  const dest = join(src, "shell/destinations.tsx");
  for (const m of readFileSync(dest, "utf8").matchAll(/\{ key: "([a-z]+)", label:/g)) add("tab", "shell", m[1] ?? "", rel(dest));

  const more = join(src, "more/MorePage.tsx");
  const moreBody = unionBody(readFileSync(more, "utf8"), "MoreRoute") ?? "";
  for (const m of moreBody.matchAll(/"([a-z]+)"/g)) add("more", "more", m[1] ?? "", rel(more));

  const files = walk(src).filter((p) => p.endsWith(".tsx") && !isTest(p));
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    const area = areaOf(f);
    const base = f.split("/").pop()!.replace(/\.tsx$/, "");
    if (/Flow$/.test(base)) add("flow", area, base, rel(f));
    if (/\/screens\//.test(f)) add("screen", area, base, rel(f));
    for (const union of ["Screen", "ScreenKey"]) {
      const body = unionBody(text, union);
      if (!body) continue;
      const kinds = [...body.matchAll(/kind: "([A-Za-z]+)"/g)].map((m) => m[1] ?? "");
      if (kinds.length) for (const k of new Set(kinds)) add("kind", area, `${base}.${k}`, rel(f));
      else for (const m of new Set([...body.matchAll(/"([A-Za-z]+)"/g)].map((x) => x[1] ?? ""))) add("key", area, `${base}.${m}`, rel(f));
    }
    if (/<FormSheet\b|<Sheet\b|className="[^"]*\bsheet\b/.test(text)) add("sheet", area, base, rel(f));
  }

  const seen = new Set<string>();
  return pages
    .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
    .sort((a, b) => a.id.localeCompare(b.id));
}
