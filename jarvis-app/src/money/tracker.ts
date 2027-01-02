// THE TRACKER'S OWN ARITHMETIC (PASSOFF 2026-09-19).
//
// The Money page answers "what is actually mine right now". The Tracker
// answers the other half: where it went. Accounts with real balances, every
// transaction in a month, what each category and each merchant took, budgets
// per month and the subscriptions that bill whether or not anyone looks.
//
// AMOUNTS ARE INTEGER CENTS HERE, and only here. The rest of the Money page
// stores dollars (types.ts, AccountData.balance) because a self-entered
// balance is a round number a person typed. A ledger is not: $23.19 and
// $50.09 have to add up to the cent across 33 rows, and float dollars do not
// survive that. The two never mix -- a Tracker record is never read as an
// account balance and vice versa -- so there is no boundary to get wrong.
//
// SIGN: positive is money OUT, negative is money IN. That reads backwards
// against a bank statement and is right for this screen, whose whole job is
// spending: the biggest number is the one that cost the most.

import { HIDDEN_AMOUNT, amountsHidden } from "./amountView";
import type { HistoryEntry, TxSource } from "./ledger/types";

export const ENTITY_MONEY_ACCOUNT = "money_account";
export const ENTITY_MONEY_TX = "money_tx";
export const ENTITY_MONEY_BUDGET = "money_budget";
export const ENTITY_MONEY_SUB = "money_sub";

export type TrackerAccountType = "checking" | "savings" | "credit card";
export type SubFrequency = "Monthly" | "Yearly" | "Weekly";
export type SubStatus = "active" | "cancelled";

export interface TrackerAccountData {
  name: string;
  type: TrackerAccountType;
  currentBalanceCents: number;
  /** On a card this is the credit still available, not the balance. */
  availableBalanceCents: number;
  /** A MISSING BALANCE IS NEVER SHOWN AS ZERO (10/10 item 27, Astra). He saved the account with the balance left blank. Zero is a
   *  balance; blank is not one. The cents stay 0 for anything that adds, and every reader that DRAWS the balance asks this first
   *  (`balanceWords`). Absent on every account saved with a number, so nothing older changes. */
  balanceUnknown?: boolean;
  /** The same, for a card's available credit. */
  availableUnknown?: boolean;
  /** Made-up sample data he asked to try (trackerSeed.ts). Remove Sample Data takes exactly these. */
  sample?: boolean;
}

/** An account's balance as it is drawn: the amount, or that none was given. Never "$0.00" for a blank. */
export function balanceWords(a: Pick<TrackerAccountData, "currentBalanceCents" | "balanceUnknown">, fmt: (cents: number) => string): string {
  return a.balanceUnknown ? "No Balance Yet" : fmt(a.currentBalanceCents);
}
export function availableWords(a: Pick<TrackerAccountData, "availableBalanceCents" | "availableUnknown">, fmt: (cents: number) => string): string {
  return a.availableUnknown ? "Not Given" : fmt(a.availableBalanceCents);
}
export interface TrackerTxData {
  /** ISO day. */
  date: string;
  /** YYYY-MM, always derived from `date` so the two cannot disagree. */
  month: string;
  merchant: string;
  /** The line as the bank wrote it; falls back to the merchant. */
  name: string;
  amountCents: number;
  category: string;
  /** The account's NAME, as the statement carries it. */
  account: string;
  // MONEY LEDGER (2026-10-02). All optional, so every row stored before this
  // reads exactly as it did; the ledger fills them in as it links records.
  /** ISO code; absent means USD. */
  currency?: string;
  source?: TxSource;
  /** The receipt this payment was matched to (a link, never a merge). */
  matchedReceiptId?: string;
  /** The bill this payment was matched to and is the evidence for. */
  paysBillId?: string;
  fingerprint?: string;
  history?: HistoryEntry[];
  // THE BANK'S OWN LABEL ON A FEE (Dave, via Alfred, 2026-10-17). A bank can
  // charge several fees of one amount on one day, each for its own purchase.
  // Both optional, so every row stored before this reads exactly as it did.
  /** The transaction a fee was charged for, the way the statement names it
   *  ("for a transaction posted on 08/31, $20.00 purchase, Transit Pass"). */
  about?: TxAbout;
  /** A bank-side reference that tells this row from every other, including one
   *  with the same merchant, amount and day. */
  ref?: string;
  /** Made-up sample data he asked to try (trackerSeed.ts). */
  sample?: boolean;
}
/** The underlying transaction a fee belongs to. */
export interface TxAbout {
  merchant: string;
  amountCents: number;
  /** ISO day the purchase posted. Absent when the bank's record gives none:
   *  a day is never invented, and a date fact is drawn only when there is one. */
  date?: string;
}
export interface TrackerBudgetData {
  month: string;
  /** Ledger (2026-10-02): the spec's budget name and notes. The period is the month. */
  name?: string;
  notes?: string;
  expectedIncomeCents: number;
  savingsTargetCents: number;
  /** Category name to its limit in cents. */
  allocations: Record<string, number>;
}
export interface TrackerSubData {
  merchantName: string;
  amountCents: number;
  frequency: SubFrequency;
  status: SubStatus;
  /** Made-up sample data he asked to try (trackerSeed.ts). */
  sample?: boolean;
}

