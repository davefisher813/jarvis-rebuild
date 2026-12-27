import { describe, it, expect } from "vitest";
import { parsePaste, type CaptureContext, type ParsedEntity } from "./deterministic";

// STATED IN HIS OWN WORDS (Dave, 26 December 2026, 5:45 PM, on his phone). He told the live app "Tomorrow I have an elite squad workout from
// 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30" and it offered to save tasks. His words: "Things like this are just
// unacceptable these are basic functions of the app". Then: "I don't want this to be a case by case thing". So this table is ways of saying a
// thing, by what a person means, read with no model at all. The day is fixed because the sentence is: 26 December 2026 was a Saturday.
const TODAY = "2026-12-26", NOW = "17:45";
const read = (line: string, ctx: CaptureContext = {}) => parsePaste(line, TODAY, { now: NOW, ...ctx });
/** "event ; Title ; day ; 10:30-12:30 ; more", one line a thing. An open AM or PM is marked, because it is said on the receipt. */
const show = (e: ParsedEntity): string => [
  e.reminder ? "remind" : e.expense ? "spent" : e.bill ? "bill" : e.kind, e.title,
  e.reminder?.startDate ?? e.date ?? "", e.reminder ? e.reminder.time : e.allDay ? "all day" : (e.start ?? "") + (e.end ? "-" + e.end : ""),
  [e.recurrence, (e.days ?? e.reminder?.days)?.join(""), e.interval ? "other" : "", e.until ? "to " + e.until : ""].filter(Boolean).join(" "),
  e.clocks ? "am or pm" : "",
].join(" ; ").replace(/(?: ; )+$/, "");
const said = (line: string, ctx?: CaptureContext) => { const r = read(line, ctx); return { sure: r.confident, things: r.entities.map(show) }; };

describe("his exact sentence", () => {
  const LINE = "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30.";
  it("is two events tomorrow, Sunday 27 December, at the times he gave", () => {
    expect(said(LINE)).toEqual({ sure: true, things: [
      "event ; Elite Squad Workout ; 2026-12-27 ; 10:30-12:30",
      "event ; Lesson with Ryan Lem ; 2026-12-27 ; 12:30-13:30",
    ] });
  });
  it("the same with the dots speech puts in, in words, and typed short", () => {
    for (const line of [
      "Tomorrow I have an elite squad workout from 10:30 a.m. to 12:30 p.m. and then a lesson with Ryan Lem from 12:30 p.m. to 1:30 p.m.",
      "tomorrow i have an elite squad workout from ten thirty to twelve thirty and then a lesson with ryan lem from twelve thirty to one thirty",
      "Tomorrow I have an Elite Squad workout 10:30-12:30, lesson with Ryan Lem 12:30-1:30",
      "I have an elite squad workout tomorrow from 10:30 to 12:30. Then a lesson with Ryan Lem from 12:30 to 1:30.",
      "elite squad workout 10:30 to 12:30 and a lesson with Ryan Lem 12:30 to 1:30 tomorrow",
      "Can you add an elite squad workout tomorrow from 10:30 to 12:30 and a lesson with Ryan Lem from 12:30 to 1:30?",
    ]) expect(said(line).things.map((t) => t.toLowerCase()), line).toEqual(["event ; elite squad workout ; 2026-12-27 ; 10:30-12:30", "event ; lesson with ryan lem ; 2026-12-27 ; 12:30-13:30"]);
  });
});

describe("his list of seven, said out loud (26 December 2026)", () => {
  it("is seven tasks, all with the day he gave once at the end", () => {
    const r = said("I need to finish modules for Lifetime, meet with all the trainers, create a game plan for pickleball, the front desk process, the workout app, screening and intro, and a closing leads game plan, all due this upcoming Friday");
    expect(r).toEqual({ sure: true, things: ["Finish Modules for Lifetime", "Meet with All the Trainers", "Create a Game Plan for Pickleball", "Front Desk Process", "Workout App", "Screening and Intro", "Closing Leads Game Plan"].map((t) => `task ; ${t} ; 2027-01-01`) });
  });
  it("said once, \"I need to\" is about both", () => {
    expect(said("I need to finish modules and meet with all the trainers tomorrow")).toEqual({ sure: true, things: ["task ; Finish Modules ; 2026-12-27", "task ; Meet with All the Trainers ; 2026-12-27"] });
  });
  it("one verb is one errand, and what a thing to do is about stays with it", () => {
    expect(said("I need to buy milk, eggs, bread, and butter by Friday").things).toHaveLength(1);
    expect(said("Call Kim, text Josh about the bus, the hotel, and the food").things).toHaveLength(2);
    expect(said("Pick up the kids, grab the bags, the chairs, and the tent").things).toHaveLength(2);
  });
});

