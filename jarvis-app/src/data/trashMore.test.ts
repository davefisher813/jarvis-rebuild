// @vitest-environment jsdom
// AN AREA, AN ACCOUNT AND A SUBSCRIPTION WAIT IN THE TRASH TOO (31 December 2026, the basic-actions sweep). They had the toast's Undo and
// nothing after it. A made-up sample row is nobody's, so taking the sample out fills nothing.
import { describe, it, expect, beforeEach } from "vitest";
import { InMemoryAdapter, Store } from "@core";
import { withTrash } from "./trash";
import { KIND_FINANCES, KIND_TRACKER, ofKind } from "./useDeleted";
import { CategoriesService } from "../categories/CategoriesService";
import { MoneyService } from "../money/MoneyService";
import { TrackerService } from "../money/TrackerService";

describe("the Trash keeps what Finances, the Tracker and Areas delete", () => {
  beforeEach(() => localStorage.clear());
  it("keeps a standalone reminder out of Deleted Tasks, while a task with a reminder is still a task", () => {
    const reminder = { entityType: "task", data: { text: "Parking", reminder: { time: "10:00" } } };
    expect(ofKind(reminder, "task")).toBe(false);
    expect(ofKind(reminder, "reminder")).toBe(true);
    expect(ofKind({ ...reminder, data: { ...reminder.data, projectId: "one" } }, "task")).toBe(true);
    const bill = { entityType: "task", data: { text: "Rent", bill: { amount: 50 } } };
    expect(ofKind(bill, "task")).toBe(false);
    expect(ofKind(bill, "money_bill")).toBe(true);
  });
  it("each comes back under its own id, and an Undo leaves nothing behind", async () => {
    const store = new Store(new InMemoryAdapter());
    const trash = withTrash(store, null, "u");
    const areas = new CategoriesService(store, "u"), money = new MoneyService(store, "u"), tracker = new TrackerService(store, "u");
    const area = (await areas.create("Garden", "green"))!;
    const acct = (await money.create({ name: "Rainy Day", balance: 10, kind: "cash" } as never))!;
    const sub = (await tracker.saveSub(null, { merchantName: "Radio", amountCents: 500, cadence: "monthly", status: "active" } as never))!;
    await areas.remove(area); await money.remove(acct); await tracker.removeSub(sub);
    const all = await trash.list();
    expect(all.map((e) => e.id).sort()).toEqual([area, acct, sub].sort());
    expect(all.filter((e) => ofKind(e, KIND_FINANCES)).map((e) => e.id)).toEqual([acct]);
    expect(all.filter((e) => ofKind(e, KIND_TRACKER)).map((e) => e.id)).toEqual([sub]);
    await trash.restore(all.find((e) => e.id === area)!);
    expect((await areas.list()).map((c) => c.id)).toEqual([area]);
    // The toast's Undo puts it back under the id it had, so it is not in both places.
    await tracker.saveSub(null, all.find((e) => e.id === sub)!.data as never, sub);
    expect((await trash.list()).map((e) => e.id)).toEqual([acct]);
  });
  it("sample rows are not his, so removing them keeps no copy", async () => {
    const store = new Store(new InMemoryAdapter());
    const trash = withTrash(store, null, "u");
    const tracker = new TrackerService(store, "u");
    await tracker.seedIfEmpty();
    await tracker.removeSample();
    expect(await trash.list()).toEqual([]);
  });
});