export interface TrackerAccount { id: string; data: TrackerAccountData }
export interface TrackerTx { id: string; data: TrackerTxData }
export interface TrackerBudget { id: string; data: TrackerBudgetData }
export interface TrackerSub { id: string; data: TrackerSubData }

export interface TrackerData {
  accounts: TrackerAccount[];
  txs: TrackerTx[];
  budgets: TrackerBudget[];
  subs: TrackerSub[];
}

export const EMPTY_TRACKER: TrackerData = { accounts: [], txs: [], budgets: [], subs: [] };

// ---------------------------------------------------------------------------
// Money in and out of words
// ---------------------------------------------------------------------------

/**
 * A ledger amount, always to the cent.
 *
 * Deliberately NOT types.ts's formatMoney, which drops ".00" from a whole
 * number: that rule is right for one self-entered balance and wrong for a
 * column of them, where "$105" beside "$126.69" stops lining up and stops
 * reading as the same kind of number.
 */
export function fmtCents(cents: number): string {
  if (amountsHidden()) return HIDDEN_AMOUNT;
  const n = Number.isFinite(cents) ? cents : 0;
  // A true minus (U+2212), never a hyphen: the round-2 review caught "-$1,145.68" drawn as a dash.
  const sign = n < 0 ? "\u2212" : "";
  return sign + "$" + (Math.abs(n) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** What a typed field means in cents. Junk reads as nothing, never as NaN. */
export function dollarsToCents(s: string): number {
  const n = parseFloat(String(s).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-09-14" to "Sep 14". */
export function fmtDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return MONTHS[m - 1] + " " + d;
}

/** "2026-09" to "September 2026", the month's own full name. */
/** A stored account name ("BUSINESS CHECKING ...1002") read apart: what it is called, and its last digits when it ends in
 *  a masked number. Display only: the stored name is what transactions are matched on and never changes. */
export function accountParts(name: string): { label: string; mask: string | null } {
  const m = /^(.*?)\s*(?:\.{2,}|\u2026)\s*(\d{2,6})\s*$/.exec(name.trim());
  return m && m[1]!.trim() ? { label: m[1]!.trim(), mask: m[2]! } : { label: name.trim(), mask: null };
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  const full = new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long" });
  return full + " " + y;
}

/** The YYYY-MM a day belongs to. One rule, so a row cannot be filed twice. */
export const monthOf = (iso: string): string => iso.slice(0, 7);

export function shiftMonth(ym: string, by: number): string {
  const [y0, m0] = ym.split("-").map(Number);
  if (!y0 || !m0) return ym;
  // Date does the carry, so December to January moves the year with it.
  const d = new Date(y0, m0 - 1 + by, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

export function thisMonth(now = new Date()): string {
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
}

// ---------------------------------------------------------------------------
// What the month did
// ---------------------------------------------------------------------------

const out = (t: TrackerTx) => t.data.amountCents > 0;

export function inMonth(txs: TrackerTx[], month: string): TrackerTx[] {
  return txs.filter((t) => t.data.month === month)
    .sort((a, b) => b.data.date.localeCompare(a.data.date) || a.data.merchant.localeCompare(b.data.merchant));
}

export function spentCents(txs: TrackerTx[]): number {
  return txs.filter(out).reduce((s, t) => s + t.data.amountCents, 0);
}

export function incomeCents(txs: TrackerTx[]): number {
  return Math.abs(txs.filter((t) => t.data.amountCents < 0).reduce((s, t) => s + t.data.amountCents, 0));
}

/** Spending per category, biggest first. Income never appears: it is not spend. */
export function byCategory(txs: TrackerTx[]): [string, number][] {
  const m = new Map<string, number>();
  for (const t of txs) if (out(t)) m.set(t.data.category, (m.get(t.data.category) ?? 0) + t.data.amountCents);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function topMerchants(txs: TrackerTx[], limit = 8): [string, number][] {
  const m = new Map<string, number>();
  for (const t of txs) if (out(t)) m.set(t.data.merchant, (m.get(t.data.merchant) ?? 0) + t.data.amountCents);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}

/** What a subscription costs every month, whatever cycle it bills on. */
export function monthlyCents(s: TrackerSubData): number {
  if (s.frequency === "Yearly") return Math.round(s.amountCents / 12);
  if (s.frequency === "Weekly") return Math.round((s.amountCents * 52) / 12);
  return s.amountCents;
}

export function monthlySubTotal(subs: TrackerSub[]): number {
  return subs.filter((s) => s.data.status === "active").reduce((sum, s) => sum + monthlyCents(s.data), 0);
}

// ---------------------------------------------------------------------------
// The colours
// ---------------------------------------------------------------------------

// VIBRANT, SATURATED, AND HIS CHOICE (PASSOFF: "owner's explicit
// preference"), WITHOUT THE COLLISIONS (2026-10-05, round 2: eleven bars in eleven colours, two of them reds beside the brand
// red and three of them amber, orange and yellow, so a bar read as "late" or "due" it was not). These are spending categories
// a bank named, not the app's own Areas, so they do not draw from the category colour slots: a bar chart needs neighbouring
// bars to be told apart at a glance, which is a different job from tinting a row by which part of a life it belongs to.
//
// The reds, oranges, ambers and yellows are the Colour Key's (late, due soon), so they are not spent on a category: the one
// red here is Overdraft, because a fee is the one category that IS bad news. Every other value is a cool or a pink hue, each
// a clear step from its neighbours. Named bars and fallback bars draw from the same set.
const CATEGORY_COLORS: Record<string, string> = {
  "Restaurants": "#4da3ff",
  "Fast Food": "#7d7aff",
  "Supermarkets and Groceries": "#35c759",
  "Food and Beverage Store": "#a06bff",
  "Golf": "#3863d5",
  "Sporting Goods": "#b4dd3c",
  "Digital Purchase": "#ff4dd2",
  "Subscription": "#e0a3ff",
  "Service": "#8e8e93",
  "Charities and Non-Profits": "#b8b8c1",
  "Overdraft": "#ff3b30",
  "Income": "#34e07a",
  "Other": "#6e6e73",
};
const FALLBACK = [
  "Restaurants", "Fast Food", "Food and Beverage Store", "Digital Purchase", "Golf", "Charities and Non-Profits",
  "Supermarkets and Groceries", "Sporting Goods",
].map((name) => CATEGORY_COLORS[name]!);

/** A category's colour. Named ones keep theirs; anything new gets a stable
 *  one from its own letters, so it does not change between renders. */
export function categoryColor(name: string, idx = 0): string {
  const known = CATEGORY_COLORS[name];
  if (known) return known;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 997;
  return FALLBACK[(h + idx) % FALLBACK.length]!;
}

/** Every category the ledger has seen, for a picker that offers real ones. */
export function knownCategories(txs: TrackerTx[]): string[] {
  const s = new Set<string>(txs.map((t) => t.data.category));
  s.add("Other");
  return [...s].sort();
}
