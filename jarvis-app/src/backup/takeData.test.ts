import { describe, expect, it } from "vitest";
import { NOT_IN_THE_FILE, TAKE_ORDER, takeDataDoc } from "./takeData";
import type { BackupBundle } from "./BackupService";
import { buildExport } from "../notes/exportDoc";

// TAKE YOUR DATA (Dave's ruling, adopted 26 December 2026, relayed by Alfred: "one readable export (diary record, tasks, calendar, corrections,
// confirmed preferences, in that order, one openable file, stating its date and what it does not contain)").
const AREA = "11111111-1111-4111-8111-111111111111";
const bundle = (): BackupBundle => ({ app: "jarvis", version: 2, exportedAt: "2026-01-02T15:30:00.000Z", items: [
  { entityType: "category", id: AREA, data: { name: "Family" } },
  { entityType: "note", id: "33333333-3333-4333-8333-333333333333", data: { title: "Trip", category: "", connections: [], blocks: [{ id: "b", type: "text", text: "Pack the tent" }] } as never },
  { entityType: "strand", id: "44444444-4444-4444-8444-444444444441", data: { text: "Trains before work", source: "told", status: "active" } as never },
  { entityType: "strand", id: "44444444-4444-4444-8444-444444444442", data: { text: "Often skips Friday", source: "watched", status: "active" } as never },
  { entityType: "strand", id: "44444444-4444-4444-8444-444444444443", data: { text: "Plans the week on Sunday", source: "watched", confirmedFrom: "planning", status: "active" } as never },
  { entityType: "learned_rule", id: "55555555-5555-4555-8555-555555555555", data: { text: "Calls are tasks, never events" } as never },
  { entityType: "event", id: "66666666-6666-4666-8666-666666666662", data: { title: "Dinner With Marco", date: "2026-01-09", start: "19:00" } as never },
  { entityType: "event", id: "66666666-6666-4666-8666-666666666661", data: { title: "Dentist", date: "2026-01-05", start: "09:00" } as never },
  { entityType: "task", id: "22222222-2222-4222-8222-222222222222", data: { text: "Call the Dentist", done: false, due: "2026-01-05", category: AREA } as never },
  { entityType: "chat_message", id: "77777777-7777-4777-8777-777777777772", data: { role: "jarvis", text: "Saved: Dinner With Marco", ts: "2026-01-01T18:01:00.000Z", receipt: true } as never },
  { entityType: "chat_message", id: "77777777-7777-4777-8777-777777777771", data: { role: "user", text: "Dinner with Marco Friday at 7", ts: "2026-01-01T18:00:00.000Z" } as never },
] });
const words = (doc: unknown): string[] => { const out: string[] = []; const walk = (n: { text?: string; content?: unknown[] }) => { if (typeof n.text === "string") out.push(n.text); (n.content ?? []).forEach((c) => walk(c as never)); }; walk(doc as never); return out; };

describe("Take Your Data", () => {
  it("opens by saying when it was taken, what is in it and what is not", () => {
    const text = words(takeDataDoc(bundle(), new Date(2026, 0, 2, 9, 5)).doc);
    expect(text[0]).toBe("Taken on Friday, January 2, 2026 at 9:05 AM.");
    const inFile = text.indexOf("In This File"), notIn = text.indexOf("Not in This File");
    expect(inFile).toBeGreaterThan(0);
    expect(notIn).toBeGreaterThan(inFile);
    for (const l of NOT_IN_THE_FILE) expect(text).toContain(l);
    // Every line of what is not in it is said before the first record.
    expect(text.indexOf(NOT_IN_THE_FILE[NOT_IN_THE_FILE.length - 1]!)).toBeLessThan(text.findIndex((t) => t.startsWith("Diary Record (")));
  });

  it("puts his five first, in his order, and counts each honestly", () => {
    const taken = takeDataDoc(bundle());
    expect(taken.sections.slice(0, 5)).toEqual([
      { title: "Diary Record", count: 2 }, { title: "Tasks", count: 1 }, { title: "Calendar", count: 2 }, { title: "Corrections", count: 1 }, { title: "Confirmed Preferences", count: 3 },
    ]);
    expect(taken.sections.slice(0, 5).map((s) => s.title)).toEqual([...TAKE_ORDER]);
    const text = words(taken.doc);
    const at = (head: string) => text.findIndex((t) => t.startsWith(head + " ("));
    const order = TAKE_ORDER.map(at);
    expect(order.every((n) => n > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Everything else he keeps comes after the five, so nothing of his is left behind.
    expect(at("Notes")).toBeGreaterThan(order[4]!);
    expect(taken.count).toBe(11);
  });

  it("a section with nothing in it is still named, with a zero", () => {
    const b = bundle(); b.items = b.items.filter((it) => it.entityType !== "learned_rule");
    const text = words(takeDataDoc(b).doc);
    expect(text).toContain("Corrections: 0");
    expect(text[text.indexOf("Corrections (0)") + 1]).toBe("Nothing here yet.");
  });

  it("the diary is the conversation in time order, by day, saying who spoke and what was done", () => {
    const text = words(takeDataDoc(bundle()).doc);
    const you = text.findIndex((t) => /You: Dinner with Marco Friday at 7$/.test(t)), done = text.findIndex((t) => /Done: Saved: Dinner With Marco$/.test(t));
    expect(you).toBeGreaterThan(0);
    expect(done).toBe(you + 1);
    expect(text[you - 1]).toMatch(/^\w+day, \w+ \d+, 2026$/);
  });

  it("the calendar is soonest first, and every preference he confirmed is under Confirmed Preferences", () => {
    const text = words(takeDataDoc(bundle()).doc);
    expect(text.indexOf("Dentist")).toBeLessThan(text.indexOf("Dinner With Marco"));
    const prefs = text.findIndex((t) => t.startsWith("Confirmed Preferences (")), other = text.findIndex((t, i) => i > prefs && /\(\d+\)$/.test(t));
    // Told, asked, or noticed and confirmed by his tap: the three ways a preference is ever stored, and all three are his.
    for (const p of ["Trains before work", "Plans the week on Sunday", "Often skips Friday"]) expect(text.slice(prefs, other)).toContain(p);
  });

  it("writes no id, and is one real PDF", async () => {
    const taken = takeDataDoc(bundle());
    expect(JSON.stringify(taken.doc)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    const pdf = await buildExport("pdf", { doc: taken.doc, title: "Your HAiGEN Data", includeTitle: true, images: [], attachmentNames: [] });
    expect(pdf.type).toBe("application/pdf");
    expect(pdf.size).toBeGreaterThan(1000);
  });
});
