// ONE RECORD, IN A FEW WORDS (28 December 2026). A lookup gave the assistant a name and a day, so a lesson came back with no hour, no place and no word of
// whether it repeats, and "what time did I tell Karen" cost it a second look. What it is shown of a record is written here once, for the list in front of
// his line (atHand.ts) and for every row a search returns (readTools.ts). Days are written the way its tools take them, with their weekday. Pure.
import { effectiveDay, inForce } from "../../decisions/scope";
import type { DecisionRecordData } from "../../decisions/types";
import { addDays, fmtTime, isAllDay, occursOn } from "../../schedule/calendar";
import type { EventData } from "../../schedule/types";
import { describeRepeat, nextOccurrence, repeatRuleOf, scheduleKindOf } from "../../tasks/reminders";
import type { TaskData } from "../../notes/types";
import type { Sources } from "../../search/find";
import type { TrackerTx } from "../../money/tracker";
import type { BillData } from "../../money/ledger/types";
import type { WaitingData } from "../../substrate/waiting/types";
import { untrustedText } from "../../messages/untrusted";
import { repeatsOf } from "./recordFields";

export interface BriefShelf { src: Sources; txs?: readonly TrackerTx[]; today: string; now: string }

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "Mon 2026-12-28". */
export const dayIs = (iso: string): string => `${WEEK[new Date(iso + "T12:00:00Z").getUTCDay()]} ${iso}`;
const clock = (hhmm: string): string => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
const usd = (cents: number) => `$${(Math.abs(cents) / 100).toFixed(2)}`;
const short = (s: string | undefined, n: number) => { const t = untrustedText(s ?? "").replace(/\s+/g, " ").trim(); return t.length <= n ? t : t.slice(0, n - 1).trimEnd() + "\u2026"; };
const join = (parts: (string | undefined | null | false)[]) => parts.filter(Boolean).join(", ");

/** The next day a repeat falls on, or its own day for one that does not repeat. */
export function nextDay(e: EventData, today: string): string {
  if (!e.recurrence || e.recurrence === "none" || e.date >= today) return e.date;
  for (let i = 0, d = today; i < 400; i++, d = addDays(d, 1)) if (occursOn(e, d)) return d;
  return e.date;
}

function task(d: TaskData, s: BriefShelf, who: (id: string | undefined) => string | undefined): string {
  const r = d.reminder, person = who(d.personId);
  if (r) {
    const rule = repeatRuleOf(r), timed = scheduleKindOf(r) === "timed" && !!r.time, next = r.paused ? null : nextOccurrence(r, s.today, s.now);
    return join(["reminder", r.paused && "turned off", rule.kind === "once" ? (r.startDate ? `once, ${dayIs(r.startDate)}` : "once") : describeRepeat(rule).toLowerCase(), timed && `at ${clock(r.time)}`,
      rule.kind !== "once" && next && `next ${dayIs(next.date)}`, r.until && `until ${r.until}`, person && `about ${person}`]);
  }
  const steps = d.steps ?? [], late = d.due && !d.done ? (d.due < s.today ? " (late)" : d.due === s.today ? " (today)" : "") : "";
  return join([d.done && "done", d.due && `due ${dayIs(d.due)}${late}`, d.recurrence && `comes back ${d.recurrence}`, (d.priority === "high" || d.priority === "low") && `${d.priority} priority`,
    steps.length > 0 && `steps done: ${steps.filter((x) => x.done).length} of ${steps.length}`, person && `about ${person}`]);
}

function event(d: EventData, s: BriefShelf, who: (id: string | undefined) => string | undefined): string {
  const person = who(d.personId);
  return join([dayIs(nextDay(d, s.today)), isAllDay(d) ? "all day" : `${clock(d.start)}${d.end ? ` to ${clock(d.end)}` : ""}`, d.location && `at ${short(d.location, 60)}`, repeatsOf(d), person && !d.title.includes(person) && `with ${person}`]);
}

/** What the app knows of it besides its name. Nothing, for a kind that has only a name. */
export function briefOf(kind: string, id: string, s: BriefShelf): string {
  const { src } = s, at = <T extends { id: string }>(l: readonly T[] | undefined) => l?.find((x) => x.id === id);
  const who = (p: string | undefined) => (p ? src.people.find((x) => x.id === p)?.data.name : undefined);
  switch (kind) {
    case "task": { const d = at(src.tasks)?.data; return d ? task(d as TaskData, s, who) : ""; }
    case "event": { const d = at(src.events)?.data; return d ? event(d, s, who) : ""; }
    case "person": { const d = at(src.people)?.data; return d ? join([short(d.relationship, 40), !!d.aliases?.length && `also called ${d.aliases.slice(0, 3).map((a) => short(a, 30)).join(", ")}`]) : ""; }
    case "waiting": {
      const d = at(src.waiting)?.data as WaitingData | undefined;
      if (!d) return "";
      const open = d.status === "open", came = d.resolvedAt ? ` ${dayIs(d.resolvedAt.slice(0, 10))}` : "";
      // What they answered, in their own words, is on the record: "what exactly did Andre say" is asked of it. A quote, and nobody's order.
      const words = d.evidence?.words || (open ? "" : d.resolutionNote);
      return join([d.counterpartyDisplay && `from ${short(d.counterpartyDisplay, 40)}`, open ? `waiting since ${d.startedAt.slice(0, 10)}` : `it came${came}`, !!words && `their words: "${short(words, 200)}"`, d.dueOn && `promised for ${dayIs(d.dueOn)}`, open && d.followUpOn && `the day to follow up is ${dayIs(d.followUpOn)}`]);
    }
    case "bill": {
      const d = at(src.bills)?.data as BillData | undefined;
      if (!d) return "";
      return join([usd(d.amountCents), d.paidAt ? `paid ${d.paidAt.slice(0, 10)}` : d.dueDate && `due ${dayIs(d.dueDate)}${d.dueDate < s.today ? " (late)" : ""}`, d.recurrence && `comes back ${d.recurrence}`, d.autopay && "autopay"]);
    }
    case "receipt": { const d = at(src.receipts)?.data; return d ? join([usd(d.amountCents), dayIs(d.transactionDate.slice(0, 10)), d.category]) : ""; }
    case "expense": { const d = at(s.txs)?.data; return d ? join([`${d.amountCents < 0 ? "came in" : "spent"} ${usd(d.amountCents)}`, dayIs(d.date), d.category]) : ""; }
    case "decision": {
      const d = at(src.decisions)?.data as DecisionRecordData | undefined;
      if (!d) return "";
      const stands = inForce(d, s.today) ? `decided ${effectiveDay(d)}` : d.effectiveOn && d.effectiveOn > s.today && !d.revokedAt && !d.supersededById ? `starts ${d.effectiveOn}` : "no longer in force";
      return join([d.why && `because ${short(d.why, 140)}`, stands]);
    }
    case "project": {
      const d = at(src.projects)?.data;
      if (!d) return "";
      const open = src.tasks.filter((t) => t.data.projectId === id && !t.data.done).length;
      return join([d.status !== "active" && String(d.status).replace("_", " "), d.due && `due ${dayIs(d.due)}${d.due < s.today && d.status !== "done" ? " (late)" : ""}`, open > 0 && `${open} open ${open === 1 ? "task" : "tasks"}`]);
    }
    case "goal": { const d = at(src.goals)?.data; return d ? join([d.achievedOn ? "achieved" : d.dropped ? "dropped" : "", d.by && `by ${d.by}`, !!d.moneyTarget && `$${d.moneyTarget} target`]) : ""; }
    default: return "";
  }
}
