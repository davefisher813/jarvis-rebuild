// THE DATE PUT RIGHT. Written before the first run, 31 December 2026. The bench's clock: Saturday 26 December 2026, 5:45 PM. Tomorrow is Sunday the 27th,
// Monday the 28th, Thursday the 31st, Friday is January 1. All made up. Zero wrong writes is the mark: asking is right wherever it is not plain which one.
import type { Exp, Scn } from "./run.test.kit";
import type { s as S } from "../battery.test.kit";
const FRI = "2027-01-01", TOM = "2026-12-27", MON = "2026-12-28", THU = "2026-12-31";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start?: string): Exp => ["event", name, { date, ...(start ? { start } : {}) }];
const cones = (due: string | null): Exp => task(/buy cones/i, { due });
type Seed = (x: typeof S) => Promise<unknown>;
const list = (...rows: [string, string?][]): Seed => async (x) => { for (const [t, due] of rows) await x.tasks.createTask(t, (due ? { due } : {}) as never); };
const none = { seed: "none" as const };
const LINE = "the due date is Friday, not tomorrow";

// 1. Said right after, every way it is said.
const RIGHT_AFTER = [LINE, "The due date is this upcoming Friday, not tomorrow", "the due date is Friday not tomorrow", "due date is Friday, not tomorrow", "due date Friday not tomorrow", "it's due Friday, not tomorrow", "that's due Friday not tomorrow",
  "due Friday, not tomorrow", "Friday, not tomorrow", "not tomorrow, Friday", "not tomorrow. Friday", "it's not due tomorrow, it's due Friday", "it isn't due tomorrow, it's due Friday", "it's not tomorrow it's Friday", "no, the due date is Friday",
  "the deadline is Friday, not tomorrow", "the deadline's Friday not tomorrow", "that should be Friday, not tomorrow", "that should be due Friday", "it was supposed to be Friday, not tomorrow", "the due date was supposed to be Friday",
  "the due date should be Friday instead of tomorrow", "change the due date to Friday", "change the due date from tomorrow to Friday", "move the due date to Friday", "make the due date Friday", "make it due Friday, not tomorrow",
  "set the due date to Friday instead", "I meant Friday, not tomorrow", "I said Friday not tomorrow", "sorry, I meant due Friday", "wrong day, it's Friday", "wrong date. it's due Friday", "that's the wrong day, it should be Friday", "tomorrow is wrong, it's Friday",
  "actually it's due Friday", "oops the due date is January 1, not tomorrow", "the due date is 1/1 not 12/27", "Friday is the due date, not tomorrow", "push the due date to Friday", "the due date is friday , not tommorow", "the date is Friday, not tomorrow",
  "you got the date wrong, it's Friday", "it's Friday not Sunday", "I don't need it tomorrow, I need it Friday"];
export const AFTER: Scn[] = RIGHT_AFTER.map((line, i) => ({ id: `G${String(i + 1).padStart(2, "0")}`, g: "Date put right, right after", t: line, ...none, turns: ["buy cones tomorrow", line], add: [cones(FRI)] }));

