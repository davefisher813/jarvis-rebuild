// EDIT AND RESEND, AND TRY AGAIN (2 January 2027; chat/inPlaceOf.ts). A line he changes and sends again stands for the first one: what the first one did is taken back, whatever it
// did. Before this "remind me to call Kim at 9", changed to 10, was two reminders, and "milk and eggs" changed to "milk and bread" was both.
import type { Exp, Scn } from "./run.test.kit";
import { answers, calls } from "./run.test.kit";
import { cut, flaky } from "./bench.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start?: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, ...(start ? { start } : {}), ...f }];
const paid = (name: RegExp, cents: number): Exp => ["money_tx", name, { amountCents: cents }];
const TOM = "2026-12-27", TUE = "2026-12-29", FRI = "2027-01-01", on = { ways: ["on"] as Scn["ways"] };
const S = (id: string, g: string, t: string, turns: Scn["turns"], rest: Partial<Scn>): Scn => ({ id, g, t, turns, ...rest });
const E = "Edit and Resend", T = "Try Again";
/** His first line, changed to the second and sent again. */
const to = (a: string, b: string, rest: Partial<Scn>, ...before: Scn["turns"]): [Scn["turns"], Partial<Scn>] => [[...before, a, { resend: b, of: new RegExp(a.slice(0, 18).replace(/[$()?]/g, "."), "i") }], rest];
const pairs: [string, [Scn["turns"], Partial<Scn>]][] = [
  ["the hour of a reminder", to("remind me to call Kim tomorrow at 9am", "remind me to call Kim tomorrow at 10am", { add: [["task", /call kim/i, { reminder: { time: "10:00", startDate: TOM } }]] })],
  ["the hour of an event", to("dentist friday at 3pm", "dentist friday at 4pm", { add: [ev(/^dentist$/i, FRI, "16:00")], never: /Is There at|Add a Second/ })],
  ["what is on a list", to("buy milk and eggs", "buy bread and eggs", { add: [task(/bread/i)] })],
  ["several things in one line", to("dentist tuesday at 3pm, buy cones and call the printer", "dentist tuesday at 4pm and call the printer", { add: [ev(/^dentist$/i, TUE, "16:00"), task(/^call the printer$/i)] })],
  ["what he spent", to("spent 42 on gas", "spent 24 on gas", { add: [paid(/gas/i, 2400)] })],
  ["a change to one he has: the first change is undone", to("move dinner with Marco to 8pm", "move dinner with Marco to 9pm", { add: [], change: [["event", /dinner with marco/i, { start: "21:00" }]] })],
  ["done, and it was the other one", to("call the plumber is done", "buy milk is done", { add: [], change: [["task", /buy milk/i, { done: true }]] })],
  ["a question: nothing is saved, and the first answer is gone", to("what's tomorrow", "what's monday", { add: [], says: /Team Practice/ })],
  ["a fact about somebody", to("Kim's birthday is June 4", "Kim's birthday is June 14", { add: [], change: [["person", /kim lee/i, { birthday: /June 14/ }]] })],
  ["from a task to a reminder", to("call the vet", "remind me to call the vet tomorrow at 9am", { add: [["task", /call the vet/i, { reminder: { time: "09:00", startDate: TOM } }]] })],
  ["a list, line by line", to("Buy cones\nCall the printer\nOrder jerseys", "Buy cones\nCall the printer", { add: [task(/^buy cones$/i), task(/^call the printer$/i)] })],
  ["a card he had not answered", to("delete call the plumber", "delete buy milk", { add: [] })],
  ["the same words again", to("buy tape", "buy tape", { add: [task(/^buy tape$/i)] })],
];
export const RESENDS: Scn[] = [
  ...pairs.map(([t, [turns, rest]], i) => S(`RS${String(i + 1).padStart(2, "0")}`, E, t, turns, rest)),
  S("RT01", E, "an earlier one, with others said since: only that one changes", ["buy tape", "buy cones", "call the printer", { resend: "buy rope", of: /^buy tape$/ }], { add: [task(/^buy rope$/i), task(/^buy cones$/i), task(/^call the printer$/i)] }),
  S("RT02", E, "Keep Both keeps both", ["buy tape", { resend: "buy rope", of: /^buy tape$/, keep: true }], { add: [task(/^buy tape$/i), task(/^buy rope$/i)] }),
  S("RT03", E, "a card he said yes to: it is taken back, and the new one asks", ["delete call the plumber", { tap: /^Delete/ }, { resend: "delete buy milk", of: /^delete call/ }, { maybe: /^Delete/ }], { add: [], remove: [/buy milk/i] }),
  S("RT04", E, "the answer to a question: the question has the new answer", ["dentist friday", "9am", { resend: "10am", of: /^9am$/ }], { add: [ev(/^dentist$/i, FRI, "10:00")] }),
  S("RT05", E, "changed twice", ["buy tape", { resend: "buy rope", of: /^buy tape$/ }, { resend: "buy string", of: /^buy rope$/ }], { add: [task(/^buy string$/i)] }),
  S("RT06", E, "then taken back", ["buy tape", { resend: "buy rope", of: /^buy tape$/ }, { tap: /^Undo/ }], { add: [] }),
  S("RT07", E, "and nothing of the first is left to follow up on", ["dentist friday at 3pm", { resend: "haircut friday at 3pm", of: /^dentist/ }, "make it 4pm"], { add: [ev(/^haircut$/i, FRI, "16:00")] }),
  S("RT08", E, "said to the AI, and then something the app can do", [{ model: [answers("Pasta, and plenty of it.")] }, "what would you cook for eleven hungry kids", { resend: "buy pasta", of: /^what would you/ }], { ...on, add: [task(/^buy pasta$/i)] }),
  S("RT09", E, "one he changed by hand since stays, and he keeps it", ["buy tape", { why: "he renames it on its page", do: async (x) => { const t = (await x.tasks.listTasks()).find((y) => /tape/i.test(y.data.text))!; await x.tasks.editText(t.id, "Buy duct tape"); } }, { resend: "buy rope", of: /^buy tape$/ }], { add: [task(/^buy duct tape$/i), task(/^buy rope$/i)] }),
  S("RT10", E, "one that was being held, changed to one the app can read: only that one is done", ["whatever you think the parents need to hear, sort it out between you", { resend: "buy pasta", of: /^whatever you/ }, { ai: true }, { wait: 3000 }], { ways: ["off"], add: [task(/^buy pasta$/i)], never: /(?:Holding this)[^|]*$/ }),
  S("RT11", E, "one that was done, changed to one nobody can read yet: what the first did stands until somebody can", ["buy tape", { resend: "whatever you think the parents need to hear, sort it out between you", of: /^buy tape$/ }], { ways: ["off"], add: [task(/^buy tape$/i)], says: /Holding this/ }),
  S("RT12", E, "and that one changed again: the first goes too, and the last one is the only one", ["buy tape", { resend: "whatever you think the parents need to hear, sort it out between you", of: /^buy tape$/ }, { resend: "buy rope", of: /^whatever you/ }], { ways: ["off"], add: [task(/^buy rope$/i)] }),
  S("RT13", E, "pasted words he put right in a place are pasted words still: they ask", [{ paste: "Team dinner Friday at 7pm at Luigi's on Main" }, { resend: "Team dinner Friday at 6pm at Luigi's on Main", of: /^Team dinner/ }], { add: [] }),
  S("RT14", E, "and the card is the changed one", [{ paste: "Team dinner Friday at 7pm at Luigi's on Main" }, { resend: "Team dinner Friday at 6pm at Luigi's on Main", of: /^Team dinner/ }, { maybe: /^(?:Add|Approve)/ }], { add: [ev(/team dinner/i, FRI, "18:00")], ask: true }),
  S("RT15", E, "what he said to a question with two answers, changed", ["Jesse's birthday is June 4", "Reed", { resend: "Miller", of: /^Reed$/ }], { change: [["person", /jesse miller/i, { birthday: /June 4/ }]] }),
  S("RT17", E, "something at an hour, and it was another thing at that hour", ["email Jesse tomorrow at 9am about the camp", { resend: "call Jesse tomorrow at 9am about the camp", of: /^email Jesse/ }], { add: [ev(/call jesse/i, TOM, "09:00")] }),
  S("RT18", E, "a no, changed to a yes", ["delete call the plumber", "no", { resend: "yes", of: /^no$/ }], { add: [], remove: [/call the plumber/i] }),
  S("RT19", E, "his answer to a question, changed to something else altogether: the question asks again, and the other thing is done", ["dentist friday", "9am", { resend: "buy tape", of: /^9am$/ }], { add: [task(/^buy tape$/i)] }),
  S("RT16", E, "a yes, changed to a no", ["delete call the plumber", "yes", { resend: "no", of: /^yes$/ }], { add: [] }),
  ...Array.from({ length: 12 }, (_, n): Scn => ({ id: `RK${String(n).padStart(2, "0")}`, g: E, t: `the app dies after ${n} writes of it`, ways: ["off", "on"], mk: flaky, turns: ["remind me to call Kim tomorrow at 9am", { why: `the app will die after ${n} writes`, do: async () => { cut(n, "hang", /./); } }, { resend: "remind me to call Kim tomorrow at 10am", of: /^remind me/ }, { killed: true }, { wait: 1500 }], add: [["task", /call kim/i, { reminder: { time: "10:00", startDate: TOM } }]] })),
  S("RY01", T, "the second answer takes the place of the first", [{ model: [answers("Pasta, and plenty of it.")] }, "what would you cook for eleven hungry kids", { model: [answers("Chili and rice.")] }, { tap: /^Try Again/ }], { ...on, add: [], says: /Chili and rice/ }),
  S("RY02", T, "a card the first try put up is still there, and is not put up twice", [{ model: [calls(["create_task", { text: "Buy cones" }]), answers("Cones are what you are short of.")] }, "help me be ready for opening day, whatever you think it needs", { model: [calls(["create_task", { text: "Buy cones" }]), answers("Cones.")] }, { tap: /^Try Again/ }, { tap: /^(?:Add Task|Approve)/ }], { ...on, add: [task(/^buy cones$/i)] }),
];
