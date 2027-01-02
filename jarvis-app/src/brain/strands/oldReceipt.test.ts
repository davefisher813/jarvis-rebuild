import { describe, expect, it } from "vitest";
import { oldReceiptRecord } from "./oldReceipt";
import type { WindowRow } from "../window";

// No date is written here: the day is read from the clock.
const d = new Date();
const DAY = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const y = new Date(d.getTime() - 86400000);
const BEFORE = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
const row = (over: Partial<WindowRow> = {}): WindowRow => ({ type: "task.completed", day: DAY, h: 9, category: null, n: null, flag: null, kind: null, entity_id: "t1", ...over });
const live = new Set(["t1", "t2"]);
const finished = { day: DAY, a: 9 };

describe("an old receipt and the record it stands on", () => {
  it("opens the one task the log names for that day and window", () => {
    expect(oldReceiptRecord("completion_window", finished, [row(), row({ h: 15, entity_id: "t2" }), row({ day: BEFORE, entity_id: "t2" })], live)).toEqual({ kind: "task", id: "t1" });
  });
  it("counts one task finished twice in the window as one", () => {
    expect(oldReceiptRecord("completion_window", finished, [row(), row({ h: 11 })], live)).toEqual({ kind: "task", id: "t1" });
  });
  it("stays words when two tasks fit", () => {
    expect(oldReceiptRecord("completion_window", finished, [row(), row({ h: 10, entity_id: "t2" })], live)).toBeNull();
  });
  it("stays words when the record was deleted", () => {
    expect(oldReceiptRecord("completion_window", finished, [row()], new Set(["t2"]))).toBeNull();
  });
  it("stays words when nothing in the log fits: another day, another hour, a workout", () => {
    expect(oldReceiptRecord("completion_window", finished, [row({ day: BEFORE }), row({ h: 13 }), row({ kind: "workout" })], live)).toBeNull();
    expect(oldReceiptRecord("completion_window", finished, [], live)).toBeNull();
  });
  it("stays words when one entry behind it names no record: the other one might be it", () => {
    expect(oldReceiptRecord("completion_window", finished, [row(), row({ h: 10, entity_id: null })], live)).toBeNull();
  });
  it("stays words when the log came back full, because part of a day may be missing", () => {
    const full = Array.from({ length: 2000 }, () => row());
    expect(oldReceiptRecord("completion_window", finished, full, live)).toBeNull();
  });
  it("a push: the one task pushed that day, and never one of two", () => {
    const pushed = (id: string, category = "work") => row({ type: "task.pushed", entity_id: id, category });
    expect(oldReceiptRecord("slip_category", { day: DAY, a: 1 }, [pushed("t1"), row({ entity_id: "t2" })], live)).toEqual({ kind: "task", id: "t1" });
    expect(oldReceiptRecord("slip_category", { day: DAY, a: 1 }, [pushed("t1"), pushed("t2", "home")], live)).toBeNull();
  });
  it("leaves a receipt that already holds its record, and a kind of receipt that stands on no one record", () => {
    expect(oldReceiptRecord("completion_window", { ...finished, open: { kind: "task", id: "t2" } }, [row()], live)).toBeNull();
    expect(oldReceiptRecord("plan_rate", { day: DAY, a: 2, b: 3 }, [row()], live)).toBeNull();
    expect(oldReceiptRecord(undefined, finished, [row()], live)).toBeNull();
  });
});
