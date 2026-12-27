// A CARD DRAWN AGAIN (26 December 2026). A card is good for five minutes, because the thing it is about can change while it waits. After that
// his tap does not approve it: the record is read again and the card is made from what it says now. Nothing here writes.
//
//   done   the record already says what the card asks for (the change landed before the app closed, or somebody made the same one).
//   gone   what it was about is not there any more.
import type { TaskData } from "../../notes/types";
import type { EventData } from "../../schedule/types";
import { eventFacts, sameEvent, taskFacts } from "./changes";
import type { BillData } from "../../money/ledger/types";
import { isPaid } from "../../money/ledger/status";
import type { WriteDeps } from "./execute";
import { rollOf } from "./propose";
import type { ProposalContent } from "./proposals";

export async function asItStands(c: ProposalContent, deps: WriteDeps, today: string): Promise<ProposalContent | "done" | "gone"> {
  const event = (id: string) => deps.own!.read("event", id) as Promise<EventData | null>;
  switch (c.kind) {
    case "update_task": {
      const t = await deps.task(c.taskId);
      if (!t) return "gone";
      if (t.done) return "done";
      const basis = { text: t.text, due: t.due ?? null, done: false as const, priority: (t.priority ?? null) as typeof c.basis.priority };
      const { rollsTo: _was, ...rest } = c, change = { ...c.change };
      if (change.text === basis.text) delete change.text;
      if (change.due !== undefined && (change.due ?? null) === basis.due) delete change.due;
      if (change.priority !== undefined && (change.priority ?? null) === basis.priority) delete change.priority;
      if (!Object.keys(change).length) return "done";
      const roll = change.done && t.recurrence ? rollOf(t, today) : null;
      if (change.done && t.recurrence && !roll) return "done";
      return { ...rest, title: t.text, basis, change, ...(roll ? { rollsTo: roll } : {}) };
    }
    case "delete_tasks": {
      const now = await Promise.all(c.tasks.map(async (t) => ({ id: t.id, data: await deps.task(t.id) as TaskData | null })));
      const left = now.flatMap((t) => (t.data ? [{ id: t.id, was: taskFacts(t.data) }] : []));
      return left.length ? { ...c, tasks: left } : "gone";
    }
    case "move_event": {
      if (!deps.own) return c;
      const e = await event(c.id);
      if (!e) return "gone";
      if (!c.scope && e.date === c.to.date && e.start === c.to.start && (!c.to.end || e.end === c.to.end)) return "done";
      if (c.scope === "one" && c.on && e.exdates?.includes(c.on)) return "done";
      const was = eventFacts(e), { instead, ...plain } = c;
      // The repair was worked out for where the event stood. It has moved since, so it is asked about as an ordinary move.
      return { ...plain, was, ...(instead && sameEvent(was, c.was) ? { instead } : {}) };
    }
    case "cancel_events": {
      if (!deps.own) return c;
      const now = await Promise.all(c.events.map(async (e) => ({ id: e.id, data: await event(e.id) })));
      const left = now.flatMap((e) => (e.data ? [{ id: e.id, was: eventFacts(e.data) }] : []));
      return left.length ? { ...c, events: left } : "gone";
    }
    // One thing set on records of his: the ones that are gone are left out, and one renamed since goes by the name it has now.
    case "edit": {
      if (!deps.own) return c;
      const now = await Promise.all(c.items.map(async (i) => ({ i, data: await deps.own!.read(c.of, i.id) })));
      const left = now.flatMap(({ i, data }) => (data ? [{ ...i, title: nameNow(data) ?? i.title }] : []));
      return left.length ? { ...c, items: left } : "gone";
    }
    case "delete_record": {
      const { of } = c;
      if (!deps.own || of === "person" || of === "strand" || of === "memory") return c;
      const now = await deps.own.read(of, c.id) as { deletedAt?: string } | null;
      // A note in the Trash is one that is deleted already.
      return now && !now.deletedAt ? { ...c, title: nameNow(now) ?? c.title } : "gone";
    }
    case "pay_bill": {
      if (!deps.own) return c;
      const b = await deps.own.read("bill", c.id) as BillData | null;
      return !b ? "gone" : isPaid(b) ? "done" : { ...c, vendor: b.vendor };
    }
    default: return c;
  }
}
const nameNow = (data: unknown): string | undefined => { const d = data as Record<string, unknown>, n = d.title ?? d.text ?? d.vendor ?? d.merchant; return typeof n === "string" && n.trim() ? n : undefined; };
