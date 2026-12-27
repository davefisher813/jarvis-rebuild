// @vitest-environment jsdom
// THE FOUR DELIVERY LANES, THE NEXT LIKELY OPEN AND THE HANDOVER'S MEMORY (the agents' brainstorm of 22 December 2026, ordered into the
// build by Alfred, 26 December 2026: "quiet receipt, parked Needs row, handover on open, true interrupt only for deadline or irreversible loss").
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beatsNextOpen, laneOf, staysInNeeds } from "./lanes";
import { GAP_MAX_MS, GAP_MIN_MS, GAP_UNKNOWN_MS, SAME_VISIT_MS, nextLikelyOpen, noteOpen, readOpens, usualGap } from "./opens";
import { handed, handoverOn, owedToday, setHandoverOn } from "./handover";
import { needsSays } from "./words";
import { rankNeeds, type Need } from "../today/needsQueue";

const NOW = Date.now(), H = 3_600_000;
const need = (o: Partial<Need>): Need => ({ key: "k", about: "task:1", cls: "consequence", kind: "task", title: "Pay the Electrician", list: "task", ...o });
const ctx = { now: NOW, nextOpen: NOW + 4 * H, lead: true };
beforeEach(() => localStorage.clear());

describe("the four lanes", () => {
  it("news with nothing for him to do is a quiet receipt, and is the one lane with no line on Needs You", () => {
    expect(laneOf(need({ cls: "update" }), ctx)).toBe("receipt");
    expect((["receipt", "needs", "handover", "interrupt"] as const).filter(staysInNeeds)).toEqual(["needs", "handover", "interrupt"]);
  });
  it("what needs him and does not lead is a parked Needs row, whatever its clock", () => {
    expect(laneOf(need({}), { ...ctx, lead: false })).toBe("needs");
    expect(laneOf(need({ cls: "decision", due: NOW + H, clock: true }), { ...ctx, lead: false })).toBe("needs");
  });
  it("the lead is handed over on an open", () => {
    expect(laneOf(need({ why: "2 Days Late", tone: "red", due: NOW - 48 * H }), ctx)).toBe("handover");
  });
  it("it interrupts only with a real clock time that falls before he is next likely here", () => {
    expect(laneOf(need({ cls: "decision", due: NOW + H, clock: true }), ctx)).toBe("interrupt");
    // After his next likely open: it can wait for that open.
    expect(laneOf(need({ cls: "decision", due: NOW + 5 * H, clock: true }), ctx)).toBe("handover");
    // Already passed: an interrupt would save nothing now.
    expect(laneOf(need({ cls: "decision", due: NOW - H, clock: true }), ctx)).toBe("handover");
    // "Due Today" names no hour: the end of the day is not a clock time.
    expect(laneOf(need({ why: "Due Today", due: NOW + H }), ctx)).toBe("handover");
    expect(beatsNextOpen({ due: NOW + H }, ctx)).toBe(false);
  });
  it("no label makes a thing interrupt: red, always, blocking, an assistant's flag", () => {
    for (const o of [{ tone: "red" as const }, { always: true }, { blocks: true }, { cls: "blocker" as const, kind: "assistant" as const, title: "URGENT!!! Answer Now" }, { cls: "conflict" as const }])
      expect(laneOf(need(o), ctx)).toBe("handover");
    expect(readFileSync(join(__dirname, "lanes.ts"), "utf8").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n")).not.toMatch(/tone|always|blocks|urgent/i);
  });
  it("due records are never hidden: a handed-over or waved-off lead is still in the ranked queue, and the queue reads no memory", () => {
    const late = need({ why: "2 Days Late", tone: "red", due: NOW - 48 * H });
    handed("u1", { about: late.about, sign: late.title }, "2026-01-01");
    setHandoverOn("u1", false);
    expect(rankNeeds([late], NOW).queue).toEqual([late]);
    expect(readFileSync(join(__dirname, "../today/needsQueue.ts"), "utf8")).not.toMatch(/localStorage|deliver\/handover/);
  });
});

describe("when he is next likely to open the app", () => {
  it("opens inside five minutes are one visit; the last forty are kept, per account", () => {
    expect(noteOpen("u1", NOW)).toBe(true);
    expect(noteOpen("u1", NOW + SAME_VISIT_MS - 1)).toBe(false);
    expect(noteOpen("u1", NOW + SAME_VISIT_MS)).toBe(true);
    for (let i = 2; i < 60; i++) noteOpen("u1", NOW + i * H);
    expect(readOpens("u1")).toHaveLength(40);
    expect(readOpens("u2")).toEqual([]);
  });
  it("the guess is the middle gap, held between half an hour and eight hours, and four hours when too little is known", () => {
    expect(usualGap([])).toBe(GAP_UNKNOWN_MS);
    expect(usualGap([0, H, 2 * H])).toBe(GAP_UNKNOWN_MS);
    expect(usualGap([0, 2 * H, 4 * H, 6 * H, 8 * H, 30 * H])).toBe(2 * H);
    expect(usualGap([0, 1, 2, 3, 4, 5].map((n) => n * 60_000 * 6))).toBe(GAP_MIN_MS);
    expect(usualGap([0, 1, 2, 3, 4, 5].map((n) => n * 20 * H))).toBe(GAP_MAX_MS);
    expect(nextLikelyOpen("nobody", NOW)).toBe(NOW + GAP_UNKNOWN_MS);
  });
});

describe("the handover's memory", () => {
  const h = { about: "task:1", sign: "Pay the Electrician" };
  it("a lead is owed once a day: handed, it is not owed again that day, and is owed the next", () => {
    expect(owedToday("u1", h, "2026-01-01")).toBe(true);
    handed("u1", h, "2026-01-01");
    expect(owedToday("u1", h, "2026-01-01")).toBe(false);
    expect(owedToday("u1", h, "2026-01-02")).toBe(true);
    expect(owedToday("u2", h, "2026-01-01")).toBe(true);
  });
  it("a different thing, or the same thing under a different clock, is news", () => {
    handed("u1", h, "2026-01-01");
    expect(owedToday("u1", { about: "task:2", sign: "Call the Bank" }, "2026-01-01")).toBe(true);
    expect(owedToday("u1", { ...h, sign: "moved" }, "2026-01-01")).toBe(true);
  });
  it("the switch is his, per account, on until he turns it off, and turning it off forgets nothing", () => {
    expect(handoverOn("u1")).toBe(true);
    handed("u1", h, "2026-01-01"); setHandoverOn("u1", false);
    expect(handoverOn("u1")).toBe(false); expect(handoverOn("u2")).toBe(true);
    expect(owedToday("u1", h, "2026-01-01")).toBe(false);
    setHandoverOn("u1", true); expect(handoverOn("u1")).toBe(true);
  });
  it("the count is worded one way", () => {
    expect([1, 3, 12, 13].map(needsSays)).toEqual(["One thing needs you.", "Three things need you.", "Twelve things need you.", "More than twelve things need you."]);
  });
});