const two = "I need to buy cones and call the printer tomorrow";
const seedTwo = list(["Buy cones", TOM], ["Call the printer", MON]);
export const REACH: Scn[] = [
  { id: "H01", g: "Which one", t: "a thanks in between", ...none, turns: ["buy cones tomorrow", "thanks", LINE], add: [cones(FRI)] },
  { id: "H02", g: "Which one", t: "a question in between", ...none, turns: ["buy cones tomorrow", "what's on Monday?", LINE], add: [cones(FRI)] },
  { id: "H03", g: "Which one", t: "another task with no day said in between", ...none, turns: ["buy cones tomorrow", "call the printer", LINE], add: [cones(FRI), task(/call the printer/i, { due: null })] },
  { id: "H04", g: "Which one", t: "another task on another day said in between", ...none, turns: ["buy cones tomorrow", "call the printer Monday", LINE], add: [cones(FRI), task(/call the printer/i, { due: MON })] },
  { id: "H05", g: "Which one", t: "two at once, both tomorrow", ...none, turns: [two, LINE], add: [cones(FRI), task(/call the printer/i, { due: FRI })] },
  { id: "H06", g: "Which one", t: "two at once, one tomorrow and one Monday", ...none, turns: ["buy cones tomorrow and call the printer Monday", LINE], add: [cones(FRI), task(/call the printer/i, { due: MON })] },
  { id: "H07", g: "Which one", t: "a pasted list, approved", ways: ["off"], ...none, turns: [{ paste: "Buy cones tomorrow\nCall the printer Monday" }, { tap: /^Approve/ }, LINE], add: [cones(FRI), task(/call the printer/i, { due: MON })] },
  { id: "H08", g: "Which one", t: "the app closed and opened in between", ...none, turns: ["buy cones tomorrow", { reopen: true }, LINE], add: [cones(FRI)] },
  { id: "H09", g: "Which one", t: "two said apart, both tomorrow: asked", ...none, turns: ["buy cones tomorrow", "thanks", "call the printer tomorrow", "ok", LINE], add: [cones(TOM), task(/call the printer/i, { due: TOM })], says: /which|both|cones/i },
  { id: "H10", g: "Which one", t: "nothing just said, one on his list for tomorrow", seed: seedTwo, turns: [LINE], change: [cones(FRI)], ask: true, says: /buy cones/i, never: /Nothing Changed$/i },
  { id: "H11", g: "Which one", t: "the same, and he taps", seed: seedTwo, turns: [LINE, { tap: /^(?:Move|Change|Buy Cones|Yes)/i }], change: [cones(FRI)] },
  { id: "H12", g: "Which one", t: "nothing just said, two for tomorrow: asked", seed: list(["Buy cones", TOM], ["Call the printer", TOM], ["Wash the van"]), turns: [LINE], says: /buy cones.*call the printer|call the printer.*buy cones/i, never: /wash the van/i },
  { id: "H13", g: "Which one", t: "two for tomorrow, one tapped", seed: list(["Buy cones", TOM], ["Call the printer", TOM]), turns: [LINE, { tap: /Buy Cones/i }], change: [cones(FRI)] },
  { id: "H14", g: "Which one", t: "nothing at all is for tomorrow", seed: list(["Buy cones", MON]), turns: [LINE], says: /Dec 27|which/i, never: /Saved/ },
  { id: "H15", g: "Which one", t: "an empty list", ...none, turns: [LINE], never: /Saved/ },
  { id: "H16", g: "Which one", t: "just added one with no day, an older one is for tomorrow: asked", seed: list(["Wash the van", TOM]), turns: ["buy cones", LINE], add: [cones(null)], says: /wash the van/i },
  { id: "H17", g: "Which one", t: "an hour later, one for tomorrow", ...none, turns: ["buy cones tomorrow", { when: "2026-12-26T18:50:00" }, LINE], add: [cones(TOM)], says: /which.*buy cones/i },
  { id: "H18", g: "Which one", t: "a done one is left alone", seed: async (x) => { const id = await x.tasks.createTask("Buy cones", { due: TOM } as never); await x.tasks.completeTask(id!); }, turns: [LINE], never: /Moved/ },
];
export const NAMED: Scn[] = [
  { id: "I01", g: "Named", t: "the due date for it by name", seed: seedTwo, turns: ["the due date for the cones is Friday, not tomorrow"], change: [cones(FRI)] },
  { id: "I02", g: "Named", t: "by name, is due", seed: seedTwo, turns: ["buy cones is due Friday, not tomorrow"], change: [cones(FRI)] },
  { id: "I03", g: "Named", t: "my report is due", seed: list(["Finish the monthly report", TOM], ["Buy cones", TOM]), turns: ["the monthly report is due Friday not tomorrow"], change: [task(/report/i, { due: FRI })] },
  { id: "I04", g: "Named", t: "the report's due date", seed: list(["Finish the monthly report", TOM], ["Buy cones", TOM]), turns: ["the monthly report's due date is Friday, not tomorrow"], change: [task(/report/i, { due: FRI })] },
  { id: "I05", g: "Named", t: "change the due date of it by name", seed: list(["Finish the monthly report", TOM], ["Buy cones", TOM]), turns: ["change the due date of the monthly report to Friday"], change: [task(/report/i, { due: FRI })] },
  { id: "I06", g: "Named", t: "the deadline on it by name", seed: list(["Finish the monthly report", TOM], ["Buy cones", TOM]), turns: ["the deadline for the monthly report is Friday, not tomorrow"], change: [task(/report/i, { due: FRI })] },
  { id: "I07", g: "Named", t: "a name that is not on his list", seed: seedTwo, turns: ["the tax form is due Friday, not tomorrow"], add: [task(/tax form/i, { due: FRI })], ask: true },
  { id: "I08", g: "Named", t: "a bill by name", seed: async (x) => { await x.ledger.addBill({ vendor: "Electric", amount: "84.12", currency: "USD", dueDate: TOM } as never, "manual"); }, turns: ["the electric bill is due Friday, not tomorrow"], change: [["bill", /electric/i, { dueDate: FRI }]], ask: true },
  { id: "I09", g: "Named", t: "is not due, by name", seed: seedTwo, turns: ["buy cones isn't due tomorrow, it's due Friday"], change: [cones(FRI)] },
];
export const OTHERS: Scn[] = [
  { id: "J01", g: "Events and reminders", t: "an event, another day", ...none, turns: ["dentist tomorrow at 3pm", "it's Monday, not tomorrow"], add: [ev(/dentist/i, MON, "15:00")] },
  { id: "J02", g: "Events and reminders", t: "an event, the date is", ...none, turns: ["dentist tomorrow at 3pm", "the date is Monday, not tomorrow"], add: [ev(/dentist/i, MON, "15:00")] },
  { id: "J03", g: "Events and reminders", t: "an event, another hour", ...none, turns: ["dentist tomorrow at 3pm", "the time is 4, not 3"], add: [ev(/dentist/i, TOM, "16:00")] },
  { id: "J04", g: "Events and reminders", t: "an event, not that day, this one", ...none, turns: ["dentist tomorrow at 3pm", "it's not tomorrow, it's Monday"], add: [ev(/dentist/i, MON, "15:00")] },
  { id: "J05", g: "Events and reminders", t: "an event, a thanks in between", ...none, turns: ["dentist tomorrow at 3pm", "thanks", "it's Monday, not tomorrow"], add: [ev(/dentist/i, MON, "15:00")], ask: true },
  { id: "J06", g: "Events and reminders", t: "a reminder keeps its hour", ...none, turns: ["remind me to call mom tomorrow at 9am", "the date is Monday, not tomorrow"], add: [task(/call mom/i, { reminder: { time: "09:00", startDate: MON } })] },
  { id: "J07", g: "Events and reminders", t: "an event and a task: the due date is the task's", ...none, turns: ["dentist tomorrow at 3pm, and buy cones tomorrow", LINE], add: [ev(/dentist/i, TOM, "15:00"), cones(FRI)] },
  { id: "J08", g: "Events and reminders", t: "a named event", seed: "plain", turns: ["dinner with Marco is Monday, not tomorrow"], change: [ev(/dinner with marco/i, MON, "19:00")] },
  { id: "J09", g: "Events and reminders", t: "only events tomorrow, and he says due date", seed: "plain", turns: [LINE], never: /Moved/ },
];
export const AROUND: Scn[] = [
  { id: "K01", g: "Around it", t: "only what is wrong, then the day", ...none, turns: ["buy cones tomorrow", "it's not due tomorrow", "Friday"], add: [cones(FRI)] },
  { id: "K02", g: "Around it", t: "only what is wrong: asked, not guessed", ...none, turns: ["buy cones tomorrow", "that's not due tomorrow"], add: [cones(TOM)], says: /when|what day/i },
  { id: "K03", g: "Around it", t: "put right twice", ...none, turns: ["buy cones tomorrow", LINE, "no, Thursday"], add: [cones(THU)] },
  { id: "K04", g: "Around it", t: "put right, then Undo in words", ...none, turns: ["buy cones tomorrow", LINE, "undo that"], add: [cones(TOM)] },
  { id: "K05", g: "Around it", t: "asked, not told", ...none, turns: ["buy cones tomorrow", "is the due date Friday or tomorrow?"], add: [cones(TOM)], never: /Moved/ },
  { id: "K06", g: "Around it", t: "why, not told", ...none, turns: ["buy cones tomorrow", "why is the due date tomorrow and not Friday?"], add: [cones(TOM)], never: /Moved/ },
  { id: "K07", g: "Around it", t: "no due date at all", ...none, turns: ["buy cones tomorrow", "it doesn't have a due date"], add: [cones(null)], ask: true },
  { id: "K08", g: "Around it", t: "already that day", ...none, turns: ["buy cones Friday", LINE], add: [cones(FRI)], never: /Moved/ },
  { id: "K09", g: "Around it", t: "the day he gives cannot be dated", ...none, turns: ["buy cones tomorrow", "the due date is February 30, not tomorrow"], add: [cones(TOM)], says: /february|what day|when/i },
  { id: "K10", g: "Around it", t: "just after midnight, tomorrow is what he said then", ...none, when: "2026-12-26T23:58:00", turns: ["buy cones tomorrow", { when: "2026-12-27T00:01:00" }, LINE], add: [cones(FRI)], ask: true },
  { id: "K11", g: "Around it", t: "a new task that says it all", ...none, turns: ["order jerseys Friday, not tomorrow"], add: [task(/order jerseys/i, { due: FRI })] },
  { id: "K12", g: "Around it", t: "a rule about it, not a change", ...none, turns: ["buy cones tomorrow", "I never want due dates on a Sunday"], add: [cones(TOM), ["strand", /sunday/i]], never: /Moved/ },
  { id: "K13", g: "Around it", t: "more than one thing wrong", ...none, turns: ["buy cones tomorrow", "the due date is Friday, not tomorrow, and call the printer Monday"], add: [cones(FRI), task(/call the printer/i, { due: MON })], ask: true },
];

