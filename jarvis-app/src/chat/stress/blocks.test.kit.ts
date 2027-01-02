// ONE THING ON SEVERAL LINES, A DAY WITH A CLOCK BEHIND IT, AND WHAT HE SAYS OF A REPEAT OR A PURCHASE (2 January 2027). An invite, a bill, a contact card and a flight he
// pastes were taken apart line by line, "January 5, 2:15 PM" was two events, and "except next Tuesday" was a task called Except.
import type { Exp, Scn } from "./run.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start?: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, ...(start ? { start } : {}), ...f }];
const paid = (name: RegExp, cents: number, f: Record<string, unknown> = {}): Exp => ["money_tx", name, { amountCents: cents, ...f }];
const OK = { tap: /^Approve/ }, TOM = "2026-12-27", TUE = "2026-12-29", FRI = "2027-01-01";
const S = (id: string, g: string, t: string, turns: Scn["turns"], rest: Partial<Scn>): Scn => ({ id, g, t, turns, ...rest });
const P = "One thing on several lines, pasted", T = "One thing on several lines, typed", D = "A day and the clock behind it", E = "A day left out of a repeat", M = "About what he just spent", B = "Taking it back";
const EVERY = "practice every tuesday at 6", LOWES = "spent 40 at lowes", MEDS = "remind me every morning at 8 to take my meds";
export const BLOCKS: Scn[] = [
  S("BP01", P, "an invite", [{ paste: "Team dinner\nFriday Jan 8, 7:00 PM\nOlive Garden, Route 1" }, OK], { add: [ev(/^team dinner$/i, "2027-01-08", "19:00", { location: /olive garden/i })] }),
  S("BP02", P, "a bill", [{ paste: "Invoice #2231\nAmount due: $340.00\nDue: January 15, 2027\nPay at www.example.com" }, OK], { add: [["money_bill", /2231/, { dueDate: "2027-01-15", amountCents: 34000 }]] }),
  S("BP03", P, "a flyer with its hours", [{ paste: "12U Tryouts\nSaturday, January 9\n9:00 AM - 11:30 AM\nMain Street Fields" }, OK], { add: [ev(/^12u tryouts$/i, "2027-01-09", "09:00", { end: "11:30", location: /main street fields/i })] }),
  S("BP04", P, "lines that say what they are", [{ paste: "When: Tuesday, January 5, 2:15 PM\nWhere: 14 Oak Street\nWhat: Dentist" }, OK], { add: [ev(/^dentist$/i, "2027-01-05", "14:15", { location: /14 oak street/i })] }),
  S("BP05", P, "a message from somebody", [{ paste: "Hey Dave,\nCan you send me the roster by Friday?\nThanks,\nMarco" }], { ways: ["off"], add: [], says: /without the AI/ }),
  S("BP06", P, "a one-line message from somebody", [{ paste: "Hey Dave, can we move Tuesday's practice to 6pm? Also bring the cones. Thanks, Marco" }], { ways: ["off"], add: [], says: /without the AI/ }),
  S("BP07", P, "days under one name", [{ paste: "Practice schedule\nMon 6pm\nWed 6pm\nFri 5pm" }, OK], { add: [ev(/^practice$/i, "2026-12-28", "18:00"), ev(/^practice$/i, "2026-12-30", "18:00"), ev(/^practice$/i, FRI, "17:00")] }),
  S("BP08", P, "a flight", [{ paste: "Flight DL 1422\nDeparts EWR 7:45 AM Jan 12\nArrives ATL 10:05 AM\nSeat 14C" }, OK], { add: [ev(/dl 1422/i, "2027-01-12", "07:45", { end: "10:05" })] }),
  S("BP09", P, "a contact card for somebody he has", [{ paste: "Kim Lee\n555-201-9999\n14 Oak Street" }, OK], { add: [], change: [["person", /kim lee/i, { phone: /555.?201.?9999/ }]] }),
  S("BP10", P, "a contact card for somebody new", [{ paste: "Dana Reyes\n555-201-9999\ndana@example.com" }, OK], { add: [["person", /dana reyes/i, { phone: /555.?201.?9999/, email: "dana@example.com" }]] }),
  S("BP11", P, "a roster is a note", [{ paste: "Roster\nKim\nRyan\nMarco\nTheo" }, OK], { add: [["note", /roster/i, {}]] }),
  S("BP12", P, "a flyer with pictures in it", [{ paste: "\u{1F4C5} Friday, January 8\n\u{1F556} 7:00 PM\n\u{1F4CD} Olive Garden\nTeam Dinner" }, OK], { add: [ev(/^team dinner$/i, "2027-01-08", "19:00", { location: /olive garden/i })] }),
  S("BP13", P, "a receipt is what was paid", [{ paste: "Wawa\n12/26/2026\nCoffee 2.19\nHoagie 8.99\nTotal $11.18" }, OK], { add: [paid(/wawa/i, 1118, { date: "2026-12-26" })] }),
  S("BP14", P, "three games, a line each", [{ paste: "Tues 1/5 6pm practice\nThurs 1/7 6pm practice\nSat 1/9 10am scrimmage" }, OK], { add: [ev(/^practice$/i, "2027-01-05", "18:00"), ev(/^practice$/i, "2027-01-07", "18:00"), ev(/^scrimmage$/i, "2027-01-09", "10:00")] }),
  S("BT01", T, "an invite", ["Team dinner\nFriday Jan 8, 7:00 PM\nOlive Garden, Route 1"], { add: [ev(/^team dinner$/i, "2027-01-08", "19:00", { location: /olive garden/i })] }),
  S("BT02", T, "a day, a clock and a street", ["dentist\ntuesday jan 5\n2:15pm\n14 Oak Street"], { add: [ev(/^dentist$/i, "2027-01-05", "14:15", { location: /14 oak street/i })] }),
  S("BT03", T, "what to bring is about it", ["Parent meeting\nthursday 6:30pm\nbring the waivers"], { add: [ev(/^parent meeting$/i, "2026-12-31", "18:30")] }),
  S("BT04", T, "two of them", ["practice\ntuesday 6pm\ngame\nsaturday 1pm"], { add: [ev(/^practice$/i, TUE, "18:00"), ev(/^game$/i, "2027-01-02", "13:00")] }),
  ...([["BD01", "dentist January 5, 2:15 PM", /^dentist$/i, "2027-01-05", "14:15"], ["BD02", "Team dinner Jan 8, 7pm", /^team dinner$/i, "2027-01-08", "19:00"], ["BD03", "dinner jan 8 - 7pm", /^dinner$/i, "2027-01-08", "19:00"],
    ["BD04", "saturday jan 9 10am scrimmage", /^scrimmage$/i, "2027-01-09", "10:00"]] as const).map(([id, line, name, date, start]) => S(id, D, line, [line], { add: [ev(name, date, start)] })),
  S("BD05", D, "three days of one month", ["practice jan 5, 7 and 9 at 6pm"], { add: ["05", "07", "09"].map((d) => ev(/^practice$/i, `2027-01-${d}`, "18:00")) }),
  ...([["BE01", "not next tuesday though", TUE], ["BE02", "except next tuesday", TUE], ["BE03", "but not on january 5", "2027-01-05"]] as const).map(([id, line, day]) =>
    S(id, E, line, [EVERY, line, { maybe: /^(?:Approve|Cancel|Just This)/ }], { add: [["event", /^practice$/i, { start: "18:00", recurrence: "weekly", exdates: [day] }]] })),
  S("BE04", E, "not on weekends", [MEDS, "not on weekends"], { add: [task(/take my meds/i, { reminder: { time: "08:00", days: [1, 2, 3, 4, 5] } })] }),
  S("BE05", E, "no wednesdays", ["practice mondays and wednesdays at 6", "no wednesdays"], { add: [["event", /^practice$/i, { date: "2026-12-28", recurrence: "weekly" }]] }),
  S("BE06", E, "no, wednesdays", ["practice mondays at 6", "no, wednesdays"], { add: [["event", /^practice$/i, { date: "2026-12-30", recurrence: "weekly" }]] }),
  S("BE07", E, "except next tuesday, of something that does not come back", ["practice tuesday at 6", "except next tuesday"], { ways: ["off"], add: [ev(/^practice$/i, TUE, "18:00")], ask: true }),
  S("BM01", M, "that was for the team", [LOWES, "that was for the team"], { add: [paid(/team/i, 4000, { merchant: "Lowes" })] }),
  S("BM02", M, "it was at home depot, not lowes", [LOWES, "it was at home depot not lowes"], { add: [paid(/home depot/i, 4000, { merchant: "Home Depot" })] }),
  S("BM03", M, "that was yesterday", [LOWES, "that was yesterday"], { add: [paid(/lowes/i, 4000, { date: "2026-12-25" })] }),
  S("BM04", M, "45 not 40", [LOWES, "45 not 40"], { add: [paid(/lowes/i, 4500)] }),
  S("BM05", M, "where and what for, in one line", ["spent 40 at lowes on tape"], { add: [paid(/tape/i, 4000, { merchant: "Lowes" })] }),
  S("BM06", M, "who he paid, and for what", ["paid marco 60 for the jerseys"], { add: [paid(/jerseys/i, 6000, { merchant: "Marco" })] }),
  S("BB01", B, "stop that, under a reminder that comes back", [MEDS, "stop that"], { add: [] }),
  S("BB02", B, "i don't want that", ["buy tape", "i don't want that"], { add: [] }),
  S("BB03", B, "stop that, with nothing just done", ["stop that"], { add: [], ask: true }),
];
void TOM;
