import { describe, expect, it, beforeEach } from "vitest";
import { arrivalLines, commitOf, recordArrival, resetArrivals } from "./roomTiming";

describe("the phone's half of the timing proof", () => {
  beforeEach(resetArrivals);
  it("nothing measured says so", () => {
    expect(arrivalLines()).toEqual([{ label: "Room Post to Screen", parts: ["Not Measured Yet"] }, { label: "Job to Screen", parts: ["Not Measured Yet"] }]);
  });
  it("median and slowest from the last twenty, impossible numbers dropped", () => {
    for (const ms of [300, 500, 400, 9e9, NaN]) recordArrival("message", ms);
    expect(arrivalLines()[0]).toEqual({ label: "Room Post to Screen", parts: ["Median 0.40 s", "Slowest 0.50 s", "3 Measured"] });
    for (let i = 0; i < 30; i++) recordArrival("job", 100);
    expect(arrivalLines()[1]!.parts[2]).toBe("20 Measured");
  });
  it("reads the commit time a live event names", () => {
    expect(commitOf({ commit_timestamp: "2026-12-21T15:00:00.250Z" })).toBe(Date.parse("2026-12-21T15:00:00.250Z"));
    expect(commitOf({})).toBeNull();
  });
});
