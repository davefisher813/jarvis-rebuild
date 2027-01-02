// ONE MORE OF IT, NOT DONE AFTER ALL, THE ONES IN A LIST BY NUMBER, WHO HAS WHAT, AND WHAT A THING WAITS ON (2 January 2027). Found by playing a hundred everyday lines with the
// AI off. Each class with lines it must leave alone.
import type { Exp, Scn } from "./run.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start?: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, ...(start ? { start } : {}), ...f }];
const YES = { tap: /^(Approve|Delete|Cancel)/ }, TOM = "2026-12-27", FRI = "2027-01-01", LIST = "what's on my list";
/** With the AI on and saying nothing, with it off, and with it not there: what the app is sure of never waits on it (2 January 2027: "1 and 3 are done" had been read right and
 *  handed on all the same, because "numbers" was taken for a word nobody had used). One that is the AI's to read when there is one says so with BY_IT. */
const EVERY: Scn["ways"] = ["on", "off", "unreachable"], BY_IT: Scn["ways"] = ["off", "unreachable"];
const S = (id: string, g: string, t: string, turns: Scn["turns"], rest: Partial<Scn>): Scn => ({ id, g, t, turns, ways: EVERY, ...rest });
const U = "Not done after all", N = "Numbers off a list", O = "Once more", H = "Who has what", C = "What it waits on", M = "Sums said out loud";
const REPORT = /^finish the monthly report$/i, PLUMBER = /^call the plumber$/i, EMAIL = /^email jesse about friday$/i, MILK = /^buy milk$/i, KIM = /^session with kim$/i, MARCO = /^dinner with marco$/i, PRACTICE = /^team practice$/i;
/** It was ticked off a line ago and is open again, so his list is as it was before either line: one still ticked is a change nobody asked for. */
const open = (id: string, turns: string[]): Scn => S(id, U, turns.at(-1)!, turns, {});
/** Which of the four on his list are done, and which have a day. */
const done = (id: string, line: string, names: RegExp[], more: Partial<Scn> = {}) => S(id, N, line, [LIST, line], { change: names.map((n): Exp => ["task", n, { done: true }]), ...more });
const due = (id: string, line: string, names: RegExp[], day: string) => S(id, N, line, [LIST, line], { change: names.map((n): Exp => ["task", n, { due: day }]) });
const off = (id: string, line: string, names: RegExp[]) => S(id, N, line, [LIST, line, YES], { remove: names });
const more = (id: string, turns: string[], name: RegExp, day: string, start: string) => S(id, O, turns.at(-1)!, turns, { add: [ev(name, day, start)] });
const owed = (id: string, line: string, what: RegExp, who: RegExp) => S(id, H, line, [line], { add: [["waiting", what, { counterpartyDisplay: who }]] });
const todo = (id: string, g: string, line: string, name: RegExp, f: Record<string, unknown> = {}) => S(id, g, line, [line], { add: [task(name, f)] });
/** What hangs on something that has not happened: with an AI to ask it is the AI's, which may know when that will be. */
const waits = (id: string, line: string, name: RegExp, f: Record<string, unknown> = {}) => S(id, C, line, [line], { add: [task(name, f)], ways: BY_IT });
const none = (id: string, g: string, line: string, more: Partial<Scn> = {}) => S(id, g, line, [line], { ask: true, ...more });
const P = "What he spent, and the day it was", T = "Minutes, a place and a note by name";
const paid = (name: RegExp, dollars: number, date: string): Exp => ["money_tx", name, { amountCents: dollars * 100, date }];
const spent = (id: string, line: string, add: Exp[], more: Partial<Scn> = {}) => S(id, P, line, [line], { add, ...more });
const YDAY = "2026-12-25", NOW = "2026-12-26";
const says = (id: string, line: string, back: RegExp) => S(id, M, line, [line], { says: back });
export const AGAIN: Scn[] = [
  // ---- not done after all ----
  open("UA01", ["bought the milk", "i never bought the milk"]), open("UA02", ["bought the milk", "wait i didn't buy the milk yet"]), open("UA03", ["i called the plumber", "actually i didn't call the plumber"]),
  open("UA04", ["bought the milk", "wait not yet"]), open("UA05", ["bought the milk", "no i didn't"]), open("UA06", ["bought the milk", "it's not done yet"]), open("UA07", ["finished the monthly report", "turns out i haven't finished the monthly report"]),
  S("UA08", U, "one nobody ticked", ["i haven't called the plumber yet"], { says: /still on your list/i }), S("UA09", U, "one nobody ticked, in other words", ["i still haven't bought the milk"], { says: /still on your list/i }),
  none("UB01", U, "i never said that"), none("UB02", U, "i didn't sleep well"), none("UB03", U, "not yet"), none("UB04", U, "i haven't heard from Marco"), S("UB05", U, "after a save, it is no tick", ["buy tape", "not yet"], { add: [task(/^buy tape$/i)], ask: true }),
  // ---- numbers off a list he was just shown ----
  done("NA01", "cross off 1 and 3", [REPORT, EMAIL]), done("NA02", "1 and 3 are done", [REPORT, EMAIL]), done("NA03", "cross off 1, 3 and 4", [REPORT, EMAIL, MILK]), done("NA04", "1-3 are done", [REPORT, PLUMBER, EMAIL]), done("NA05", "all but 2 are done", [REPORT, EMAIL, MILK]),
  done("NA06", "mark the first and the last done", [REPORT, MILK]), done("NA07", "2 is done", [PLUMBER]), done("NA08", "i did 1 and 4", [REPORT, MILK]), done("NA09", "#2 done", [PLUMBER]), done("NA10", "1,2,3 done", [REPORT, PLUMBER, EMAIL]),
  done("NA11", "1 is done and 4 is done", [REPORT, MILK]), done("NA12", "1 is done but 2 isn't", [REPORT]), done("NA13", "the second and third are done", [PLUMBER, EMAIL]), done("NA14", "everything but 3 is done", [REPORT, PLUMBER, MILK]),
  due("NA20", "numbers 1 and 2 are for friday", [REPORT, PLUMBER], FRI), due("NA21", "do 2 and 3 tomorrow", [PLUMBER, EMAIL], TOM), due("NA22", "1 and 4 friday", [REPORT, MILK], FRI), due("NA23", "push 1 to monday", [REPORT], "2026-12-28"), due("NA24", "move 2 to friday", [PLUMBER], FRI),
  off("NA30", "delete 2 and 4", [PLUMBER, MILK]), off("NA31", "remove the first and last", [REPORT, MILK]),
  S("NA32", N, "several things said of several of them", [LIST, "1 and 3 are done, move 2 to friday"], { change: [["task", REPORT, { done: true }], ["task", EMAIL, { done: true }], ["task", PLUMBER, { due: FRI }]] }),
  S("NA33", N, "one of them, and a new one", [LIST, "cross off 1 and add eggs"], { add: [task(/^eggs$/i)], change: [["task", REPORT, { done: true }]] }),
  S("NA34", N, "two events called off", ["what's tomorrow", "cancel 1 and 2", YES], { remove: [KIM, MARCO] }), S("NA35", N, "both events, another day", ["what's tomorrow", "move both to tuesday"], { change: [["event", KIM, { date: "2026-12-29", start: "10:00" }], ["event", MARCO, { date: "2026-12-29", start: "19:00" }]] }),
  S("NB01", N, "how many, not which", [LIST, "add 2 dozen eggs"], { add: [task(/2 dozen eggs/i)] }), S("NB02", N, "loads of laundry", [LIST, "do 2 loads of laundry tomorrow"], { add: [task(/^do 2 loads of laundry$/i, { due: TOM })] }),
  S("NB03", N, "an hour", [LIST, "call Kim at 2"], { add: [ev(/^call kim$/i, TOM, "14:00")] }), S("NB04", N, "chapters", [LIST, "finish 2 chapters"], { add: [task(/^finish 2 chapters$/i)] }), S("NB05", N, "past the end of it", [LIST, "numbers 5 and 6 are done"], { ask: true }),
  S("NB06", N, "no list on the screen", ["1 and 3 are done"], { ask: true }), S("NB07", N, "two or three of them", [LIST, "i need 2 or 3 cones"], { add: [task(/2 or 3 cones/i)] }),
  // ---- one more of something he has ----
  ...([["session with Kim same time next week", KIM, "2027-01-03", "10:00"], ["same time next week with Kim", KIM, "2027-01-03", "10:00"], ["same time next week for the session with Kim", KIM, "2027-01-03", "10:00"], ["dinner with Marco again next sunday at 7", MARCO, "2027-01-03", "19:00"],
    ["do team practice again on thursday", PRACTICE, "2026-12-31", "17:00"], ["copy team practice to wednesday", PRACTICE, "2026-12-30", "17:00"], ["same session with Kim on wednesday", KIM, "2026-12-30", "10:00"], ["repeat team practice next monday too", PRACTICE, "2027-01-04", "17:00"],
    ["do the dinner with Marco again next sunday", MARCO, "2027-01-03", "19:00"]] as const).map(([line, name, day, start], i) => more(`OA0${i + 1}`, [line], name, day, start)),
  S("OA10", O, "the one just made", ["session with Kim friday at 3", "same thing next week"], { add: [ev(KIM, FRI, "15:00"), ev(KIM, "2027-01-08", "15:00")] }), S("OA11", O, "the one just made, the week after", ["session with Kim friday at 3", "same time the week after"], { add: [ev(KIM, FRI, "15:00"), ev(KIM, "2027-01-08", "15:00")] }),
  S("OA12", O, "two on the screen: he is asked which", ["what's tomorrow", "same thing next week", { tap: /^Session with Kim/ }], { add: [ev(KIM, "2027-01-03", "10:00")] }),
  S("OA13", O, "another of them: its hour is his to say", ["another session with Kim on wednesday", { tap: /^10:00/ }], { add: [ev(KIM, "2026-12-30", "10:00")] }), S("OA14", O, "another, with its hour", ["another session with Kim on wednesday at 4"], { add: [ev(KIM, "2026-12-30", "16:00")] }),
  none("OB01", O, "same thing next week"), todo("OB02", O, "call the dentist again on friday", /^call the dentist again$/i, { due: FRI }), none("OB03", O, "same as last week"), S("OB04", O, "there already", ["session with Kim friday at 3", "same thing friday"], { add: [ev(KIM, FRI, "15:00")], ask: true }),
  // ---- who has what ----
  owed("HA01", "Marco has my clippers", /my clippers/i, /^marco/i), owed("HA02", "Kim still has my tape measure", /my tape measure/i, /^kim/i), owed("HA03", "Jesse borrowed my projector", /my projector/i, /^jesse/i), owed("HA04", "Marco never gave back my drill", /my drill/i, /^marco/i),
  todo("HA05", H, "I borrowed Kim's drill", /^return kim's drill$/i), todo("HA06", H, "I owe Kim a call", /^call kim$/i), todo("HA07", H, "I owe Marco a thank you note", /^thank marco$/i),
  ...["Kim has my number", "Marco has my back", "Kim has my vote", "Jesse has practice friday"].map((line, i) => none(`HB0${i + 1}`, H, line, { anyNew: true, never: /Tracking/ })),
  // ---- what it waits on, said first ----
  waits("CA01", "if Kim cancels remind me to call Jesse", /^call jesse if kim cancels$/i), waits("CA02", "if practice gets cancelled text Marco", /^text marco if practice gets cancelled$/i), waits("CA03", "when Kim gets here give her the roster", /^give kim the roster when she gets here$/i),
  todo("CA04", C, "once the check comes in pay the power bill", /^pay the power bill once the check comes in$/i), waits("CA05", "if I don't hear from Marco by friday call him", /^call marco if i don't hear from him$/i, { due: FRI }), waits("CA06", "when the package comes in sign for it", /^sign for the package when it comes in$/i),
  waits("CA07", "if the parents ask for the schedule send it to them", /^send the schedule to the parents if they ask for it$/i), waits("CA08", "the next time I see Kim give her the roster", /^give kim the roster the next time i see her$/i), waits("CA09", "text Marco when practice ends", /^text marco when practice ends$/i),
  waits("CA10", "if I'm late tell Kim", /^tell kim if i'm late$/i), none("CB01", C, "if it rains tomorrow move practice to tuesday"), none("CB02", C, "if it works send it"), S("CB03", C, "what to ask her", ["text Kim if she can come saturday"], { ask: true, says: /can you come/i }),
  S("CB04", C, "a question", ["when is team practice"], { says: /Dec 28|Monday/i }), none("CB05", C, "when I was a kid we played every day"),
  // ---- said again with "the" in it ----
  S("AA01", "The same errand", "on his list already", ["still need to buy the milk"], { says: /on your list already/i }), S("AA02", "The same errand", "said twice", ["buy the tape", "buy tape"], { add: [task(/^buy the tape$/i)], ask: true }),
  // ---- sums ----
  says("SA01", "split the hotel 4 ways, it was 640", /\$160\.00 Each/i), says("SA02", "the hotel was 640, split it 4 ways", /\$160\.00 Each/i), says("SA03", "the hotel was 640, how much is that each for 4 of us", /\$160\.00 Each/i), says("SA04", "if I charge 60 a lesson and do 12 lessons how much is that", /\$720\.00/i),
  says("SA05", "how long is it from 3:15 to 5:40", /2 Hours 25 Minutes/i), says("SA06", "12 lessons at 60 each", /\$720\.00/i),
  // ---- what he spent: one day said once is the day of all of it, and what is paid was paid on a day gone by ----
  spent("GA01", "yesterday I spent 42 on gas and 18 on lunch", [paid(/^gas$/i, 42, YDAY), paid(/^lunch$/i, 18, YDAY)]), spent("GA02", "I spent 42 on gas and 18 on lunch yesterday", [paid(/^gas$/i, 42, YDAY), paid(/^lunch$/i, 18, YDAY)]),
  spent("GA03", "spent 42 on gas yesterday and 18 on lunch today", [paid(/^gas$/i, 42, YDAY), paid(/^lunch$/i, 18, NOW)]), spent("GA04", "paid Marco 40 and Kim 60", [paid(/^marco$/i, 40, NOW), paid(/^kim$/i, 60, NOW)]),
  spent("GA05", "paid Marco 40, Kim 60 and Dana 25 on friday", [paid(/^marco$/i, 40, YDAY), paid(/^kim$/i, 60, YDAY), paid(/^dana$/i, 25, YDAY)]), spent("GA06", "bought cones for 30 and tape for 12 yesterday", [paid(/^cones$/i, 30, YDAY), paid(/^tape$/i, 12, YDAY)]),
  spent("GA07", "paid rent 1200 on the 1st", [paid(/^rent$/i, 1200, "2026-12-01")]), spent("GA08", "paid Marco 40 and need to pay Kim 60 friday", [paid(/^marco$/i, 40, NOW), task(/^pay kim/i, { due: FRI })]),
  spent("GA09", "paid Marco 40 friday and Kim 60 monday", [paid(/^marco$/i, 40, YDAY), paid(/^kim$/i, 60, "2026-12-21")]), spent("GA10", "paid the ump 40 thursday and the field guy 60 friday", [paid(/^ump$/i, 40, "2026-12-24"), paid(/^field guy$/i, 60, YDAY)]),
  none("GB05", P, "I spent 2 hours on the roster"),
  spent("GB01", "spent 42 on gas and 18 on lunch", [paid(/^gas$/i, 42, NOW), paid(/^lunch$/i, 18, NOW)]), spent("GB02", "paid Marco 40 and call Dana", [paid(/^marco$/i, 40, NOW), task(/^call dana$/i)]), none("GB03", P, "got cones for 30 people", { anyNew: true, never: /\$30/ }),
  // ---- minutes with the word left off, a place for this week, a note by its name, and no second one of what is on his list ----
  S("TM01", T, "in 20, at the end", ["remind me to check the oven in 20"], { add: [["task", /^check the oven$/i, { reminder: { time: "18:05" } }]] }), S("TM02", T, "in 20, in the middle", ["remind me in 20 to check the oven"], { add: [["task", /^check the oven$/i, { reminder: { time: "18:05" } }]] }),
  S("TM03", T, "a timer by another name", ["ping me in 15"], { add: [["task", /timer/i, { reminder: { time: "18:00" } }]] }), S("TM04", T, "wake me up in 30", ["wake me up in 30"], { add: [["task", /timer/i, { reminder: { time: "18:15" } }]] }),
  S("TP01", T, "the field house this week", ["practice is at the field house this week"], { change: [["event", PRACTICE, { location: "Field House" }]] }), S("TP02", T, "which one, said last", ["practice is at the other gym on monday"], { ways: BY_IT, change: [["event", PRACTICE, { location: "Other Gym" }]] }),
  S("TR01", T, "why, on the end", ["no practice monday, it's a holiday", YES], { remove: [PRACTICE] }), S("TR02", T, "because of something", ["cancel practice monday because the gym is flooded", YES], { remove: [PRACTICE] }),
  S("TN01", T, "a note by its name", ["add relay races to camp ideas"], { change: [["note", /^camp ideas$/i, { blocks: /relay races/i }]] }), S("TN02", T, "a note, and a colon", ["add to camp ideas: relay races"], { change: [["note", /^camp ideas$/i, { blocks: /relay races/i }]] }),
  S("TD01", T, "on his list already, and a reminder", ["buy milk tomorrow and remind me at 9"], { change: [["task", MILK, { due: TOM, reminder: { time: "09:00" } }]] }), S("TD02", T, "on his list already, and another", ["buy milk tomorrow and call Dana"], { add: [task(/^call dana$/i)], change: [["task", MILK, { due: TOM }]] }),
];