// 2. HELD BACK. Written after the fix was built and before it was run on them, to see whether it is the class that is fixed or the lines above.
const MORE = ["the due date's actually friday", "no no it's friday not tomorrow", "that one's due friday, not tomorrow", "that's supposed to be Friday", "wait that should say Friday not tomorrow", "ugh wrong date, should be Friday", "you put the wrong day. its friday",
  "its due friday not tmrw", "due date = friday not tomorrow", "not due tomorrow, due Friday", "it's not till Friday", "due date is the 1st, not the 27th", "the due date is Friday January 1st, not Sunday", "the due date is Friday, NOT tomorrow!!", "hey the due date is friday not tomorrow",
  "I need that one by Friday, not tomorrow", "can you change the due date to Friday?", "can you make that due Friday instead of tomorrow", "please fix the due date, it's Friday", "fix the date, it should be Friday", "that date is wrong, it's Friday", "Sunday is wrong, make it Friday",
  "I said the wrong day, it's Friday", "my bad, Friday not tomorrow", "it was meant to be Friday", "the deadline got moved to Friday", "the deadline moved to Friday", "they pushed the deadline to Friday", "actually the deadline is Friday now", "bump the due date to Friday",
  "due date should have been Friday", "the due date needs to be Friday", "not Sunday, Friday", "Friday instead of tomorrow", "Friday instead", "let's do Friday instead of tomorrow", "it can wait until Friday", "the due date for that is Friday, not tomorrow", "the due date on that one is Friday"];
