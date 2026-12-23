import { canonicalJson } from "../substrate/canonical";
import { shortDate } from "../shared/dateFormat";
import { lineCase, titleCase } from "../shared/casing";
import type { ItemData } from "@core";

// HIS OLDER EDIT IS KEPT, NOT THROWN AWAY (M048 "Save draft locally > Show pending > Confirm server save"; fine:56 "Compare both before
// merging"; Dave, 22 December 2026). An edit made with no signal is refused at the replay when the record has changed since, and the app
// said "Kept the newer edit" while his words were gone. They are kept here, on this phone, beside what the record said instead, until he
// picks one. Nothing here writes a record: Use Mine goes back through the Store like any other edit.
export interface KeptVersion { id: string; ownerId: string; name: string; at: number; mine: ItemData; saved: ItemData }
export interface KeptField { key: string; label: string; mine: string; saved: string }

/** Fired by the replay once it has kept something (data/offlineSync.ts); whoever asks him to compare prevents the plain receipt. */
export const KEPT_EVENT = "haigen:kept-version";

const keyFor = (userId: string) => `jarvis.kept.versions.${userId}.v1`;
type Shelf = Pick<Storage, "getItem" | "setItem">;

export function readKept(userId: string, storage: Shelf = localStorage): KeptVersion[] {
  try {
    const raw = JSON.parse(storage.getItem(keyFor(userId)) || "[]") as unknown;
    return Array.isArray(raw) ? (raw as KeptVersion[]) : [];
  } catch { return []; }
}
function write(userId: string, list: KeptVersion[], storage: Shelf): void {
  try { storage.setItem(keyFor(userId), JSON.stringify(list)); } catch { /* private mode */ }
}
export function dropKept(userId: string, id: string, storage: Shelf = localStorage): void {
  write(userId, readKept(userId, storage).filter((k) => k.id !== id), storage);
}

const same = (a: unknown, b: unknown) => canonicalJson((a ?? null) as never) === canonicalJson((b ?? null) as never);
/** A moment the app stamped (doneAt, editedAt), which follows from another field and is nothing he typed. */
const stamp = (key: string, v: unknown) => /At$/.test(key) && (v == null || typeof v === "number");

function show(key: string, v: unknown): string {
  if (v === undefined || v === null || v === "") return "Nothing";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return String(v);
  if (/Ids?$/.test(key)) return "Something Linked";
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return shortDate(v);
    const t = /^(\d{2}):(\d{2})$/.exec(v);
    if (t) return `${(+t[1]! + 11) % 12 + 1}:${t[2]} ${+t[1]! < 12 ? "AM" : "PM"}`;
    return v;
  }
  if (Array.isArray(v)) return v.every((x) => typeof x === "string") ? v.join(", ") : lineCase(v.length === 1 ? "1 item" : `${v.length} items`);
  return "Other Details";
}

/** The fields where the two disagree, in his words. Empty when his edit is already what the record says. */
export function keptFields(k: Pick<KeptVersion, "mine" | "saved">): KeptField[] {
  return Object.keys(k.mine)
    .filter((key) => !same(k.mine[key], k.saved[key]) && !stamp(key, k.mine[key]))
    .map((key) => ({
      key, label: key === "text" ? "Title" : titleCase(key.replace(/Ids?$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()),
      mine: show(key, k.mine[key]), saved: show(key, k.saved[key]),
    }));
}

/** Keep a refused edit. False when there is nothing to compare: the record already says what he wrote (a replay whose first answer was lost). */
export function keepVersion(ownerId: string, id: string, mine: ItemData, saved: ItemData, at: number, storage: Shelf = localStorage): boolean {
  const list = readKept(ownerId, storage);
  const before = list.find((k) => k.id === id);
  const next: KeptVersion = { id, ownerId, at, mine: { ...before?.mine, ...mine }, saved,
    name: String(saved.text ?? saved.title ?? saved.name ?? saved.merchant ?? saved.decision ?? "") || "Your Edit" };
  if (keptFields(next).length === 0) return false;
  write(ownerId, [...list.filter((k) => k.id !== id), next], storage);
  return true;
}
