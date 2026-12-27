// WHEN HE IS NEXT LIKELY TO OPEN THE APP (deliver/lanes.ts: an interrupt is only for what "would beat his next likely opening").
//
// The phone keeps the times he opened the app, the last forty, per account, and nothing else about them. The guess is the middle gap
// between them, held between half an hour and eight hours; with fewer than five opens it is four hours. It is a guess and is used as
// one: it only decides whether a thing with a clock time is said now or at his next open. Nothing is sent anywhere.
const KEY = (owner: string) => "haigen.opens.v1." + owner;
const KEEP = 40;
/** Two opens closer than this are one visit. */
export const SAME_VISIT_MS = 5 * 60_000;
export const GAP_MIN_MS = 30 * 60_000, GAP_MAX_MS = 8 * 3_600_000, GAP_UNKNOWN_MS = 4 * 3_600_000;

export function readOpens(owner: string): number[] {
  try { const v = JSON.parse(localStorage.getItem(KEY(owner)) ?? "[]") as unknown; return Array.isArray(v) ? v.filter((n): n is number => typeof n === "number") : []; }
  catch { return []; }
}
/** He opened it. True when this is a new visit (the last open was more than five minutes ago). */
export function noteOpen(owner: string, now = Date.now()): boolean {
  const had = readOpens(owner), last = had[had.length - 1];
  if (last !== undefined && now - last < SAME_VISIT_MS) return false;
  try { localStorage.setItem(KEY(owner), JSON.stringify([...had, now].slice(-KEEP))); } catch { /* a full phone keeps no times, and the guess is the default */ }
  return true;
}
/** The middle gap between his opens, clamped. Pure. */
export function usualGap(opens: readonly number[]): number {
  const gaps = opens.slice(1).map((t, i) => t - opens[i]!).filter((g) => g > 0).sort((a, b) => a - b);
  if (gaps.length < 4) return GAP_UNKNOWN_MS;
  const mid = gaps.length % 2 ? gaps[(gaps.length - 1) / 2]! : (gaps[gaps.length / 2 - 1]! + gaps[gaps.length / 2]!) / 2;
  return Math.min(GAP_MAX_MS, Math.max(GAP_MIN_MS, mid));
}
export const nextLikelyOpen = (owner: string, now = Date.now()): number => now + usualGap(readOpens(owner));
