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

  // Line 32 of his 34 (27 December 2026): what he did to a message is his data, and it is said beside the message it was done to.
  describe("his marks on a message", () => {
    const REPLIED = "77777777-7777-4777-8777-777777777771";
    const marked = (): BackupBundle => {
      const b = bundle();
      b.items.push(
        { entityType: "chat_message", id: "77777777-7777-4777-8777-777777777773", data: { role: "jarvis", text: "Seven works. Where?", ts: "2026-01-01T18:02:00.000Z", star: "2026-01-01T18:10:00.000Z", pin: "2026-01-01T18:11:00.000Z", react: ["👍", "❤️"] } as never },
        { entityType: "chat_message", id: "77777777-7777-4777-8777-777777777774", data: { role: "user", text: "At Lupa", ts: "2026-01-01T18:03:00.000Z", edited: "2026-01-01T18:04:00.000Z", star: "2026-01-01T18:20:00.000Z", reply: { id: REPLIED, role: "jarvis", text: "Seven works. Where?" } } as never },
        { entityType: "chat_message", id: "77777777-7777-4777-8777-777777777775", data: { role: "user", text: "Flight lands at noon", ts: "2026-01-01T18:05:00.000Z", fwd: true, react: ["🦄"] } as never },
      );
      return b;
    };

    it("says each mark in words under the message it belongs to, and nothing under a message he left alone", () => {
      const text = words(takeDataDoc(marked()).doc);
      const after = (re: RegExp, n = 1) => text[text.findIndex((t) => re.test(t)) + n];
      // The file's type has no emoji: a reaction is named, and one it does not know is still said.
      expect(after(/^\d+:\d\d [AP]M {2}HAiGEN: Seven works\. Where\?$/)).toBe("Starred · Pinned to the Top · You Reacted: Thumbs Up, Heart");
      expect(after(/^\d+:\d\d [AP]M {2}You: At Lupa$/)).toBe('In Reply to HAiGEN: "Seven works. Where?"');
      expect(after(/^\d+:\d\d [AP]M {2}You: At Lupa$/, 2)).toMatch(/^Starred · Edited on \w+day, \w+ \d+, 20\d\d at \d+:\d\d [AP]M$/);
      expect(after(/You: Flight lands at noon$/)).toBe("You Reacted: A Reaction · Forwarded From Another Conversation");
      // Untouched: the next line after his first message is the receipt, as before.
      expect(after(/You: Dinner with Marco Friday at 7$/)).toMatch(/Done: Saved: Dinner With Marco$/);
      expect(JSON.stringify(takeDataDoc(marked()).doc)).not.toMatch(/👍|❤|🦄/u);
    });

    it("lists every starred message once, the newest star first, at the head of the diary", () => {
      const taken = takeDataDoc(marked());
      const text = words(taken.doc);
      const head = text.indexOf("Starred Messages (2)");
      expect(head).toBe(text.findIndex((t) => t.startsWith("Diary Record (")) + 1);
      expect(text[head + 1]).toMatch(/ at \d+:\d\d [AP]M {2}You: At Lupa$/);
      expect(text[head + 2]).toMatch(/ at \d+:\d\d [AP]M {2}HAiGEN: Seven works\. Where\?$/);
      // The five sections and their order did not move, and the marks are no record of their own.
      expect(taken.sections.slice(0, 5).map((s) => s.title)).toEqual([...TAKE_ORDER]);
      expect(taken.sections[0]).toEqual({ title: "Diary Record", count: 5 });
      expect(taken.count).toBe(14);
    });

    it("with nothing starred there is no Starred Messages list, and a bare receipt never wears a mark", () => {
      const b = bundle();
      (b.items.find((it) => (it.data as { receipt?: boolean }).receipt)!.data as Record<string, unknown>).star = "2026-01-01T18:30:00.000Z";
      const text = words(takeDataDoc(b).doc);
      expect(text.some((t) => t.startsWith("Starred"))).toBe(false);
    });

    it("the marks reach the PDF, and no id is written", async () => {
      const taken = takeDataDoc(marked());
      expect(JSON.stringify(taken.doc)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
      const pdf = await buildExport("pdf", { doc: taken.doc, title: "Your HAiGEN Data", includeTitle: true, images: [], attachmentNames: [] });
      expect(pdf.type).toBe("application/pdf");
    });
  });

  it("writes no id, and is one real PDF", async () => {
    const taken = takeDataDoc(bundle());
    expect(JSON.stringify(taken.doc)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    const pdf = await buildExport("pdf", { doc: taken.doc, title: "Your HAiGEN Data", includeTitle: true, images: [], attachmentNames: [] });
    expect(pdf.type).toBe("application/pdf");
    expect(pdf.size).toBeGreaterThan(1000);
  });
});
