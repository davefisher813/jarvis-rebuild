// Step 3: THE CATALOG BEFORE THE PAGES.
//
// Reads the catalog's two authorities (jarvis-app/STYLING_CATALOG_V3.md, its
// lettered sections; qa/findings/RULEBOOK.md, its numbered rules) and the
// laws that enforce them (jarvis-app/src/laws, haigen), and returns one
// catalog: every rule, where it is written, what it supersedes, and which law
// files cite it. Pure: the law test calls it on the repo and compares it with
// the committed catalog.json, so a rule added to the catalog without the
// catalog being rebuilt fails the build.

import { createHash } from "node:crypto";

export interface CatalogRule {
  /** The id as the source writes it: "§AK", "H2", "BP3", "R1". */
  id: string;
  /** A unique key: the id, or the id and its line when two sections share one. */
  key: string;
  title: string;
  source: "catalog" | "rulebook";
  /** The heading or rule line, as written. */
  at: string;
  /** Other ids this rule names in its own heading (an R rule's catalog section, a "supersedes" clause). */
  names: string[];
  /** Ids the heading says it supersedes, in whole or in part. */
  supersedes: string[];
  /**
   * Checks that cite this rule (by its id or an id it names). A citation is
   * evidence a check was written for the rule, not proof the check covers all
   * of it: the coverage law reads it as "someone wrote a check", no more.
   */
  citedBy: string[];
}

export interface Catalog {
  sources: { path: string; sha256: string }[];
  rules: CatalogRule[];
  /** Ids that more than one catalog section uses. A finding, not a fix. */
  duplicateIds: string[];
}

export interface LawFile {
  path: string;
  text: string;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

// "## §AK. One Grey..." / "## H2. Title Case..." / "## BP1. The Honesty Pass..."
const SECTION = /^## (§?[A-Z]{1,2}[0-9]?)\. (.+)$/;
// "- **R1 One grey per row (§AK V5.2).** ..." / "- **R4 (F1).** ..."
const RULE = /^- \*\*(R[0-9]+)\b(.*?)\*\*/;
const ID_TOKEN = /§[A-Z]{1,2}\b|\b[A-Z][0-9]\b(?!\.\d)|\bBP[0-9]\b/g;

function supersededIn(title: string): string[] {
  const m = /supersedes ([^)]*)/i.exec(title);
  if (!m) return [];
  return [...((m[1] ?? "").match(/§[A-Z]{1,2}\b/g) ?? [])];
}

export function buildCatalog(catalogPath: string, catalogText: string, rulebookPath: string, rulebookText: string, laws: LawFile[]): Catalog {
  const rules: CatalogRule[] = [];
  const seen = new Map<string, number>();

  catalogText.split(/\r?\n/).forEach((line, i) => {
    const m = SECTION.exec(line);
    if (!m) return;
    const id = m[1] ?? "";
    seen.set(id, (seen.get(id) ?? 0) + 1);
    const title = (m[2] ?? "").trim();
    rules.push({ id, key: id, title, source: "catalog", at: line, names: [], supersedes: supersededIn(title), citedBy: [], line: i + 1 } as CatalogRule & { line: number });
  });

  rulebookText.split(/\r?\n/).forEach((line) => {
    const m = RULE.exec(line);
    if (!m) return;
    const id = m[1] ?? "";
    const rest = (m[2] ?? "").trim();
    const names = [...new Set(rest.match(ID_TOKEN) ?? [])].filter((n) => n !== id);
    const after = line.slice(m[0].length).trim();
    const title = rest.replace(/\s*\([^)]*\)\.?$/, "").replace(/\.$/, "") || (names.length ? names.join(", ") : (after.split(/[.(]/)[0] ?? "").trim());
    rules.push({ id, key: id, title, source: "rulebook", at: line, names, supersedes: [], citedBy: [] });
  });

  const duplicateIds = [...seen].filter(([, n]) => n > 1).map(([id]) => id).sort();
  for (const r of rules as (CatalogRule & { line?: number })[]) {
    if (duplicateIds.includes(r.id) && r.line) r.key = `${r.id}@${r.line}`;
    delete r.line;
  }

  // A check cites a rule when its text carries the rule's id as a token, or an id the rule names.
  const cites = (text: string, id: string) => {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = id.startsWith("§") ? new RegExp(`${esc}(?![A-Za-z0-9])`) : new RegExp(`(?<![A-Za-z0-9§#-])${esc}(?![A-Za-z0-9])`);
    return re.test(text);
  };
  for (const r of rules) {
    // Short ids collide with other numbering in the code ("L3: A PROMISE" in laws.test.ts is that file's own list;
    // "R1" is also one of Dave's pick codes), so a section without a § is found only written as the catalog's
    // ("catalog L3", "§L3"), and a rulebook rule as the rulebook's ("RULEBOOK R1", "rule R1") or by the section or
    // F-rule it names (§AK, F3), which are unambiguous.
    const forms = (id: string) =>
      id.startsWith("§") || /^F[0-9]$/.test(id) ? [id] : r.source === "rulebook" && id === r.id ? [`RULEBOOK ${id}`, `rule ${id}`] : [`catalog ${id}`, `§${id}`];
    const ids = [r.id, ...r.names].flatMap(forms);
    r.citedBy = laws.filter((l) => ids.some((id) => cites(l.text, id))).map((l) => l.path).sort();
  }

  return {
    sources: [
      { path: catalogPath, sha256: sha(catalogText) },
      { path: rulebookPath, sha256: sha(rulebookText) },
    ],
    rules,
    duplicateIds,
  };
}
