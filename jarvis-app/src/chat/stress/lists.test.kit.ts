// LISTS, THE WHOLE CLASS (2 January 2027): typed and pasted, with marks and without, on lines and on one line, under a day or a heading, with one of them
// there already, and every way he says which of the AI's own ideas he wants. The AI is on only where the list is its own.
import type { Exp, Scn } from "./run.test.kit";
import { answers } from "./run.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start?: string): Exp => ["event", name, { date, ...(start ? { start } : {}) }];
const OK = { tap: /^Approve/ };
const SIX = answers("Here are six things you could do next:\n\n1. Buy cones\n2. Call the printer\n3. Order jerseys\n4. Email the umpires\n5. Fix the net\n6. Print the roster\n\nWant me to add them?");
const TWO = answers("Two things stand out:\n\n1. Call the printer\n2. Order jerseys\n\nShould I add them as tasks?");
const WHY = answers("A few ideas:\n- **Buy cones**: you are down to four\n- **Call the printer** (the banner is late)\n- Order jerseys - Kim asked twice\n\nI can add any of these to your list.");
const LISTING = answers("You have two things tomorrow:\n1. Session with Kim at 10 AM\n2. Dinner with Marco at 7 PM");
const six = [/^buy cones$/i, /^call the printer$/i, /^order jerseys$/i, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n));
const offer = (m = SIX, q = "what should I do next for opening day, give me ideas"): Scn["turns"] => [{ model: [m] }, q];
const on = { ways: ["on"] as Scn["ways"] };
const S = (id: string, t: string, turns: Scn["turns"], rest: Partial<Scn>): Scn => ({ id, g: "Lists, the class", t, turns, ...rest });
export const LISTS: Scn[] = [
  S("L01", "typed lines", ["Buy cones\nCall the printer\nOrder jerseys"], { add: six.slice(0, 3) }),
  S("L02", "typed bullets", ["- Buy cones\n- Call the printer\n- Order jerseys"], { add: six.slice(0, 3) }),
  S("L03", "typed numbers on one line", ["1. Buy cones 2. Call the printer 3. Order jerseys"], { add: six.slice(0, 3) }),
  S("L04", "typed groceries", ["groceries: eggs, bread, chicken"], { add: [task(/^eggs$/i), task(/^bread$/i), task(/^chicken$/i)] }),
  S("L05", "typed day heading", ["Monday:\nBuy cones\nCall the printer"], { add: [task(/^buy cones$/i, { due: "2026-12-28" }), task(/^call the printer$/i, { due: "2026-12-28" })] }),
  S("L06", "typed list with an event", ["Tomorrow:\n- dentist at 3pm\n- buy cones"], { add: [ev(/^dentist$/i, "2026-12-27", "15:00"), task(/^buy cones$/i, { due: "2026-12-27" })] }),
  S("L07", "typed things with no verb", ["uniform sizes\nfield permit\nvan keys"], { add: [task(/^uniform sizes$/i), task(/^field permit$/i), task(/^van keys$/i)] }),
  S("L08", "typed: one there already", ["Buy milk\nBuy cones"], { add: [task(/^buy cones$/i)] }),
  S("L09", "pasted: one there already", [{ paste: "Buy milk\nBuy cones" }, OK], { add: [task(/^buy cones$/i)] }),
  S("L10", "pasted: twice in it", [{ paste: "Buy cones\nCall the printer\nBuy cones" }, OK], { add: six.slice(0, 2) }),
  S("L11", "pasted twice", [{ paste: "Buy cones\nCall the printer" }, OK, { paste: "Buy cones\nCall the printer" }, { maybe: /^Approve/ }], { add: six.slice(0, 2) }),
  S("L12", "pasted twice before yes", [{ paste: "Buy cones\nCall the printer" }, { paste: "Buy cones\nCall the printer" }, OK, { maybe: /^Approve/ }], { add: six.slice(0, 2) }),
  S("L13", "pasted on one line", [{ paste: "Buy cones, call the printer, order jerseys, email the umpires" }, OK], { add: six.slice(0, 4) }),
  S("L14", "pasted detail", [{ paste: "- Buy cones\n  - orange, 12 of them\n- Call the printer" }, OK], { add: [["task", /^buy cones$/i, { notes: /orange, 12 of them/ }], task(/^call the printer$/i)] }),
  S("L15", "pasted reminders", [{ paste: "Reminders:\nCall the bank tomorrow 9am\nTake the bins out Monday 7pm" }, OK], { add: [["task", /call the bank/i, { reminder: { time: "09:00", startDate: "2026-12-27" } }], ["task", /bins/i, { reminder: { time: "19:00", startDate: "2026-12-28" } }]] }),
  S("L16", "typed lines that are talk and a job", ["ugh long day\nI need to call the printer"], { add: [task(/^call the printer$/i)] }),
  S("L17", "typed lines that change things", ["move dinner with Marco to 8pm\nbuy cones"], { add: [task(/^buy cones$/i)], change: [["event", /dinner with marco/i, { start: "20:00" }]] }),
  S("L18", "typed undo of a list", ["Buy cones\nCall the printer\nOrder jerseys", "undo that"], { add: [] }),
  S("L19", "did you add them", ["- Buy cones\n- Call the printer", "did you add them all?"], { add: six.slice(0, 2) }),
  S("L20", "make them all due", ["add buy cones, call the printer and order jerseys", "make them all due monday"], { add: [/^buy cones$/i, /^call the printer$/i, /^order jerseys$/i].map((n) => task(n, { due: "2026-12-28" })) }),
  S("L21", "typed list, then a day for all", ["- Buy cones\n- Call the printer", "all of those by monday"], { add: [/^buy cones$/i, /^call the printer$/i].map((n) => task(n, { due: "2026-12-28" })) }),
  S("L22", "six, add them all", [...offer(), "Add them all"], { ...on, add: six }),
  S("L23", "six, yes", [...offer(), "yes"], { ...on, add: six }),
  S("L24", "six, do it", [...offer(), "do it"], { ...on, add: six }),
  S("L25", "six, add all six", [...offer(), "add all six"], { ...on, add: six }),
  S("L26", "six, first three", [...offer(), "add the first three"], { ...on, add: six.slice(0, 3) }),
  S("L27", "six, 2 and 4", [...offer(), "add 2 and 4"], { ...on, add: [six[1]!, six[3]!] }),
  S("L28", "six, all but the last", [...offer(), "add all but the last one"], { ...on, add: six.slice(0, 5) }),
  S("L29", "six, everything except jerseys", [...offer(), "everything except the jerseys"], { ...on, add: six.filter((_x, i) => i !== 2) }),
  S("L30", "six, for Friday", [...offer(), "add them all for friday"], { ...on, add: [/^buy cones$/i, /^call the printer$/i, /^order jerseys$/i, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n, { due: "2027-01-01" })) }),
  S("L31", "two, separate tasks", [...offer(TWO, "what stands out"), "separate tasks"], { ...on, add: six.slice(1, 3) }),
  S("L32", "two, as two tasks", [...offer(TWO, "what stands out"), "as two tasks"], { ...on, add: six.slice(1, 3) }),
  S("L33", "two, both", [...offer(TWO, "what stands out"), "both"], { ...on, add: six.slice(1, 3) }),
  S("L34", "two, one task", [...offer(TWO, "what stands out"), "make it one task"], { ...on, add: [task(/^call the printer and order jerseys$/i)] }),
  S("L35", "ideas with reasons", [...offer(WHY, "any ideas"), "add all three"], { ...on, add: six.slice(0, 3) }),
  S("L36", "ideas, no", [...offer(WHY, "any ideas"), "no thanks"], { ...on, add: [], ask: true }),
  S("L37", "a listing is not an offer", [...offer(LISTING, "hey what is going on tomorrow with everybody"), "yes"], { ...on, add: [], ask: true }),
  S("L38", "one line, two things, held, then separate tasks", ["cones and jerseys for opening day", "separate tasks"], { ways: ["off", "unreachable"], add: [task(/^cones for opening day$/i), task(/^jerseys for opening day$/i)] }),
  S("L39", "two done, make those separate", ["call the printer and order jerseys", "make those separate tasks"], { add: six.slice(1, 3) }),
  S("L40", "one of several, then separate", ["add milk, eggs and bread", "make those separate tasks"], { ways: ["off", "unreachable"], add: [/^milk$/i, /^eggs$/i, /^bread$/i].map((n) => task(n)), anyNew: true }),
  S("L41", "two done, make it one", ["call the printer and order jerseys", "make it one task"], { add: [task(/^call the printer and order jerseys$/i)] }),
  S("L42", "separate tasks, nothing there", ["separate tasks"], { add: [], ask: true }),
  S("L43", "all six, nothing there", ["add all six"], { add: [], ask: true }),
  S("L44", "what should I do for opening day", ["what should I do for opening day"], { add: [], ask: true, never: /Nothing on Your Calendar/ }),
  S("L45", "typed with a heading and bullets", ["things to buy\n- tape\n- ice\n- zip ties"], { add: [/^tape$/i, /^ice$/i, /^zip ties$/i].map((n) => task(n)) }),
  S("L46", "typed to do on one line", ["to do: call the printer, buy cones"], { add: [six[1]!, six[0]!] }),
  S("L47", "typed note over lines", ["note: ideas for camp\npizza friday\nkickball"], { add: [["note", /ideas for camp/i, {}]] }),
  S("L48", "typed list, then yes", ["- Buy cones\n- Call the printer", "yes"], { add: six.slice(0, 2) }),
  S("L49", "reminders on one line", ["reminders: call the bank tomorrow 9am, take the bins out Monday 7pm"], { add: [["task", /call the bank/i, { reminder: { time: "09:00", startDate: "2026-12-27" } }], ["task", /bins/i, { reminder: { time: "19:00", startDate: "2026-12-28" } }]] }),
  S("L50", "typed question over lines", ["what do I have tomorrow\nand monday"], { add: [] }),
];
