// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from "vitest";
import { arrivalLines, commitOf, endVisit, noteAnnounced, noteClock, noteRead, p95, recordArrival, resetArrivals, ENOUGH } from "./roomTiming";

describe("the phone's half of the timing proof", () => {
  beforeEach(resetArrivals);
  it("nothing measured says so", () => {
    expect(arrivalLines()).toEqual([{ label: "Room Post to Screen", parts: ["Not Measured Yet"] }, { label: "Job to Screen", parts: ["Not Measured Yet"] }]);
  });
  it("median and slowest, impossible numbers dropped, and no 95th from a handful", () => {
    for (const ms of [300, 500, 400, 9e9, NaN]) recordArrival("message", ms);
    expect(arrivalLines()[0]).toEqual({ label: "Room Post to Screen", parts: ["Median 0.40 s", "Too Few for a 95th", "Slowest 0.50 s", "3 Measured", "Clock Not Measured"] });
  });
  it("reads the commit time a live event names", () => {
    expect(commitOf({ commit_timestamp: "2026-12-21T15:00:00.250Z" })).toBe(Date.parse("2026-12-21T15:00:00.250Z"));
    expect(commitOf({})).toBeNull();
  });
});

// 10/10 item 15 (Astra): "Sample at least 200 deliveries per supported live route with measured clock uncertainty ... Count losses separately."
describe("two hundred, the clocks measured, the misses apart", () => {
  beforeEach(resetArrivals);

  it("a 95th is said at 200 and not before, by nearest rank", () => {
    for (let i = 1; i < ENOUGH; i++) recordArrival("message", i * 10);
    expect(arrivalLines()[0]!.parts[1]).toBe("Too Few for a 95th");
    recordArrival("message", 2000);
    expect(arrivalLines()[0]!.parts.slice(0, 4)).toEqual(["Median 1.01 s", "95th 1.90 s", "Slowest 2.00 s", "200 Measured"]);
    expect(p95([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20])).toBe(19);
  });

  it("they are kept on the device, the last 400, across visits", () => {
    for (let i = 0; i < 450; i++) recordArrival("message", 100 + i);
    const kept = JSON.parse(localStorage.getItem("haigen.roomTiming.v2")!) as { message: { ms: number }[] };
    expect(kept.message).toHaveLength(400);
    expect(kept.message[0]!.ms).toBe(150);
    expect(JSON.stringify(kept)).not.toMatch(/[a-z]{12,}/i);
  });

  it("the phone's clock is measured against the server's, and every time is corrected and carries its doubt", () => {
    // The phone runs 800 ms FAST: a message saved at server 10,000 and painted 300 ms later shows a raw gap of 1,100.
    // The state read left at phone 20,000, came back at 20,080, and the server said it was 19,240 in between: offset -800, plus or minus 40.
    noteClock(19_240, 20_000, 20_080);
    recordArrival("message", 1_100, 20_100);
    expect(arrivalLines()[0]!.parts).toEqual(["Median 0.30 s", "Too Few for a 95th", "Slowest 0.30 s", "1 Measured", "Clock ± 40 ms"]);
  });

  it("the tightest reading in ten minutes is the one used, and an old one is not trusted", () => {
    noteClock(1_000, 2_000, 2_400);      // ± 200
    noteClock(1_150, 2_100, 2_140);      // ± 20: better
    noteClock(9_999, 2_200, 2_900);      // ± 350: worse, ignored
    recordArrival("message", 1_500, 2_950);
    expect(arrivalLines()[0]!.parts[4]).toBe("Clock ± 20 ms");
    expect(arrivalLines()[0]!.parts[0]).toBe("Median 0.53 s");
    recordArrival("message", 500, 2_140 + 11 * 60_000);
    expect(arrivalLines()[0]!.parts[4]).toBe("Clock Measured for 1");
  });

  it("a message the live feed never announced is a miss: counted on its own, in no time", () => {
    noteRead(["a", "b"]);                 // what was there when the Room opened
    noteAnnounced({ new: { id: "c" } }); noteRead(["a", "b", "c"]);
    recordArrival("message", 250);
    noteRead(["a", "b", "c", "d"]);       // d came by the 15-second read alone
    expect(arrivalLines()[0]!.parts).not.toContain("1 Missed by Live Feed");   // not judged yet: its event may be a moment behind
    noteRead(["a", "b", "c", "d"]);
    expect(arrivalLines()[0]!.parts.at(-1)).toBe("1 Missed by Live Feed");
    expect(arrivalLines()[0]!.parts).toContain("1 Measured");
  });

  it("an event a moment behind its own read is not a miss, and a new visit starts clean", () => {
    noteRead(["a"]);
    noteRead(["a", "b"]); noteAnnounced({ new: { id: "b" } }); noteRead(["a", "b"]);
    expect(arrivalLines()[0]!.parts).toEqual(["Not Measured Yet"]);
    endVisit();
    noteRead(["a", "b", "c", "d"]); noteRead(["a", "b", "c", "d"]);
    expect(arrivalLines()[0]!.parts).toEqual(["Not Measured Yet"]);
  });

  it("with nothing timed, a miss is still said", () => {
    noteRead([]); noteRead(["x"]); noteRead(["x"]);
    expect(arrivalLines()[0]!.parts).toEqual(["Not Measured Yet", "1 Missed by Live Feed"]);
  });
});
