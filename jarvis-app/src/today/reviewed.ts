import { queueReceipts } from "../data/receiptQueue";
// Viewing Today is not a review. Sync explicit acknowledgments only.
const keyOf = (owner: string) => `jarvis.away.reviewed.${owner}`;

export function reviewed(owner: string): Set<string> {
  try { const v: unknown = JSON.parse(localStorage.getItem(keyOf(owner)) ?? "[]"); return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []); }
  catch { return new Set(); }
}

export function markReviewed(owner: string, ids: string[]): Set<string> {
  queueReceipts(owner, ids);
  return storeReviews(owner, [...ids, ...reviewed(owner)]);
}
export function storeReviews(owner: string, ids: string[]) {
  const next = [...new Set(ids)];
  try { localStorage.setItem(keyOf(owner), JSON.stringify(next)); } catch { /* it holds for this visit */ }
  return new Set(next);
}