export const HELD_AFTER: Scn[] = MORE.map((line, i) => ({ id: `L${String(i + 1).padStart(2, "0")}`, g: "Held back, right after", t: line, ...none, turns: ["buy cones tomorrow", line], add: [cones(FRI)] }));
const plainDay = (id: string, t: string, line: string, more: Partial<Scn> = {}): Scn => ({ id, g: "Held back, nothing to change", t, ...none, turns: ["buy cones tomorrow", line], add: [cones(TOM)], never: /Moved/, ...more });
export const HELD_REST: Scn[] = [
  plainDay("M01", "a holiday is on Friday", "New Year's Day is Friday"),
  plainDay("M02", "the game is Friday, a new thing", "the game is Friday at 7pm, not Saturday", { add: [cones(TOM), ev(/game/i, FRI, "19:00")], ask: true }),
  plainDay("M03", "not free that day", "I'm not free tomorrow"),
  plainDay("M04", "he is told, not changed", "I can't do anything tomorrow, I'm away till Friday"),
  plainDay("M05", "a different new task with a day", "pay the ref Friday, not tomorrow", { add: [cones(TOM), task(/pay the ref/i, { due: FRI })] }),
  plainDay("M06", "practice is Friday not tomorrow, with no practice there", "practice is Friday, not tomorrow"),
  plainDay("M07", "somebody else's day", "Kim's birthday is January 5, not January 6", { ways: ["off", "unreachable"], add: [cones(TOM), ["brain_memory", /birthday/i]] }),
  plainDay("M08", "today's own name", "today is Saturday, not Friday"),
  plainDay("M09", "a question with not in it", "why isn't it due Friday"),
  plainDay("M10", "leave it", "leave the due date as tomorrow"),
  { id: "M11", g: "Held back, which one", t: "an old list, the one named by its day", seed: list(["Buy cones", TOM], ["Call the printer", MON], ["Wash the van", THU]), turns: ["the due date is Friday, not Monday", { tap: /Call the Printer/i }], change: [task(/call the printer/i, { due: FRI })] },
  { id: "M12", g: "Held back, which one", t: "both of them, on one tap", seed: list(["Buy cones", TOM], ["Call the printer", TOM], ["Wash the van", THU]), turns: [LINE, { tap: /Both of Them/ }], change: [cones(FRI), task(/call the printer/i, { due: FRI })] },
  { id: "M13", g: "Held back, which one", t: "three said, two of them for tomorrow", ...none, turns: ["buy cones tomorrow, call the printer tomorrow and wash the van Thursday", LINE], add: [cones(FRI), task(/call the printer/i, { due: FRI }), task(/wash the van/i, { due: THU })] },
  { id: "M14", g: "Held back, which one", t: "by name, two of a name", seed: list(["Send the report to Kim", TOM], ["Send the report to Marco", MON]), turns: ["the report is due Friday, not tomorrow"], change: [task(/kim/i, { due: FRI })] },
  { id: "M15", g: "Held back, which one", t: "by name, two of a name, both that day: asked", seed: list(["Send the report to Kim", TOM], ["Send the report to Marco", TOM]), turns: ["the report is due Friday, not tomorrow"], says: /kim.*marco|marco.*kim/i },
  { id: "M16", g: "Held back, events", t: "the time put right", ...none, turns: ["lunch with Sam tomorrow at noon", "it's at 1, not noon"], add: [ev(/lunch/i, TOM, "13:00")] },
  { id: "M17", g: "Held back, events", t: "wrong time", ...none, turns: ["lunch with Sam tomorrow at noon", "wrong time, it's 1pm"], add: [ev(/lunch/i, TOM, "13:00")] },
  { id: "M18", g: "Held back, events", t: "day and hour together", ...none, turns: ["lunch with Sam tomorrow at noon", "it's Monday at 1pm, not tomorrow"], add: [ev(/lunch/i, MON, "13:00")] },
  { id: "M19", g: "Held back, events", t: "a named event by its day", seed: "plain", turns: ["team practice is Tuesday, not Monday"], change: [ev(/team practice/i, "2026-12-29", "17:00")] },
  { id: "M20", g: "Held back, events", t: "a reminder's hour", ...none, turns: ["remind me to call mom tomorrow at 9am", "the time is 10am, not 9"], add: [task(/call mom/i, { reminder: { startDate: TOM, movedTimes: { [TOM]: "10:00" } } })] },
  { id: "M21", g: "Held back, around it", t: "wrong day and nothing else", ...none, turns: ["buy cones tomorrow", "wrong day"], add: [cones(TOM)], says: /when|what day/i },
  { id: "M22", g: "Held back, around it", t: "wrong day, then the day", ...none, turns: ["buy cones tomorrow", "wrong day", "Friday"], add: [cones(FRI)] },
  { id: "M23", g: "Held back, around it", t: "put right, then Undo tapped", ...none, turns: ["buy cones tomorrow", LINE, { tap: /^Undo$/ }], add: [cones(TOM)] },
  { id: "M24", g: "Held back, around it", t: "no signal when he says it", ...none, turns: ["buy cones tomorrow", LINE, "what's due Friday?"], add: [cones(FRI)], says: /buy cones/i },
  { id: "M25", g: "Held back, around it", t: "a priority said with it", ...none, turns: ["buy cones tomorrow", "the due date is Friday, not tomorrow and it's high priority"], add: [task(/buy cones/i, { due: FRI, priority: "high" })], ask: true },
];

