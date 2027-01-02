import { describe, expect, it } from "vitest";
import { holidaysIn, nthWeekday, withoutNamedDays } from "./holidays";

const on = (words: string, today = "2026-12-26") => holidaysIn(words, today).map((h) => h.iso);

describe("the days that go by a name", () => {
  it("is the next time each comes round", () => {
    for (const [w, d] of [["new year's day", "2027-01-01"], ["new years day", "2027-01-01"], ["new year\u2019s eve", "2026-12-31"], ["christmas", "2027-12-25"], ["christmas eve", "2027-12-24"], ["mlk day", "2027-01-18"],
      ["martin luther king jr. day", "2027-01-18"], ["valentine's day", "2027-02-14"], ["presidents' day", "2027-02-15"], ["st. patrick's day", "2027-03-17"], ["good friday", "2027-03-26"], ["easter", "2027-03-28"], ["mother's day", "2027-05-09"],
      ["memorial day", "2027-05-31"], ["juneteenth", "2027-06-19"], ["father's day", "2027-06-20"], ["the fourth of july", "2027-07-04"], ["labor day", "2027-09-06"], ["halloween", "2027-10-31"], ["election day", "2027-11-02"],
      ["veterans day", "2027-11-11"], ["thanksgiving", "2027-11-25"], ["black friday", "2027-11-26"]] as const) expect(on(w), w).toEqual([d]);
  });
  it("is today on the day itself, and the year said with it when one is", () => {
    expect(on("christmas", "2026-12-25")).toEqual(["2026-12-25"]);
    expect(on("christmas 2026", "2026-12-26")).toEqual(["2026-12-25"]);
    expect(on("easter 2030")).toEqual(["2030-04-21"]);
  });
  it("is not found inside another word", () => { for (const w of ["eastern time", "christmastime", "a new year of practice", "laborday"]) expect(on(w), w).toEqual([]); });
  it("counts weekdays of a month", () => { expect(nthWeekday(2027, 1, 1, 1)).toBe("2027-02-01"); expect(nthWeekday(2027, 1, 5, -1)).toBe("2027-02-26"); expect(nthWeekday(2027, 1, 1, 5)).toBeNull(); });
  // What it is filed on accounts for its name, and only for its own.
  it("leaves the line once it is the day it was filed on", () => {
    expect(withoutNamedDays("order flowers on valentine's day", ["2027-02-14"]).replace(/\s+/g, " ").trim()).toBe("order flowers on");
    expect(withoutNamedDays("order flowers on valentine's day", ["2027-02-15"])).toContain("valentine's day");
  });
});
