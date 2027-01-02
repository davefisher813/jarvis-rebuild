// WHAT HE PUT RIGHT STAYS RIGHT (W8, Dave's ruling relayed 1 January 2027: "corrections stick"). An area he moved a thing to, and how a name of his is spelled: said once, kept as
// his rule, used on the next line, taken back by the same Undo. And the fixes that are about one thing only, which teach nothing.
import { CategoriesService } from "../../categories/CategoriesService";
import type { Exp, Scn } from "./run.test.kit";
import { answers, calls, PLAIN } from "./run.test.kit";
import { me } from "./bench.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, start, ...f }];
/** A rule of his has no name of its own: what it is about is in its two sides. */
const rule = (scope: "capture.category" | "name.spelling", from: string, to: string): Exp => ["learned_rule", /^$/, { scope, from, to }];
const TOM = "2026-12-27", FRI = "2027-01-01";
const areas: Scn["seed"] = async (x) => {
  await PLAIN(x);
  const s = new CategoriesService(x.store!, me());
  for (const [i, [id, name]] of ([["a-squad", "Elite Squad"], ["a-work", "Work"], ["a-family", "Family"]] as const).entries()) await s.restore(id, { name, color: "teal", order: i } as never);
};
/** With the AI on and saying nothing, with it off, and with it not there: what the app is sure of never waits on it (2 January 2027: "1 and 3 are done" had been read right and
 *  handed on all the same, because "numbers" was taken for a word nobody had used). */
