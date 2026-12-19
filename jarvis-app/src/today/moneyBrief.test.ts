import { describe, it, expect } from "vitest";
import { moneyBrief } from "./moneyBrief";
import type { TrackerTx, TrackerBudget } from "../money/tracker";

// The remodel's finish, Alfred's audit item 21: "Money. STAYS. A real module. Its summaries feed the Briefing."
const today = new Date().toISOString().slice(0, 10);
const month = today.slice(0, 7);
const tx = (id: string, cents: number, category: string): TrackerTx =>
  ({ id, data: { date: today, month, merchant: "M" + id, name: "M" + id, amountCents: cents, category, account: "Checking" } }) as TrackerTx;
const budget = (allocations: Record<string, number>): TrackerBudget =>
  ({ id: "b", data: { month, expectedIncomeCents: 0, savingsTargetCents: 0, allocations } }) as TrackerBudget;

describe("moneyBrief", () => {
  it("says nothing about a month with nothing spent", () => {
    expect(moneyBrief({ txs: [], budgets: [] }, [], today)).toEqual([]);
  });

  it("names the month's spending in words, with no budget no budget line", () => {
    const rows = moneyBrief({ txs: [tx("a", 4250, "Food")], budgets: [] }, [], today);
    expect(rows).toEqual([{ id: "money-month", title: "Spending", facts: ["$42.50 Spent This Month"] }]);
  });

  it("says what is left of the month's budget, never a pace or a forecast", () => {
    const rows = moneyBrief({ txs: [tx("a", 4000, "Food"), tx("b", 1000, "Gas")], budgets: [budget({ Food: 10000, Gas: 5000 })] }, [], today);
    expect(rows[0]!.facts).toEqual(["$50.00 Spent This Month", "$100.00 Left of $150.00"]);
    expect(rows.flatMap((r) => r.facts).join(" ")).not.toMatch(/pace|track|projected|forecast/i);
  });

  it("names up to two categories over their limit, the most over first", () => {
    const rows = moneyBrief({
      txs: [tx("a", 12000, "Food"), tx("b", 7000, "Gas"), tx("c", 2500, "Fun")],
      budgets: [budget({ Food: 10000, Gas: 5000, Fun: 2000 })],
    }, [], today);
    expect(rows.map((r) => r.title)).toEqual(["Spending", "Food", "Gas"]);
    expect(rows[0]!.facts[1]).toBe("$45.00 Over Budget");
    expect(rows[1]!.facts).toEqual(["$20.00 Over Its Limit"]);
  });
});
