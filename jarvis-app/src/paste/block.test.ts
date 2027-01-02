import { describe, expect, it } from "vitest";
import { parseList, parsePaste } from "./deterministic";
import { wroteToHim } from "./block";

// SEVERAL LINES ABOUT ONE THING (paste/block.ts, 2 January 2027). An invite, a bill, a contact card, a flight and a roster were taken apart line by
// line: "Team dinner / Friday Jan 8, 7:00 PM / Olive Garden" was a task, two events called "7:00 PM" and another task. A list is still a list.
const TODAY = "2026-12-26", CTX = { now: "17:45" };
const read = (t: string) => parseList(t, TODAY, CTX)?.entities.map((e) => ({
  kind: e.kind, title: e.title, ...(e.date ? { date: e.date } : {}), ...(e.start ? { start: e.start } : {}), ...(e.end ? { end: e.end } : {}), ...(e.place ? { place: e.place } : {}),
  ...(e.bill ? { bill: e.bill.amount } : {}), ...(e.expense ? { spent: e.expense.amountCents } : {}), ...(e.person ? { person: `${e.person.name}: ${e.person.value}` } : {}),
}));
const one = (t: string) => { const all = read(t); expect(all, t).toHaveLength(1); return all![0]!; };

describe("one thing said on several lines", () => {
  it("an invite is one event, with where it is", () => {
    expect(one("Team dinner\nFriday Jan 8, 7:00 PM\nOlive Garden, Route 1")).toEqual({ kind: "event", title: "Team Dinner", date: "2027-01-08", start: "19:00", place: "Olive Garden, Route 1" });
    expect(one("12U Tryouts\nSaturday, January 9\n9:00 AM - 11:30 AM\nMain Street Fields")).toMatchObject({ title: "12U Tryouts", date: "2027-01-09", start: "09:00", end: "11:30", place: "Main Street Fields" });
    expect(one("dentist\ntuesday jan 5\n2:15pm\n14 Oak Street")).toMatchObject({ kind: "event", title: "Dentist", date: "2027-01-05", start: "14:15", place: "14 Oak Street" });
  });
  it("the little pictures on a flyer are not things", () => {
    expect(one("\u{1F4C5} Friday, January 8\n\u{1F556} 7:00 PM\n\u{1F4CD} Olive Garden\nTeam Dinner")).toMatchObject({ kind: "event", title: "Team Dinner", date: "2027-01-08", start: "19:00", place: "Olive Garden" });
  });
  it("a card that labels its lines is read by them", () => {
    expect(one("When: Tuesday, January 5, 2:15 PM\nWhere: 14 Oak Street\nWhat: Dentist")).toMatchObject({ kind: "event", title: "Dentist", date: "2027-01-05", start: "14:15", place: "14 Oak Street" });
    expect(one("Parent meeting\nDate: Jan 7\nTime: 6:30 pm\nLocation: the gym")).toMatchObject({ title: "Parent Meeting", date: "2027-01-07", start: "18:30" });
  });
  it("a bill is one bill, and a receipt is what was paid", () => {
    expect(one("Invoice #2231\nAmount due: $340.00\nDue: January 15, 2027\nPay at www.example.com")).toMatchObject({ title: "Invoice #2231", date: "2027-01-15", bill: 340 });
    expect(one("Comcast\nAmount due $89.99\nAuto pay January 12, 2027")).toMatchObject({ title: "Comcast", date: "2027-01-12", bill: 89.99 });
    expect(one("Wawa\n12/26/2026\nCoffee 2.19\nHoagie 8.99\nTotal $11.18")).toMatchObject({ title: "Wawa", spent: 1118 });
  });
  it("a flight leaves and lands, and is one event", () => {
    expect(one("Flight DL 1422\nDeparts EWR 7:45 AM Jan 12\nArrives ATL 10:05 AM\nSeat 14C")).toMatchObject({ kind: "event", title: "Flight DL 1422", date: "2027-01-12", start: "07:45", end: "10:05" });
  });
  it("a contact card is that person's, line by line", () => {
    expect(read("Kim Lee\n555-201-9999\nkim@example.com")?.map((e) => e.person)).toEqual(["Kim Lee: 555-201-9999", "Kim Lee: kim@example.com"]);
  });
  it("days under one name are that thing on each of them", () => {
    expect(read("Practice schedule\nMon 6pm\nWed 6pm\nFri 5pm")).toEqual([["2026-12-28", "18:00"], ["2026-12-30", "18:00"], ["2027-01-01", "17:00"]].map(([date, start]) => ({ kind: "event", title: "Practice", date, start })));
    expect(read("practice\ntuesday 6pm\ngame\nsaturday 1pm")).toMatchObject([{ title: "Practice", date: "2026-12-29", start: "18:00" }, { title: "Game", date: "2027-01-02", start: "13:00" }]);
  });
  it("a roster, a lineup and a recipe are kept whole", () => {
    for (const t of ["Roster\nKim\nRyan\nMarco\nTheo", "Starting lineup\n1. Theo\n2. Ryan\n3. Kim", "Ingredients:\n2 cups flour\n1 egg\nmilk"]) expect(one(t), t).toMatchObject({ kind: "note" });
  });
  it("messages between people are for whoever can read them", () => {
    for (const t of ["Hey Dave,\nCan you send me the roster by Friday?\nThanks,\nMarco", "Ryan: can we do 5 instead\nMe: sure\nRyan: great see you tuesday"]) {
      expect(parseList(t, TODAY, CTX), t).toBeNull();
      expect(parsePaste(t, TODAY, CTX), t).toMatchObject({ confident: false, entities: [{ kind: "note", body: t }] });
    }
  });
});

describe("a list is still a list", () => {
  it("jobs, one on a line", () => {
    expect(read("buy milk\ncall mom\nfix the net")?.map((e) => e.title)).toEqual(["Buy Milk", "Call Mom", "Fix the Net"]);
    expect(read("- Practice Tuesday 6pm\n- Game Saturday 1pm\n- Bring snacks")?.map((e) => [e.kind, e.title])).toEqual([["event", "Practice"], ["event", "Game"], ["task", "Bring Snacks"]]);
  });
  it("a day over jobs is when they are for", () => {
    const got = read("Monday\n- buy cones\n- call the printer");
    expect(got?.map((e) => [e.kind, e.title, e.date])).toEqual([["task", "Buy Cones", "2026-12-28"], ["task", "Call the Printer", "2026-12-28"]]);
  });
  it("each line with its own day and its own thing is its own", () => {
    expect(read("Tues 1/5 6pm practice\nThurs 1/7 6pm practice\nSat 1/9 10am scrimmage")).toEqual([["Practice", "2027-01-05", "18:00"], ["Practice", "2027-01-07", "18:00"], ["Scrimmage", "2027-01-09", "10:00"]].map(([title, date, start]) => ({ kind: "event", title, date, start })));
  });
});

describe("one line somebody wrote to him", () => {
  it("opens on a hello to somebody, or closes on thanks and a name", () => {
    for (const t of ["Hey Dave, can we move Tuesday's practice to 6pm? Also bring the cones. Thanks, Marco", "Hi Coach, Theo can't make it Saturday.", "Can Ryan skip Saturday? Best, Dana Reyes"]) expect(wroteToHim(t), t).toBe(true);
  });
  it("is not his own line, or a thing that only sounds like one", () => {
    for (const t of ["Dentist Tuesday at 3pm", "buy milk tomorrow", "hey remind me to call mom at 5", "Thanks for the cones", "say hi to Marco", "Good morning", "best of seven series starts Friday", "Hey Dave"]) expect(wroteToHim(t), t).toBe(false);
  });
});
