import { apiUrl } from "../shared/apiBase";
import type { BudgetStatus } from "./aiBudget";
import { budgetBlocked } from "./budgetBlock";
import type { LineIcon } from "../shared/lineIcons";

// THE ALLOWANCE, SPENT (Dave's ruling, adopted 26 December 2026, relayed by Alfred: "When the allowance is spent: connected work pauses, one Needs
// You line with three named doors (add more, connect your own AI plan, or wait until the reset date), no automatic charge, work already done
// stands, and Take your data works in every payment state.").
//
// What the allowance IS in this app today: the amount he lets HAiGEN's own AI use, which he sets himself (ai/aiBudget.ts), counted from the day it
// started. Nothing is sold and nothing resets by itself, so two of his three doors are true and are built (add more is raising his own limit;
// his own AI plan is the assistants he connects) and the third, waiting for a reset date, is not drawn: there is no such date to name, and a
// door that promises one would be a lie. It joins when an allowance that resets exists. docs/catalog/VISUAL-UPGRADE-2026-12-26.md says so.

/** What is true the moment it is used up. Each is a fact of the build: the server refuses the next AI call and nothing else, no card is on file
 *  anywhere, and the export asks no model. One list, read by Your Subscription and by the Needs You sheet. */
export const WHEN_IT_RUNS_OUT: { icon: LineIcon; label: string; meta: string }[] = [
  { icon: "clock", label: "Connected Work Pauses", meta: "Answers, Briefs and Drafts Wait" },
  { icon: "money", label: "Nothing Is Charged", meta: "No Automatic Charge" },
  { icon: "check", label: "Work Already Done Stands", meta: "Nothing Is Taken Back" },
  { icon: "download", label: "Take Your Data Still Works", meta: "In Every State" },
];

/** The one line in Needs You, and the sheet a tap opens. */
export const SPENT = {
  title: "Your AI Allowance Is Spent",
  why: "HAiGEN's Own AI Is Paused",
  more: { label: "Add More", says: "Raise Your Limit" },
  own: { label: "Connect Your Own AI Plan", says: "Your Claude or ChatGPT" },
} as const;

/** Used up, as the server counts it: a limit he set above zero with nothing left of it, or a pause after a call cost more than expected. A
 *  limit of zero is his own Off, not a spent allowance, and a balance nobody could read is never called spent. */
export function allowanceSpent(b: BudgetStatus | null | undefined): boolean {
  return !!b && b.limitMicrousd > 0 && (b.paused || b.remainingMicrousd <= 0);
}

/** A refusal this session already met says the same thing sooner than the next read would. */
export function refusedAsSpent(): boolean {
  const code = budgetBlocked()?.code;
  return code === "AI_BUDGET_REACHED" || code === "AI_BUDGET_PAUSED";
}

// One read serves every list that asks inside a minute: Needs You is mounted twice (the page, and the count behind the conversation).
const FRESH_MS = 60_000;
let last: { token: string; at: number; ask: Promise<BudgetStatus | null> } | null = null;

/** What the server holds for this account, or null when it cannot be read (no account, no answer). Never a guess. */
export function readAllowance(token: string | undefined, fetchImpl: typeof fetch = fetch, now: number = Date.now()): Promise<BudgetStatus | null> {
  if (!token) return Promise.resolve(null);
  if (last && last.token === token && now - last.at < FRESH_MS) return last.ask;
  const ask = fetchImpl(apiUrl("/api/ai-usage"), { headers: { Authorization: `Bearer ${token}` } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { budget?: BudgetStatus | null } | null) => d?.budget ?? null)
    .catch(() => null);
  last = { token, at: now, ask };
  return ask;
}

/** The limit was saved, or the account changed: the next list reads again. */
export function forgetAllowance(): void { last = null; }
