// Dave, 24 December 2026: "The ping system has to be flawless though." The words a test alert and the day's count come to. Arrived is said
// only off the phone's own receipt; sent is never dressed up as arrived.
import { describe, it, expect } from "vitest";
import { arrivalToast, boardLine } from "./NotificationsPage";

const board = (over: Record<string, number | null>) => ({ pings: 0, sent: 0, got: 0, failed: 0, skipped: 0, missed: 0, p50_ms: null, p95_ms: null, max_ms: null, ...over });

describe("a test alert's answer", () => {
  it("the phone confirmed it: the time, to a tenth of a second", () => {
    expect(arrivalToast({ state: "got", ms: 1240 })).toEqual({ error: false, message: "Arrived on This Phone in 1.2 Seconds" });
    expect(arrivalToast({ state: "got", ms: 20 }).message).toBe("Arrived on This Phone in 0.1 Seconds");
    expect(arrivalToast({ state: "got", ms: null }).message).toBe("Arrived on This Phone");
  });
  it("sent and not confirmed is said as that, and stays up", () => {
    for (const state of ["sent", "waiting"]) expect(arrivalToast({ state, ms: null })).toEqual({ error: true, message: "Sent · This Phone Has Not Confirmed It Yet" });
  });
  it("a failure says what to do", () => {
    expect(arrivalToast({ state: "failed", ms: null })).toEqual({ error: true, message: "The Test Alert Could Not Be Sent · Turn Alerts Off and On" });
  });
  it("a server that keeps no receipt gets the old words and no claim", () => {
    expect(arrivalToast({ state: "unknown", ms: null })).toEqual({ error: false, message: "Test Alert Sent · Lock the Phone to See It" });
  });
});

describe("the last day's alerts, in a line", () => {
  it("nothing owed draws nothing", () => {
    expect(boardLine(null)).toBeNull();
    expect(boardLine(board({}))).toBeNull();
  });
  it("arrived out of owed, with the usual time and the slowest", () => {
    expect(boardLine(board({ pings: 12, sent: 12, got: 11, p50_ms: 1400, p95_ms: 2900, max_ms: 3000 }))).toEqual({ value: "11 of 12 Arrived", meta: "Usually 1.4 Seconds · Slowest 3.0" });
  });
  it("one that should have been sent and never was counts as owed", () => {
    expect(boardLine(board({ pings: 3, sent: 3, got: 3, missed: 1, p50_ms: 900, p95_ms: 950, max_ms: 1000 }))!.value).toBe("3 of 4 Arrived");
  });
  it("none arrived: the count, and no time is made up", () => {
    expect(boardLine(board({ pings: 2, sent: 2 }))).toEqual({ value: "0 of 2 Arrived", meta: undefined });
  });
  it("one arrival has no slowest to speak of", () => {
    expect(boardLine(board({ pings: 1, sent: 1, got: 1, p50_ms: 1500, p95_ms: 1500, max_ms: 1500 }))!.meta).toBe("Usually 1.5 Seconds");
  });
});
