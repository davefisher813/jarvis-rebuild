// TWO PEOPLE WITH ONE NAME (31 December 2026): Jesse Reed and Jesse Miller are both in his contacts. Which one is his to say, and nothing is put on either
// until he does. Written with the right answer first. Every name is made up.
import type { Exp, Scn } from "./run.test.kit";
const TUE = "2026-12-29";
const WHICH = /Jesse Reed[\s\S]*Jesse Miller|Jesse Miller[\s\S]*Jesse Reed/i;
const rows = (id: string, g: string, all: [string | string[], Partial<Scn>][]): Scn[] => all.map(([line, x], i) => { const turns = (typeof line === "string" ? [line] : line) as Scn["turns"]; return { id: `${id}${String(i + 1).padStart(2, "0")}`, g, t: turns.map((t) => (typeof t === "string" ? t : "tap")).join(" >> "), ways: ["off", "unreachable"], turns, ...x }; });
const asks: Partial<Scn> = { add: [], change: [], says: WHICH, ask: true };
const reed = (f: Record<string, unknown>): Partial<Scn> => ({ change: [["person", /jesse reed/i, f] as Exp] });
const TAP = { tap: /Jesse Reed/ };
export const SAME: Scn[] = [
  ...rows("XA", "A fact about one of two", [
    ["Jesse's number is 555-201-9999", asks], ["Jesse's phone is 555-201-9999", asks], ["Jesse's email is jesse@example.com", asks], ["save Jesse's number, 555-201-9999", asks], ["Jesse's cell is 555-201-9999", asks], ["add Jesse's number 555-201-9999", asks],
    ["Jesse's birthday is March 4", asks], ["Jesse's new number is 555-201-9999", asks], ["change Jesse's number to 555-201-9999", asks], ["Jesse lives at 12 Oak Street", { ...asks, says: undefined }],
  ]),
  ...rows("XB", "And then he says which", [
    [["Jesse's number is 555-201-9999", TAP as never], reed({ phone: /555.?201.?9999/ })],
    [["Jesse's email is jesse@example.com", TAP as never], reed({ email: /jesse@example\.com/i })],
    [["Jesse's number is 555-201-9999", "Reed"], reed({ phone: /555.?201.?9999/ })],
    [["Jesse's number is 555-201-9999", "Jesse Reed"], reed({ phone: /555.?201.?9999/ })],
    [["Jesse's number is 555-201-9999", "the Reed one"], reed({ phone: /555.?201.?9999/ })],
  ]),
  ...rows("XC", "One of them by the whole name", [
    ["Jesse Reed's number is 555-201-9999", reed({ phone: /555.?201.?9999/ })], ["Jesse Reed's email is jesse@example.com", reed({ email: /jesse@example\.com/i })],
  ]),
  ...rows("XD", "Asked about one of two", [
    ["what's Jesse's number", { ...asks }], ["what's Jesse's email", { ...asks }], ["call Jesse tuesday", { add: [["task", /call jesse/i, { due: TUE }]] }], ["lunch with Jesse tuesday at noon", { add: [["event", /lunch with jesse/i, { date: TUE, start: "12:00", personId: null }]] }],
    ["delete Jesse", { ...asks }], ["Jesse owes me 40", { add: [], ask: true, anyNew: true }],
  ]),
];
