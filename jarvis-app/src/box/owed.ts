// THE PICTURE STAYS WITH THE LINE (24 December 2026). A picture he sent went up in one silent try beside the answer, so a slow minute, or the app closing, left
// his line with a file name and no picture, and nothing said so. It is owed from the moment its line is saved: written on this phone, and sent until it is
// there, or until the file has been filed somewhere else. Each try goes to the same place, so it is never there twice.
import type { FileStore, UploadOpts } from "../files/FileStore";
import { UploadError } from "../files/FileStore";
import { dropFile, fileOf, type BoxFile } from "./keep";

/** A file as his storage takes it. One of words (a list, a table) goes in as plain words: the store takes no other kind of them. */
export function storable(file: File): [File, UploadOpts?] {
  const words = /^text\/|\/(?:json|csv)$/.test(file.type) || (!file.type && /\.(?:txt|csv|tsv|md|json|ics|log)$/i.test(file.name));
  if (!words) return [file];
  return [/^text\/(?:csv|tab-separated-values|plain)$/.test(file.type) ? file : new File([file], file.name, { type: "text/plain" }), { table: true }];
}

interface Owed { id: string; files: BoxFile[]; at: number }
interface Keeper { keepFiles(id: string, files: { name: string; mime: string; path?: string }[]): Promise<boolean | "gone"> }
const KEY = "haigen.owed.v1:";
/** Past this the store will never take it. */
const OLD_MS = 3 * 24 * 3600_000;
const read = (key: string): Owed[] => { try { const v = JSON.parse(localStorage.getItem(KEY + key) ?? "[]") as Owed[]; return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (key: string, list: Owed[]) => { try { if (list.length) localStorage.setItem(KEY + key, JSON.stringify(list)); else localStorage.removeItem(KEY + key); } catch { /* it is tried once, now */ } };

/** Lines whose files are being answered or filed right now. Known only while the app is open: closed in the middle of it, the picture goes to its line. */
const busy = new Set<string>();
export const holdOwed = (id: string): void => { busy.add(id); };
export const releaseOwed = (id: string): void => { busy.delete(id); };

export const owes = (key: string): boolean => read(key).some((o) => !busy.has(o.id));
export function owe(key: string, id: string, files: BoxFile[]): void { write(key, [...read(key).filter((o) => o.id !== id), { id, files, at: Date.now() }]); }
/** That one is filed, or back with him: the line does not wait for it. */
export function settleOwed(key: string, id: string, fileId: string): void {
  write(key, read(key).map((o) => (o.id === id ? { ...o, files: o.files.filter((f) => f.id !== fileId) } : o)).filter((o) => o.files.length));
}

const going = new Map<string, Promise<boolean>>();
/** Sends what this conversation owes. True: something new is in it. One run at a time. */
export function payOwed(key: string, store: FileStore, chat: Keeper): Promise<boolean> {
  const now = going.get(key);
  if (now) return now;
  const run = (async () => {
    let any = false;
    for (const o of read(key)) {
      if (busy.has(o.id)) continue;
      const up: { name: string; mime: string; path?: string; of?: string }[] = [];
      let later = false;
      for (const f of o.files) {
        if (f.path) { up.push({ name: f.name, mime: f.mime, path: f.path, ...(f.of ? { of: f.of } : {}) }); continue; }
        const file = await fileOf(f);
        if (!file) { up.push({ name: f.name, mime: f.mime }); continue; }
        try {
          const [as, opts] = storable(file), s = await store.upload(o.id, as, { ...opts, uniq: f.id.slice(0, 8) });
          up.push({ name: s.name, mime: s.mime, path: s.path });
          // What is up is up: a line that is not there yet does not send it again.
          write(key, read(key).map((x) => (x.id === o.id ? { ...x, files: x.files.map((y) => (y.id === f.id ? { ...y, name: s.name, mime: s.mime, path: s.path } : y)) } : x)));
        } catch (e) {
          // Turned down for good (too big, a kind it does not take): the line keeps its name.
          if (!(e instanceof UploadError) || !e.again) up.push({ name: f.name, mime: f.mime }); else { later = true; break; }
        }
      }
      const kept = later ? false : await chat.keepFiles(o.id, up).catch(() => false);
      if (!kept && Date.now() - o.at < OLD_MS) continue;
      // He deleted the line while its picture was still going up.
      if (kept === "gone") void store.remove(up.flatMap((f) => (f.path ? [f.path] : []))).catch(() => {});
      write(key, read(key).filter((x) => x.id !== o.id));
      o.files.forEach((f) => dropFile(f.id));
      any ||= kept === true;
    }
    return any;
  })().finally(() => { going.delete(key); });
  going.set(key, run);
  return run;
}
