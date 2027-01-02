import { readyToSend } from "./picture";

// WHAT IS IN A CHAT BOX, KEPT (Dave, 23 December 2026: "I can't even send messages. I want this chat box full audited and improved to the max.").
// Every key is written to this phone as it lands, so leaving the page, a new build, or iOS closing the app costs nothing: the words, the files beside them
// and who they were for are in the box when he is back. A file's bytes are too big for localStorage, so they wait in IndexedDB under the file's id.
export interface BoxFile {
  id: string; name: string; mime: string; bytes: number;
  /** Where it is in his storage, once it is up: a later try starts from here and never sends the picture twice. */
  path?: string;
  /** The earlier line whose folder it is in (chat/inPlaceOf.ts). */
  of?: string;
  /** The words an assistant opens it by. */
  line?: string;
}
/** What came back from a send that did not go through. Sent again as it is, it goes under the same id, so the server can never hold it twice. */
export interface CameBack { id: string; text: string; files: string[]; to: string | null; /** The named agent it was for, on a connection several share. */ seat?: string | null }
export const sameAgain = (was: CameBack | null | undefined, text: string, files: readonly BoxFile[]): CameBack | null =>
  was && was.text.trim() === text.trim() && was.files.join() === files.map((f) => f.id).join() ? was : null;
export interface BoxDraft { text: string; files: BoxFile[]; /** Words he pasted, or that came back from being kept: what they would save is shown first. */ pasted?: string | null; /** It is a send that came back. */ was?: CameBack | null; /** The Room: who it is for, and the named agent when a connection is shared. */ to?: { id: string; name: string; seat?: string | null } | null }

const KEY = "haigen.box.v1:";
export const EMPTY: BoxDraft = { text: "", files: [] };

export function readBox(key: string | null): BoxDraft {
  if (!key) return EMPTY;
  try {
    const v = JSON.parse(localStorage.getItem(KEY + key) ?? "null") as Partial<BoxDraft> | null;
    return v && typeof v.text === "string" ? { ...v, text: v.text, files: Array.isArray(v.files) ? v.files : [] } : EMPTY;
  } catch { return EMPTY; }
}
export class BoxStorageError extends Error {}
export function keepBox(key: string | null, draft: BoxDraft): boolean {
  if (!key) return true;
  try {
    if (draft.text.trim() || draft.files.length) localStorage.setItem(KEY + key, JSON.stringify(draft));
    else localStorage.removeItem(KEY + key);
  } catch { return false; }
  return true;
}

const boxes = new Map<string, (words: string) => void>();
/** The box on the screen for this key, so words that come in late land in it and not under it. */
export function hearBox(key: string, f: (words: string) => void): () => void { boxes.set(key, f); return () => { if (boxes.get(key) === f) boxes.delete(key); }; }
/** Words he spoke before he left the page. */
export function lateWords(key: string | null, words: string): void {
  if (!key || !words.trim()) return;
  const open = boxes.get(key);
  if (open) { open(words); return; }
  const was = readBox(key);
  keepBox(key, { ...was, text: was.text.trim() ? was.text.trimEnd() + " " + words : words });
}

// The bytes. In memory first, so nothing waits on the disk; on the disk so they outlive the app.
const held = new Map<string, Blob>();
let opening: Promise<IDBDatabase | null> | null = null;
/** A phone that does not answer holds up no send: null after `ms`. */
const soon = <T,>(p: Promise<T>, ms: number): Promise<T | null> => new Promise((yes, no) => { const t = setTimeout(() => yes(null), ms); p.then((v) => { clearTimeout(t); yes(v); }, (e: unknown) => { clearTimeout(t); no(e); }); });
const READ_MS = 20_000, DISK_MS = 5_000;
const db = () => opening ??= new Promise((done) => {
  if (typeof indexedDB === "undefined") { done(null); return; }
  try {
    const r = indexedDB.open("haigen-box", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("files"); };
    r.onsuccess = () => done(r.result);
    r.onerror = () => done(null);
    r.onblocked = () => done(null);
  } catch { done(null); }
});
const run = async <T,>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> => {
  const d = await soon(db(), DISK_MS);
  if (!d) return null;
  return soon(new Promise<T | null>((done) => {
    try { const r = act(d.transaction("files", mode).objectStore("files")); r.onsuccess = () => done(r.result); r.onerror = () => done(null); } catch { done(null); }
  }), DISK_MS);
};
export const newId = (): string => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);

// A PICTURE IS READ THE MOMENT IT IS PICKED (24 December 2026). What an iPhone hands over is a ticket to the photo, not the photo, and the ticket can stop
// working once the page has been away. So the bytes are copied here at once, turned upright and made light enough to go up (box/picture.ts), and it is the
// copy that is shown, kept and sent. A send that comes before the copy is ready waits for it.
const getting = new Map<string, Promise<void>>();
export function keepFile(file: File): BoxFile {
  const id = newId();
  held.set(id, file);
  const got = soon(readyToSend(file), READ_MS).then((ready) => {
    if (!held.has(id) || !ready) return; // taken out again while it was being read, or the phone never answered: what he picked is sent as it is
    held.set(id, ready);
    void ready.arrayBuffer().then((b) => run("readwrite", (s) => s.put({ b, name: ready.name, type: ready.type }, id)), () => undefined);
  }, () => undefined).finally(() => getting.delete(id));
  getting.set(id, got);
  return { id, name: file.name || "Picture.png", mime: file.type, bytes: file.size };
}
type Kept = Blob | { b: ArrayBuffer; name: string; type: string };
export async function fileOf(f: BoxFile): Promise<File | null> {
  await getting.get(f.id);
  const kept: Kept | null = held.get(f.id) ?? await run<Kept>("readonly", (s) => s.get(f.id) as IDBRequest<Kept>);
  const blob = kept && "b" in kept ? new File([kept.b], kept.name || f.name, { type: kept.type }) : kept;
  if (!blob) return null;
  held.set(f.id, blob);
  if (blob instanceof File) return blob;
  return new File([blob], f.name, { type: f.mime });
}
export function dropFile(id: string): void {
  held.delete(id);
  void run("readwrite", (s) => s.delete(id));
}

// A new chat with words in it and nothing sent yet: New goes back to it, because the sidebar lists a chat only once it has a message.
const NEW = "haigen.newchat.v1:";
export function newChatId(owner: string | null): string {
  let id: string | null = null;
  try { id = localStorage.getItem(NEW + owner); } catch { /* a fresh one */ }
  if (id && readBox(`chat:${owner}:${id}`).text.trim()) return id;
  id = newId();
  try { localStorage.setItem(NEW + owner, id); } catch { /* not kept */ }
  return id;
}
export function chatBegun(owner: string | null, id: string | null | undefined): void {
  try { if (id && localStorage.getItem(NEW + owner) === id) localStorage.removeItem(NEW + owner); } catch { /* nothing kept */ }
}
