// WHAT HE SAID, KEPT UNTIL IT IS WORDS (Dave's hard rule, 25 December 2026: "the raw audio kept until the text is safely saved so a failed
// recognition retries from the recording and never eats his words (the app has lost his words before)").
//
// A recording used to live in the page's memory and nowhere else, so a reload, a new build or iOS closing the app while "Voice Is Busy" was up took
// the sentence with it. Now every part of a recording is written to this phone the moment it is cut, and is deleted only after its words have been
// handed to the draft it was spoken into. Opening the app again finds what is still here and writes it down.
//
// The rules of the store:
//   - it is on this phone only. The one place a recording is ever sent is the transcriber (/api/ai, the speech header). It is never logged.
//   - every key begins with the account, so another account on this phone never reads it (data/phoneOwner.ts: "a new store should carry the
//     account in its own key"). Nobody signed in: nothing is written, and the page's memory holds it as before.
//   - it is his until it is words: nothing here expires by itself.

export interface KeptClip {
  /** account : where : take : part. */
  id: string;
  owner: string;
  /** The draft it was spoken into (a chat box's key). */
  where: string;
  /** When the part was cut (ms). Parts are written down oldest first. */
  at: number;
  type: string;
  bytes: ArrayBuffer;
}

const DB = "haigen-voice", STORE = "clips";
let opening: Promise<IDBDatabase | null> | null = null;
const DISK_MS = 5_000;
/** A phone that does not answer holds up nothing: null after DISK_MS. */
const soon = <T,>(p: Promise<T>): Promise<T | null> => new Promise((yes) => { const t = setTimeout(() => yes(null), DISK_MS); p.then((v) => { clearTimeout(t); yes(v); }, () => { clearTimeout(t); yes(null); }); });
const db = () => opening ??= new Promise<IDBDatabase | null>((done) => {
  if (typeof indexedDB === "undefined") { done(null); return; }
  try {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "id" }); };
    r.onsuccess = () => done(r.result);
    r.onerror = () => done(null);
    r.onblocked = () => done(null);
  } catch { done(null); }
});
const run = async <T,>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> => {
  const d = await soon(db());
  if (!d) return null;
  return soon(new Promise<T | null>((done) => {
    try {
      // Done is when the phone has finished the whole write, not when it took the request: a write that is then aborted (no room left, the
      // page closing) kept nothing, and saying it did is how a recording would be deleted with no copy behind it.
      const tx = d.transaction(STORE, mode), r = act(tx.objectStore(STORE));
      let got: T | null = null, ok = false;
      r.onsuccess = () => { got = r.result; ok = true; };
      r.onerror = () => done(null);
      tx.oncomplete = () => done(ok ? got : null);
      tx.onabort = () => done(null);
      tx.onerror = () => done(null);
    } catch { done(null); }
  }));
};

export const clipId = (owner: string, where: string, take: string, part: number | "tail"): string => `${owner}\u0001${where}\u0001${take}\u0001${part}`;

/** Writes one part down. Resolves when it is on the phone (or the phone would not take it: the page's memory still has it). */
export async function keepClip(owner: string | null | undefined, where: string | null | undefined, take: string, part: number | "tail", clip: Blob): Promise<string | null> {
  if (!owner || !where) return null;
  const id = clipId(owner, where, take, part);
  try {
    const bytes = await clip.arrayBuffer();
    const row: KeptClip = { id, owner, where, at: Date.now(), type: clip.type || "audio/wav", bytes };
    // Kept is only said of a recording the phone has taken.
    return (await run("readwrite", (s) => s.put(row))) === null ? null : id;
  } catch { return null; }
}

/** Its words are in the draft: the recording goes. */
export function dropClip(id: string | null | undefined): void {
  if (id) void run("readwrite", (s) => s.delete(id));
}

/** What is still here for this account and this draft, oldest first. Another account's are never read: the range is the account's own. */
export async function keptClips(owner: string | null | undefined, where: string | null | undefined): Promise<KeptClip[]> {
  if (!owner || !where || typeof IDBKeyRange === "undefined") return [];
  const from = `${owner}\u0001${where}\u0001`;
  const rows = await run<KeptClip[]>("readonly", (s) => s.getAll(IDBKeyRange.bound(from, from + "\uffff")) as IDBRequest<KeptClip[]>);
  return (rows ?? []).filter((r) => r.owner === owner && r.where === where).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

/** Tests only. */
export function forgetKept(): void { opening = null; }