const EVERY: Scn["ways"] = ["on", "off", "unreachable"];
const S = (id: string, g: string, t: string, turns: Scn["turns"], rest: Partial<Scn>): Scn => ({ id, g, t, turns, ways: EVERY, seed: areas, ...rest });
const A = "An area he put right", N = "How a name is spelled", O = "About one thing only";
export const STICKS: Scn[] = [
  S("ST01", A, "the next one with that name goes there too", ["buy tape for Elite Squad", "put that under Work", "print the Elite Squad roster friday"],
    { add: [task(/buy tape/i, { category: "a-work" }), task(/print the elite squad roster/i, { category: "a-work", due: FRI }), rule("capture.category", "Elite Squad", "a-work")], says: /Remembered · Elite Squad Goes to Work/ }),
  S("ST02", A, "the same, all of it typed small", ["buy tape for elite squad", "put that under work", "print the elite squad roster friday"],
    { add: [task(/buy tape/i, { category: "a-work" }), task(/print the elite squad roster/i, { category: "a-work", due: FRI }), rule("capture.category", "Elite Squad", "a-work")] }),
  S("ST03", A, "undo takes back both", ["buy tape for Elite Squad", "put that under Work", "undo", "print the Elite Squad roster friday"],
    { add: [task(/buy tape/i, { category: null }), task(/print the elite squad roster/i, { category: null, due: FRI })] }),
  S("ST04", A, "he puts it somewhere else: the last one stands", ["buy tape for Elite Squad", "put that under Work", "put it under Family", "print the Elite Squad roster friday"],
    { add: [task(/buy tape/i, { category: "a-family" }), task(/print the elite squad roster/i, { category: "a-family" }), rule("capture.category", "Elite Squad", "a-family")] }),
  S("ST05", A, "an event, and the next event", ["Elite Squad workout tomorrow at 5pm", "put that under Work", "Elite Squad film friday at 6pm"],
    { add: [ev(/elite squad workout/i, TOM, "17:00", { category: "a-work" }), ev(/elite squad film/i, FRI, "18:00", { category: "a-work" }), rule("capture.category", "Elite Squad", "a-work")] }),
  S("ST06", A, "two in one line, put there together", ["buy tape for Elite Squad and print the Elite Squad roster", "put both under Work", "wash the Elite Squad van"],
    { add: [task(/buy tape/i, { category: "a-work" }), task(/print the elite squad roster/i, { category: "a-work" }), task(/wash the elite squad van/i, { category: "a-work" }), rule("capture.category", "Elite Squad", "a-work")] }),
  S("ST07", A, "across a closed app", ["buy tape for Elite Squad", "put that under Work", { reopen: true }, "print the Elite Squad roster friday"],
    { add: [task(/buy tape/i, { category: "a-work" }), task(/print the elite squad roster/i, { category: "a-work" }), rule("capture.category", "Elite Squad", "a-work")] }),
  // ---- nothing to learn from ----
  S("ST20", O, "no name in it", ["buy cones", "put that under Work", "buy tape"], { add: [task(/^buy cones$/i, { category: "a-work" }), task(/^buy tape$/i, { category: null })], never: /Remembered/ }),
  S("ST21", O, "one this conversation did not make", ["put call the plumber under Work", "call the electrician"], { add: [task(/call the electrician/i, { category: null })], change: [["task", /call the plumber/i, { category: "a-work" }]], never: /Remembered/ }),
  S("ST22", O, "somebody else, and not how he is spelled", ["lunch with Mario tomorrow at noon", "I meant Marco", "lunch with Mario friday at noon"],
    { add: [ev(/lunch with marco/i, TOM, "12:00"), ev(/lunch with mario/i, FRI, "12:00")], never: /Remembered/ }),
  S("ST23", O, "one of his people is spelled that way", ["call Jesse tomorrow", "it's spelled Jessie", "call Jesse friday"], { add: [task(/^call jessie$/i, { due: TOM }), task(/^call jesse$/i, { due: FRI })], never: /Remembered/ }),
  // ---- how a name is spelled ----
  S("ST30", N, "said once", ["call Carrigan tomorrow", "it's spelled Kerrigan", "email Carrigan friday"],
    { add: [task(/^call kerrigan$/i, { due: TOM }), task(/^email kerrigan$/i, { due: FRI }), rule("name.spelling", "Carrigan", "Kerrigan")], says: /Remembered · Kerrigan, Not Carrigan/ }),
  S("ST31", N, "letter by letter", ["call Carrigan tomorrow", "K-E-R-R-I-G-A-N", "email Carrigan friday"],
    { add: [task(/^call kerrigan$/i, { due: TOM }), task(/^email kerrigan$/i, { due: FRI }), rule("name.spelling", "Carrigan", "Kerrigan")] }),
  S("ST32", N, "one name for another that sounds the same", ["lunch with Carrigan tomorrow at noon", "change Carrigan to Kerrigan", "lunch with Carrigan friday at noon"],
    { add: [ev(/^lunch with kerrigan$/i, TOM, "12:00"), ev(/^lunch with kerrigan$/i, FRI, "12:00"), rule("name.spelling", "Carrigan", "Kerrigan")] }),
  S("ST33", N, "undo takes back both", ["call Carrigan tomorrow", "it's spelled Kerrigan", "undo", "email Carrigan friday"], { add: [task(/^call carrigan$/i, { due: TOM }), task(/^email carrigan$/i, { due: FRI })] }),
  S("ST34", N, "typed small the next time", ["call Carrigan tomorrow", "it's spelled Kerrigan", "email carrigan friday"],
    { add: [task(/^call kerrigan$/i, { due: TOM }), task(/^email kerrigan$/i, { due: FRI }), rule("name.spelling", "Carrigan", "Kerrigan")] }),
  S("ST35", N, "asked about by the old spelling, it is found", ["call Carrigan tomorrow", "it's spelled Kerrigan", "I called Carrigan"],
    { add: [["task", /^call kerrigan$/i, { done: true }], rule("name.spelling", "Carrigan", "Kerrigan")] }),
  S("ST36", N, "pasted words are left as they were written", ["call Carrigan tomorrow", "it's spelled Kerrigan", { paste: "email Carrigan about the field" }, { maybe: /^Approve/ }],
    { add: [task(/^call kerrigan$/i, { due: TOM }), task(/email carrigan about the field/i), rule("name.spelling", "Carrigan", "Kerrigan")] }),
  // A short name is the commonest fix of all, and every sound of it has to be the same.
  S("ST37", N, "a short one, put right by the two of them", ["lunch with Jon tomorrow at noon", "it's John, not Jon", "call Jon friday"],
    { add: [ev(/^lunch with john$/i, TOM, "12:00"), task(/^call john$/i, { due: FRI }), rule("name.spelling", "Jon", "John")], says: /Remembered · John, Not Jon/ }),
  S("ST38", N, "a short one his phone wrote down, put right in the box", [{ heard: "call Sara tomorrow", send: "call Sarah tomorrow" }, { heard: "email Sara friday" }],
    { add: [task(/^call sarah$/i, { due: TOM }), task(/^email sarah$/i, { due: FRI }), rule("name.spelling", "Sara", "Sarah")] }),
  S("ST39", O, "a short one that is somebody else", ["lunch with Tim tomorrow at noon", "it's Tom, not Tim", "call Tim friday"],
    { add: [ev(/^lunch with tom$/i, TOM, "12:00"), task(/^call tim$/i, { due: FRI })], never: /Remembered/ }),
  // ---- what his phone wrote down, put right ----
  S("ST40", N, "put right in the box before it went, and the next one lands right", [{ heard: "call Carrigan tomorrow", send: "call Kerrigan tomorrow" }, { heard: "email Carrigan friday" }],
    { add: [task(/^call kerrigan$/i, { due: TOM }), task(/^email kerrigan$/i, { due: FRI }), rule("name.spelling", "Carrigan", "Kerrigan")], says: /Remembered · Kerrigan, Not Carrigan[\s\S]*\[in the box: email Kerrigan friday\]/ }),
  S("ST41", N, "with more added to the line as well", [{ heard: "call Carrigan tomorrow", send: "call Kerrigan about the roof tomorrow" }, { heard: "email Carrigan friday" }],
    { add: [task(/^call kerrigan about the roof$/i, { due: TOM }), task(/^email kerrigan$/i, { due: FRI }), rule("name.spelling", "Carrigan", "Kerrigan")] }),
  S("ST42", N, "by changing the line and sending it again", ["call Carrigan tomorrow", { resend: "call Kerrigan tomorrow", of: /carrigan/i }, "email Carrigan friday"],
    { add: [task(/^call kerrigan$/i, { due: TOM }), task(/^email kerrigan$/i, { due: FRI }), rule("name.spelling", "Carrigan", "Kerrigan")], says: /Remembered · Kerrigan, Not Carrigan/ }),
  S("ST43", N, "undo takes back both", [{ heard: "call Carrigan tomorrow", send: "call Kerrigan tomorrow" }, "undo", { heard: "email Carrigan friday" }], { add: [task(/^email carrigan$/i, { due: FRI })] }),
  S("ST44", O, "another word put right in the box", [{ heard: "call the dentist tomorrow", send: "call the dentist friday" }, { heard: "email the dentist tomorrow" }],
    { add: [task(/^call the dentist$/i, { due: FRI }), task(/^email the dentist$/i, { due: TOM })], never: /Remembered/ }),
  S("ST45", O, "another person put in the box, and not how one is spelled", [{ heard: "lunch with Mario tomorrow at noon", send: "lunch with Marco tomorrow at noon" }, { heard: "lunch with Mario friday at noon" }],
    { add: [ev(/^lunch with marco$/i, TOM, "12:00"), ev(/^lunch with mario$/i, FRI, "12:00")], never: /Remembered/ }),
  // ---- whoever reads the line ----
  S("ST50", A, "what the AI makes goes where he put the last one", ["buy tape for Elite Squad", "put that under Work", { model: [calls(["create_task", { text: "Sort out the Elite Squad banner" }]), answers("It's on your list.")] }, "that elite squad banner is a whole mess and I guess I'm the one who has to sort out the elite squad banner"],
    { ways: ["on"], add: [task(/buy tape/i, { category: "a-work" }), task(/sort out the elite squad banner/i, { category: "a-work" }), rule("capture.category", "Elite Squad", "a-work")] }),
];
