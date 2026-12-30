// @vitest-environment jsdom
// WHAT HE SAID IS KEPT UNTIL IT IS WORDS (speech/kept.ts), and it is his: on this phone, under his account, deleted when its words are in.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { clipId, dropClip, forgetKept, keepClip, keptClips } from "./kept";

/** The smallest IndexedDB that will do: one store, keyed by `id`, answering on the next turn as the real one does. */
function plantDisk(): Map<string, unknown> {
  const rows = new Map<string, unknown>();
  let unanswered = 0;
  const later = <T,>(result: T) => { const r: { result: T; onsuccess: (() => void) | null; onerror: (() => void) | null } = { result, onsuccess: null, onerror: null }; unanswered++; setTimeout(() => { unanswered--; r.onsuccess?.(); }, 0); return r; };
  const store = {
    put: (row: { id: string }) => { rows.set(row.id, structuredClone(row)); return later(row.id); },
    delete: (id: string) => { rows.delete(id); return later(undefined); },
    getAll: (range: { lower: string; upper: string }) => later([...rows.entries()].filter(([k]) => k >= range.lower && k <= range.upper).map(([, v]) => v)),
  };
  // A transaction is done a turn after its request, as on a phone, and never before it is answered (a busy machine once ran the two clocks the other way
  // round and failed this file). `abortNext` makes the next one take the request and then give the write up.
  const transaction = () => {
    const tx: { objectStore: () => unknown; oncomplete: (() => void) | null; onabort: (() => void) | null; onerror: (() => void) | null } = { objectStore: () => store, oncomplete: null, onabort: null, onerror: null };
    const before = new Map(rows), abort = abortNext;
    abortNext = false;
    const end = () => { if (unanswered) { setTimeout(end, 1); return; } if (abort) { rows.clear(); for (const [k, v] of before) rows.set(k, v); tx.onabort?.(); } else tx.oncomplete?.(); };
    setTimeout(end, 3);
    return tx;
  };
  const db = { createObjectStore: () => store, transaction };
  (globalThis as unknown as { indexedDB: unknown }).indexedDB = { open: () => { const r = later(db) as unknown as { onupgradeneeded: (() => void) | null }; r.onupgradeneeded = null; return r; } };
  (globalThis as unknown as { IDBKeyRange: unknown }).IDBKeyRange = { bound: (lower: string, upper: string) => ({ lower, upper }) };
  return rows;
}
let abortNext = false;
const clip = (n: number, type = "audio/wav") => new Blob([new Uint8Array(n).fill(7)], { type });
const tick = () => new Promise((r) => setTimeout(r, 5));

let disk: Map<string, unknown>;
beforeEach(() => { forgetKept(); disk = plantDisk(); });
afterEach(() => { forgetKept(); delete (globalThis as unknown as { indexedDB?: unknown }).indexedDB; delete (globalThis as unknown as { IDBKeyRange?: unknown }).IDBKeyRange; });

describe("a recording is on the phone until its words are in the draft", () => {
  // Dot's reproduction on main 60931a8 (26 December 2026): the request succeeded, the transaction aborted, and the clip was reported kept.
  it("is not said to be kept when the phone took the request and then gave the write up", async () => {
    abortNext = true;
    expect(await keepClip("u1", "chat:u1", "t9", 0, clip(900))).toBeNull();
    expect(disk.size).toBe(0);
    expect(await keepClip("u1", "chat:u1", "t9", 0, clip(900))).toBe(clipId("u1", "chat:u1", "t9", 0));
    expect(disk.size).toBe(1);
  });
  it("is written whole, read back oldest first, and gone when its words are in", async () => {
    const a = await keepClip("u1", "chat:u1", "t1", 0, clip(1200));
    await tick();
    const b = await keepClip("u1", "chat:u1", "t1", 1, clip(800, "audio/mp4"));
    expect(a).toBe(clipId("u1", "chat:u1", "t1", 0));
    const rows = await keptClips("u1", "chat:u1");
    expect(rows.map((r) => [r.id, r.type, r.bytes.byteLength])).toEqual([[a, "audio/wav", 1200], [b, "audio/mp4", 800]]);
    expect(new Uint8Array(rows[0]!.bytes)[5]).toBe(7);
    dropClip(a);
    await tick();
    expect((await keptClips("u1", "chat:u1")).map((r) => r.id)).toEqual([b]);
  });

  it("what he has said of a part still being spoken is one row, written over as he goes on", async () => {
    await keepClip("u1", "chat:u1", "t1", "tail", clip(100));
    await keepClip("u1", "chat:u1", "t1", "tail", clip(300));
    const rows = await keptClips("u1", "chat:u1");
    expect(rows.map((r) => r.bytes.byteLength)).toEqual([300]);
  });

  it("another account on this phone never reads it, and neither does another draft", async () => {
    await keepClip("u1", "chat:u1", "t1", 0, clip(10));
    await keepClip("u2", "chat:u2", "t1", 0, clip(20));
    await keepClip("u1", "room:u1", "t1", 0, clip(30));
    // An account whose id begins with another's is still another account.
    await keepClip("u11", "chat:u1", "t1", 0, clip(40));
    expect((await keptClips("u1", "chat:u1")).map((r) => r.bytes.byteLength)).toEqual([10]);
    expect((await keptClips("u2", "chat:u2")).map((r) => r.bytes.byteLength)).toEqual([20]);
    expect(await keptClips("u3", "chat:u1")).toEqual([]);
    for (const k of disk.keys()) expect(k.startsWith(k.split("\u0001")[0]!)).toBe(true);
  });

  it("nobody signed in, or no draft to speak into: nothing is written, and it does not say it was", async () => {
    expect(await keepClip(null, "chat:x", "t", 0, clip(10))).toBeNull();
    expect(await keepClip("u1", null, "t", 0, clip(10))).toBeNull();
    expect(disk.size).toBe(0);
    expect(await keptClips(null, "chat:x")).toEqual([]);
  });

  it("a phone that will not keep it is not said to have kept it", async () => {
    forgetKept();
    delete (globalThis as unknown as { indexedDB?: unknown }).indexedDB;
    expect(await keepClip("u1", "chat:u1", "t1", 0, clip(10))).toBeNull();
    expect(await keptClips("u1", "chat:u1")).toEqual([]);
    expect(() => dropClip("anything")).not.toThrow();
  });
});
