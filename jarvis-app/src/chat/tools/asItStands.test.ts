import { describe, expect, it } from "vitest";
import { asItStands } from "./asItStands";
import { eventFacts, taskFacts } from "./changes";
import type { ProposalContent } from "./proposals";
import { day, event, task, today, world } from "./world.test.kit";
import { madeBy } from "../../shared/provenance";

// A CARD DRAWN AGAIN (26 December 2026). It waited past its five minutes, so his tap reads the record again first: what is on the card is always what
// is there now, a thing that is gone says so, and one that is done already is not done twice.

const bill = (w: ReturnType<typeof world>) => w.ledger.addBill({ vendor: "Electric Company", amount: 95, currency: "USD", dueDate: day(2) }, "manual", madeBy("chat") as never, "b1");

describe("a card that waited", () => {
  it("a task's card is made from what the task says now", async () => {
    const w = world(), t = await task(w, "Call the plumber"), was = (await w.tasks.task(t.id))!;
    const c: ProposalContent = { kind: "update_task", taskId: t.id, title: was.text, basis: { text: was.text, due: null, done: false, priority: null }, change: { due: day(3) } };
    await w.tasks.editText(t.id, "Call the plumber about the sink");
    expect(await asItStands(c, w.deps, today)).toMatchObject({ title: "Call the plumber about the sink", basis: { text: "Call the plumber about the sink" }, change: { due: day(3) } });
    await w.tasks.setDue(t.id, day(3));
    expect(await asItStands(c, w.deps, today)).toBe("done");
    await w.tasks.deleteTask(t.id);
    expect(await asItStands(c, w.deps, today)).toBe("gone");
  });

  it("several things set at once leave out the ones that are gone, and go by the names they have now", async () => {
    const w = world(), a = await task(w, "Milk"), b = await task(w, "Eggs");
    const c: ProposalContent = { kind: "edit", of: "task", items: [{ id: a.id, title: a.title }, { id: b.id, title: b.title }], set: { act: "due", due: day(1) } };
    await w.tasks.editText(a.id, "Oat Milk"); await w.tasks.deleteTask(b.id);
    expect(await asItStands(c, w.deps, today)).toMatchObject({ items: [{ id: a.id, title: "Oat Milk" }] });
    await w.tasks.deleteTask(a.id);
    expect(await asItStands(c, w.deps, today)).toBe("gone");
  });

  it("an event moved meanwhile is asked about from where it is now, and one already there is done", async () => {
    const w = world(), e = await event(w, "Dentist"), was = eventFacts((await w.schedule.event(e.id))!);
    const c: ProposalContent = { kind: "move_event", id: e.id, was, to: { date: day(5), start: "09:00", end: "10:00" } };
    await w.schedule.moveDay(e.id, day(4));
    expect(await asItStands(c, w.deps, today)).toMatchObject({ was: { date: day(4) }, to: { date: day(5) } });
    await w.schedule.moveDay(e.id, day(5)); await w.schedule.editTime(e.id, "09:00"); await w.schedule.editEnd(e.id, "10:00");
    expect(await asItStands(c, w.deps, today)).toBe("done");
  });

  it("a cancel and a delete keep only what is still there", async () => {
    const w = world(), e = await event(w, "Dentist"), t = await task(w, "Milk");
    const cancel: ProposalContent = { kind: "cancel_events", verb: "cancel", events: [{ id: e.id, was: eventFacts((await w.schedule.event(e.id))!) }] };
    const del: ProposalContent = { kind: "delete_tasks", tasks: [{ id: t.id, was: taskFacts((await w.tasks.task(t.id))!) }] };
    expect(await asItStands(cancel, w.deps, today)).toMatchObject({ events: [{ id: e.id }] });
    expect(await asItStands(del, w.deps, today)).toMatchObject({ tasks: [{ id: t.id }] });
    await w.schedule.deleteEvent(e.id); await w.tasks.deleteTask(t.id);
    expect(await asItStands(cancel, w.deps, today)).toBe("gone");
    expect(await asItStands(del, w.deps, today)).toBe("gone");
  });

  it("a bill he has paid since is not paid twice, and a note that is gone is not deleted twice", async () => {
    const w = world(); await bill(w);
    const pay: ProposalContent = { kind: "pay_bill", id: "b1", vendor: "Electric Company", amountCents: 9500, on: today };
    expect(await asItStands(pay, w.deps, today)).toMatchObject({ kind: "pay_bill", vendor: "Electric Company" });
    await w.ledger.markBillPaidByUser("b1", today);
    expect(await asItStands(pay, w.deps, today)).toBe("done");
    const id = (await w.notes.createNote("Camp", "", []))!, del: ProposalContent = { kind: "delete_record", of: "note", id, title: "Camp" };
    expect(await asItStands(del, w.deps, today)).toMatchObject({ title: "Camp" });
    await w.notes.trashNote(id);
    expect(await asItStands(del, w.deps, today)).toBe("gone");
  });
});
