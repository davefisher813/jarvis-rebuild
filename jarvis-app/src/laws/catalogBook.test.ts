// LAW: THE BOOK IS WHOLE (Dave's order, 2026-12-14: "every catalog entry carries a real, full-fidelity render"; "statuses generated from
// the code"). Every surface, in every state the book names, in both themes, has a render on file in docs/catalog; every pick points at a
// state the book names; the printed ledger lists every surface. A surface added to the book without being rendered, or a ledger not
// re-printed after it, fails here. Re-render and re-print with `npm run catalog`.
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SURFACES, PIECES, NEEDS_DAVE, isNamedState } from "../catalog/catalogSpec";
import { RULES } from "../catalog/rulesSpec";

const BOOK = join(process.cwd(), "..", "docs", "catalog");

describe("LAW: the catalog book is whole", () => {
  const manifest = JSON.parse(readFileSync(join(BOOK, "renders.json"), "utf8")).renders as Record<string, { file: string }>;

  it("every surface, state and theme has a real render on file", () => {
    const missing: string[] = [];
    for (const s of SURFACES) for (const st of s.states) for (const t of ["dark", "light"]) {
      const m = manifest[`${s.id}--${st.id}--${t}`];
      if (!m || !existsSync(join(BOOK, m.file))) missing.push(`${s.id}--${st.id}--${t}`);
    }
    for (const p of PIECES) for (const t of ["dark", "light"]) {
      const m = manifest[`piece--${p.id}--${t}`];
      if (!m || !existsSync(join(BOOK, m.file))) missing.push(`piece--${p.id}--${t}`);
    }
    expect(missing).toEqual([]);
  });

  it("every pick points at a state the book names, and offers at least two choices", () => {
    for (const p of NEEDS_DAVE) {
      expect(p.choices.length, p.id).toBeGreaterThanOrEqual(2);
      for (const x of p.see) expect(isNamedState(x.surface, x.state), `${p.id}: ${x.surface} ${x.state}`).toBe(true);
    }
  });

  it("the printed ledger and board list every surface", () => {
    const ledger = readFileSync(join(BOOK, "LEDGER.md"), "utf8");
    const board = readFileSync(join(BOOK, "board.html"), "utf8");
    for (const s of SURFACES) {
      expect(ledger.includes(`(surfaces/${s.id}.md)`), s.id).toBe(true);
      expect(board.includes(`id="${s.id}"`), s.id).toBe(true);
      expect(existsSync(join(BOOK, "surfaces", s.id + ".md")), s.id).toBe(true);
    }
  });

  it("the printed rules list every rule, and every rule marked unenforced is printed under UNENFORCED, in plain sight", () => {
    const rules = readFileSync(join(BOOK, "RULES.md"), "utf8");
    const head = rules.indexOf("## UNENFORCED"), body = rules.indexOf("## Every Rule");
    expect(head, "the UNENFORCED section").toBeGreaterThan(0);
    const unenforced = rules.slice(head, body);
    for (const r of RULES as readonly { id: string; unenforced?: string }[]) {
      expect(rules.includes(`(\`${r.id}\`)`), r.id).toBe(true);
      if (r.unenforced) expect(unenforced.includes(`\`${r.id}\``), `${r.id} is marked unenforced and not printed as such`).toBe(true);
    }
    expect(existsSync(join(BOOK, "OVERRIDES.md")), "Dave's ledger, printed").toBe(true);
  });
});
