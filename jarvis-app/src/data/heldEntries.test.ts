// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { Store, InMemoryAdapter, type ItemData, type QueuedOp } from "@core";
import { heldCreateKind, heldVersion, heldWith, isHeld, publishHeld } from "./heldRows";
import { entryHeld, heldEntries } from "./heldEntries";
import { writePreload, clearPreload } from "./preloadCache";

// PENDING ON A SET-ASIDE AND ON A PROTECTED BLOCK (M096, fine:48; Dave, 28 December 2026). Neither is a row that saves by itself: each is an
// entry in one record. These hold the rule that marks only the entry a held save changed, and all of them where that cannot be known.
const OWNER = "u1";
const upd = (id: string, patch: ItemData): QueuedOp => ({ op: "update", id, ownerId: OWNER, patch, queuedAt: Date.now() });
const row = (id: string, entityType: string, data: ItemData) => ({ id, ownerId: OWNER, entityType, data, serverTime: Date.now(), createdAt: Date.now() });

beforeEach(() => { publishHeld([]); clearPreload(); });

describe("what is held, as well as which (data/heldRows.ts)", () => {
  it("keeps the last value held for each field, in the order the writes were made", () => {
    publishHeld([upd("p1", { envelopes: [{ id: "a" }] }), upd("p1", { name: "X" }), upd("p1", { envelopes: [{ id: "a" }, { id: "b" }] })]);
    expect(heldWith("envelopes")).toEqual([{ id: "p1", value: [{ id: "a" }, { id: "b" }] }]);
    expect(heldWith("nothing")).toEqual([]);
    expect(isHeld("p1")).toBe(true);
  });
  it("a delete leaves no row and no field to mark; a create says its kind", () => {
    publishHeld([{ op: "create", id: "n1", ownerId: OWNER, entityType: "profile", data: { envelopes: [] }, queuedAt: Date.now() }, upd("p2", { envelopes: [] }), { op: "delete", id: "p2", ownerId: OWNER }]);
    expect(heldCreateKind("n1")).toBe("profile");
    expect(heldCreateKind("p2")).toBeNull();
    expect(heldWith("envelopes").map((h) => h.id)).toEqual(["n1"]);
  });
  it("tells its readers only when the queue is a different one", () => {
    const q = [upd("p1", { a: 1 })];
    publishHeld(q);
    const v = heldVersion();
    publishHeld([...q]);
    expect(heldVersion()).toBe(v);
    publishHeld([...q, upd("p1", { a: 2 })]);
    expect(heldVersion()).toBe(v + 1);
  });
});

describe("which entries inside one record are waiting (data/heldEntries.ts)", () => {
  const A = { id: "env_a", name: "Rent", amount: 900 }, B = { id: "env_b", name: "Trip", amount: 200 };
  it("nothing held: none", () => {
    writePreload(OWNER, "profile", [row("p1", "profile", { envelopes: [A] })]);
    expect(heldEntries(OWNER, "profile", "envelopes")).toBe("none");
    expect(entryHeld(OWNER, "profile", "envelopes", A.id)).toBe(false);
  });
  it("a new entry is the one that waits; the one the server already has is not", () => {
    writePreload(OWNER, "profile", [row("p1", "profile", { envelopes: [A] })]);
    publishHeld([upd("p1", { envelopes: [A, B] })]);
    expect(heldEntries(OWNER, "profile", "envelopes")).toEqual(new Set([B.id]));
    expect(entryHeld(OWNER, "profile", "envelopes", B.id)).toBe(true);
    expect(entryHeld(OWNER, "profile", "envelopes", A.id)).toBe(false);
  });
  it("an edited entry waits; one written the same way round does not, whatever the order of its keys or an empty field", () => {
    writePreload(OWNER, "profile", [row("p1", "profile", { envelopes: [{ amount: 900, name: "Rent", id: "env_a" }, B] })]);
    publishHeld([upd("p1", { envelopes: [{ ...A, note: null }, { ...B, amount: 250 }] })]);
    expect(heldEntries(OWNER, "profile", "envelopes")).toEqual(new Set([B.id]));
  });
  it("a save that carries the list unchanged marks nothing (the routine is saved whole every time)", () => {
    writePreload(OWNER, "routine", [row("r1", "routine", { wakeMin: 420, protectedBlocks: [{ id: "blk", label: "Deep Work", startMin: 540, endMin: 720 }] })]);
    publishHeld([upd("r1", { wakeMin: 400, protectedBlocks: [{ id: "blk", label: "Deep Work", startMin: 540, endMin: 720 }] })]);
    expect(heldEntries(OWNER, "routine", "protectedBlocks")).toBe("none");
  });
  it("only the last held list counts: an edit taken back before it left the phone is not waiting", () => {
    writePreload(OWNER, "profile", [row("p1", "profile", { envelopes: [A] })]);
    publishHeld([upd("p1", { envelopes: [{ ...A, amount: 1 }] }), upd("p1", { envelopes: [A] })]);
    expect(heldEntries(OWNER, "profile", "envelopes")).toBe("none");
  });
  it("with no copy of the server's to set it beside, every entry waits", () => {
    publishHeld([upd("p1", { envelopes: [A, B] })]);
    expect(heldEntries(OWNER, "profile", "envelopes")).toBe("all");
    expect(heldEntries(null, "profile", "envelopes")).toBe("all");
    expect(entryHeld(OWNER, "profile", "envelopes", A.id)).toBe(true);
  });
  it("a record made on this phone and never sent: every entry waits", () => {
    writePreload(OWNER, "profile", []);
    publishHeld([{ op: "create", id: "new", ownerId: OWNER, entityType: "profile", data: { envelopes: [A] }, queuedAt: Date.now() }]);
    expect(heldEntries(OWNER, "profile", "envelopes")).toBe("all");
  });
  it("another kind of record that holds a field of the same name marks nothing here", () => {
    writePreload(OWNER, "profile", [row("p1", "profile", { envelopes: [A] })]);
    publishHeld([upd("other", { envelopes: [B] }), { op: "create", id: "n2", ownerId: OWNER, entityType: "note", data: { envelopes: [B] }, queuedAt: Date.now() }]);
    expect(heldEntries(OWNER, "profile", "envelopes")).toBe("none");
  });
  it("the answer follows the queue: marked while the save is held, clear once it has gone", () => {
    writePreload(OWNER, "profile", [row("p1", "profile", { envelopes: [A] })]);
    publishHeld([upd("p1", { envelopes: [A, B] })]);
    expect(entryHeld(OWNER, "profile", "envelopes", B.id)).toBe(true);
    publishHeld([]);
    expect(entryHeld(OWNER, "profile", "envelopes", B.id)).toBe(false);
  });
});

describe("the real Store hands its queue over as these read it", () => {
  it("an edit made offline is held with its fields, and is clear after the reconnect", async () => {
    const adapter = new InMemoryAdapter();
    const store = new Store(adapter, { load: () => [], save: publishHeld });
    const id = await store.create(OWNER, "profile", { envelopes: [] });
    expect(isHeld(id)).toBe(false);
    store.goOffline();
    await store.update(OWNER, id, { envelopes: [{ id: "env_a", name: "Rent", amount: 900 }] });
    expect(isHeld(id)).toBe(true);
    expect(heldWith("envelopes")).toHaveLength(1);
    // No preload in this harness: every entry waits.
    expect(entryHeld(OWNER, "profile", "envelopes", "env_a")).toBe(true);
    await store.reconnect();
    expect(isHeld(id)).toBe(false);
    expect(entryHeld(OWNER, "profile", "envelopes", "env_a")).toBe(false);
  });
});
