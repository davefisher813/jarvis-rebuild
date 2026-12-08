// The coverage holds. Pure, so each can be proven on a planted violation.
import type { Catalog } from "./build";
import type { CodePage } from "./pages";
import type { AreaRule } from "./areas";

export interface Gap {
  law: "page-missing" | "page-stale" | "rule-unknown" | "rule-unassigned" | "area-stale" | "page-ungoverned";
  id: string;
  detail: string;
}

/** The committed page list against the code, both ways. */
export function diffPages(committed: CodePage[], code: CodePage[]): Gap[] {
  const have = new Set(committed.map((p) => p.id));
  const live = new Set(code.map((p) => p.id));
  return [
    ...code.filter((p) => !have.has(p.id)).map((p) => ({ law: "page-missing" as const, id: p.id, detail: `${p.file} draws it; pages.json does not list it` })),
    ...committed.filter((p) => !live.has(p.id)).map((p) => ({ law: "page-stale" as const, id: p.id, detail: `listed, but ${p.file} no longer draws it` })),
  ];
}

/** Every rule governs something, every assignment names a rule, every area has pages, every page is governed. */
export function checkAssignments(catalog: Catalog, universal: readonly string[], byArea: Record<string, AreaRule>, pages: CodePage[]): Gap[] {
  const out: Gap[] = [];
  const keys = new Set(catalog.rules.map((r) => r.key));
  const assigned = new Set<string>(universal);
  for (const k of universal) if (!keys.has(k)) out.push({ law: "rule-unknown", id: k, detail: "UNIVERSAL names a rule the catalog does not have" });
  const areas = new Set(pages.map((p) => p.area));
  for (const [area, a] of Object.entries(byArea)) {
    if (!areas.has(area)) out.push({ law: "area-stale", id: area, detail: "BY_AREA names an area with no pages" });
    for (const k of a.rules) {
      assigned.add(k);
      if (!keys.has(k)) out.push({ law: "rule-unknown", id: `${area}:${k}`, detail: "BY_AREA names a rule the catalog does not have" });
    }
  }
  for (const k of keys) if (!assigned.has(k)) out.push({ law: "rule-unassigned", id: k, detail: "a catalog rule that governs no page: assign it, or say why it is not a page rule" });
  if (!universal.length) for (const p of pages) if (!byArea[p.area]?.rules.length) out.push({ law: "page-ungoverned", id: p.id, detail: "no rule governs this page" });
  return out;
}

/** The rules that govern one page. */
export function governing(page: CodePage, universal: readonly string[], byArea: Record<string, AreaRule>): string[] {
  return [...universal, ...(byArea[page.area]?.rules ?? [])];
}
