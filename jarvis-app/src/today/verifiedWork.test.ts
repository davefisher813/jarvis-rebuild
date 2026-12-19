// WHILE YOU WERE AWAY, AS PROOF (the agent layer, Phase 4). The newest check of a track decides; one row per piece of work; only
// reached checks are proof; and a database without the agent layer draws nothing.
import { describe, it, expect } from "vitest";
import { proofRows, readProof, type ProofClient, type StageRow } from "./verifiedWork";

const row = (over: Partial<StageRow>): StageRow => ({ work_item_id: "w1", track: "software", stage: "verified", outcome: "reached", actor_display: "Alfred", created_at: "2026-12-19T10:00:00Z", ...over });
const titles = new Map([["w1", "The agenda page"], ["w2", "Dentist on Friday"]]);

describe("proof rows", () => {
  it("one row per piece of work, newest first, saying who checked it", () => {
    const rows = proofRows([
      row({}),
      row({ work_item_id: "w2", track: "schedule", stage: "read_back", actor_display: "Astra", created_at: "2026-12-19T11:00:00Z" }),
    ], titles);
    expect(rows).toEqual([
      { id: "w2", title: "Dentist on Friday", facts: ["Checked by Astra"] },
      { id: "w1", title: "The agenda page", facts: ["Verified by Alfred"] },
    ]);
  });

  it("a later failed check takes the proof away; an earlier one does not", () => {
    expect(proofRows([row({}), row({ outcome: "failed", created_at: "2026-12-19T12:00:00Z" })], titles)).toEqual([]);
    expect(proofRows([row({ outcome: "failed", created_at: "2026-12-19T09:00:00Z" }), row({})], titles)).toHaveLength(1);
  });

  it("work it cannot name is not drawn", () => {
    expect(proofRows([row({ work_item_id: "gone" })], titles)).toEqual([]);
  });
});

function client(stages: { data: unknown; error: unknown }, items: { data: unknown; error: unknown }): ProofClient & { asked: string[] } {
  const asked: string[] = [];
  const chain = (r: { data: unknown; error: unknown }) => {
    const p = Promise.resolve(r);
    const c: Record<string, unknown> = { then: p.then.bind(p) };
    for (const m of ["select", "in", "gte", "order", "limit"]) c[m] = (...a: unknown[]) => { asked.push(`${m}:${JSON.stringify(a)}`); return c; };
    return c;
  };
  return { asked, from: (t: string) => { asked.push(`from:${t}`); return chain(t === "work_stage" ? stages : items) as never; } };
}

describe("reading the proof", () => {
  it("asks for the last day's checks and the work's titles", async () => {
    const c = client({ data: [row({})], error: null }, { data: [{ id: "w1", title: "The agenda page" }], error: null });
    const now = Date.parse("2026-12-19T12:00:00Z");
    expect(await readProof(c, now)).toEqual([{ id: "w1", title: "The agenda page", facts: ["Verified by Alfred"] }]);
    expect(c.asked).toContain(`in:${JSON.stringify(["stage", ["verified", "read_back"]])}`);
    expect(c.asked).toContain(`gte:${JSON.stringify(["created_at", "2026-12-18T12:00:00.000Z"])}`);
  });

  it("a database without the agent layer answers an error, and nothing is drawn", async () => {
    const c = client({ data: null, error: { message: "relation work_stage does not exist" } }, { data: [], error: null });
    expect(await readProof(c, Date.now())).toEqual([]);
    expect(c.asked).not.toContain("from:work_item");
  });
});