/** [what he says, what it means]. Several things are separated by " | ". */
const ONE: [string, string][] = [
  ["I have practice from 5 to 7 tomorrow", "event ; Practice ; 2026-12-27 ; 17:00-19:00"],
  ["practice tomorrow 5-7", "event ; Practice ; 2026-12-27 ; 17:00-19:00"],
  ["practice tomorrow from five to seven", "event ; Practice ; 2026-12-27 ; 17:00-19:00"],
  ["practice between 5 and 7 tomorrow", "event ; Practice ; 2026-12-27 ; 17:00-19:00"],
  ["Tomorrow practice is from 5 to 7", "event ; Practice ; 2026-12-27 ; 17:00-19:00"],
  ["Practice is at 5 tomorrow", "event ; Practice ; 2026-12-27 ; 17:00"],
  ["Tomorrow's practice is at 6", "event ; Practice ; 2026-12-27 ; 18:00"],
  ["I'm meeting Marco Tuesday at noon", "event ; Meeting with Marco ; 2026-12-29 ; 12:00"],
  ["I'm meeting with Marco Tuesday at noon", "event ; Meeting with Marco ; 2026-12-29 ; 12:00"],
  ["I'm having lunch with Kim Friday at 12:30", "event ; Lunch with Kim ; 2027-01-01 ; 12:30"],
  ["We're having dinner at Kim's Friday at 7", "event ; Dinner at Kim's ; 2027-01-01 ; 19:00"],
  ["I've got a lesson with Ryan Lem Monday at 4:30", "event ; Lesson with Ryan Lem ; 2026-12-28 ; 16:30"],
  ["I got a haircut at 3 on Tuesday", "event ; Haircut ; 2026-12-29 ; 15:00"],
  ["My flight is Friday at 6am", "event ; Flight ; 2027-01-01 ; 06:00"],
  ["My flight leaves at 6:15 am on Friday", "event ; Flight ; 2027-01-01 ; 06:15"],
  ["I'll be at the field from 3 to 5 tomorrow", "event ; At the Field ; 2026-12-27 ; 15:00-17:00"],
  ["I have to pick up the kids at 3 tomorrow", "event ; Pick Up the Kids ; 2026-12-27 ; 15:00"],
  ["Dentist on the 30th at 2", "event ; Dentist ; 2026-12-30 ; 14:00"],
  ["Doctor's appointment January 5th at 10:15 am", "event ; Doctor's Appointment ; 2027-01-05 ; 10:15"],
  ["Doctor's appointment on the fifth of January at 2", "event ; Doctor's Appointment ; 2027-01-05 ; 14:00"],
  ["Dentist Wednesday the 30th at 2", "event ; Dentist ; 2026-12-30 ; 14:00"],
  ["Lesson with Josh tomorrow at 1 for an hour", "event ; Lesson with Josh ; 2026-12-27 ; 13:00-14:00"],
  ["Lesson with Josh tomorrow at 1 for 45 minutes", "event ; Lesson with Josh ; 2026-12-27 ; 13:00-13:45"],
  ["A two hour practice tomorrow at 5", "event ; Practice ; 2026-12-27 ; 17:00-19:00"],
  ["Tournament Saturday 8am to 3pm", "event ; Tournament ; 2027-01-02 ; 08:00-15:00"],
  ["Tournament Saturday 8 to 3", "event ; Tournament ; 2027-01-02 ; 08:00-15:00"],
  ["Put a lesson with Ryan on my schedule for 4 tomorrow", "event ; Lesson with Ryan ; 2026-12-27 ; 16:00"],
  ["Put on my calendar lesson with Ryan tomorrow at 4", "event ; Lesson with Ryan ; 2026-12-27 ; 16:00"],
  ["Schedule me a lesson with Ryan tomorrow at 4", "event ; Lesson with Ryan ; 2026-12-27 ; 16:00"],
  ["Add an event tomorrow at 5 called Team Dinner", "event ; Team Dinner ; 2026-12-27 ; 17:00"],
  ["Block off 2 to 4 tomorrow for film", "event ; Film ; 2026-12-27 ; 14:00-16:00"],
  ["Block 2 to 4 tomorrow", "event ; Blocked Off ; 2026-12-27 ; 14:00-16:00"],
  ["9am tomorrow dentist", "event ; Dentist ; 2026-12-27 ; 09:00"],
  ["Dinner Thursday 7", "event ; Dinner ; 2026-12-31 ; 19:00"],
  ["Workout tomorrow half past ten am", "event ; Workout ; 2026-12-27 ; 10:30"],
  ["Call with the league tonight at 8", "event ; Call with the League ; 2026-12-26 ; 20:00"],
  ["Game at 7", "event ; Game ; 2026-12-26 ; 19:00"],
  ["Practice every Tuesday at 5", "event ; Practice ; 2026-12-29 ; 17:00 ; weekly"],
  ["Every Tuesday and Thursday I have practice from 5 to 7", "event ; Practice ; 2026-12-29 ; 17:00-19:00 ; weekly 24"],
  ["Practice is Tuesdays and Thursdays at 5", "event ; Practice ; 2026-12-29 ; 17:00 ; weekly 24"],
  ["Team meeting every weekday at 9am", "event ; Team Meeting ; 2026-12-28 ; 09:00 ; weekly 12345"],
  ["Practice every other Saturday at 10am", "event ; Practice ; 2027-01-02 ; 10:00 ; weekly other"],
  ["Practice every Monday at 5 until March 1st", "event ; Practice ; 2026-12-28 ; 17:00 ; weekly to 2027-03-01"],
  ["Practice Monday, Wednesday and Friday at 5", "event ; Practice ; 2026-12-28 ; 17:00 | event ; Practice ; 2026-12-30 ; 17:00 | event ; Practice ; 2027-01-01 ; 17:00"],
  ["I have practice Monday and Wednesday at 5", "event ; Practice ; 2026-12-28 ; 17:00 | event ; Practice ; 2026-12-30 ; 17:00"],
  ["Meeting at 9 tomorrow morning", "event ; Meeting ; 2026-12-27 ; 09:00"],
  ["Meeting tomorrow evening at 6", "event ; Meeting ; 2026-12-27 ; 18:00"],
  ["Tomorrow morning at 9 I have a meeting", "event ; Meeting ; 2026-12-27 ; 09:00"],
  ["Workout tomorrow at 7 in the morning", "event ; Workout ; 2026-12-27 ; 07:00"],
  ["Sunday I have church at 9", "event ; Church ; 2026-12-27 ; 09:00"],
  ["This Friday I have a game at 6", "event ; Game ; 2027-01-01 ; 18:00"],
  ["Next Friday I have a game at 6", "event ; Game ; 2027-01-01 ; 18:00"],
  ["Two weeks from today I have a game at 6", "event ; Game ; 2027-01-09 ; 18:00"],
  ["Game a week from Saturday at 6", "event ; Game ; 2027-01-09 ; 18:00"],
  ["the day after tomorrow I have a game at 6", "event ; Game ; 2026-12-28 ; 18:00"],
  ["Dinner with Sam at seven tomorrow", "event ; Dinner with Sam ; 2026-12-27 ; 19:00"],
  ["Lesson from ten to eleven am tomorrow", "event ; Lesson ; 2026-12-27 ; 10:00-11:00"],
  ["Ryan Lem 12:30 to 1:30 tomorrow", "event ; Ryan Lem ; 2026-12-27 ; 12:30-13:30"],
  ["I've a call at 3pm tomorrow", "event ; Call ; 2026-12-27 ; 15:00"],
  ["Remember I have a dentist appointment Monday at 3", "event ; Dentist Appointment ; 2026-12-28 ; 15:00"],
  ["Camp Monday through Wednesday from 9 to 12", "event ; Camp ; 2026-12-28 ; 09:00-12:00 ; daily to 2026-12-30"],
  // The whole day.
  ["Tournament all day Saturday", "event ; Tournament ; 2027-01-02 ; all day"],
  ["I'm off Friday", "event ; Off ; 2027-01-01 ; all day"],
  ["I'm in Boston Thursday through Sunday", "event ; In Boston ; 2026-12-31 ; all day ; daily to 2027-01-03"],
  ["Tournament January 8th to 10th", "event ; Tournament ; 2027-01-08 ; all day ; daily to 2027-01-10"],
  // Something to do keeps being something to do.
  ["Send the report to Kim by 5pm tomorrow", "task ; Send the Report to Kim by 5pm ; 2026-12-27"],
  ["follow up with Kim in two weeks", "task ; Follow Up with Kim ; 2027-01-09"],
  ["Buy 5 to 7 shirts tomorrow", "task ; Buy 5 to 7 Shirts ; 2026-12-27"],
  ["I paid $40 for gas last Friday", "spent ; Gas ; 2026-12-25"],
];
describe("one thing, said the ways people say it", () => {
  for (const [line, want] of ONE) it(line, () => { expect(said(line)).toEqual({ sure: true, things: want.split(" | ") }); });
});