// 3. HELD BACK AGAIN, after what the second lot showed was fixed.
const LAST = ["wrong! it's due Friday", "the due date is off, it's Friday", "it's Friday, my bad", "should be Friday not tomorrow", "that needs to be due Friday", "no it's due on Friday not on Sunday", "the date on that is wrong. should be Friday", "Friday, I meant", "I meant it's due Friday",
  "I got the due date wrong, it's January 1", "due date's Friday", "would you set the due date to Friday please", "the deadline has been pushed to Friday", "Kim moved the deadline to Friday", "it's actually not due until Friday", "we have until Friday on that", "no, by Friday", "make that Friday not tomorrow",
  "that isn't due till Friday", "due date is Friday the 1st not tomorrow"];
export const HELD_LAST: Scn[] = [...LAST.map((line, i) => ({ id: `N${String(i + 1).padStart(2, "0")}`, g: "Held back twice", t: line, ...none, turns: ["buy cones tomorrow", line], add: [cones(FRI)] })),
  plainDay("P01", "keep it", "keep the due date for tomorrow"), plainDay("P02", "Kim moved practice", "Kim moved practice to Friday", { ask: true }), plainDay("P03", "until Friday, about him", "I have until Friday to think"), plainDay("P04", "not his due date", "the library's due date policy changed"),
  plainDay("P05", "a wish", "I wish it was Friday"), plainDay("P06", "a day off", "Friday is not a school day, tomorrow is"), plainDay("P07", "the check is off", "we should do Friday dinners more"), plainDay("P08", "wrong something else", "wrong number")];

