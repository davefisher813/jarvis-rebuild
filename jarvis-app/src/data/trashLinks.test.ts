// @vitest-environment jsdom
// M050, THE LINKS COME BACK WITH IT (29 December 2026). The ledger said: "Restore brings a record back under its own id; links removed when
// it was deleted stay removed." Deleting a project takes it off its tasks, a goal off its projects, a contact off their tasks and
// decisions, a newer decision off the one it replaced, a bill off the transaction that paid it. The copy in the Trash now keeps exactly
// what was cleared, and a Restore (and an Undo) puts each one back only onto a record that is still there, into a field still empty.
import { describe, it, expect, beforeEach, vi } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "../tasks/TasksService";
import { ProjectsService } from "../projects/ProjectsService";
import { GoalService } from "../life/GoalService";
import { PeopleService } from "../people/PeopleService";
import { DecisionService } from "../decisions/DecisionService";
import { LedgerService } from "../money/ledger/LedgerService";
import { linksOf } from "../decisions/types";
import { unfileProject, refileProject } from "../projects/unfile";
import { unfileGoal, refileGoal } from "../life/unfileGoal";
import { unfilePerson, refilePerson } from "../people/unfile";
import { cleared, linksBackWords, putLinksBack, withTrash, withoutTrash, type TrashEntry } from "./trash";

let n = 0;
function rig() {
  const U = `u-links-${++n}`;
  const store = new Store(new InMemoryAdapter());
  const trash = withTrash(store, null, U);
  return { U, store, trash, tasks: new TasksService(store, U), projects: new ProjectsService(store, U), goals: new GoalService(store, U), people: new PeopleService(store, U), decisions: new DecisionService(store, U), ledger: new LedgerService(store, U) };
}
const entryOf = async (trash: ReturnType<typeof rig>["trash"], id: string): Promise<TrashEntry> => (await vi.waitFor(async () => { const e = (await trash.list()).find((x) => x.id === id); if (!e) throw new Error("not kept yet"); return e; }));
const projectOf = async (r: ReturnType<typeof rig>, id: string) => (await r.tasks.task(id))?.projectId ?? null;

beforeEach(() => localStorage.clear());

describe("a deleted project's tasks get it back on Restore", () => {
  async function gone() {
    const r = rig();
    const pid = (await r.projects.create({ title: "Kitchen", status: "active" } as never))!;
    const a = (await r.tasks.createTask("Order the tiles"))!, b = (await r.tasks.createTask("Call the plumber"))!, c = (await r.tasks.createTask("Unrelated"))!;
    await r.tasks.setProject(a, pid); await r.tasks.setProject(b, pid);
    await unfileProject(pid, r.tasks);
    await r.projects.remove(pid);
    return { ...r, pid, a, b, c };
  }

  it("the copy in the Trash names exactly which field on which record was cleared, and what it held", async () => {
    const r = await gone();
    expect(await projectOf(r, r.a)).toBeNull();
    const e = await entryOf(r.trash, r.pid);
    expect(e.links).toEqual([{ on: r.a, field: "projectId", was: r.pid }, { on: r.b, field: "projectId", was: r.pid }]);
  });

  it("Restore puts every link back, under the project's own id, and says how many", async () => {
    const r = await gone();
    const back = await r.trash.restore(await entryOf(r.trash, r.pid));
    expect(back).toEqual({ back: 2, changed: 0, gone: 0 });
    expect(linksBackWords(back)).toBe("2 Links Restored");
    expect([await projectOf(r, r.a), await projectOf(r, r.b), await projectOf(r, r.c)]).toEqual([r.pid, r.pid, null]);
    expect((await r.projects.get(r.pid))?.data.title).toBe("Kitchen");
    expect(await r.trash.list()).toEqual([]);
  });

  it("a task he filed under another project since is left where he put it, and counted", async () => {
    const r = await gone();
    const other = (await r.projects.create({ title: "Bathroom", status: "active" } as never))!;
    await r.tasks.setProject(r.b, other);
    const back = await r.trash.restore(await entryOf(r.trash, r.pid));
    expect(back).toEqual({ back: 1, changed: 1, gone: 0 });
    expect(linksBackWords(back)).toBe("1 Link Restored · 1 Was Changed Since");
    expect([await projectOf(r, r.a), await projectOf(r, r.b)]).toEqual([r.pid, other]);
  });

  it("a task deleted since has nothing to put a link on, and is counted", async () => {
    const r = await gone();
    await withoutTrash(() => r.tasks.deleteTask(r.a));
    const back = await r.trash.restore(await entryOf(r.trash, r.pid));
    expect(back).toEqual({ back: 1, changed: 0, gone: 1 });
    expect(linksBackWords(back)).toBe("1 Link Restored · 1 Was Deleted Since");
    expect(await r.tasks.task(r.a)).toBeNull();
  });

  it("a link that is already back is left as it is and counted as nothing", async () => {
    const r = await gone();
    const e = await entryOf(r.trash, r.pid);
    await r.tasks.setProject(r.a, r.pid);
    expect(await r.trash.restore(e)).toEqual({ back: 1, changed: 0, gone: 0 });
  });

  it("the list rides with the copy to the account and back, so another phone can restore it", async () => {
    const r = await gone();
    const e = JSON.parse(JSON.stringify(await entryOf(r.trash, r.pid))) as TrashEntry;
    expect(e.links).toHaveLength(2);
    // A second phone holds the same records and only the copy that came down from the account.
    expect(await r.trash.restore(e)).toEqual({ back: 2, changed: 0, gone: 0 });
  });
});

