// What he spent, said several at a time, and the day it was (parts.ts, deterministic.ts, 2 January 2027). "Yesterday I spent 42 on gas and 18 on lunch" filed the
// lunch under today, "paid Marco 40 and Kim 60" was "Got it", and "paid Marco 40 on Friday" was filed on the Friday to come.
import { describe, expect, it } from "vitest";
import { addDays } from "../schedule/calendar";
import { classifyLine } from "./deterministic";
import { readParts } from "./parts";

/** Saturday 26 December 2026: these readers are handed their day. */
const TODAY = "2026-12-26", ctx = { areas: [], people: [], projects: [] } as never;
const back = (n: number) => addDays(TODAY, -n);
const say = (line: string): string => { const all = readParts(line, TODAY, ctx, classifyLine) ?? [classifyLine(line, TODAY, ctx)]; return all.map((e) => (e.expense ? `${e.expense.merchant} ${e.expense.amountCents / 100} ${e.date}` : `${e.kind} ${e.title}${e.date ? " " + e.date : ""}`)).join(" / "); };
describe("the day he said once is the day of all of it", () => {
  it.each([["yesterday I spent 42 on gas and 18 on lunch", `Gas 42 ${back(1)} / Lunch 18 ${back(1)}`], ["I spent 42 on gas and 18 on lunch yesterday", `Gas 42 ${back(1)} / Lunch 18 ${back(1)}`], ["spent 42 on gas yesterday and 18 on lunch", `Gas 42 ${back(1)} / Lunch 18 ${back(1)}`],
    ["spent 42 on gas yesterday and 18 on lunch today", `Gas 42 ${back(1)} / Lunch 18 ${TODAY}`], ["spent 20 on gas and 15 on lunch and 9 on parking yesterday", `Gas 20 ${back(1)} / Lunch 15 ${back(1)} / Parking 9 ${back(1)}`], ["spent 42 on gas and 18 on lunch", `Gas 42 ${TODAY} / Lunch 18 ${TODAY}`]])("%s", (line, want) => { expect(say(line)).toBe(want); });
});
describe("several paid, and several bought", () => {
  it.each([["paid Marco 40 and Kim 60", `Marco 40 ${TODAY} / Kim 60 ${TODAY}`], ["paid Marco 40, Kim 60 and Dana 25", `Marco 40 ${TODAY} / Kim 60 ${TODAY} / Dana 25 ${TODAY}`], ["paid Marco 40 and Kim 60 on friday", `Marco 40 ${back(1)} / Kim 60 ${back(1)}`],
    ["bought cones for 30 and tape for 12 yesterday", `Cones 30 ${back(1)} / Tape 12 ${back(1)}`]])("%s", (line, want) => { expect(say(line)).toBe(want); });
  it("leaves what is still to be paid on the day it is for", () => { const said = say("paid Marco 40 and need to pay Kim 60 friday"); expect(said).toContain(`Marco 40 ${TODAY} / task `); expect(said).toContain(`Pay Kim 60 ${addDays(TODAY, 6)}`); });
  it("counts people and not money", () => { expect(say("got cones for 30 people")).not.toMatch(/Cones 30/); });
});
describe("a day gone by", () => {
  it.each([["paid Marco 40 on friday", `Marco 40 ${back(1)}`], ["spent 30 on gas monday", `Gas 30 ${back(5)}`], ["paid rent 1200 on the 1st", "Rent 1200 2026-12-01"], ["paid rent 1200 on the 20th", "Rent 1200 2026-12-20"], ["paid the ump 60 on saturday", `Ump 60 ${TODAY}`]])("%s", (line, want) => { expect(say(line)).toBe(want); });
});
