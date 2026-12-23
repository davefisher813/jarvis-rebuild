import { describe, expect, it } from "vitest";
import { readableDoc } from "./readable";
import type { BackupBundle } from "./BackupService";
import { buildExport } from "../notes/exportDoc";

// fine:58 "Human-readable PDF and JSON": every record in words, a link said by the name of what it links to.
const bundle: BackupBundle = { app: "jarvis", version: 2, exportedAt: "2026-01-02T00:00:00.000Z", items: [
  { entityType: "category", id: "11111111-1111-4111-8111-111111111111", data: { name: "Family" } },
  { entityType: "task", id: "22222222-2222-4222-8222-222222222222", data: { text: "Call the Dentist", done: false, due: "2026-01-05", category: "11111111-1111-4111-8111-111111111111" } },
  { entityType: "note", id: "33333333-3333-4333-8333-333333333333", data: { title: "Trip", category: "", connections: [], blocks: [{ id: "b", type: "text", text: "Pack the tent" }] } as never },
] };

describe("the readable copy", () => {
  it("names the kind, the record, its date and its area, and no id", () => {
    const all = JSON.stringify(readableDoc(bundle));
    for (const w of ["Tasks (1)", "Call the Dentist", "Due: Jan 5, 2026", "Category: Family", "Notes (1)", "Pack the tent"]) expect(all).toContain(w);
    expect(all).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });
  it("is a real PDF", async () => {
    const pdf = await buildExport("pdf", { doc: readableDoc(bundle), title: "Everything in HAiGEN", includeTitle: true, images: [], attachmentNames: [] });
    expect(pdf.type).toBe("application/pdf");
    expect(pdf.size).toBeGreaterThan(1000);
  });
});