describe("an older copy, and a record nothing pointed at", () => {
  it("a copy kept before this has no list and comes back as it always did", async () => {
    const r = rig();
    const pid = (await r.projects.create({ title: "Garden", status: "active" } as never))!;
    const t = (await r.tasks.createTask("Buy seeds"))!;
    const was = (await r.store.read(r.U, pid))!;
    await withoutTrash(() => r.projects.remove(pid));
    const old: TrashEntry = { id: pid, entityType: "project", data: was.data, deletedAt: new Date().toISOString() };
    const back = await r.trash.restore(old);
    expect(back).toEqual({ back: 0, changed: 0, gone: 0 });
    expect(linksBackWords(back)).toBe("");
    expect(await projectOf(r, t)).toBeNull();
    expect((await r.projects.get(pid))?.data.title).toBe("Garden");
  });

  it("a deleted task carries no list at all", async () => {
    const r = rig();
    const t = (await r.tasks.createTask("Water the plants"))!;
    await r.tasks.deleteTask(t);
    expect("links" in (await entryOf(r.trash, t))).toBe(false);
  });

  it("an unfiling whose delete was a rollback is not credited to a later delete", async () => {
    const r = rig();
    const pid = (await r.projects.create({ title: "Garage", status: "active" } as never))!;
    await withoutTrash(async () => { cleared(pid, { on: "t-x", field: "projectId", was: pid }); });
    await r.projects.remove(pid);
    expect("links" in (await entryOf(r.trash, pid))).toBe(false);
  });
});

