import { describe, it, expect } from "vitest";
import {
  loadOutbox, saveOutbox, holdUntil, dueNow, secondsLeft, holdLine, whenLabel, sendSlots,
  HOLD_SECONDS, INTERRUPTED_LINE, type OutboxItem,
} from "./outbox";

const NOW = new Date("2026-08-20T10:00:00").getTime();
const item = (over: Partial<OutboxItem> = {}): OutboxItem => ({
  id: "o1", to: "wei@northlake.org", subject: "Invoice", body: "hi",
  dueMs: NOW + 12000, scheduled: false, state: "held", ...over,
});

describe("undo send", () => {
  it("holds for a short, real window", () => {
    expect(holdUntil(NOW)).toBe(NOW + HOLD_SECONDS * 1000);
    expect(HOLD_SECONDS).toBeLessThanOrEqual(30); // a long hold is a delay, not safety
  });

  it("only releases what is actually due", () => {
    const items = [item({ id: "a", dueMs: NOW - 1 }), item({ id: "b", dueMs: NOW + 5000 })];
    expect(dueNow(items, NOW).map((i) => i.id)).toEqual(["a"]);
  });

  it("never picks up something already in flight: a double send is worse than a slow one", () => {
    expect(dueNow([item({ dueMs: NOW - 1, state: "sending" })], NOW)).toEqual([]);
  });

  it("leaves a failure in the outbox rather than dropping it silently", () => {
    expect(dueNow([item({ dueMs: NOW - 1, state: "failed" })], NOW)).toEqual([]);
  });

  it("counts down in whole seconds and stops at zero", () => {
    expect(secondsLeft(item({ dueMs: NOW + 5400 }), NOW)).toBe(6);
    expect(secondsLeft(item({ dueMs: NOW - 9999 }), NOW)).toBe(0);
  });

  it("says the countdown, or the time when it is scheduled", () => {
    expect(holdLine(item({ dueMs: NOW + 5000 }), NOW)).toBe("Sending in 5");
    expect(holdLine(item({ dueMs: NOW - 1 }), NOW)).toBe("Queued");
    expect(holdLine(item({ state: "sending", dueMs: NOW - 1 }), NOW)).toBe("Sending");
    expect(holdLine(item({ scheduled: true, dueMs: NOW + 7200e3 }), NOW)).toContain("Scheduled");
  });

  it("survives a reload", () => {
    let v: string | null = null;
    const st = { getItem: () => v, setItem: (_k: string, s: string) => { v = s; } };
    saveOutbox([item()], st);
    expect(loadOutbox(st)).toHaveLength(1);
  });

  it("survives a corrupt store without taking the tab down", () => {
    expect(loadOutbox({ getItem: () => "{not json" })).toEqual([]);
    expect(loadOutbox({ getItem: () => '[{"nope":1}]' })).toEqual([]);
  });

  // EMAIL-F-05 (2026-09-05): "A send interrupted mid-flight is stuck as
  // Sending forever." Verified by running: a stored "sending" item loaded
  // back as sending, dueNow picked 0, and the card showed no buttons. A
  // stored "sending" is a closure that no longer exists; on load it is an
  // interrupted send with Retry and Discard, never held (an automatic retry
  // is a possible double send) and never stuck.
  it("a stored sending item comes back as an interrupted failure, not stuck and not auto-resent", () => {
    let v: string | null = null;
    const st = { getItem: () => v, setItem: (_k: string, s: string) => { v = s; } };
    saveOutbox([item({ state: "sending", dueMs: NOW - 5000 })], st);
    const [loaded] = loadOutbox(st);
    expect(loaded!.state).toBe("failed");
    expect(loaded!.error).toBe(INTERRUPTED_LINE);
    expect(dueNow([loaded!], NOW)).toEqual([]);
  });

  // §AM R6 (2026-09-26): the line lost its typed dot. A send stored as
  // interrupted by the old build still reads as interrupted, in the new
  // words; any other failure keeps its own.
  it("an interruption stored in the old words comes back in the new ones", () => {
    let v: string | null = null;
    const st = { getItem: () => v, setItem: (_k: string, s: string) => { v = s; } };
    saveOutbox([
      item({ id: "old", state: "failed", error: "Interrupted · Check Sent, then Retry" }),
      item({ id: "net", state: "failed", error: "No connection" }),
    ], st);
    const [old, net] = loadOutbox(st);
    expect(INTERRUPTED_LINE).not.toMatch(/·/);
    expect(old!.error).toBe(INTERRUPTED_LINE);
    expect(net!.error).toBe("No connection");
  });
});

describe("schedule send", () => {
  const REF = new Date("2026-08-20T10:00:00"); // a Thursday

  it("names a time today, and a weekday when it is not today", () => {
    expect(whenLabel(new Date("2026-08-20T16:00:00").getTime(), REF)).toBe("4:00 PM");
    expect(whenLabel(new Date("2026-08-21T08:00:00").getTime(), REF)).toContain("Tomorrow");
    expect(whenLabel(new Date("2026-08-24T08:00:00").getTime(), REF)).toContain("Mon");
  });

  it("offers few, human choices rather than a minute picker", () => {
    const slots = sendSlots(REF.getTime());
    expect(slots.length).toBeGreaterThanOrEqual(2);
    expect(slots.length).toBeLessThanOrEqual(3);
    expect(slots.map((s) => s.label)).toContain("Monday Morning");
  });

  it("never offers a slot that has already gone", () => {
    const late = new Date("2026-08-20T20:00:00").getTime();
    for (const s of sendSlots(late)) expect(s.at).toBeGreaterThan(late);
  });

  it("Monday means the NEXT Monday, never today when today is Monday", () => {
    const monday = new Date("2026-08-24T10:00:00").getTime();
    const slot = sendSlots(monday).find((s) => s.label === "Monday Morning")!;
    expect(new Date(slot.at).getDate()).toBe(31);
  });
});

// THE CLOCK LAW (Dave 2026-10-05): the hold banner's clock is 12-hour with AM or PM
// whatever the phone's region says.
describe("whenLabel in a 24-hour region", () => {
  const REF = new Date("2026-08-20T10:00:00");
  it("still says AM or PM", () => {
    const orig = Date.prototype.toLocaleTimeString;
    Date.prototype.toLocaleTimeString = function (loc?: string | string[], o?: Intl.DateTimeFormatOptions) { return orig.call(this, Array.isArray(loc) && loc.length === 0 ? "en-GB" : loc, o); };
    try {
      expect(whenLabel(new Date("2026-08-20T16:00:00").getTime(), REF)).toBe("4:00 PM");
      expect(whenLabel(new Date("2026-08-21T08:00:00").getTime(), REF)).toMatch(/^Tomorrow 8:00 AM$/);
    } finally { Date.prototype.toLocaleTimeString = orig; }
  });
});