const MANY: [string, string][] = [
  ["Practice at 5 and a game at 7 tomorrow", "event ; Practice ; 2026-12-27 ; 17:00 | event ; Game ; 2026-12-27 ; 19:00"],
  ["Tomorrow practice at 5, film at 7, dinner with Kim at 8", "event ; Practice ; 2026-12-27 ; 17:00 | event ; Film ; 2026-12-27 ; 19:00 | event ; Dinner with Kim ; 2026-12-27 ; 20:00"],
  ["Practice Monday at 5 and Wednesday at 6", "event ; Practice ; 2026-12-28 ; 17:00 | event ; Practice ; 2026-12-30 ; 18:00"],
  ["Practice Monday at 5 and Wednesday", "event ; Practice ; 2026-12-28 ; 17:00 | event ; Practice ; 2026-12-30 ; 17:00"],
  ["Tomorrow I have lessons with Josh at 3, Marco at 4 and Ryan at 5", "event ; Lesson with Josh ; 2026-12-27 ; 15:00 | event ; Lesson with Marco ; 2026-12-27 ; 16:00 | event ; Lesson with Ryan ; 2026-12-27 ; 17:00"],
  ["Tomorrow workout from 10:30 to 12:30 and right after a lesson with Ryan for an hour", "event ; Workout ; 2026-12-27 ; 10:30-12:30 | event ; Lesson with Ryan ; 2026-12-27 ; 12:30-13:30"],
  ["Practice at 9 and then lunch at noon tomorrow", "event ; Practice ; 2026-12-27 ; 09:00 | event ; Lunch ; 2026-12-27 ; 12:00"],
  ["I have practice tomorrow at 5. Remind me at 3 to pack the balls.", "event ; Practice ; 2026-12-27 ; 17:00 | remind ; Pack the Balls ; 2026-12-27 ; 15:00"],
  ["Dentist Monday at 2 and dinner with Kim Tuesday at 7", "event ; Dentist ; 2026-12-28 ; 14:00 | event ; Dinner with Kim ; 2026-12-29 ; 19:00"],
  ["call the plumber and buy milk", "task ; Call the Plumber | task ; Buy Milk"],
  ["I need to call the plumber, buy milk, and pay rent tomorrow", "task ; Call the Plumber ; 2026-12-27 | task ; Buy Milk ; 2026-12-27 | task ; Pay Rent ; 2026-12-27"],
  ["Tomorrow: call Kim, buy milk, pay rent", "task ; Call Kim ; 2026-12-27 | task ; Buy Milk ; 2026-12-27 | task ; Pay Rent ; 2026-12-27"],
  ["Tomorrow I have practice at 5 and I need to call Kim", "event ; Practice ; 2026-12-27 ; 17:00 | task ; Call Kim ; 2026-12-27"],
  ["Practice tomorrow at 5 and buy milk", "event ; Practice ; 2026-12-27 ; 17:00 | task ; Buy Milk"],
  ["Remind me to take my meds at 9pm and stretch at 10pm", "remind ; Take My Meds ; 2026-12-26 ; 21:00 | remind ; Stretch ; 2026-12-26 ; 22:00"],
  ["Spent $20 on gas and $45 on groceries", "spent ; Gas ; 2026-12-26 | spent ; Groceries ; 2026-12-26"],
];
describe("one sentence, several things", () => {
  for (const [line, want] of MANY) it(line, () => { expect(said(line)).toEqual({ sure: true, things: want.split(" | ") }); });
});

