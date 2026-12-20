import type { TrackerData } from "../money/tracker";
import { fmtCents } from "../money/tracker";
import type { ReceiptData } from "../money/ledger/types";
import { budgetActuals } from "../money/ledger/actuals";
import { lineCase } from "../shared/casing";
import type { BriefRow } from "./stackLife";

// MONEY SPEAKS IN THE BRIEFING, IN WORDS (the remodel's finish, Alfred's audit item 21: "Money. STAYS. A real module. Its summaries
// feed the Briefing."). Each line is the same derivation the Money page draws (budgetActuals, which the Dashboard's Out and the
// Budget's totals both read), so the Briefing never says what Money would not:
//   1. the month's spending, and against the month's budget what is left or how far over;
//   2. up to two categories over their limit, the most over first.
// No pace, no forecast, no "on track" (the ledger's own rule: spent so far is a fact, the rest of the month is not). A month with
// nothing spent says nothing. Bills stay where they are (the bill line and Needs You). A tap opens Money.

export function moneyBrief(
  data: Pick<TrackerData, "txs" | "budgets">,
  receipts: { id: string; data: ReceiptData }[],
  today: string,
): BriefRow[] {
  const month = today.slice(0, 7);
  const budget = data.budgets.find((b) => b.data.month === month);
  const a = budgetActuals({ month, allocations: budget?.data.allocations ?? {}, txs: data.txs, receipts });
  if (a.totalSpent <= 0) return [];
  const facts = [lineCase(`${fmtCents(a.totalSpent)} spent this month`)];
  if (a.totalLimit > 0) {
    // Over and left are read against the limits only: spend in a category with no limit is not a budget it went over.
    const limited = a.rows.filter((r) => r.limit != null);
    const spentIn = limited.reduce((n, r) => n + r.spent, 0);
    const gap = a.totalLimit - spentIn;
    facts.push(gap >= 0 ? lineCase(`${fmtCents(gap)} left of ${fmtCents(a.totalLimit)}`) : lineCase(`${fmtCents(-gap)} over budget`));
  }
  const out: BriefRow[] = [{ id: "money-month", title: "Spending", facts }];
  const over = a.rows.filter((r) => r.overBy > 0).sort((x, y) => y.overBy - x.overBy || x.name.localeCompare(y.name)).slice(0, 2);
  for (const r of over) out.push({ id: `money-over-${r.name}`, title: r.name, facts: [lineCase(`${fmtCents(r.overBy)} over its limit`)] });
  return out;
}

/** The Money page's opening sentence (the remodel's finish): the same numbers as the Briefing's Spending line, said once. */
export function moneyLead(rows: BriefRow[]): string {
  const month = rows.find((r) => r.id === "money-month");
  if (!month) return "Nothing is spent yet this month.";
  const spent = month.facts[0]!.replace(/ Spent This Month$/, "");
  const budget = month.facts[1];
  if (!budget) return `You have spent ${spent} this month.`;
  return budget.endsWith("Over Budget") ? `You have spent ${spent} this month, ${budget.replace(/ Over Budget$/, "")} over budget.`
    : `You have spent ${spent} this month, with ${budget.replace(/ Left of /, " left of ")}.`;
}
