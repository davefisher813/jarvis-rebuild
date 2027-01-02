import { heldCreateKind, heldVersion, heldWith } from "./heldRows";
import { readPreload } from "./preloadCache";

// WHICH ENTRIES INSIDE ONE RECORD ARE STILL ON THE PHONE (M096, fine:48; Dave, 28 December 2026: "Pending on day card rows and set-asides").
// A set-aside is an entry in the profile record and a protected block is an entry in the routine record: neither saves by itself, so the
// held ids (heldRows.ts) can only say the whole record is waiting. Which entries changed IS knowable: the held write carries the list as it
// will be saved, and the copy the server last gave is on the phone (preloadCache.ts; a held write never reaches it). An entry that is new, or
// reads differently from the server's, is the one that is waiting. Where the server's copy cannot be read, every entry is: saying too much
// is the honest side to err on. An entry that was removed leaves no row to mark.
export type HeldEntries = "none" | "all" | ReadonlySet<string>;

/** One entry as it compares: keys in one order, and nothing for a field that is empty (the server drops a null; the phone may still hold it). */
function plain(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      const x = (v as Record<string, unknown>)[k];
      if (x !== null && x !== undefined) out[k] = plain(x);
    }
    return out;
  }
  return v;
}
const same = (a: unknown, b: unknown): boolean => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
const idOf = (e: unknown): string | null => (e && typeof e === "object" && typeof (e as { id?: unknown }).id === "string" ? (e as { id: string }).id : null);

/** The entries of `key` on this account's record of `entityType` that a held write changed. */
export function heldEntries(owner: string | null, entityType: string, key: string): HeldEntries {
  const held = heldWith(key);
  if (!held.length) return "none";
  const rows = owner ? readPreload(owner, entityType) : null;
  const out = new Set<string>();
  for (const h of held) {
    const kind = heldCreateKind(h.id);
    // Made on this phone and never sent: all of it is waiting.
    if (kind) { if (kind === entityType) return "all"; continue; }
    // No copy of the server's to set it beside: the kind cannot be checked either, so the field's own name stands for it.
    if (!rows) return "all";
    const row = rows.find((r) => r.id === h.id);
    // Another kind of record that happens to hold a field of this name.
    if (!row) continue;
    if (!Array.isArray(h.value)) return "all";
    const before = (row.data as Record<string, unknown>)[key];
    const was = new Map<string, unknown>();
    if (Array.isArray(before)) for (const e of before) { const id = idOf(e); if (id) was.set(id, e); }
    for (const e of h.value) {
      const id = idOf(e);
      if (id && !(was.has(id) && same(was.get(id), e))) out.add(id);
    }
  }
  return out.size ? out : "none";
}

// Asked by every row on every draw: answered once for each change in what is held.
let at = -1;
const kept = new Map<string, HeldEntries>();
/** Whether one entry is waiting on a held write. */
export function entryHeld(owner: string | null, entityType: string, key: string, id: string): boolean {
  if (at !== heldVersion()) { kept.clear(); at = heldVersion(); }
  const k = `${owner ?? ""}|${entityType}|${key}`;
  let h = kept.get(k);
  if (!h) { h = heldEntries(owner, entityType, key); kept.set(k, h); }
  return h === "all" || (h !== "none" && h.has(id));
}
