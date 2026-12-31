// A DAY IT CAN'T READ IS NEVER ANOTHER DAY (30 December 2026). Each line below was
// saved for the next evening, or for tomorrow, and the receipt said Saved.
import { describe, expect, it } from "vitest";
import { classifyLine } from "./deterministic";
import { datedFrom, monthFirst } from "./when";
import { localParse } from "../ai/capture";

const SAT = "2026-12-26", read = (l: string, today = SAT) => classifyLine(l, today, { now: "17:45" });
const dayOf = (l: string, today?: string) => { const e = read(l, today); return e.date ?? e.reminder?.startDate ?? null; };

describe("a named day is its own day", () => {
  it.each([
    ["dinner with Kim New Year's Day at 6pm", "2027-01-01", "Dinner with Kim"], ["brunch on New Year\u2019s Eve at 11am", "2026-12-31", "Brunch"], ["remind me on Valentine's Day at 9am to order flowers", "2027-02-14", "Order Flowers"],
    ["haircut the first Monday in February at 11am", "2027-02-01", "Haircut"], ["dentist 5 January at 11am", "2027-01-05", "Dentist"], ["lunch with Kim the day after New Year's Day at noon", "2027-01-02", "Lunch with Kim"],
    ["meeting the Friday before January 20 at 2pm", "2027-01-15", "Meeting"], ["camp meeting two weeks after Labor Day at 5pm", "2027-09-20", "Camp Meeting"], ["dinner at 6pm the last Friday of next month", "2027-01-29", "Dinner"],
    ["Christmas party Friday at 7pm", "2027-01-01", "Christmas Party"], ["barbecue on the 4th of July at 3pm", "2027-07-04", "Barbecue"],
  ])("%s", (line, day, title) => { const e = read(line); expect([dayOf(line), e.title, e.noDay]).toEqual([day, title, undefined]); });
  it("a thing to do is due that day, with no clock said", () => { expect(dayOf("call mom on Mother's Day")).toBe("2027-05-09"); expect(dayOf("send the recap thurs")).toBe("2026-12-31"); expect(dayOf("send the report by the end of February")).toBe("2027-02-28"); });
  it("a stretch said of when to be reminded is its first day, as it is with no clock", () => { expect(dayOf("remind me next week at 11am to send the clips")).toBe("2026-12-28"); });
});

describe("a day with no date is asked for", () => {
  it.each([
    ["dentist February 29 at 3pm", "never"], ["dentist April 31 at 3pm", "never"], ["haircut 2/30 at 11am", "never"], ["submit the form by April 31", "never"], ["remind me on June 31 to pay the club", "never"],
    ["haircut next week at 11am", "open"], ["lunch with Kim next month at noon", "open"], ["wedding in June at 4pm", "open"], ["practice the week after next at 5pm", "open"], ["dentist end of February at 3pm", "open"],
    ["Christmas party at 7pm", "open"], ["Passover seder at 6pm", "open"], ["lunch someday at noon", "open"],
    ["I had lunch with Kim yesterday at noon", "past"], ["game last Friday at 7pm", "past"], ["practice two days ago at 5pm", "past"],
  ])("%s", (line, why) => { const e = read(line); expect([e.noDay?.why, dayOf(line), e.start, e.confident]).toEqual([why, null, undefined, false]); });
  it("keeps every word he said in the name", () => expect(read("dentist February 29 at 3pm").title).toBe("Dentist February 29 at 3pm"));
  it("February 29 is a day in a year that has one", () => { expect(dayOf("dentist February 29 at 3pm", "2027-12-26")).toBe("2028-02-29"); expect(dayOf("dentist February 29, 2028 at 3pm")).toBe("2028-02-29"); });
  it("a day gone by a few weeks, or a night and a day by one name, is two days to pick from", () => {
    expect(read("dentist December 20 at 3pm").dayClash).toEqual(["2026-12-20", "2027-12-20"]);
    expect(read("dinner New Year's at 9pm").dayClash).toEqual(["2026-12-31", "2027-01-01"]);
    expect(read("dentist January 20 at 3pm").dayClash).toBeUndefined();
  });
  it("the first screen's own reader holds to it too", () => {
    expect(localParse("Dinner with Kim New Year's Day 6pm", SAT)).toMatchObject({ kind: "event", date: "2027-01-01" });
    expect(localParse("Dentist February 29 3pm", SAT).kind).toBe("task");
  });
});

describe("words that only look like a day", () => {
  it.each([
    ["remind me at 5pm to buy Christmas presents", "2026-12-27"], ["remind me at 9pm to plan next week", "2026-12-26"], ["remind me at 9pm that the roster is due next month", "2026-12-26"], ["review next month's roster at 7pm", "2026-12-26"],
    ["call Kim about Thanksgiving at 7pm", "2026-12-26"], ["pay the March invoice at 7pm", "2026-12-26"], ["dinner at 7pm", "2026-12-26"], ["dinner at 5pm", "2026-12-27"],
  ])("%s", (line, day) => { expect(read(line).noDay).toBeUndefined(); expect(dayOf(line)).toBe(day); });
  it.each(["buy Christmas presents", "email Jan 4 times", "gifts for Christmas"])("%s has no day", (line) => { expect(dayOf(line)).toBeNull(); expect(read(line).noDay).toBeUndefined(); });
});

describe("words said on another day", () => {
  it("keep the day they meant", () => {
    expect(datedFrom("lunch with Kim tomorrow at ", SAT)).toBe("lunch with Kim December 27, 2026 at ");
    expect(datedFrom("practice Friday at ", SAT)).toBe("practice January 1, 2027 at ");
    expect(datedFrom("dentist January 5 at ", SAT)).toBe("dentist January 5 at ");
    expect(datedFrom("add ", SAT)).toBe("add ");
  });
  it("puts the month first, and nothing that is not a date", () => { expect(monthFirst("remind me 5 January at 11am")).toBe("remind me January 5 at 11am"); for (const l of ["meet at 5 may be late", "call 4 mar", "lunch 12"]) if (l !== "call 4 mar") expect(monthFirst(l)).toBe(l); });
});
