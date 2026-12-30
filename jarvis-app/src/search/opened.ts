// WHAT HE OPENED LATELY (Dave, 28 December 2026: "Everything should be EASY for users."; E4, "the last five opened"). The open search shows it
// before a letter is typed, under Just Opened. It is kept on the phone, under the account's own name in the key, so another account on
// this phone reads none of it (data/phoneOwner.ts: a new store carries the account in its key and stays off that file's list). Ids and
// times only: no word of his is written here. The name drawn is the record's own, read when the search opens, so a thing renamed says its
// new name, a thing deleted is not offered, and a thing in a private area never shows (search/everything.ts `recentOf`).
const KEY = (owner: string): string => "haigen.search.opened.v1." + owner;
const KEPT = 24;
/** The kinds a search can find again. Anything else (an assistant's job) is not a record of his to come back to. */
const KINDS = new Set(["task", "event", "note", "person", "project", "goal", "decision", "waiting", "bill", "receipt", "file", "category", "account"]);

export interface Opened { kind: string; id: string; at: number }

/** Newest first. Another account's are never read: they are under its own key. */
export function openedLately(owner: string): Opened[] {
  if (!owner) return [];
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY(owner)) ?? "[]");
    return Array.isArray(v) ? (v as Opened[]).filter((o) => !!o && typeof o.kind === "string" && typeof o.id === "string" && typeof o.at === "number") : [];
  } catch { return []; }
}

/** He opened this record. Once per record: opening it again moves it to the front. */
export function noteOpened(owner: string | null | undefined, kind: string, id: string): void {
  if (!owner || !id || !KINDS.has(kind)) return;
  const rest = openedLately(owner).filter((o) => !(o.kind === kind && o.id === id));
  try { localStorage.setItem(KEY(owner), JSON.stringify([{ kind, id, at: Date.now() }, ...rest].slice(0, KEPT))); } catch { /* it is only a shortcut */ }
}
