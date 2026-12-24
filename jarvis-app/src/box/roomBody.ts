// WHAT A ROOM MESSAGE IS MADE OF (23 December 2026). A message is words, and an assistant reads it as words, so a picture or a file he sends rides as two
// lines any of them can use: what it is, and a link that opens it for a week. Here those lines are drawn as the picture, and the pieces of a
// message the Room could not take whole (outbox.ts) are one message again.
import type { RoomMessage } from "../hub/hubClient";

export interface RoomFile { name: string; picture: boolean; url: string; /** Where it is in his own storage: his screen signs a fresh link, so an old message still shows it. */ path: string | null }
const FILE = /(?:^|\n\n)(Picture|File): ([^\n]+)\n(https?:\/\/\S+|blob:\S+)(?=\n\n|$)/g;

export function splitBody(body: string): { text: string; files: RoomFile[] } {
  const files: RoomFile[] = [];
  const text = body.replace(FILE, (_all, kind: string, name: string, url: string) => {
    const path = /\/object\/sign\/user-files\/([^?]+)/.exec(url)?.[1];
    // Only a link to his own storage is a file he sent; anything else stays the words it is.
    if (!path && !url.startsWith("blob:")) return _all;
    files.push({ name, picture: kind === "Picture", url, path: path ? decodeURIComponent(path) : null });
    return "";
  }).trim();
  return { text, files };
}

const PART = /^\[Part (\d+) of (\d+)\]\n/;
export function joinParts(room: readonly RoomMessage[]): RoomMessage[] {
  const out: RoomMessage[] = [];
  /** Which message is still being put together, by its first piece. */
  const open = new Map<string, { next: number; of: string }>();
  for (const m of room) {
    const p = PART.exec(m.body), last = out[out.length - 1];
    if (!p || m.from_kind !== "user") { out.push(m); continue; }
    const body = m.body.slice(p[0].length), n = Number(p[1]);
    const prev = open.get(last?.id ?? "");
    if (n > 1 && last && prev && prev.next === n && prev.of === p[2] && last.to_connection === m.to_connection) {
      open.set(last.id, { next: n + 1, of: p[2]! });
      out[out.length - 1] = { ...last, body: last.body + "\n" + body };
    } else { open.set(m.id, { next: 2, of: p[2]! }); out.push(n === 1 ? { ...m, body } : m); }
  }
  return out;
}