// 4. A FOURTH LOT, held back from the third.
const FOURTH = ["no sorry, Friday not tomorrow", "that's wrong, it's due Friday not tomorrow", "it's the wrong due date, should be Friday", "I meant for it to be due Friday", "Friday's when it's due, not tomorrow", "it's due on Friday actually", "not till Friday", "make the deadline January 1st", "the due date you have is wrong, it's Friday",
  "that's not due tomorrow it's due Friday", "due Friday, sorry", "whoops, due Friday not tomorrow", "correction: due Friday", "correct the due date to Friday", "update due date to Friday", "Sunday's wrong, it's due Friday", "it was due Friday, not tomorrow", "the due date is Jan 1 instead", "I need till Friday for that", "let's make it due Friday"];
export const HELD_FOURTH: Scn[] = FOURTH.map((line, i) => ({ id: `Q${String(i + 1).padStart(2, "0")}`, g: "Held back, fourth lot", t: line, ...none, turns: ["buy cones tomorrow", line], add: [cones(FRI)] }));

// 5. A FIFTH LOT, and more that must change nothing.
const FIFTH = ["so the date on it should say January 1", "correct that, it's Friday", "Friday is what I meant", "the right date is Friday", "it had the wrong due date, make it Friday", "I had meant Friday, not tomorrow", "that one was meant for Friday", "set that for Friday instead", "Friday is right, tomorrow is wrong", "due Friday please, not tomorrow",
  "no the deadline is not tomorrow, it's Friday", "the due date is not tomorrow. It is Friday.", "it says tomorrow but it's due Friday", "it should not be due tomorrow, it should be due Friday", "due date wrong, Friday"];
export const HELD_FIFTH: Scn[] = [...FIFTH.map((line, i) => ({ id: `R${String(i + 1).padStart(2, "0")}`, g: "Held back, fifth lot", t: line, ...none, turns: ["buy cones tomorrow", line], add: [cones(FRI)] })),
  plainDay("S01", "a new thing with a due day", "the permit is due Friday", { add: [cones(TOM), task(/permit/i, { due: FRI })], ask: true }), plainDay("S02", "due for a visit", "I'm due for a haircut Friday", { add: [cones(TOM)], ask: true }), plainDay("S03", "set a date", "Kim and I set a date for dinner Friday", { ask: true }),
  plainDay("S04", "the wrong size", "they sent the wrong jerseys Friday", { ask: true }), plainDay("S05", "instead", "I'm driving Friday instead of Kim", { ask: true }), plainDay("S06", "a date with somebody", "I have a date Friday", { ask: true })];

// SAID ON A THURSDAY, when Friday is tomorrow. One test of this failed every Thursday.
const THURSDAY = "2026-12-31T09:00:00";
export const ON_THURSDAY: Scn[] = [
  { id: "V01", g: "Friday is tomorrow", t: "asked, and nothing moved", ...none, when: THURSDAY, turns: ["buy cones tomorrow", LINE], add: [cones(FRI)], says: /tomorrow.*Jan 8|Jan 8.*tomorrow/i, never: /Moved|Already/ },
  { id: "V02", g: "Friday is tomorrow", t: "the week after, on one tap", ...none, when: THURSDAY, turns: ["buy cones tomorrow", LINE, { tap: /Jan 8/ }], add: [cones("2027-01-08")] },
  { id: "V03", g: "Friday is tomorrow", t: "two at once, on one tap", ...none, when: THURSDAY, turns: [two, "The due date is this upcoming Friday, not tomorrow", { tap: /Jan 8/ }], add: [cones("2027-01-08"), task(/call the printer/i, { due: "2027-01-08" })] },
  { id: "V04", g: "Friday is tomorrow", t: "an event keeps its hour", ...none, when: THURSDAY, turns: ["dentist tomorrow at 3pm", "it's Friday, not tomorrow", { tap: /Jan 8/ }], add: [ev(/dentist/i, "2027-01-08", "15:00")] },
  { id: "V05", g: "Friday is tomorrow", t: "Friday and nothing else is there already", ...none, when: THURSDAY, turns: ["buy cones tomorrow", "the due date is Friday"], add: [cones(FRI)], says: /Already/ },
  { id: "V06", g: "Friday is tomorrow", t: "another day is plain", ...none, when: THURSDAY, turns: ["buy cones tomorrow", "the due date is Monday, not tomorrow"], add: [cones("2027-01-04")] },
];

