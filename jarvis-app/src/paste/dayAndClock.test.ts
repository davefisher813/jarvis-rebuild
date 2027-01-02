import { describe, expect, it } from "vitest";
import { classifyLine } from "./deterministic";
import { normalizeSpoken } from "./spoken";

// A DAY OF A MONTH, A CLOCK, AND SEVERAL DAYS (2 January 2027). "Dentist January 5, 2:15 PM" was saved twice, at five and at 2:15: the day of the month
// was read as an hour. "Saturday Jan 9 10am scrimmage" was ten past nine on the wrong Saturday, and "January 5, 7 and 9 at 6pm" was only the fifth.
const on = (t: string) => { const e = classifyLine(t, "2026-12-26", { now: "17:45" }); return { title: e.title, kind: e.kind, date: e.date, start: e.start, end: e.end, also: e.also?.map((x) => x.start), on: e.alsoOn, repeat: e.recurrence }; };

describe("a day and the clock behind it", () => {
  const AT: [string, string, string][] = [
    ["dentist January 5, 2:15 PM", "2027-01-05", "14:15"], ["Team dinner Jan 8, 7pm", "2027-01-08", "19:00"], ["dinner jan 8 - 7pm", "2027-01-08", "19:00"], ["dinner January 8 \u2013 7:00 PM", "2027-01-08", "19:00"],
    ["Team Dinner \u2022 Fri Jan 8 \u2022 7 PM", "2027-01-08", "19:00"], ["dinner | January 8 | 7 PM", "2027-01-08", "19:00"], ["Jan 8 - Dinner - 7pm", "2027-01-08", "19:00"],
    ["Sat Jan 9 10am scrimmage", "2027-01-09", "10:00"], ["Sat 1/9 10am scrimmage", "2027-01-09", "10:00"], ["Jan 9 10am scrimmage", "2027-01-09", "10:00"], ["practice jan 5, 7pm", "2027-01-05", "19:00"],
  ];
  it.each(AT)("%s", (line, date, start) => {
    const e = on(line);
    expect(e).toMatchObject({ kind: "event", date, start });
    expect(e.also).toBeUndefined();
    expect(e.end).toBeUndefined();
    expect(e.title).toMatch(/^(?:Dentist|Team Dinner|Dinner|Scrimmage|Practice)$/);
  });
  it("leaves two clocks two clocks, a stretch a stretch, and minutes said by themselves minutes", () => {
    expect(on("meds at 8am and 8pm")).toMatchObject({ start: "08:00", also: ["20:00"] });
    expect(on("dinner jan 8 7-9pm")).toMatchObject({ date: "2027-01-08", start: "19:00", end: "21:00" });
    expect(on("practice 5-7pm tuesday")).toMatchObject({ start: "17:00", end: "19:00" });
    expect(normalizeSpoken("practice at 9 30 am")).toBe("practice at 9:30 am");
    expect(normalizeSpoken("meet 7 30 pm friday")).toBe("meet 7:30 pm friday");
  });
});

describe("several days of one month", () => {
  const DAYS: [string, string, string[]][] = [
    ["practice jan 5, 7 and 9 at 6pm", "2027-01-05", ["2027-01-07", "2027-01-09"]], ["practice jan 5, 7, 9 at 6pm", "2027-01-05", ["2027-01-07", "2027-01-09"]], ["practice jan 5 and 7 at 6pm", "2027-01-05", ["2027-01-07"]],
    ["practice jan 5th, 7th and 9th at 6pm", "2027-01-05", ["2027-01-07", "2027-01-09"]], ["games on the 9th, 16th and 23rd at 1pm", "2027-01-09", ["2027-01-16", "2027-01-23"]],
    ["game january 9 and 16 from 1 to 3pm", "2027-01-09", ["2027-01-16"]], ["camp january 30, 31 and february 1 at 9am", "2027-01-30", ["2027-01-31", "2027-02-01"]], ["team meeting 1/5, 1/7 and 1/9 at 6pm", "2027-01-05", ["2027-01-07", "2027-01-09"]],
  ];
  it.each(DAYS)("%s", (line, first, rest) => {
    const e = on(line);
    expect([e.date, e.on]).toEqual([first, rest]);
    expect(e.title).not.toMatch(/\d|,|\bAnd\b/);
  });
  it("a count, an hour and a stretch of days are none of them", () => {
    expect(on("study chapters 5, 6 and 7 tomorrow")).toMatchObject({ title: "Study Chapters 5, 6 and 7", date: "2026-12-27" });
    expect(on("trip jan 8 to 10").on).toBeUndefined();
    expect(on("camp jan 8 - 10").on).toBeUndefined();
    expect(on("order 12 balls january 5, 6 dozen").on).toBeUndefined();
  });
});

describe("a short weekday is one day", () => {
  it("is not every one of them", () => {
    for (const t of ["Tues 1/5 6pm practice", "practice tues 6pm", "practice weds 6pm", "dentist thurs at 3"]) expect(on(t).repeat, t).toBeUndefined();
    expect(on("practice tues and thurs at 6pm")).toMatchObject({ date: "2026-12-29", on: ["2026-12-31"] });
  });
  it("and more than one of it is said so", () => {
    for (const t of ["practice tuesdays at 6", "practice every tues at 6pm", "sats 9am lift", "lift mons and weds at 7am"]) expect(on(t).repeat, t).toBe("weekly");
    expect(on("tues nights at 7 is poker")).toMatchObject({ title: "Poker", repeat: "weekly", start: "19:00" });
  });
});