describe("the other links a delete clears", () => {
  it("a goal comes back onto its projects, but not onto one he has since put under another goal", async () => {
    const r = rig();
    const g = (await r.goals.create({ title: "Finish the house", state: "steady" } as never))!, g2 = (await r.goals.create({ title: "Sell the house", state: "steady" } as never))!;
    const p1 = (await r.projects.create({ title: "Kitchen", status: "active", goalId: g } as never))!, p2 = (await r.projects.create({ title: "Bath", status: "active", goalId: g } as never))!;
    await unfileGoal(g, r.projects);
    await r.goals.remove(g);
    expect((await r.projects.get(p1))?.data.goalId).toBeUndefined();
    await r.projects.update(p2, { goalId: g2 });
    const back = await r.trash.restore(await entryOf(r.trash, g));
    expect(back).toEqual({ back: 1, changed: 1, gone: 0 });
    expect([(await r.projects.get(p1))?.data.goalId, (await r.projects.get(p2))?.data.goalId]).toEqual([g, g2]);
  });

  it("a contact comes back onto their tasks and onto the decision that named them", async () => {
    const r = rig();
    const sam = (await r.people.create({ name: "Sam Sample", group: "contacts" } as never))!;
    const t = (await r.tasks.createTask("Send Sam the quote"))!;
    await r.tasks.setPerson(t, sam);
    const d = (await r.decisions.create({ decision: "Use the blue tiles", links: [{ type: "person", id: sam, label: "Sam Sample" }] } as never))!;
    await unfilePerson(sam, r.tasks, r.decisions);
    await r.people.remove(sam);
    expect((await r.tasks.task(t))?.personId ?? null).toBeNull();
    expect(linksOf((await r.decisions.get(d))!.data)).toEqual([]);
    const back = await r.trash.restore(await entryOf(r.trash, sam));
    expect(back).toEqual({ back: 2, changed: 0, gone: 0 });
    expect((await r.tasks.task(t))?.personId).toBe(sam);
    expect(linksOf((await r.decisions.get(d))!.data)).toEqual([{ type: "person", id: sam, label: "Sam Sample" }]);
  });

  it("a task that names somebody else now keeps them", async () => {
    const r = rig();
    const sam = (await r.people.create({ name: "Sam Sample", group: "contacts" } as never))!, lee = (await r.people.create({ name: "Lee Sample", group: "contacts" } as never))!;
    const t = (await r.tasks.createTask("Send the quote"))!;
    await r.tasks.setPerson(t, sam);
    await unfilePerson(sam, r.tasks, r.decisions);
    await r.people.remove(sam);
    await r.tasks.setPerson(t, lee);
    expect(await r.trash.restore(await entryOf(r.trash, sam))).toEqual({ back: 0, changed: 1, gone: 0 });
    expect(linksBackWords({ back: 0, changed: 1, gone: 0 })).toBe("1 Link Was Changed Since");
    expect((await r.tasks.task(t))?.personId).toBe(lee);
  });

  it("a newer decision comes back over the one it replaced, unless that one was replaced again", async () => {
    const r = rig();
    const old = (await r.decisions.create({ decision: "Grey tiles" } as never))!;
    const newer = (await r.decisions.supersede(old, { decision: "Blue tiles" } as never))!;
    await r.decisions.remove(newer);
    expect((await r.decisions.get(old))?.data.supersededById).toBeUndefined();
    const e = await entryOf(r.trash, newer);
    expect(e.links).toEqual([{ on: old, field: "supersededById", was: newer }]);
    expect(await r.trash.restore(e)).toEqual({ back: 1, changed: 0, gone: 0 });
    expect((await r.decisions.get(old))?.data.supersededById).toBe(newer);

    await r.decisions.remove(newer);
    const again = await entryOf(r.trash, newer);
    const third = (await r.decisions.supersede(old, { decision: "Green tiles" } as never))!;
    expect(await r.trash.restore(again)).toEqual({ back: 0, changed: 1, gone: 0 });
    expect((await r.decisions.get(old))?.data.supersededById).toBe(third);
  });

  it("a bill comes back onto the transaction that paid it, with a line in that transaction's own history", async () => {
    const r = rig();
    const tx = await r.store.create(r.U, "money_tx", { vendor: "Sample Water Co", amountCents: 4200, date: new Date().toISOString().slice(0, 10), history: [] } as never);
    const bill = await r.store.create(r.U, "money_bill", { vendor: "Sample Water Co", amountCents: 4200, paidEvidence: { type: "transaction", transactionId: tx }, history: [] } as never);
    await r.store.update(r.U, tx, { paysBillId: bill } as never);
    await r.ledger.removeBill(bill);
    expect((await r.store.read(r.U, tx))!.data.paysBillId ?? null).toBeNull();
    const e = await entryOf(r.trash, bill);
    expect(e.links).toEqual([{ on: tx, field: "paysBillId", was: bill, log: "matched to a bill" }]);
    expect(await r.trash.restore(e)).toEqual({ back: 1, changed: 0, gone: 0 });
    const now = (await r.store.read(r.U, tx))!.data as { paysBillId?: string; history: { action: string; changes?: unknown }[] };
    expect(now.paysBillId).toBe(bill);
    expect(now.history.map((h) => h.action)).toEqual(["unmatched", "matched to a bill"]);
  });
});

