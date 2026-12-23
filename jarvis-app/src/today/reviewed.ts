// W1, "Until reviewed" (Dave's picks): which receipts he has marked as seen, on this device. Newest 200, so it never grows without end.
const keyOf = (owner: string) => `jarvis.away.reviewed.${owner}`;

export function reviewed(owner: string): Set<string> {
  try { const v: unknown = JSON.parse(localStorage.getItem(keyOf(owner)) ?? "[]"); return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []); }
  catch { return new Set(); }
}

export function markReviewed(owner: string, ids: string[]): Set<string> {
  const next = [...new Set([...ids, ...reviewed(owner)])].slice(0, 200);
  try { localStorage.setItem(keyOf(owner), JSON.stringify(next)); } catch { /* it holds for this visit */ }
  return new Set(next);
}
