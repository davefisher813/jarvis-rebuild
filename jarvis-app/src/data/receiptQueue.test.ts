// @vitest-environment jsdom
import { beforeEach, it, expect } from "vitest";
import { applyMailMoves, listMoves, loadOverrides, moveReceipts, recordMove, reverseReceipt } from "../email/sections";
import { markReviewed, reviewed, storeReviews } from "../today/reviewed";
import { pendingReceipts, settledReceipts } from "./receiptQueue";

beforeEach(() => localStorage.clear());
it("keeps new reviews made during sync and never mixes accounts", () => {
  markReviewed("a", ["one"]);
  const sent = pendingReceipts("a");
  markReviewed("a", ["two"]);
  expect(settledReceipts("a", sent).reviews).toEqual(["two"]);
  storeReviews("a", ["one", "two", "three"]);
  expect([...reviewed("a")]).toEqual(["one", "two", "three"]);
  expect([...reviewed("b")]).toEqual([]);
});

it("moves only references across devices, leaves local edits intact and checks undo against its source", () => {
  const row = { id: "m", subject: "private", from_name: "private", from_address: "private" };
  const now = Date.now();
  recordMove("a", row, "money", new Date(now - 5000));
  const moves = pendingReceipts("a").moves;
  expect(JSON.stringify(moves)).not.toContain("private");
  localStorage.clear();
  applyMailMoves("a", moves, new Set(["m"]));
  expect(loadOverrides("a")).toEqual({});
  applyMailMoves("a", moves, new Set());
  const earlier = moveReceipts("a")[0]!;
  expect(earlier.key).toBe("money");
  recordMove("a", row, "other", new Date(now - 3000));
  expect(reverseReceipt("a", earlier)).toBe(false);
  expect(reverseReceipt("a", moveReceipts("a")[0]!)).toBe(true);
  expect(loadOverrides("a")).toEqual({ m: "money" });
  expect(pendingReceipts("a").moves.at(-1)?.basis).toBe(new Date(now - 3000).toISOString());
});

it("bounds the local view after a bulk review and a server refresh without dropping pending reviews", () => {
  const ids = Array.from({ length: 300 }, (_, i) => `review-${i}`);
  markReviewed("a", ids);
  markReviewed("a", ["new", "new"]);
  expect([...reviewed("a")]).toEqual(["new", ...ids.slice(0, 199)]);
  expect(pendingReceipts("a").reviews).toEqual([...ids, "new"]);
  storeReviews("a", ["remote", "remote", ...ids]);
  expect([...reviewed("a")]).toEqual(["remote", ...ids.slice(0, 199)]);
});

it("preserves the original sort time when Undo crosses devices and compares the next edit with the undo revision", () => {
  const row = { id: "m", subject: "", from_name: "", from_address: "" };
  const start = Date.now() - 10000;
  recordMove("a", row, "money", new Date(start));
  recordMove("a", row, "schedule", new Date(start + 100));
  const basis = pendingReceipts("a").moves.at(-1)!.at;
  recordMove("a", row, "money", new Date(start + 200), localStorage, { revision: basis, displayedAt: new Date(start).toISOString() });
  const undo = pendingReceipts("a").moves.at(-1)!;
  expect(undo).toMatchObject({ previous: "schedule", destination: "money", at: new Date(start + 200).toISOString(), basis, reversed: true });
  localStorage.clear();
  applyMailMoves("a", [undo], new Set());
  expect(moveReceipts("a")).toEqual([]);
  expect(listMoves("a")[0]?.at).toBe(new Date(start).toISOString());
  recordMove("a", row, "lists", new Date(start + 300));
  expect(pendingReceipts("a").moves[0]?.basis).toBe(undo.at);
  recordMove("a", row, "money", new Date(start + 400), localStorage, { revision: basis, displayedAt: null });
  expect(loadOverrides("a").m).toBe("lists");
});

it("expires Undo after 168 elapsed hours", () => {
  const now = Date.now();
  recordMove("a", { id: "m", subject: "", from_name: "", from_address: "" }, "other", new Date(now));
  expect(moveReceipts("a", now + 7 * 86400000 - 1)).toHaveLength(1);
  expect(moveReceipts("a", now + 7 * 86400000)).toHaveLength(0);
});
