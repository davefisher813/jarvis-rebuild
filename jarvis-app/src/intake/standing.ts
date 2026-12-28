// WHERE A THING AN ASSISTANT FLAGGED STANDS NOW. It was raised as it was when somebody looked. Since then he may have ticked it, moved it, or thrown it away,
// and then it is over: Needs You stops listing it and the conversation makes no card of it (today/Remodel.tsx, chat/raised.ts). One rule, so the page and the
// conversation can never disagree about whether something still needs him.
//
// Sure, or not said: a list that was not read, a record this phone may simply not have yet, and a finding whose time cannot be read are all left as they are.
// Nothing here changes anything. Pure.
import type { RaisedFinding } from "./ownerSide";
import type { EventItem } from "../schedule/types";
import type { TaskItem } from "../tasks/TasksService";
import type { WaitingItem } from "../substrate/waiting/types";
import { dayOfRev } from "./mark";
import { inPrivateArea } from "../categories/privateAreas";
import { urgencyFor } from "../tasks/grouping";
import { dayGoneBy, repeatRuleOf, scheduleKindOf, viewOf } from "../tasks/reminders";
import { addDays, isAllDay, nextOccurrence, occursOn } from "../schedule/calendar";
import { durationOf, overlapsOn } from "../schedule/dayEdit";

/** Why it is in front of him, by his records as they are now. */
export type RaisedCause = "clash" | "event" | "next" | "missed" | "late" | "due" | "old" | "spent" | "no_date" | "no_time" | "paused";
/** What of theirs is still open on the server, by kind. Null: that could not be read. */
export type OpenWork = Record<"question" | "request" | "flag", ReadonlySet<string> | null>;
/** His records, as far as they were read, and the moment they are looked at. */
export interface Lists { tasks?: readonly TaskItem[] | null; events?: readonly EventItem[] | null; waiting?: readonly WaitingItem[] | null; work?: OpenWork | null; today: string; /** "HH:MM" on his clock. */ now: string; /** The same moment, in milliseconds. */ at: number }
export interface Standing { f: RaisedFinding; cause: RaisedCause; task?: TaskItem; event?: EventItem; waiting?: WaitingItem; /** The two that run into each other. */ pair?: [EventItem, EventItem]; /** The day it is on, or the time it was for. */ on?: string }

const HOUR = 3_600_000, DAY = 24 * HOUR;
const localDay = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/** Not in his list. His phone reads a new record a moment after an assistant can, so one raised just now is only not here yet. */
const absent = (f: RaisedFinding, l: Lists): "over" | "leave" => (l.at - Date.parse(f.at) > HOUR ? "over" : "leave");
/** One raised about a day says which (mark.ts). One that does not say was about the day it was raised, and is no longer about that a day later. */
const aboutNow = (f: RaisedFinding, l: Lists): boolean => { const day = dayOfRev(f.rev); return day ? day === l.today : l.at - Date.parse(f.at) < DAY; };
const elseOver = (f: RaisedFinding): "over" | "leave" => (dayOfRev(f.rev) || !Number.isNaN(Date.parse(f.at)) ? "over" : "leave");

function taskNow(f: RaisedFinding, id: string, l: Lists): Standing | "over" | "leave" {
  if (!l.tasks) return "leave";
  const t = l.tasks.find((x) => x.id === id);
  if (!t) return absent(f, l);
  if (t.data.done) return "over";
  if (t.data.bill || inPrivateArea(t.data)) return "leave";
  const dated = !!dayOfRev(f.rev), r = t.data.reminder, is = (cause: RaisedCause, on?: string): Standing => ({ f, cause, task: t, ...(on ? { on } : {}) });
  if (f.key.startsWith("task:")) {
    // A reminder is on it now, so somebody saw to it.
    if (r) return "over";
    const u = urgencyFor(t.data, l.today)?.kind;
    if (u === "today" && aboutNow(f, l)) return is("due");
    if (!dated && u === "overdue") return is("late");
    return !dated && !t.data.due && !t.data.recurrence ? is("no_date") : elseOver(f);
  }
  if (!r) return "over";
  // When it comes round is not something this build can read: nothing is worked out from it, and it stays where he can see it.
  if (typeof repeatRuleOf(r).kind !== "string") return "leave";
  if (aboutNow(f, l)) {
    const v = viewOf(t, l.today, l.now);
    if (v && !v.unscheduled) return v.done || v.letGo ? "over" : is(v.missed ? "missed" : "next", v.time);
  }
  if (dated) return "over";
  const spent = dayGoneBy(r, l.today);
  return spent ? is("spent", spent) : r.paused ? is("paused") : scheduleKindOf(r) === "unscheduled" ? is("no_time") : elseOver(f);
}

function eventNow(f: RaisedFinding, id: string, l: Lists): Standing | "over" | "leave" {
  if (!l.events) return "leave";
  const e = l.events.find((x) => x.id === id);
  if (!e) return absent(f, l);
  if (inPrivateArea(e.data)) return "leave";
  const on = dayOfRev(f.rev) ?? nextOccurrence(e.data, localDay(f.at) || l.today);
  if (!on || on < l.today || !occursOn(e.data, on)) return "over";
  if (on === l.today && !isAllDay(e.data) && mins(e.data.start) + durationOf(e.data) <= mins(l.now)) return "over";
  return on > addDays(l.today, 1) ? "leave" : { f, cause: "event", event: e, on };
}

function clashNow(f: RaisedFinding, ids: string, l: Lists): Standing | "over" | "leave" {
  if (!l.events) return "leave";
  const [a, b] = ids.split("+").map((id) => l.events!.find((e) => e.id === id));
  if (!a || !b) return absent(f, l);
  if (inPrivateArea(a.data) || inPrivateArea(b.data)) return "leave";
  const day = dayOfRev(f.rev), on = (day ? [day] : [l.today, addDays(l.today, 1)]).find((d) => occursOn(a.data, d) && occursOn(b.data, d) && overlapsOn([a, b], d).length > 0
    // Both of them have begun: there is nothing left to move.
    && !(d === l.today && mins(a.data.start) <= mins(l.now) && mins(b.data.start) <= mins(l.now)));
  return on ? { f, cause: "clash", pair: [a, b], on } : "over";
}

/** Over, still standing and why, or not known: left as it is. */
export function standingOf(f: RaisedFinding, l: Lists): Standing | "over" | "leave" {
  const at = f.key.indexOf(":"), kind = f.key.slice(0, at), id = f.key.slice(at + 1), day = dayOfRev(f.rev);
  // It was about one day, and that day has gone by.
  if (day && day < l.today) return "over";
  switch (kind) {
    case "task": case "reminder": return taskNow(f, id, l);
    case "event": return eventNow(f, id, l);
    case "clash": return clashNow(f, id, l);
    case "waiting": {
      if (!l.waiting) return "leave";
      const w = l.waiting.find((x) => x.id === id);
      if (!w) return absent(f, l);
      if (w.data.status !== "open") return "over";
      // He put the follow-up off to a later day, and nobody is handed one before its day (build.ts).
      return w.data.followUpOn && w.data.followUpOn > l.today ? elseOver(f) : { f, cause: "old", waiting: w };
    }
    // Theirs, not his: a question, an approval or trouble with a job, and over when the server no longer holds it open.
    case "question": case "request": case "flag": { const open = l.work?.[kind]; return open && !open.has(id) ? "over" : "leave"; }
    default: return "leave";
  }
}