describe("an Undo of the delete goes by the same rule", () => {
  it("a project's Undo puts it back only on tasks that are still there and still have no project, and counts the rest", async () => {
    const r = rig();
    const pid = (await r.projects.create({ title: "Kitchen", status: "active" } as never))!, other = (await r.projects.create({ title: "Bath", status: "active" } as never))!;
    const a = (await r.tasks.createTask("One"))!, b = (await r.tasks.createTask("Two"))!, c = (await r.tasks.createTask("Three"))!;
    for (const t of [a, b, c]) await r.tasks.setProject(t, pid);
    const under = await unfileProject(pid, r.tasks);
    const kept = (await r.projects.get(pid))!.data;
    await r.projects.remove(pid);
    await r.tasks.setProject(b, other);
    await withoutTrash(() => r.tasks.deleteTask(c));
    await r.projects.create(kept, pid);
    expect(await refileProject(pid, under, r.tasks)).toEqual({ back: 1, changed: 1, gone: 1 });
    expect([await projectOf(r, a), await projectOf(r, b)]).toEqual([pid, other]);
    // The record is back, so its copy is out of the Trash, and nothing is restored twice.
    await vi.waitFor(async () => expect(await r.trash.list()).toEqual([]));
  });

  it("a goal's and a contact's Undo count the same way", async () => {
    const r = rig();
    const g = (await r.goals.create({ title: "Finish", state: "steady" } as never))!;
    const p = (await r.projects.create({ title: "Kitchen", status: "active", goalId: g } as never))!;
    const under = await unfileGoal(g, r.projects);
    expect(await refileGoal(g, under, r.projects)).toEqual({ back: 1, changed: 0, gone: 0 });
    expect((await r.projects.get(p))?.data.goalId).toBe(g);

    const sam = (await r.people.create({ name: "Sam Sample", group: "contacts" } as never))!;
    const t = (await r.tasks.createTask("Call Sam"))!;
    await r.tasks.setPerson(t, sam);
    const was = await unfilePerson(sam, r.tasks, r.decisions);
    expect(await refilePerson(sam, was, r.tasks, r.decisions)).toEqual({ back: 1, changed: 0, gone: 0 });
    expect(await refilePerson(sam, was, r.tasks, r.decisions), "already back: nothing to count").toEqual({ back: 0, changed: 0, gone: 0 });
  });
});

describe("the receipt's words", () => {
  it("says what came back, then what could not, and nothing at all when there were no links", () => {
    expect(linksBackWords({ back: 0, changed: 0, gone: 0 })).toBe("");
    expect(linksBackWords({ back: 2, changed: 1, gone: 0 })).toBe("2 Links Restored · 1 Was Changed Since");
    expect(linksBackWords({ back: 1, changed: 2, gone: 1 })).toBe("1 Link Restored · 2 Were Changed Since · 1 Was Deleted Since");
    expect(linksBackWords({ back: 0, changed: 0, gone: 2 })).toBe("2 Links Were Deleted Since");
  });

  it("a write that fails is a link that did not come back, never a thrown restore", async () => {
    const r = rig();
    const t = (await r.tasks.createTask("One"))!;
    const update = r.store.update.bind(r.store);
    r.store.update = async () => { throw new Error("no signal"); };
    expect(await putLinksBack(r.store, r.U, [{ on: t, field: "projectId", was: "p-1" }])).toEqual({ back: 0, changed: 0, gone: 0, failed: 1 });
    r.store.update = update;
    expect(linksBackWords({ back: 1, changed: 0, gone: 0, failed: 1 })).toBe("1 Link Restored · 1 Could Not Be Saved");
  });
});
