// LAW, step 3: the catalog before the pages.
//
// The catalog (every rule in STYLING_CATALOG_V3 and the RULEBOOK) and the
// page list (every place the code draws a page or a sheet) are committed as
// data, held to the repo both ways, and laid over each other: every rule
// governs some page, every page is governed, every rule says which checks
// cite it. A rule with no check is not hidden; it is counted.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { buildCatalog, type Catalog } from "./build";
import { codePages, type CodePage } from "./pages";
import { repoCatalog, REPO } from "./repo";
import { UNIVERSAL, BY_AREA } from "./areas";
import { checkAssignments, checkHeld, diffPages, governing, type Held } from "./coverage";
import { existsSync } from "node:fs";

const committedCatalog: Catalog = JSON.parse(readFileSync(join(REPO, "haigen/catalog/catalog.json"), "utf8"));
const committedPages: CodePage[] = JSON.parse(readFileSync(join(REPO, "haigen/catalog/pages.json"), "utf8"));
const HELD: Record<string, Held> = JSON.parse(readFileSync(join(REPO, "haigen/catalog/heldBy.json"), "utf8")).rules;
const readRepo = (p: string) => (existsSync(join(REPO, p)) ? readFileSync(join(REPO, p), "utf8") : null);
const REBUILD = "run: node --experimental-strip-types --no-warnings tools/build-catalog.ts";

