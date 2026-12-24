// 10/10 ITEM 18 (Astra): "Seed 30 signals including one urgent conflict, five duplicates and routine updates. Show the conflict first.
// ... No completed card returns on refresh."
import { describe, it, expect } from "vitest";
import { before, fit, rankNeeds, type Need } from "./needsQueue";

const NOW = Date.parse("2026-03-10T15:00:00Z");
const HOUR = 3_600_000, DAY = 24 * HOUR;
const need = (key: string, o: Partial<Need> = {}): Need => ({ key, about: key, cls: "consequence", kind: "task", title: key, list: "task", ...o });

// Thirty signals: one collision an hour out, five that repeat a thing already there, seven routine updates, and seventeen more real ones.
const SEED: Need[] = [
  ...Array.from({ length: 7 }, (_, k) => need(`news-${k}`, { cls: "update", kind: "assistant", list: "look" })),
  ...Array.from({ length: 8 }, (_, k) => need(`task:${k}`, { why: k < 3 ? `Late ${3 - k} Days` : "Due Today", tone: k < 3 ? "red" : "warn", due: k < 3 ? NOW - (3 - k) * DAY : NOW + 8 * HOUR })),
  need("question:1", { cls: "decision", kind: "decision", list: "question", due: NOW + 2 * HOUR, blocks: true }),
  need("question:2", { cls: "decision", kind: "decision", list: "question" }),
  need("question:3", { cls: "decision", kind: "decision", list: "question", due: NOW + 6 * DAY }),
  need("flag:1", { cls: "decision", kind: "assistant", list: "look", tone: "red" }),
  need("flag:2", { cls: "blocker", kind: "assistant", list: "look" }),
  need("waiting:1", { kind: "mail", list: "follow", tone: "red", due: NOW - DAY, why: "Follow Up Is Late" }),
  need("waiting:2", { kind: "mail", list: "follow", tone: "warn", due: NOW + 8 * HOUR, why: "Follow Up Today" }),
  need("phone", { cls: "blocker", kind: "assistant", list: "phone", always: true }),
  need("raised", { cls: "blocker", kind: "assistant", list: "raised", always: true }),
  need("clash:a+b", { cls: "conflict", kind: "event", list: "clash", due: NOW + HOUR, why: "Starts at 4:00 PM" }),
  // The five duplicates: the same things again, from another source.
  need("raised:task:0", { about: "task:0", kind: "assistant", list: "raised", why: "Flagged by Dot" }),
  need("raised:task:4", { about: "task:4", kind: "assistant", list: "raised" }),
  need("raised:clash", { about: "clash:a+b", cls: "conflict", kind: "assistant", list: "raised", due: NOW + HOUR }),
  need("raised:waiting:1", { about: "waiting:1", kind: "assistant", list: "raised" }),
  need("raised:question:1", { about: "question:1", cls: "decision", kind: "assistant", list: "raised" }),
];

describe("thirty signals, one queue", () => {
  const q = rankNeeds(SEED, NOW);
  it("there are thirty, the conflict leads, the duplicates are one line each and the routine updates are not there", () => {
    expect(SEED).toHaveLength(30);
    expect(q.queue[0]!.key).toBe("clash:a+b");
    expect(q.merged).toBe(5);
    expect(q.routine).toBe(7);
    expect(q.queue).toHaveLength(18);
    expect(new Set(q.queue.map((n) => n.about)).size).toBe(18);
    expect(q.queue.some((n) => n.cls === "update")).toBe(false);
  });
  it("a thing said twice keeps the line that ranks higher, and its own words", () => {
    // The app's own line for a late task carries the red and the day count; the assistant's flag about it had neither.
    expect(q.queue.find((n) => n.about === "task:0")).toMatchObject({ key: "task:0", why: "Late 3 Days", tone: "red" });
    expect(q.queue.find((n) => n.about === "clash:a+b")!.key).toBe("clash:a+b");
  });
  it("the order: the collision, his decisions on a clock and trouble that must show, what is late or due, then the rest", () => {
    const keys = q.queue.map((n) => n.key);
    const at = (k: string) => keys.indexOf(k);
    // Tier 1, by when each bites; the two with no clock after the one with one, the red one ahead.
    expect(keys.slice(1, 5)).toEqual(["question:1", "flag:1", "phone", "raised"]);
    // Late before due today, the longest late first; a late follow-up among them by its own day.
    expect(keys.slice(5, 9)).toEqual(["task:0", "task:1", "task:2", "waiting:1"]);
    for (const k of ["task:3", "task:7", "waiting:2"]) expect(at(k)).toBeGreaterThan(at("task:2"));
    // No clock within a day and nothing held up: last.
    for (const k of ["question:2", "question:3", "flag:2"]) expect(at(k)).toBeGreaterThan(at("waiting:2"));
    expect(at("question:3")).toBeLessThan(at("question:2"));
  });
  it("leads with the same things whichever source answers first; only an exact tie keeps the order it came in", () => {
    const shuffled = [...SEED.slice(17), ...SEED.slice(0, 17)];
    const again = rankNeeds(shuffled, NOW).queue.map((n) => n.about);
    expect(again.slice(0, 3)).toEqual(["clash:a+b", "question:1", "flag:1"]);
    expect(again.slice(5, 7)).toEqual(["task:0", "task:1"]);
  });
  it("a thing that is settled is not in the next read, so its line cannot come back", () => {
    const after = rankNeeds(SEED.filter((n) => n.about !== "clash:a+b" && n.about !== "question:1"), NOW);
    expect(after.queue.some((n) => n.about === "clash:a+b" || n.about === "question:1")).toBe(false);
    expect(after.queue[0]!.key).toBe("flag:1");
  });
});

describe("what fits on the page", () => {
  const q = rankNeeds(SEED, NOW).queue;
  it("the first lines, and each list says how many it holds beyond them", () => {
    const f = fit(q, 6);
    // Phone and Raised always show and take none of the six.
    expect(f.shown.map((n) => n.key)).toEqual(["clash:a+b", "question:1", "flag:1", "phone", "raised", "task:0", "task:1", "task:2"]);
    expect(f.left).toEqual({ task: 5, follow: 2, question: 2, look: 1 });
    expect(f.shown.length + Object.values(f.left).reduce((a, b) => a + b, 0)).toBe(q.length);
  });
  it("trouble that must show itself is never behind the limit", () => {
    expect(fit(q, 0).shown.map((n) => n.key)).toEqual(["phone", "raised"]);
  });
  it("nothing left when everything fits", () => {
    expect(fit(q, 50)).toEqual({ shown: q, left: {} });
  });
});

describe("which of two leads", () => {
  it("a deadline sooner, then the worse consequence, then what holds other work up", () => {
    const a = need("a", { due: NOW + HOUR }), b = need("b", { due: NOW + 2 * HOUR });
    expect(before(a, b, NOW)).toBeLessThan(0);
    expect(before(need("r", { tone: "red" }), need("w", { tone: "warn" }), NOW)).toBeLessThan(0);
    expect(before(need("x", { cls: "blocker", blocks: true }), need("y", { cls: "blocker" }), NOW)).toBeLessThan(0);
    expect(before(need("q", { cls: "decision", blocks: true }), need("t", { tone: "red", due: NOW - DAY }), NOW)).toBeLessThan(0);
  });
});
