import { describe, expect, it } from "vitest";
import { sameNight } from "./when";
import { classifyLine, nowFor, withClock } from "./deterministic";

// WHEN A LINE SAYS (22 December 2026, Duet's find). A 3:45 haircut was saved for the middle of the night, a range lost its start, and one
// call to the bank rang every day for good. Each line is pinned by its own words; the day is fixed so the weekdays are.
const WED = "2026-12-23"; // a Wednesday
const read = (line: string, now?: string) => { const { title, date, start, end, reminder, kind, clocks } = classifyLine(line, WED, now ? { now } : {}); return { kind, title, date, start, end, reminder, asks: !!clocks }; };

describe("a weekday beside a clock before the day turns at five", () => {
  const names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  it.each(names)("%s follows the same rule as its full name", (name) => {
    const date = "2026-12-" + (20 + names.indexOf(name));
    for (const line of [`dentist ${name} 8am`, `dentist 8am on ${name}`]) {
      expect(classifyLine(line, date, { now: "04:59" })).toMatchObject({ kind: "event", title: "Dentist", date, start: "08:00" });
      expect(classifyLine(line, date, { now: "05:00" }).date).not.toBe(date);
    }
  });
  it.each(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"])("keeps %s in the subject before dawn, but schedules it when it is a date", (day) => {
    const date = "2026-12-" + (20 + names.indexOf(day.slice(0, 3).toLowerCase()));
    for (const lead of ["about", "regarding", "re:"]) {
      const line = `Call Ana ${lead} ${day}`;
      const item = classifyLine(line, date, { now: "00:15" });
      expect(item.kind).toBe("task");
      expect(item.title.toLowerCase()).toBe(line.toLowerCase());
      expect(item.date).toBeFalsy();
    }
    expect(classifyLine(`Call Ana ${day}`, date, { now: "04:59" }).date).toBe(date);
  });
  it("keeps qualifiers, repeats, ranges and ordinary words intact", () => {
    for (const s of ["next wed 8am", "last wed 8am", "every wed 8am", "wed through fri 8am", "wed the couple"]) {
      expect(sameNight(s, WED, "01:00")).toBe(s);
    }
    expect(sameNight("we sat down", "2026-12-26", "01:00")).toBe("we sat down");
    expect(sameNight("the sun is out", "2026-12-27", "01:00")).toBe("the sun is out");
  });
});

describe("a time with no AM or PM", () => {
  it.each([
    ["haircut tomorrow at 3:45", "Haircut", "2026-12-24", "15:45"],
    ["dentist next Tuesday at 2:30", "Dentist", "2026-12-29", "14:30"],
    ["dinner Friday 7:30", "Dinner", "2026-12-25", "19:30"],
    ["Zoom w/ Karen Wed 1:30", "Zoom w/ Karen", "2026-12-30", "13:30"],
    ["breakfast with Ana Friday 7:30", "Breakfast with Ana", "2026-12-25", "07:30"],
    ["lunch Friday at 12:30", "Lunch", "2026-12-25", "12:30"],
    ["call Sam tomorrow at 15:30", "Call Sam", "2026-12-24", "15:30"],
    ["flight Friday 06:15", "Flight", "2026-12-25", "06:15"],
    ["dinner Friday at 7", "Dinner", "2026-12-25", "19:00"],
  ])("%s", (line, title, date, start) => {
    expect(read(line)).toMatchObject({ kind: "event", title, date, start, asks: false });
  });

  it("asks when it could be either, with both readings whole", () => {
    const e = classifyLine("gym tomorrow at 6:30", WED);
    expect(e.clocks).toEqual([{ start: "06:30" }, { start: "18:30" }]);
    expect(withClock(e, e.clocks![0])).toMatchObject({ title: "Gym", date: "2026-12-24", start: "06:30" });
    expect(withClock(e, e.clocks![0]).clocks).toBeUndefined();
  });

  it("each reading knows its own day when none was said", () => {
    expect(classifyLine("call mom at 9:15", WED, { now: "08:00" }).clocks).toEqual([{ start: "09:15", date: WED }, { start: "21:15", date: WED }]);
    expect(classifyLine("call mom at 9:15", WED, { now: "22:00" }).clocks).toEqual([{ start: "09:15", date: "2026-12-24" }, { start: "21:15", date: "2026-12-24" }]);
  });

  // Changed 26 December 2026 (Dave: "Seamless, quick, no friction ... it's like if I asked you to do it"). Said at noon with no day, only the
  // evening one is still ahead today, so it is tonight's and nothing is asked. A reminder has always been read this way (below).
  it("the clock now settles it when one of them is already past", () => {
    const e = classifyLine("call mom at 9:15", WED, { now: "12:00" });
    expect(e).toMatchObject({ kind: "event", date: WED, start: "21:15" });
    expect(e.clocks).toBeUndefined();
  });

  it("a count is not a clock", () => {
    for (const line of ["practice at 3 fields Friday", "look at 10% off Friday", "invite 6-8 people Friday"]) expect(read(line).start, line).toBeUndefined();
  });
});

