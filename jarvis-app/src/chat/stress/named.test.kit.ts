// WHAT HE CALLS A THING, AND WHAT HE ONLY POINTS AT (2 January 2027): a delete that says where the thing is or what kind it is, "it" with more after it, a name given to
// what was just made, and a plain job whose verb the app was never taught. Each with lines it must leave alone.
import type { Exp, Scn } from "./run.test.kit";
import { me } from "./bench.test.kit";
import { PLAIN } from "./run.test.kit";
import { CategoriesService } from "../../categories/CategoriesService";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start?: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, ...(start ? { start } : {}), ...f }];
const YES = { tap: /^(Approve|Delete|Cancel)/ }, TOM = "2026-12-27", FRI = "2027-01-01";
/** With the AI on and saying nothing, with it off, and with it not there: what the app is sure of never waits on it (2 January 2027: "1 and 3 are done" had been read right and
 *  handed on all the same, because "numbers" was taken for a word nobody had used). One that is the AI's to read when there is one says so with BY_IT. */
const EVERY: Scn["ways"] = ["on", "off", "unreachable"], BY_IT: Scn["ways"] = ["off", "unreachable"];
const S = (id: string, g: string, t: string, turns: Scn["turns"], rest: Partial<Scn>): Scn => ({ id, g, t, turns, ways: EVERY, ...rest });
const W = "Where it is, or what kind it is", P = "It, with more after it", N = "What it is called", J = "A plain job", D = "What he did, with the hour it was at", A = "What he arranged, to come";
const KIM = [/^kim lee$/i], MILK = [/^buy milk$/i], PLUMBER = [/^call the plumber$/i], PRACTICE = [/^team practice$/i];
const gone = (id: string, line: string, remove: RegExp[], more: Partial<Scn> = {}) => S(id, W, line, [line, YES], { remove, ...more });
/** Nothing is saved, changed or taken away, whatever is said back. */
const none = (id: string, g: string, line: string, more: Partial<Scn> = {}) => S(id, g, line, [line], { ask: true, ...more });
const job = (id: string, line: string, name?: RegExp) => S(id, J, line, [line], { add: [task(name ?? new RegExp(`^${line}$`, "i"))] });
const WORK = async (x: Parameters<typeof PLAIN>[0]) => { await PLAIN(x); await new CategoriesService(x.store!, me()).restore("work", { name: "Work", color: "blue", order: 0 } as never); };
export const NAMED: Scn[] = [
  // ---- where it is, or what kind it is ----
  gone("WA01", "delete Kim Lee from my contacts", KIM), gone("WA02", "take Kim Lee out of my contacts", KIM), gone("WA03", "remove Kim from my contacts", KIM),
  gone("WA04", "get rid of Kim Lee's contact", KIM), gone("WA05", "remove kim as a contact", KIM), gone("WA06", "delete the contact Kim", KIM), gone("WA07", "delete Kim's contact info", KIM),
  gone("WA08", "delete buy milk from my tasks", MILK), gone("WA09", "remove call the plumber from my task list", PLUMBER), gone("WA10", "strike buy milk from my list", MILK),
  gone("WA11", "take buy milk off my list", MILK), gone("WA12", "remove buy milk from my to do list please", MILK),
  gone("WA13", "delete team practice from my calendar", PRACTICE), gone("WA14", "clear the session with Kim off my calendar", [/^session with kim$/i]), gone("WA15", "take team practice off my schedule", PRACTICE),
  // A note goes to the Trash, and is there until it is emptied.
  ...(["take camp ideas out of my notes", "remove camp ideas from my notes", "delete my camp ideas note"].map((line, i) => S(`WA${16 + i}`, W, line, [line, YES], { change: [["note", /^camp ideas$/i, { deletedAt: /\d/ }]] }))),
  S("WA19", W, "a name that is a contact and an event", ["delete Kim", { tap: /^Kim Lee/ }, { maybe: /^(Delete|Approve)/ }], { remove: KIM }),
  S("WA20", W, "the same, and the event is meant", ["delete Kim", { tap: /^Session with Kim/ }, { maybe: /^(Delete|Approve)/ }], { remove: [/^session with kim$/i] }),
  S("WA21", W, "two contacts fit", ["delete Jesse from my contacts", { tap: /^Jesse Reed/ }, { maybe: /^(Delete|Approve)/ }], { remove: [/^jesse reed$/i] }),
  S("WA22", W, "the done ones", ["delete the done ones from my list", YES], { seed: async (x) => { await PLAIN(x); const id = await x.tasks.createTask("Wash the van"); await x.tasks.toggleDone(id!); }, remove: [/^wash the van$/i] }),
  S("WA23", W, "a day off the calendar", ["delete Sunday from my calendar", YES], { remove: [/^dinner with marco$/i, /^session with kim$/i] }),
  S("WA24", W, "a bill by its kind", ["delete the bill Netflix", YES], { seed: async (x) => { await PLAIN(x); await x.ledger.addBill({ vendor: "Netflix", amount: "15.49", currency: "USD", dueDate: "2026-12-30" } as never, "manual"); }, remove: [/^netflix$/i] }),
  S("WA25", W, "the event is meant, not the contact", ["delete the session with Kim", YES], { remove: [/^session with kim$/i] }),
  S("WA26", W, "no such contact", ["delete Dana from my contacts"], { says: /can.t find Dana in your contacts|\(the model\)|Holding/i }),
  S("WA27", W, "it, off the list", ["buy tape", "take it off my list", { maybe: /^(Delete|Approve)/ }], { add: [] }),
  none("WB01", W, "delete Kim's number"), none("WB02", W, "remove me from the list"), none("WB03", W, "remove the staples from the wall"), none("WB04", W, "take Kim off the roster", { anyNew: true }),
  S("WB05", W, "a chore is a chore", ["take the roast out of the freezer"], { add: [task(/^take the roast out of the freezer$/i)] }),
  S("WB06", W, "off the list, and one on it", ["delete buy milk from my list and add eggs", YES], { add: [task(/eggs/i)], remove: MILK }),
  // ---- it, with more after it ----
  none("WC01", P, "put that under Work"), none("WC02", P, "give it to Kim"), none("WC03", P, "text him the address"), none("WC04", P, "take that back to the store"), none("WC05", P, "drop them off at the gym"),
  none("WC06", P, "call him back"), none("WC07", P, "hang this on the wall"), none("WC08", P, "remind me to call him back at 5"), none("WC09", P, "sign it by friday"), none("WC10", P, "ask them about the field"),
  S("WC11", P, "what was just made goes under an area", ["buy tape", "put that under Work"], { seed: WORK, add: [task(/^buy tape$/i, { category: "work" })] }),
  S("WC12", P, "the word names it itself", ["fix this gate"], { ways: BY_IT, add: [task(/^fix (?:this|the) gate$/i)] }),
  none("WC13", P, "take it easy"), none("WC14", P, "keep that in mind"), none("WC15", P, "that's it for tonight"), none("WC16", P, "catch you in the morning"), none("WC17", P, "stay safe"),
  // "This Friday" is a day, whatever was said before it: it was "Email Kim About the Roster", right after the roster was put on his list.
  ...([["WC18", "email Kim about this friday", /^email kim about this friday$/i], ["WC19", "email Kim about that friday", /^email kim about that friday$/i], ["WC20", "call Kim about this monday's practice", /^call kim about this monday's practice$/i],
    ["WC21", "send that friday", /^send the roster$/i], ["WC22", "send this friday", /^send the roster$/i], ["WC23", "send it friday", /^send the roster$/i], ["WC24", "email that to Kim friday", /^email the roster to kim$/i]] as const)
    .map(([id, line, name]) => S(id, P, line, ["print the roster friday", line], { add: [task(/^print the roster$/i, { due: FRI }), task(name)] })),
  none("WC25", P, "send this friday"),
  // ---- what it is called ----
  S("WD01", N, "call it", ["buy tape", "call it Tape Run"], { add: [task(/^tape run$/i)] }), S("WD02", N, "rename it", ["buy tape", "rename it Tape Run"], { add: [task(/^tape run$/i)] }),
  S("WD03", N, "the name should be", ["buy tape", "the name should be Tape Run"], { add: [task(/^tape run$/i)] }), S("WD04", N, "make it say", ["buy tape", "make it say buy grip tape"], { add: [task(/^buy grip tape$/i)] }),
  S("WD05", N, "an event", ["dinner with Kim friday at 6", "call it Team Dinner"], { add: [ev(/^team dinner$/i, FRI, "18:00")] }), S("WD06", N, "an event, by title", ["lunch with Kim friday at noon", "title it Budget Lunch"], { add: [ev(/^budget lunch$/i, FRI, "12:00")] }),
  S("WD07", N, "the first of two", ["buy tape and wash the van", "call the first one Tape Run"], { add: [task(/^tape run$/i), task(/^wash the van$/i)] }),
  none("WD08", N, "call it Tape Run"), none("WD09", N, "call it a day"), none("WD10", N, "call it off"), none("WD11", N, "call that number"),
  S("WD12", N, "a job with the same verb", ["label the boxes"], { add: [task(/^label the boxes$/i)] }),
  // ---- a plain job, whatever the verb ----
  job("WE01", "restock the first aid kit"), job("WE02", "sharpen the blades"), job("WE03", "rotate the tires"), job("WE04", "laminate the roster cards"), job("WE05", "chalk the field"), job("WE06", "photocopy the waiver"),
  job("WE07", "grease the hinges"), job("WE08", "inventory the jerseys"), job("WE09", "disinfect the mats"), job("WE10", "map out the spring season"),
  S("WE11", J, "with a day", ["restock the first aid kit tomorrow"], { add: [task(/^restock the first aid kit$/i, { due: TOM })] }),
  S("WE12", J, "with somebody", ["circle back with the sponsor"], { add: [task(/^circle back with the sponsor$/i)] }),
  // ---- what he already did is never on his calendar for the Friday to come, and what he arranged is the thing itself ----
  ...["called the plumber at 4 friday", "met Kim at 3 friday", "took the van in at 9 monday", "saw Marco at 5 friday", "coached at 5 thursday", "left the keys with Kim at 4 friday", "paid the ump at 5", "dropped the kids off at 8 monday", "I called the plumber at 4 friday",
    "worked out at 6 monday", "picked up the jerseys at 9 saturday", "invited Kim to dinner at 7 friday"].map((line, i) => none(`DI${String(i + 1).padStart(2, "0")}`, D, line)),
  S("DI20", D, "a name that begins with such a word", ["Left Field practice at 5 friday"], { add: [ev(/^left field practice$/i, FRI, "17:00")] }), S("DI21", D, "another", ["sold out show at 8pm friday"], { add: [ev(/^sold out show$/i, FRI, "20:00")] }),
  ...([["booked dinner with Kim friday at 7", /^dinner with kim$/i, FRI, "19:00"], ["I booked dinner with Kim friday at 7", /^dinner with kim$/i, FRI, "19:00"], ["scheduled the dentist for 9 monday", /^dentist$/i, "2026-12-28", "09:00"], ["got practice at 5 friday", /^practice$/i, FRI, "17:00"],
    ["reserved cage 2 for 5 friday", /^cage 2$/i, FRI, "17:00"], ["planned a cookout for 4 saturday", /^cookout$/i, "2027-01-02", "16:00"], ["signed up for the clinic at 9 saturday", /^clinic$/i, "2027-01-02", "09:00"], ["made dinner reservations for 7 friday at Alba", /^dinner reservations/i, FRI, "19:00"]] as const)
    .map(([line, name, day, at], i) => S(`AR${String(i + 1).padStart(2, "0")}`, A, line, [line], { add: [ev(name, day, at)] })),
  none("AR20", A, "booked the flight"), none("AR21", A, "booked the field yesterday at 6"), none("AR22", A, "I'm booked solid from 3 to 7 friday", { anyNew: true }),
  none("WE14", J, "good practice today"), none("WE15", J, "practice ran long"), none("WE16", J, "that went well"), none("WE17", J, "Boyle is a pain"),
];
