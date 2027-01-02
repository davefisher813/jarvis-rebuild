import { useSyncExternalStore } from "react";

// HIS OWN MARKS ON A ROOM MESSAGE (Dave through Alfred, 26 December 2026: react, star, pin, on every message). The Room's record is the
// server's and has no place for them, and they are nobody's business but his: a star, a pin and a reaction on a Room message are kept on
// this phone, per account (data/phoneOwner.ts: a store that holds a person's words or work carries the account in its key). Nothing is
// posted to the Room for a mark, and no assistant is told of one.
//
// A mark keeps who said the message, its words and its time beside it, so Starred Messages can name a line the Room no longer hands over
// (the Room reads its newest hundred). They are on this phone only: another phone of his does not show them.
export interface RoomMark { star?: string; pin?: string; react?: string[]; who: string; text: string; at: string }
export type RoomMarks = Record<string, RoomMark>;
export type MarkFields = { star?: string | undefined; pin?: string | undefined; react?: string[] | undefined };

const KEY = "jarvis.room.marks.v1";
const heard = new Set<() => void>();
const subscribe = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const NONE: RoomMarks = {};
let cache: { owner: string | null; marks: RoomMarks } = { owner: null, marks: NONE };

function read(owner: string | null): RoomMarks {
  if (!owner) return NONE;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY + ":" + owner) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as RoomMarks) : NONE;
  } catch { return NONE; }
}
export const roomMarks = (owner: string | null): RoomMarks => { if (cache.owner !== owner) cache = { owner, marks: read(owner) }; return cache.marks; };
export const useRoomMarks = (owner: string | null): RoomMarks => useSyncExternalStore(subscribe, () => roomMarks(owner));

/** One mark set or taken off. A key given with nothing takes that mark off; a message with no mark left is forgotten. */
export function markRoom(owner: string | null, id: string, about: { who: string; text: string; at: string }, fields: MarkFields): void {
  if (!owner) return;
  const had = roomMarks(owner), was = had[id];
  const next: RoomMark = { ...(was ?? {}), ...about };
  for (const k of ["star", "pin"] as const) if (k in fields) { if (fields[k]) next[k] = fields[k]!; else delete next[k]; }
  if ("react" in fields) { if (fields.react?.length) next.react = fields.react; else delete next.react; }
  const marks = { ...had };
  if (next.star || next.pin || next.react) marks[id] = next; else delete marks[id];
  cache = { owner, marks };
  keep(owner, marks);
  made.forEach((f) => f(owner, id, marks[id] ?? null));
}
function keep(owner: string, marks: RoomMarks): void {
  try { if (Object.keys(marks).length) localStorage.setItem(KEY + ":" + owner, JSON.stringify(marks)); else localStorage.removeItem(KEY + ":" + owner); } catch { /* it holds while the app is open */ }
  heard.forEach((f) => f());
}

// ACROSS HIS PHONES (0113, hub/roomMarksSync.ts). Whoever carries his marks to the server hears each one he makes here, and puts what
// another phone of his made into this store. Nobody listening, as on a server without 0113, and a mark is on this phone as it always was.
const made = new Set<(owner: string, id: string, mark: RoomMark | null) => void>();
export function onRoomMark(f: (owner: string, id: string, mark: RoomMark | null) => void): () => void { made.add(f); return () => { made.delete(f); }; }
/** What another phone of his made, put into this one. It is not a mark he made here, so nobody is told to carry it back. */
export function putRoomMarks(owner: string | null, change: (had: RoomMarks) => RoomMarks): void {
  if (!owner) return;
  const had = roomMarks(owner), marks = change(had);
  if (marks === had) return;
  cache = { owner, marks };
  keep(owner, marks);
}

// A Room message to go to, picked somewhere else (Starred Messages in his conversation). The Room takes it when it is on the screen.
let owed: string | null = null;
export const oweRoomJump = (id: string) => { owed = id; heard.forEach((f) => f()); };
export const takeRoomJump = (): string | null => { const id = owed; owed = null; return id; };
export const useRoomJumpOwed = (): string | null => useSyncExternalStore(subscribe, () => owed);

/** Tests only. */
export function forgetRoomMarks(): void { cache = { owner: null, marks: NONE }; owed = null; made.clear(); }