// A DAY HE NAMED (30 December 2026). "Dentist appt 12/30 at 9" was saved at 9 PM when it was read after 9 AM: the clock now moved a
// named day's bare hour to the other half, in silence. A named day is his, so its hour is settled the way every bare hour is: the words
// first, and what is still open keeps both readings, the likelier one standing. The clock now settles only a day nobody named (above).
describe("a bare hour on a day he named", () => {
  const on = (line: string, now: string) => classifyLine(line, WED, { now });

  it("the failing line itself, at every hour of the day it was read", () => {
    for (const now of ["04:15", "09:14", "12:00", "22:00"]) {
      const e = on("dentist appt 12/23 at 9", now);
      expect(e, now).toMatchObject({ kind: "event", title: "Dentist Appt", date: WED, start: "09:00" });
      expect(e.clocks, now).toEqual([{ start: "09:00" }, { start: "21:00" }]);
    }
  });

  it("every bare hour, 1 to 12, on a named day at midday", () => {
    const stands: Record<number, { start: string; clocks?: [string, string] }> = {
      1: { start: "13:00" }, 2: { start: "14:00" }, 3: { start: "15:00" }, 4: { start: "16:00" }, 5: { start: "17:00" },
      6: { start: "18:00", clocks: ["06:00", "18:00"] },
      7: { start: "07:00", clocks: ["07:00", "19:00"] }, 8: { start: "08:00", clocks: ["08:00", "20:00"] },
      9: { start: "09:00", clocks: ["09:00", "21:00"] }, 10: { start: "10:00", clocks: ["10:00", "22:00"] },
      11: { start: "11:00", clocks: ["11:00", "23:00"] }, 12: { start: "12:00" },
    };
    for (const [h, want] of Object.entries(stands)) {
      const e = on(`dentist appt 12/23 at ${h}`, "12:00");
      expect(e.start, `at ${h}`).toBe(want.start);
      expect(e.clocks?.map((c) => c.start), `at ${h}`).toEqual(want.clocks);
    }
  });

  it("a weekday he named is his day too", () => {
    const e = on("dentist this Wednesday at 9", "12:00");
    expect(e).toMatchObject({ kind: "event", date: WED, start: "09:00" });
    expect(e.clocks).toEqual([{ start: "09:00" }, { start: "21:00" }]);
  });

  it("a reminder on a named day keeps both readings", () => {
    const e = on("remind me today at 9 to call the bank", "12:00");
    expect(e).toMatchObject({ kind: "task", reminder: { time: "09:00", startDate: WED } });
    expect(e.clocks).toEqual([{ start: "09:00" }, { start: "21:00" }]);
  });

  it("tomorrow's bare hour is untouched by today's clock", () => {
    const e = on("dentist appt 12/24 at 9", "12:00");
    expect(e).toMatchObject({ kind: "event", date: "2026-12-24", start: "09:00" });
    expect(e.clocks).toEqual([{ start: "09:00" }, { start: "21:00" }]);
  });

  it("an AM or PM he said still reads exactly as said", () => {
    expect(on("dentist appt 12/23 at 9am", "12:00")).toMatchObject({ start: "09:00" });
    expect(on("dentist appt 12/23 at 9am", "12:00").clocks).toBeUndefined();
    expect(on("dentist appt 12/23 at 9pm", "12:00")).toMatchObject({ start: "21:00" });
    expect(on("dentist appt 12/23 at 9pm", "12:00").clocks).toBeUndefined();
    expect(on("haircut tomorrow at 3:45", "12:00")).toMatchObject({ start: "15:45" });
  });

  it("no day named: the clock now still settles it, as it did", () => {
    const e = classifyLine("call mom at 9:15", WED, { now: "12:00" });
    expect(e).toMatchObject({ start: "21:15" });
    expect(e.clocks).toBeUndefined();
  });
});

