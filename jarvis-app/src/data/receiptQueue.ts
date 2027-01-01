// The queue is per signed-in account. No email words, names, or chat text.
import type { SectionKey } from "../email/sections";
export type MailMove = { id: string; previous: SectionKey | null; destination: SectionKey | null; at: string; basis?: string; displayedAt?: string; reversed?: boolean };
type Pending = { moves: MailMove[]; reviews: string[] };
const key = (owner: string) => "haigen.receipt.queue." + owner;
export const receiptWake = "haigen-receipts-due";
export const receiptFresh = "haigen-receipts-read";
export function pendingReceipts(owner: string): Pending {
  try {
    const p = JSON.parse(localStorage.getItem(key(owner)) || "null");
    if (Array.isArray(p?.moves) && Array.isArray(p?.reviews)) return p;
  } catch { /* unavailable */ }
  return { moves: [], reviews: [] };
}
export function queueReceipts(owner: string, reviews: string[], move?: MailMove) {
  if (!owner) return;
  const p = pendingReceipts(owner);
  if (move) p.moves.push(move);
  p.reviews = [...new Set([...p.reviews, ...reviews])];
  try {
    localStorage.setItem(key(owner), JSON.stringify(p));
    window.dispatchEvent(new Event(receiptWake));
  } catch { /* on-device view still works */ }
}
export function settledReceipts(owner: string, sent: Pending) {
  const p = pendingReceipts(owner);
  const reviews = new Set(sent.reviews);
  const moves = new Set(sent.moves.map(m => JSON.stringify(m)));
  p.reviews = p.reviews.filter(id => !reviews.has(id));
  p.moves = p.moves.filter(m => !moves.has(JSON.stringify(m)));
  localStorage.setItem(key(owner), JSON.stringify(p));
  return p;
}
