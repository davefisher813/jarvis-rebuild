import { saidAway } from "./noticeAway";

// A CARD WAVED OFF BY A SLIP (31 December 2026, after the notices: shared/noticeAway.ts). Each card on Today keeps its own memory of how long
// it stays away (three days, seven, today, this visit), under one key on this phone. Those rules are theirs and are not touched here: this
// runs the card's own dismissal, and Undo puts back what that one dismissal wrote and nothing that was written since.
const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const parsed = (v: string | null): unknown => { try { return v === null ? null : JSON.parse(v); } catch { return v; } };
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const alike = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What the key should hold once the step from `was` to `did` is taken out of what it holds `now`. */
function without(was: string | null, did: string | null, now: string | null): string | null {
  if (now === did) return was;
  const a = parsed(was), b = parsed(did), c = parsed(now);
  // A map of cards, and another card went since: only this one's entry goes back.
  if (isMap(b) && isMap(c)) {
    const before = isMap(a) ? a : {}, next = { ...c };
    for (const k of Object.keys(b)) {
      if (alike(b[k], before[k]) || !alike(c[k], b[k])) continue;
      if (k in before) next[k] = before[k]; else delete next[k];
    }
    return JSON.stringify(next);
  }
  // A list of them, the same way.
  if (Array.isArray(b) && Array.isArray(c)) {
    const before: unknown[] = Array.isArray(a) ? a : [];
    return JSON.stringify([...before.filter((x) => !b.some((y) => alike(x, y))), ...c.filter((x) => before.some((y) => alike(x, y)) || !b.some((y) => alike(x, y)))]);
  }
  return now;
}

/** `key`: where the card remembers it, or null for one that is away for this visit only. `back`: the screen's own half, drawn again. */
export function cardAway(key: string | null, dismiss: () => void, back: () => void): void {
  const was = key && read(key);
  dismiss();
  const did = key && read(key);
  saidAway(() => {
    if (key) {
      const next = without(was, did, read(key));
      try { if (next === null) localStorage.removeItem(key); else localStorage.setItem(key, next); } catch { /* it stays away, as it would have */ }
    }
    back();
  }, "Dismissed");
}