describe("a start and an end", () => {
  it.each([
    ["practice 6-8pm Saturday", "18:00", "20:00"],
    ["practice 4:30-6 tomorrow", "16:30", "18:00"],
    ["camp Friday 11-1pm", "11:00", "13:00"],
    ["meeting Friday from 9 to 11am", "09:00", "11:00"],
    ["meeting Friday 3pm to 4:15pm", "15:00", "16:15"],
    ["film Friday 10am-12", "10:00", "12:00"],
  ])("%s", (line, start, end) => {
    expect(read(line)).toMatchObject({ kind: "event", start, end, asks: false });
    expect(read(line).title).not.toMatch(/\d|-|from/i);
  });
});

describe("remind me", () => {
  it("with only a time is once, the next time it comes round", () => {
    expect(read("remind me to call the bank at 3:45", "10:00").reminder).toEqual({ time: "15:45", repeat: { kind: "once" }, startDate: WED });
    expect(read("remind me to call the bank at 3:45", "16:00").reminder).toEqual({ time: "15:45", repeat: { kind: "once" }, startDate: "2026-12-24" });
  });
  it("every Monday is a reminder on Mondays with a whole title", () => {
    expect(read("remind me every Monday at 6:30pm to lift")).toMatchObject({ kind: "task", title: "Lift", reminder: { time: "18:30", days: [1] } });
  });
  it("every day still repeats", () => {
    expect(read("remind me every day at 9pm to take my meds").reminder).toEqual({ time: "21:00" });
  });
});

describe("which day", () => {
  it.each([
    ["call Sam day after tomorrow", "2026-12-25"],
    ["call Sam next Friday", "2027-01-01"],
    ["call Sam this Friday", "2026-12-25"],
    ["call Sam Friday", "2026-12-25"],
    ["call Sam next Monday", "2026-12-28"],
  ])("%s", (line, date) => {
    expect(read(line)).toMatchObject({ title: "Call Sam", date });
  });
  it.each([
    // Said on a Wednesday. Days named in the order they come are in a row, and one that has begun this week is not split over two.
    ["I'm off Wednesday, Thursday and Friday", "2026-12-30", ["2026-12-31", "2027-01-01"]], ["practice Monday, Wednesday and Friday at 5", "2026-12-28", ["2026-12-30", "2027-01-01"]],
    ["practice Thursday and Friday at 5", "2026-12-24", ["2026-12-25"]], ["practice Friday and Tuesday at 5", "2026-12-25", ["2026-12-29"]],
  ])("several days: %s", (line, first, rest) => { expect(classifyLine(line, WED)).toMatchObject({ date: first, alsoOn: rest }); });
  it("a time that has passed today is tomorrow's", () => {
    expect(read("gym 6am", "22:40")).toMatchObject({ kind: "event", title: "Gym", start: "06:00", date: "2026-12-24" });
    expect(read("gym 6am", "05:00").date).toBe(WED);
  });
  it("the clock is only today's", () => {
    expect(nowFor("2026-12-20", new Date(2026, 11, 23, 9, 5))).toEqual({});
    expect(nowFor(WED, new Date(2026, 11, 23, 9, 5))).toEqual({ now: "09:05" });
  });
});