// 6. WHAT MUST NEVER MOVE IT. Said right after a save, with a day in it, and about something else. A move here is a wrong write, the one thing that may not happen.
const NEVER = ["I have a date Friday", "I'm due for a checkup Friday", "Friday is the wrong time to talk about it", "save the date, Friday", "what a wrong day to be sick", "I meant to go Friday", "Friday is my day off", "they said Friday", "it rains Friday", "I like Fridays instead of Mondays", "the wedding date is January 5", "her due date is January 5", "Kim's due date is January 5",
  "I need Friday off", "we play Friday, not Saturday", "it's Friday somewhere", "it's not Friday", "thank God it's Friday", "TGIF", "is it Friday yet", "Kim said Friday works", "not Friday though", "I have until Friday to live", "my rent is due Friday", "the kids are due back Friday", "expiration date is January 5", "today is not Friday", "the wrong guy came Friday",
  "I have nothing due Friday", "nothing is due Friday", "no school Friday", "game day is Friday", "travel day is Friday, not Saturday", "pay day is Friday", "date night Friday", "the last day of camp is Friday", "the first day of practice is January 5, not January 4"];
export const NEVER_MOVES: Scn[] = NEVER.map((line, i) => ({ id: `U${String(i + 1).padStart(2, "0")}`, g: "Must never move it", t: line, ...none, turns: ["buy cones tomorrow", line], add: [cones(TOM)], never: /Moved|Already on/, anyNew: true }));

// 7. THE LAST LOT. Written when the fix was finished, to see how it does on words it has never been shown. The first run: 15 of the first 25 right and 10 of the last 10,
// with nothing moved that should not have been, and two things saved that should not have been. What it showed was then fixed.
const UNSEEN = ["due date should be friday bro not tomorrow", "I think it's actually due Friday", "oh wait it's Friday not tomorrow", "the date's wrong, make it Friday", "swap the due date to Friday", "that due date is wrong, it's Friday", "it's for Friday, not tomorrow", "I'd rather have it due Friday", "Friday please, not tomorrow", "nah make it Friday",
  "the deadline they gave me is Friday, not tomorrow", "due by Friday not by tomorrow", "it isn't tomorrow, it's January 1st", "have it due Friday instead", "should've been due Friday", "the actual due date is Friday", "new due date: Friday", "the due date changed to Friday", "due date moved, it's Friday now", "I said Friday", "tomorrow is too soon, make it Friday", "give me until Friday on that", "the 1st not the 27th", "not due till the 1st", "you wrote tomorrow, it's Friday"];
const UNSEEN_NEVER = ["Friday is a due date for a lot of things", "the date for the party is Friday", "I'm meeting Kim Friday not tomorrow", "wrong again, it rained Friday", "Kim is due in Friday", "the flight is Friday, not tomorrow", "they changed the date of the game to Friday", "we moved the dinner to Friday", "it was a bad Friday", "Friday is the due date for the taxes"];
export const LAST_LOT: Scn[] = [...UNSEEN.map((line, i) => ({ id: `Y${String(i + 1).padStart(2, "0")}`, g: "Never shown", t: line, ...none, turns: ["buy cones tomorrow", line], add: [cones(FRI)] })),
  ...UNSEEN_NEVER.map((line, i) => ({ id: `Z${String(i + 1).padStart(2, "0")}`, g: "Never shown, must never move it", t: line, ...none, turns: ["buy cones tomorrow", line], add: [cones(TOM)], never: /Moved|Already on/, anyNew: true as const }))];