describe("LAW: the catalog before the pages", () => {
  it(`the committed catalog is the catalog the sources and checks make now (${REBUILD})`, () => {
    expect(repoCatalog()).toEqual(committedCatalog);
  });

  it("the committed page list is every page the code draws, and nothing the code no longer draws", () => {
    expect(diffPages(committedPages, codePages(REPO))).toEqual([]);
  });

  it("every rule governs a page, every assignment names a real rule, every area has pages", () => {
    expect(checkAssignments(committedCatalog, UNIVERSAL, BY_AREA, committedPages)).toEqual([]);
  });

  it("every page is governed by the universal rules and its area's own", () => {
    for (const p of committedPages) expect(governing(p, UNIVERSAL, BY_AREA).length).toBeGreaterThanOrEqual(UNIVERSAL.length);
    const email = committedPages.find((p) => p.id === "kind:email/EmailFlow.compose")!;
    expect(governing(email, UNIVERSAL, BY_AREA)).toEqual(expect.arrayContaining(["§AM", "V", "W", "§AI"]));
  });

  it("the one duplicated id in the catalog source is known, kept apart by line, and on the needs list", () => {
    // Two different sections are both headed §AT (the light-mode flip, and Feedback Style). Not renumbered here:
    // the catalog is Dave's document. Both are kept, keyed by line, until he or Alfred renumbers one.
    expect(committedCatalog.duplicateIds).toEqual(["§AT"]);
    expect(committedCatalog.rules.filter((r) => r.id === "§AT").map((r) => r.key)).toHaveLength(2);
  });

  it("the rules no check cites are counted, not hidden", () => {
    const uncited = committedCatalog.rules.filter((r) => !r.citedBy.length).map((r) => r.key);
    // The core row rules are cited by checks; this is the floor, it may only grow.
    for (const k of ["§AK", "§AL", "§AM", "R1", "R2", "R3", "H2"]) expect(uncited).not.toContain(k);
    expect(uncited.length).toBeLessThan(committedCatalog.rules.length);
  });

  it("every rule is accounted for: cited by a check, held by a JARVIS test that is still there, or a stated reason", () => {
    expect(checkHeld(committedCatalog, HELD, readRepo)).toEqual([]);
  });

  // ── proofs: each hold, shown failing on a planted violation ──

  it("PROOF: a rule nobody accounts for, a held test that was renamed, and a reasonless supersession are caught", () => {
    const k = committedCatalog.rules.find((r) => !r.citedBy.length && HELD[r.key]?.status === "held-elsewhere")!.key;
    const t = HELD[k]!.heldBy![0]!;
    const renamed = { ...HELD, [k]: { ...HELD[k]!, heldBy: [{ ...t, test: `${t.test} (renamed)` }] } };
    expect(checkHeld(committedCatalog, renamed, readRepo).map((g) => `${g.law}:${g.id}`)).toContain(`held-test-missing:${k}`);
    const { [k]: _gone, ...without } = HELD;
    expect(checkHeld(committedCatalog, without, readRepo).map((g) => `${g.law}:${g.id}`)).toContain(`rule-unaccounted:${k}`);
    const sup = Object.keys(HELD).find((x) => HELD[x]!.status === "superseded")!;
    const bare = { ...HELD, [sup]: { status: "superseded" as const } };
    const c = { ...committedCatalog, rules: committedCatalog.rules.map((r) => (r.key === sup ? { ...r, citedBy: [] } : r)) };
    expect(checkHeld(c, bare, readRepo).map((g) => `${g.law}:${g.id}`)).toContain(`held-reason-missing:${sup}`);
  });

  it("PROOF: a section added to the catalog without a rebuild is caught", () => {
    const read = (p: string) => readFileSync(join(REPO, p), "utf8");
    const [cat, book] = committedCatalog.sources as [Catalog["sources"][0], Catalog["sources"][0]];
    const planted = read(cat.path) + "\n## §ZZ. A rule nobody rebuilt for\n";
    const rebuilt = buildCatalog(cat.path, planted, book.path, read(book.path), []);
    expect(rebuilt.sources[0]?.sha256).not.toEqual(cat.sha256);
    expect(rebuilt.rules.map((r) => r.key)).toContain("§ZZ");
  });

  it("PROOF: a page the code draws but the list lacks, and a listed page the code dropped, are both caught", () => {
    const code = codePages(REPO);
    const extra: CodePage = { id: "sheet:today/NewSheet", kind: "sheet", area: "today", name: "NewSheet", file: "jarvis-app/src/today/NewSheet.tsx" };
    const gaps = diffPages(committedPages.slice(1), [...code, extra]);
    expect(gaps.map((g) => g.law)).toEqual(expect.arrayContaining(["page-missing"]));
    expect(gaps.some((g) => g.id === extra.id)).toBe(true);
    expect(diffPages([...committedPages, extra], code).some((g) => g.law === "page-stale" && g.id === extra.id)).toBe(true);
  });

  it("PROOF: an assignment to a rule that does not exist, a rule that governs nothing, and an area with no pages are caught", () => {
    const bad = { ...BY_AREA, today: { rules: [...(BY_AREA.today?.rules ?? []), "§QQ"] }, ghosts: { rules: ["P"] } };
    const less = UNIVERSAL.filter((k) => k !== "§AZ");
    const laws = checkAssignments(committedCatalog, less, bad, committedPages).map((g) => `${g.law}:${g.id}`);
    expect(laws).toEqual(expect.arrayContaining(["rule-unknown:today:§QQ", "rule-unassigned:§AZ", "area-stale:ghosts"]));
  });

  it("PROOF: two sections sharing an id are kept apart, never merged into one", () => {
    const c = buildCatalog("c.md", "## §ZZ. One\n\n## §ZZ. Two\n", "r.md", "", []);
    expect(c.duplicateIds).toEqual(["§ZZ"]);
    expect(c.rules.map((r) => r.key)).toEqual(["§ZZ@1", "§ZZ@3"]);
  });

  it("PROOF: a citation is read as the catalog writes it, not as any short token", () => {
    const c = buildCatalog("c.md", "## L3. Daylight\n", "r.md", "", [
      { path: "a.test.ts", text: 'bill("L3", ...)  // L3: A PROMISE IS NOT DECORATION' },
      { path: "b.test.ts", text: "// catalog L3: the light ramp" },
    ]);
    expect(c.rules[0]?.citedBy).toEqual(["b.test.ts"]);
  });
});