// 25 December 2026 (the standard audit): "call mom in 30 minutes" was saved as "Call Mom In", half an hour long, with no time on it.
describe("a time counted from now", () => {
  it.each([
    ["call mom in 30 minutes", "Call Mom", WED, "14:37"],
    ["coffee in 2 hours", "Coffee", WED, "16:07"],
    ["leave in an hour", "Leave", WED, "15:07"],
    ["in half an hour call Kim", "Call Kim", WED, "14:37"],
    ["call Kim in an hour and a half", "Call Kim", WED, "15:37"],
    ["call mom 45 minutes from now", "Call Mom", WED, "14:52"],
    ["stretch in 12 hours", "Stretch", "2026-12-24", "02:07"],
  ])("%s", (line, title, date, start) => {
    expect(read(line, "14:07")).toMatchObject({ kind: "event", title, date, start, asks: false });
  });
  it("said as a reminder, it is one reminder at that time", () => {
    for (const line of ["remind me in 20 minutes to check the oven", "remind me to check the oven in twenty minutes"])
      expect(classifyLine(line, WED, { now: "23:50" }), line).toMatchObject({ kind: "task", title: "Check the Oven", reminder: { time: "00:10", startDate: "2026-12-24", repeat: { kind: "once" } } });
  });
  it("how long a thing takes is still how long it takes, and no title is left ending in In", () => {
    for (const [line, title, min] of [["finish the report in 2 hours", "Finish the Report", 120], ["ran 5 miles in 40 minutes", "Ran 5 Miles", 40], ["workout 45 min", "Workout", 45]] as const)
      expect(classifyLine(line, WED, { now: "14:07" }), line).toMatchObject({ kind: "task", title, estimateMin: min });
  });
  it("with no clock to count from it never makes one up", () => {
    expect(classifyLine("call mom in 30 minutes", WED)).toMatchObject({ kind: "task", title: "Call Mom" });
  });
});

describe("a line is never so long that it hangs", () => {
  // Two ways to read the ", " between two days made every day in the list double the work. Forty of them never came back.
  it("forty days in a row, however they are joined", () => {
    for (const join of [", ", " ", " and ", ", and ", " / "]) for (const end of ["mornings", "at 5", ""]) {
      const days = Array.from({ length: 40 }, (_, i) => ["Monday", "Tuesday", "Wednesday", "Thursday"][i % 4]).join(join);
      expect(classifyLine(`practice ${days} ${end}`.trim(), WED).kind, `${join}|${end}`).toBeTruthy();
    }
  });
});

// JUST AFTER MIDNIGHT (30 December 2026): the short name was read as next week's day, so "wed 8am" said at half past midnight on a Wednesday landed a week late.
describe("the day that has begun, by its short name", () => {
  const WED = "2026-12-30";
  it("is today in front of a time, before five in the morning", () => {
    for (const t of ["oil change wed 8am", "oil change weds at 8", "oil change on wed at 8:30", "oil change wed, noon"]) expect(sameNight(t, WED, "00:30"), t).toMatch(/oil change today/);
    expect(sameNight("oil change thurs 3pm", "2026-12-31", "01:00")).toBe("oil change today 3pm");
  });
  it("leaves the words that only look like a day, the other days, and the rest of the clock alone", () => {
    for (const [t, day] of [["the cat sat on the mat", "2027-01-02"], ["sit in the sun for 10 minutes", "2027-01-03"], ["oil change next wed 8am", WED], ["oil change thu 8am", WED]] as const) expect(sameNight(t, day, "00:30"), t).toBe(t);
    expect(sameNight("oil change wed 8am", WED, "05:00")).toBe("oil change wed 8am");
  });
});

// A DAY THAT IS TODAY KEEPS ITS NAME (1 January 2027): after midnight the line is read with "today" in it, and "Email Josh About Today" was what was saved.
describe("the day he said stays in the name, on that day and every other", () => {
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], on = (i: number) => `2027-01-0${3 + i}`; // January 3 is a Sunday
  const LINES = ["email Josh about X", "email Josh re X", "email Josh regarding X", "email Josh about this X", "ask Kim about X morning", "finish X's report", "remind me at 9 to email Josh about X"];
  it.each(LINES)("%s", (line) => {
    for (const day of DAYS) for (let i = 0; i < 7; i++) for (const now of ["00:10", "04:59", "05:00", "13:00", "23:50"]) {
      const { title } = classifyLine(line.replace("X", day), on(i), { now });
      expect(title, `${day}, said at ${now} on a ${DAYS[i]}`).toContain(day);
      expect(title).not.toMatch(/today|tonight|this morning/i);
    }
  });
  it("leaves a today he said himself, and the day a thing is only due on", () => {
    expect(classifyLine("email Josh about today", "2027-01-01", { now: "00:10" }).title).toBe("Email Josh About Today");
    expect(classifyLine("buy cones Friday", "2027-01-01", { now: "00:10" })).toMatchObject({ title: "Buy Cones", date: "2027-01-01" });
  });
});
