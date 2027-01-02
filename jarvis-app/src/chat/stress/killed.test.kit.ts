// THE PHONE PUTS THE APP AWAY AT EVERY POINT OF A SAVE (31 December 2026). iOS does it without asking. Whatever was on its way when it happened is there
// once, whole, after the app is opened again. `n` is how many writes got through, of any kind: his line, the plan's lines, the things themselves.
import type { Exp, Scn } from "./run.test.kit";
import { cut, flaky } from "./bench.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start: string): Exp => ["event", name, { date, start }];
const SEVEN = ["Buy cones", "Call the printer", "Order jerseys", "Email the umpires", "Fix the net", "Print the roster", "Wash the van"];
const dies = (n: number) => ({ why: `the app will die after ${n} writes`, do: async () => { cut(n, "hang", /./); } });
const each = (id: string, upTo: number, line: string, rest: Partial<Scn>): Scn[] => Array.from({ length: upTo }, (_, n) => ({ id: `${id}${String(n).padStart(2, "0")}`, g: "Killed halfway", t: `${line}, dead after ${n}`, ways: ["off", "on"], mk: flaky, turns: [dies(n), line, { killed: true }], ...rest }));
export const KILLED: Scn[] = [
  ...each("UA", 5, "add buy cones", { add: [task(/^buy cones$/i)] }),
  ...each("UB", 14, "add buy cones, call the printer and order jerseys", { add: [task(/^buy cones$/i), task(/^call the printer$/i), task(/^order jerseys$/i)] }),
  ...each("UC", 5, "dentist tuesday at 3pm", { add: [ev(/^dentist$/i, "2026-12-29", "15:00")] }),
  ...each("UD", 5, "move dinner with Marco to 8pm", { change: [ev(/dinner with marco/i, "2026-12-27", "20:00")] }),
  ...each("UE", 9, "dentist tuesday at 3pm and remind me to call Kim tomorrow at 9am", { add: [ev(/^dentist$/i, "2026-12-29", "15:00"), ["task", /call kim/i, { reminder: { time: "09:00", startDate: "2026-12-27" } }]] }),
  ...Array.from({ length: 10 }, (_, n): Scn => ({ id: `UF${String(n).padStart(2, "0")}`, g: "Killed halfway", t: `seven approved, dead after ${n}`, ways: ["off"], mk: flaky, turns: [{ paste: SEVEN.join("\n") }, dies(n), { tap: /^Approve/ }, { killed: true }, { maybe: /^(Approve|Try Again|Finish)/ }], add: SEVEN.map((s) => task(new RegExp(`^${s}$`, "i"))) })),
];
