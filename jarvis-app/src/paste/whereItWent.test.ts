import { describe, expect, it } from "vitest";
import { classifyLine } from "./deterministic";

// WHERE IT WENT AND WHAT IT WAS FOR (2 January 2027). "Spent 40 at Lowes on tape" was a place called "Lowes on Tape", so what he spent at Lowes left it out.
const spent = (t: string) => { const e = classifyLine(t, "2026-12-26", { now: "17:45" }); return e.expense ? [e.expense.amountCents / 100, e.expense.merchant, e.expense.what ?? null] : null; };

describe("where it went, and what for", () => {
  const BOTH: [string, number, string, string][] = [
    ["spent 40 at lowes on tape", 40, "Lowes", "Tape"], ["spent 40 at lowes for tape", 40, "Lowes", "Tape"], ["spent 40 on tape at lowes", 40, "Lowes", "Tape"], ["spent 12 at wawa on coffee", 12, "Wawa", "Coffee"],
    ["paid marco 60 for the jerseys", 60, "Marco", "The Jerseys"], ["paid 60 to marco for the jerseys", 60, "Marco", "The Jerseys"], ["spent 25 at target on a gift for theo", 25, "Target", "Gift for Theo"], ["bought tape at lowes for $12", 12, "Lowes", "Tape"],
  ];
  it.each(BOTH)("%s", (line, sum, where, what) => expect(spent(line)).toEqual([sum, where, what]));
  it("one of them by itself is one of them", () => {
    expect(spent("spent 40 at lowes")).toEqual([40, "Lowes", null]);
    expect(spent("spent 30 on gas")).toEqual([30, "Gas", null]);
    expect(spent("spent 30 on dinner with kim")).toEqual([30, "Dinner with Kim", null]);
    expect(spent("spent 30 on gifts for the kids")).toEqual([30, "Gifts for the Kids", null]);
    expect(spent("Paid $1,200 for rent")?.[2]).toBeNull();
  });
  it("a street is part of the place, and a card or a sale is how, not what", () => {
    expect(spent("spent 12 at the deli on main street")).toEqual([12, "Deli on Main Street", null]);
    expect(spent("spent 200 on my card at target")).toEqual([200, "Target", null]);
    expect(spent("spent 200 on sale at target")).toEqual([200, "Target", null]);
  });
});