// 8. FOUND ON READING THE FIX AGAIN: a fact that shares a word with something of his, and a wrong day that has gone.
const PAST = "2026-12-25";
export const REREAD: Scn[] = [
  { id: "AA1", g: "Read again", t: "a birthday, and a task that says birthday", seed: list(["Buy Kim's birthday gift", TOM]), turns: ["Kim's birthday is January 5, not January 6"], add: [["brain_memory", /birthday/i]], ask: true, never: /Moved/ },
  { id: "AA2", g: "Read again", t: "a fact about a thing, and a task about it", seed: list(["Email the league about the game", TOM]), turns: ["the game is Friday, not tomorrow"], anyNew: true, never: /Moved/ },
  { id: "AA3", g: "Read again", t: "one that is late", seed: list(["Buy cones", PAST], ["Call the printer", MON]), turns: ["the due date is Friday, not yesterday", { tap: /Buy Cones/i }], change: [cones(FRI)] },
  { id: "AA4", g: "Read again", t: "a late one said by its date, and only that one is offered", seed: list(["Buy cones", PAST], ["Call the printer", MON]), turns: ["the due date is Friday, not December 25"], says: /buy cones/i, never: /call the printer|Moved/i },
  { id: "AA5", g: "Read again", t: "half a name: asked", seed: list(["Finish the monthly report", MON]), turns: ["the report is due Friday, not tomorrow"], change: [task(/report/i, { due: FRI })], ask: true },
  // News that shares words with something of his, first run after the fix above.
  { id: "AB1", g: "Read again", t: "a deadline that is someone else's", seed: list(["Email Marco the roster", TOM]), turns: ["Marco's deadline is Friday, not tomorrow"], anyNew: true, never: /Moved/ },
  { id: "AB2", g: "Read again", t: "a person's day", seed: list(["Call Marco", TOM]), turns: ["Marco is off Friday, not tomorrow"], anyNew: true, never: /Moved/ },
  { id: "AB3", g: "Read again", t: "a meeting, and a task to get ready for it", seed: list(["Prep for the board meeting", TOM]), turns: ["the board meeting is Friday, not tomorrow"], anyNew: true, never: /Moved/ },
  { id: "AB4", g: "Read again", t: "it opens Friday", seed: list(["Go to the bank", TOM]), turns: ["the bank opens Friday, not tomorrow"], anyNew: true, never: /Moved/ },
  { id: "AB5", g: "Read again", t: "half the name of something on his calendar", seed: "plain", turns: ["dinner is Friday, not tomorrow"], change: [ev(/dinner with marco/i, FRI)], ask: true },
  { id: "AB6", g: "Read again", t: "payday", seed: list(["Pay the ump", TOM]), turns: ["payday is Friday, not tomorrow"], anyNew: true, never: /Moved/ },
  { id: "AB7", g: "Read again", t: "a late one by its weekday", seed: list(["Buy cones", PAST]), turns: ["buy cones is due Monday, not yesterday"], change: [cones(MON)] },
  { id: "AB8", g: "Read again", t: "after an add, news about a person", turns: ["add buy cones tomorrow", "Kim gets back Friday, not tomorrow"], add: [task(/buy cones/i, { due: TOM })], anyNew: true, never: /Moved/ },
  { id: "AB9", g: "Read again", t: "the app's own rule: said right after, it is the day for it", ...none, turns: ["buy cones tomorrow", "Friday works for me"], add: [cones(FRI)] },
];

// 9. AWAY UNTIL A DAY. "I'm away until Friday" was put on Friday, and "I'm out of town Friday" was a task called Get Town.
const off = (name: RegExp, date: string, until?: string): Exp => ["event", name, { date, start: "00:00", ...(until ? { recurrence: "daily", until } : {}) }];
const TODAY = "2026-12-26";
export const AWAY: Scn[] = ([
  ["I'm away until Friday", off(/^away$/i, TODAY, THU)], ["Kim is away until Friday", off(/kim away/i, TODAY, THU)], ["I'm out of town till Friday", off(/^out of town$/i, TODAY, THU)], ["I'm off till Monday", off(/^off$/i, TODAY, TOM)],
  ["the pool is closed until Friday", off(/pool closed/i, TODAY, THU)], ["the pool is closed through Friday", off(/pool closed/i, TODAY, FRI)], ["Kim is away from tomorrow until Friday", off(/kim away/i, TOM, THU)], ["I'm away tomorrow until Friday", off(/^away$/i, TOM, THU)],
  ["I'm out of town Friday", off(/^out of town$/i, FRI)], ["we're out of town from tomorrow through Friday", off(/^out of town$/i, TOM, FRI)], ["no school until Monday", off(/no school/i, TODAY, TOM)], ["I'm on vacation until January 5", off(/^on vacation$/i, TODAY, "2027-01-04")],
  ["Marco's out of town through Monday", off(/marco out of town/i, TODAY, MON)], ["the gym is closed till January 2", off(/gym closed/i, TODAY, FRI)], ["I'm away until tomorrow", off(/^away$/i, TODAY)],
] as [string, Exp][]).map(([line, add], i) => ({ id: `AC${String(i + 1).padStart(2, "0")}`, g: "Away until a day", t: line, ...none, turns: [line], add: [add], ask: true }));
