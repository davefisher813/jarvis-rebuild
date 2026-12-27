import { describe, expect, it } from "vitest";
import { readKeepThat } from "./keepThat";
import { aheadOf, isAhead, minutesAhead, remindBefore } from "./remindBefore";

const TODAY = "2026-12-26";

describe("a line about what was just said or shown", () => {
  it.each([
    ["put it on my list", "task", "it", ""], ["add that to my tasks", "task", "that", ""], ["put the first one on my list for Friday", "task", "the first one", "for Friday"], ["make that a task", "task", "that", ""],
    ["put it on my calendar", "event", "it", ""], ["schedule that for Friday", "event", "that", "for Friday"], ["remind me", "remind", "", ""], ["remind me about it tomorrow", "remind", "it", "tomorrow"], ["remind me the night before", "remind", "", "the night before"], ["set a reminder for that", "remind", "that", ""], ["don't let me forget", "remind", "", ""],
    ["save that", "note", "that", ""], ["write that down", "note", "that", ""], ["put it in a note", "note", "it", ""], ["remember that", "fact", "that", ""], ["don’t forget that", "fact", "that", ""], ["do the first one tomorrow", "due", "the first one", "tomorrow"], ["the second one", "show", "the second one", ""],
    ["ok put it on my list", "task", "it", ""], ["can you remind me about that tomorrow", "remind", "that", "tomorrow"],
  ])("%s", (said, as, that, when) => { expect(readKeepThat(said, TODAY)).toEqual({ as, that, when }); });
  it.each(["put milk on my list", "remind me to call Kim", "save the file", "copy that", "do it", "do it tomorrow", "add it up", "remember the milk", "remind me about the dentist", "the first game is Friday"])("names its own thing, or says none: %s", (said) => { expect(readKeepThat(said, TODAY)).toBeNull(); });
});

describe("a reminder set by what it comes ahead of", () => {
  const dentist = { title: "Dentist", date: "2027-01-01", start: "09:00" };
  it.each([
    ["the night before", { date: "2026-12-31", time: "20:00" }], ["the day before", { date: "2026-12-31", time: "08:00" }], ["that morning", { date: "2027-01-01", time: "08:00" }], ["the morning of", { date: "2027-01-01", time: "08:00" }],
    ["an hour before", { date: "2027-01-01", time: "08:00" }], ["30 minutes before", { date: "2027-01-01", time: "08:30" }], ["half an hour before", { date: "2027-01-01", time: "08:30" }], ["two days before", { date: "2026-12-30", time: "09:00" }], ["a week before", { date: "2026-12-25", time: "09:00" }],
  ])("%s", (when, want) => { expect(aheadOf(when, dentist, "08:00")).toEqual(want); });
  it("over midnight it is the day before", () => { expect(aheadOf("two hours before", { date: "2027-01-01", start: "01:00" }, "08:00")).toEqual({ date: "2026-12-31", time: "23:00" }); });
  it("a thing with no hour has no hour before it", () => { expect(aheadOf("an hour before", { date: "2027-01-01", start: null }, "08:00")).toBeNull(); });
  it("knows its own words from a day of their own", () => { expect(isAhead("the night before")).toBe(true); expect(isAhead("that morning")).toBe(true); expect(isAhead("the morning")).toBe(false); expect(isAhead("tomorrow morning")).toBe(false); });
  it("is an event's own alert when it is said in minutes and hours, up to a day", () => { expect(minutesAhead("remind me an hour before")).toBe(60); expect(minutesAhead("and remind me about it 30 minutes before")).toBe(30); expect(minutesAhead("remind me the night before")).toBeNull(); expect(minutesAhead("remind me two days before")).toBeNull(); expect(minutesAhead("remind me to call Kim")).toBeNull(); });
  it("is written out in full, so it is read like any other reminder", () => { expect(remindBefore("and remind me the night before", dentist, "08:00")).toBe("remind me about Dentist on 12/31/2026 at 8:00 pm"); expect(remindBefore("remind me tomorrow", dentist, "08:00")).toBeNull(); expect(remindBefore("remind me an hour before", null, "08:00")).toBeNull(); });
});
