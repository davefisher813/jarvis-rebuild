import { describe, expect, it } from "vitest";
import { paused } from "./pauses";
import { roundIt } from "./roundIt";
import { hourSkipped } from "../paste/when";

// THE PAUSES HE LEFT OUT (chat/pauses.ts), and the lines that only look as if one is missing.
describe("where one order ends and the next begins", () => {
  it("two jobs in one breath are two", () => {
    expect(paused("buy milk call mom")).toMatch(/buy milk\s*[,.;]\s*call mom/);
    expect(paused("call the printer, um, and also buy cones")).toMatch(/call the printer, and also buy cones/);
  });
  it("\"bring back buy milk\" names one of his, and is one order", () => { for (const t of ["bring back buy milk", "restore call the plumber", "put back order jerseys"]) expect(paused(t), t).toBe(t); });
  it("and so does \"I deleted buy milk by accident\"", () => { for (const t of ["I deleted buy milk by accident", "I accidentally finished call the plumber", "I marked order jerseys done by mistake"]) expect(paused(t), t).toBe(t); });
  it("a pay stub and a call sheet are things, and no order to pay or call", () => { for (const t of ["print pay stub", "find the call sheet for Saturday", "send order form to Marco"]) expect(paused(t), t).toBe(t); });
});

describe("all he has is the thing he has", () => {
  const today = "2026-12-26";
  it("is read as the thing itself", () => {
    expect(roundIt("the only thing I have tomorrow is a dentist appointment at 2", today).toLowerCase()).toMatch(/dentist appointment/);
    expect(roundIt("the only thing I have tomorrow is a dentist appointment at 2", today).toLowerCase()).not.toMatch(/only thing/);
  });
  it("a headache is nothing for the calendar", () => expect(roundIt("the only thing I have is a headache", today).toLowerCase()).toContain("headache"));
});

describe("the hour a night does not have", () => {
  // Read from the machine's own clock rules, so it holds wherever this runs: a place that never changes its clocks has every hour.
  const skips = Array.from({ length: 366 }, (_, i) => { const d = new Date(2027, 0, 1 + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }).filter((d) => new Date(`${d}T02:30:00`).getHours() !== 2);
  it("is an hour on, and every other night keeps its own", () => {
    for (const d of skips) expect(hourSkipped([d], "2", "30"), d).toBe("03:30");
    expect(hourSkipped(["2027-06-15", "2027-12-26"], "2", "30")).toBeNull();
    expect(hourSkipped([], "2")).toBeNull();
  });
});