describe("one thing with an \"and\" in it stays one", () => {
  const WHOLE: [string, string][] = [
    ["Dinner with Kim and Marco at 7 tomorrow", "event ; Dinner with Kim and Marco ; 2026-12-27 ; 19:00"],
    ["Lunch with Kim at noon tomorrow and Marco", "event ; Lunch with Kim and Marco ; 2026-12-27 ; 12:00"],
    ["buy milk, eggs and bread", "task ; Buy Milk, Eggs and Bread"],
    ["Finish the monthly report and email it to Josh", "task ; Finish the Monthly Report and Email It to Josh"],
    ["call Josh and ask about the field", "task ; Call Josh and Ask About the Field"],
    ["Print and sign the form", "task ; Print and Sign the Form"],
    ["Practice for 5 and 6 year olds tomorrow at 4", "event ; Practice for 5 and 6 Year Olds ; 2026-12-27 ; 16:00"],
    ["Rock and roll show tomorrow at 8pm", "event ; Rock and Roll Show ; 2026-12-27 ; 20:00"],
  ];
  for (const [line, want] of WHOLE) it(line, () => { expect(said(line).things).toEqual([want]); });
});

describe("what is not said is not invented", () => {
  it("an hour that could be either says so, with the likelier half standing", () => {
    expect(said("10:30 workout tomorrow").things).toEqual(["event ; Workout ; 2026-12-27 ; 10:30 ;  ; am or pm"]);
    expect(said("Meeting Monday at 9").things).toEqual(["event ; Meeting ; 2026-12-28 ; 09:00 ;  ; am or pm"]);
  });
  it("his own calendar settles it: the workout he always has at 10:30 AM", () => {
    const habit = [{ title: "Elite Squad Workout", start: "10:00" }, { title: "Team Practice", start: "17:00" }];
    expect(said("Elite squad workout tomorrow at 10:30", { habit }).things).toEqual(["event ; Elite Squad Workout ; 2026-12-27 ; 10:30"]);
  });
  it("a weekday and a date that disagree are both kept, and it is not sure", () => {
    const r = read("Dentist Friday January 2nd at 2");
    expect(r.confident).toBe(false);
    expect(r.entities[0]!.dayClash).toEqual(["2027-01-01", "2027-01-02"]);
  });
  it("a repeat that counts is kept as he counted it, never made into every week", () => {
    expect(said("Practice every other day at 5").things).toEqual(["event ; Practice ; 2026-12-27 ; 17:00 ; daily other"]);
    expect(said("Meeting the first Monday of every month at 9am").things).toEqual(["event ; Meeting ; 2027-01-04 ; 09:00 ; monthly"]);
    // The third one of the month, or every three weeks: two different things, so it is asked.
    expect(read("Practice every third Tuesday at 5").confident).toBe(false);
  });
  it("what may not happen is not split into sure things", () => {
    for (const line of ["if it rains, cancel practice", "maybe practice at 5 and a game at 7 tomorrow", "practice at 5 or 6 tomorrow"]) expect(read(line).entities.length, line).toBe(1);
  });
  it("being free is not an event", () => {
    expect(read("I'm free tomorrow at 5").entities[0]!.kind).not.toBe("event");
  });
  it("a count, a page and a price are not clocks", () => {
    for (const line of ["Read chapters 5 to 7 tomorrow", "Order 9 cleats tomorrow", "Invite 5 to 7 players tomorrow"]) expect(read(line).entities[0]!.start, line).toBeUndefined();
  });
});
