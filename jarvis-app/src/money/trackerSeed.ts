import type { TrackerAccountData, TrackerSubData, TrackerTxData } from "./tracker";
import { monthOf } from "./tracker";

// SAMPLE DATA, MADE UP, AND SAID TO BE (28 December 2026).
//
// This file once held one person's real statement, and the app offered it to every account with an empty
// Tracker. It was also in the files any visitor is served. Nothing real belongs here: every name below
// is invented and says "Sample" in the name itself, so wherever a row is drawn, read out or handed to the
// AI it says what it is. Every row carries `sample: true`, which is how Remove Sample Data finds them and
// touches nothing else.
//
// The days are counted back from today, so the sample shows in the month the person is looking at.

/** [days ago, merchant, cents out, category, account] */
type SampleTx = [number, string, number, string, string];

const CHECKING = "Sample Checking";
const SAVINGS = "Sample Savings";
const CARD = "Sample Card";

export const SAMPLE_ACCOUNTS: TrackerAccountData[] = [
  { name: CHECKING, type: "checking", currentBalanceCents: 120000, availableBalanceCents: 120000, sample: true },
  { name: SAVINGS, type: "savings", currentBalanceCents: 500000, availableBalanceCents: 500000, sample: true },
  { name: CARD, type: "credit card", currentBalanceCents: 30000, availableBalanceCents: 170000, sample: true },
];

export const SAMPLE_SUBS: TrackerSubData[] = [
  { merchantName: "Sample Streaming", amountCents: 1000, frequency: "Monthly", status: "active", sample: true },
  { merchantName: "Sample Music", amountCents: 500, frequency: "Monthly", status: "active", sample: true },
];

const SAMPLE_TX: SampleTx[] = [
  [0, "Sample Coffee Shop", 500, "Restaurants", CARD],
  [1, "Sample Grocery Store", 6000, "Supermarkets and Groceries", CHECKING],
  [2, "Sample Streaming", 1000, "Subscription", CARD],
  [3, "Sample Gas Station", 4000, "Gas", CHECKING],
  [4, "Sample Restaurant", 3500, "Restaurants", CARD],
  [5, "Sample Pharmacy", 1500, "Health", CHECKING],
  [6, "Sample Grocery Store", 4500, "Supermarkets and Groceries", CHECKING],
  [8, "Sample Music", 500, "Subscription", CARD],
  [9, "Sample Hardware Store", 2500, "Home", CARD],
  [11, "Sample Bookshop", 2000, "Shopping", CARD],
  [13, "Sample Restaurant", 3000, "Restaurants", CHECKING],
  [15, "Sample Phone Bill", 5000, "Utilities", CHECKING],
];

function daysAgo(today: Date, n: number): string {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The sample's transactions, dated back from `today`. */
export function sampleTxs(today: Date = new Date()): TrackerTxData[] {
  return SAMPLE_TX.map(([ago, merchant, amountCents, category, account]): TrackerTxData => {
    const date = daysAgo(today, ago);
    return { date, month: monthOf(date), merchant, name: merchant, amountCents, category, account, source: "import", sample: true };
  });
}

/** How many transactions the offer brings in, for its own words. */
export const SAMPLE_TX_COUNT = SAMPLE_TX.length;
