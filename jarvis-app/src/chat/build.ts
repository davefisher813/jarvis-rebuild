// HIS WORDS, MADE INTO A CHANGE (26 December 2026). The readers say what a line asks for; these say exactly what would be done about it, as
// content (tools/proposals.ts) for asks.ts to do or to put to him. Pure: the records are handed in and nothing is written.
import type { TaskData } from "../notes/types";
import type { EventData, EventItem } from "../schedule/types";
import { cadenceOf } from "../schedule/repeats";
import { weekdayShortDate } from "../shared/dateFormat";
import { whichNamed } from "./matching";
import type { PlannedSave } from "../paste/smartPaste";
import type { Person } from "../people/types";
import { namePatterns } from "../people/mentions";
import { classifyLine } from "../paste/deterministic";
import { onlyWhen } from "../paste/when";
import { titleCase, lineCase } from "../shared/casing";
import { addDays, fmtTime, isAllDay } from "../schedule/calendar";
import { morningTime } from "../tasks/quickReminder";
import type { ChatCommand } from "./commands";
import type { Suggested } from "./commitments";
import { slotWords, type Slot } from "./eventChange";
import { keepAct, type AskOption } from "./ask";
import { eventFacts, taskFacts, type AppChange } from "./tools/changes";
import type { ProposalContent, Priority } from "./tools/proposals";
import { rollOf } from "./tools/proposeKit";

/** A command about one of his tasks. Null when it is already so (a repeating task ticked off today). */
export function taskChange(cmd: Exclude<ChatCommand, { kind: "draft" }>, id: string, now: TaskData, today: string, area?: string): ProposalContent | null {
  if (cmd.kind === "deleteTask") return { kind: "delete_tasks", tasks: [{ id, was: taskFacts(now) }], ...(area ? { area } : {}) };
  const basis = { text: now.text, due: now.due ?? null, done: false as const, priority: (now.priority ?? null) as Priority | null };
  if (cmd.kind === "reschedule") return { kind: "update_task", taskId: id, title: now.text, basis, change: { due: cmd.when === "today" ? today : addDays(today, 1) } };
  if (now.done) return null;
  const rollsTo = now.recurrence ? rollOf(now, today) : null;
  if (now.recurrence && !rollsTo) return null;
  return { kind: "update_task", taskId: id, title: now.text, basis, change: { done: true }, ...(rollsTo ? { rollsTo } : {}) };
}

export const moveOf = (ev: EventItem, to: Slot, repeat?: { scope: "one" | "all"; on: string; copyId?: string }): Extract<AppChange, { kind: "move_event" }> =>
  ({ kind: "move_event", id: ev.id, was: eventFacts(ev.data), to, ...(repeat ?? {}) });
export const cancelOf = (ev: EventItem, verb: "cancel" | "delete", on?: string): AppChange =>
  ({ kind: "cancel_events", verb, events: [{ id: ev.id, was: eventFacts(ev.data) }], ...(on ? { on } : {}) });

const dayOf = (s: { date: string; start: string }) => slotWords(s).split(",").slice(0, 2).join(",");
const clock = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };

/** WHICH ONE OF A REPEAT is never known from his words (10/10 item 20), so both are shown as they would land. `occ` is the next one. */
export function repeatMove(ev: EventItem, occ: string, to: Slot): { title: string; lines: string[]; options: AskOption[] } {
  const whole = to.date === occ;
  return {
    title: lineCase(`Move ${ev.data.title}?`),
    lines: [`This One · ${slotWords({ date: occ, start: ev.data.start })} to ${slotWords({ date: to.date, start: to.start })}`,
      whole ? `Every One · ${clock(to.start)} From ${dayOf({ date: occ, start: to.start })}` : "Every One · Change the Days on Its Sheet"],
    options: [{ key: "one", label: "Just This One", act: keepAct(moveOf(ev, to, { scope: "one", on: occ })) },
      ...(whole ? [{ key: "all", label: "Every One", act: keepAct(moveOf(ev, to, { scope: "all", on: occ })) }] : [])],
  };
}
/** A DAY AND NO TIME. The one thing that is missing, asked by the app whoever read the line: when it usually is, the whole day, or what he types. `more` is
 *  whatever else is known of it, and goes with it whichever he picks. */
export function askTime(name: string, days: readonly string[], events: readonly EventItem[], raw: string, more: Partial<NonNullable<PlannedSave["result"]>> = {}, details?: string): { title: string; lines: string[]; options: AskOption[] } {
  const same = events.filter((x) => !isAllDay(x.data) && whichNamed(name, [x], (y) => y.data.title).length > 0).sort((a, b) => b.data.date.localeCompare(a.data.date)), usual = same[0]?.data, date = days[0]!;
  const option = (key: string, label: string, sub: string | undefined, r: { start: string; end?: string }): AskOption => ({ key, label, ...(sub ? { sub } : {}), act: keepAct({ kind: "save", plan: days.map((day) => ({ kind: "event" as const, title: name, result: { ...more, kind: "event" as const, title: name, date: day, ...r }, write: { raw, ...(details ? { details } : {}) } })) }) });
  return {
    // "Practice every Tuesday": the hour is asked for once, and it is every Tuesday whichever he picks.
    title: "What Time?", lines: [lineCase(`${name} \u00b7 ${more.recurrence ? cadenceOf({ date, start: "00:00", ...more } as EventData) : weekdayShortDate(date)}`), "Nothing saved yet"],
    options: [...(usual ? [option("usual", clock(usual.start), "When It Usually Is", { start: usual.start, ...(usual.end ? { end: usual.end } : {}) })] : []), option("all", "All Day", undefined, { start: "00:00" })],
  };
}
/** "Kim said she'd send the contract by Friday." The person is a saved contact only when exactly one fits the name, and the day is the day he said. */
export function trackOf(text: string, c: Suggested, people: readonly Person[], today: string, at: string): Extract<AppChange, { kind: "track" }> {
  // "I owe Josh 25 for lunch": the number is money.
  const cash = /^\$?\s?(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?((?:\s+(?:for|from|by)\s.*)?)$/i.exec(c.what), read = classifyLine(cash ? (cash[2] ?? "").trim() || "it" : c.what, today);
  const why = cash ? /^for\s+(.+)$/i.exec((cash[2] ?? "").trim())?.[1] : undefined, what = cash ? `$${cash[1]}${why && !onlyWhen(why.toLowerCase(), today) ? ` for ${(classifyLine(why, today).title || why).trim()}` : ""}` : (read.title || c.what).trim();
  const fits = people.filter((p) => namePatterns(p.data.name).some((re) => re.test(c.who))), person = fits.length === 1 ? fits[0]! : null;
  // "I told Hank I'd go walk the fields with him": it is with Hank, and it is walking them.
  const who_ = person?.data.name.split(/\s+/)[0] ?? (/^[A-Z]/.test(c.who) ? c.who : ""), whole = (who_ ? what.replace(/\b(with|to|for|from|at|by)\s+(?:him|her|them)$/i, `$1 ${who_}`) : what).replace(/^go\s+(?=(?:walk|see|watch|look|check|grab|pick|buy|run|do|meet|visit|help|get)\b)/i, "");
  return { kind: "track", side: c.side, what: whole, title: titleCase(whole), who: person?.data.name ?? c.who, ...(person ? { personId: person.id } : {}), ...(read.date ? { due: read.date } : {}), said: text, at };
}

/** THE OTHER KIND (Dave, 28 December 2026: "Everything should be EASY for users"). A thing to do on a day is said the same way whether he wants it on his
 *  list or wants to be told: "call the vet Friday" is a task and "remind me Friday to call the vet" a reminder, and a person who got the one and wanted
 *  the other had to delete it and say it again. One tap beside Undo makes that one record the other kind, with its own line and its own Undo. Only for a
 *  thing with a day, no hour of its own and no repeat: with no day there is nothing to ring for, and an alarm, a timer and one that repeats were plainly
 *  asked for as they are. */
function otherKind(kind: string, r: NonNullable<PlannedSave["result"]>, made: { kind: string; id: string }): { label: string; act: string } | null {
  if (kind !== "task" || made.kind !== "task" || r.recurrence || r.bill) return null;
  const items = [{ id: made.id, title: r.title }], ring = r.reminder;
  if (ring) {
    // Asked to be rung at an hour, it is plainly a reminder: a task holds no hour. With a day and no hour said it rings at his morning, and that is the one
    // that was a thing to do on a day. One with no time at all has no day either.
    const on = ring.startDate ?? r.date;
    return on && ring.repeat?.kind === "once" && ring.scheduleKind !== "unscheduled" && ring.time === morningTime() ? { label: "Make It a Task", act: keepAct({ kind: "edit", of: "task", items, set: { act: "unring", due: on } }) } : null;
  }
  return r.date ? { label: "Make It a Reminder", act: keepAct({ kind: "edit", of: "task", items, set: { act: "remind", time: r.start ?? morningTime(), date: r.date } }) } : null;
}

/** AM OR PM, WHEN HE SAID NEITHER. The likelier one is saved at once, never a question in his way, and this is the other one: one tap beside
 *  Undo makes it that. `made`: the record that was just written. Null when nothing was guessed. */
export function flipOf(c: ProposalContent, made: { kind: string; id: string } | undefined): { label: string; act: string } | null {
  const p = c.kind === "save" && c.plan.length === 1 ? c.plan[0]! : null, r = p?.result, alt = p?.alt;
  if (!p || !r || !made) return null;
  if (!alt) return otherKind(p.kind, r, made);
  const label = `Make It ${clock(alt.start)}`;
  if (r.reminder) return { label, act: keepAct({ kind: "edit", of: "task", items: [{ id: made.id, title: r.title }], set: { act: "remind", time: alt.start, ...(!r.reminder.repeat || r.reminder.repeat.kind === "once" ? { date: alt.date ?? r.reminder.startDate ?? r.date ?? "", from: r.reminder.startDate ?? r.date ?? "" } : {}) } }) };
  if (p.kind !== "event" || !r.date || !r.start) return null;
  const was = eventFacts({ title: r.title, date: r.date, start: r.start, ...(r.end ? { end: r.end } : {}), ...(r.recurrence ? { recurrence: "weekly" as const } : {}) });
  return { label, act: keepAct({ kind: "move_event", id: made.id, was, to: { date: alt.date ?? r.date, start: alt.start, ...(alt.end ? { end: alt.end } : {}) }, ...(r.recurrence ? { scope: "all" as const, on: r.date } : {}) }) };
}

/** A change that only adds things, as the things it adds. Null for one that touches what is there already: that is always a line of its own. */
/** A REMINDER FOR SOMETHING ALREADY ON HIS LIST. What has no day of its own rings at the time he said. What is due later keeps that day, because it is its
 *  deadline, and he is reminded of it by a reminder of its own ("remind me about the report tomorrow at 9", and the report is due Friday). */
export function ringTask(t: { id: string; text: string; due?: string | null }, at: { time: string; date: string }, raw: string): ProposalContent {
  if (!t.due || t.due <= at.date) return { kind: "edit", of: "task", items: [{ id: t.id, title: t.text }], set: { act: "remind", time: at.time, date: at.date } };
  const title = titleCase(t.text);
  return { kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, reminder: { time: at.time, repeat: { kind: "once" }, startDate: at.date } }, write: { raw } }] };
}
export function addsOf(c: ProposalContent): { plan: PlannedSave[]; names: Record<string, string> } | null {
  if (c.kind === "save") return { plan: c.plan, names: c.names ?? {} };
  if (c.kind !== "create_task") return null;
  const { text: title, due, priority, personId, personName } = c;
  return { plan: [{ kind: "task", title, result: { kind: "task", title, ...(due ? { date: due } : {}), ...(priority ? { priority } : {}), ...(personId ? { personId } : {}) }, write: { raw: title } }], names: personId && personName ? { [personId]: personName } : {} };
}

/** His words kept exactly as he said them, as the one thing he says they are. */
export const filedAs = (kind: "task" | "note", text: string | readonly string[]): AppChange => {
  const one = (words: string): PlannedSave => {
    // "Book me a flight" is his to do now, so it is "Book a Flight". A name is one short line; what does not fit in it goes under it, whole.
    const whole = words.trim(), said = (kind === "task" ? whole.replace(/^(?:please\s+)?(book|find|get|order|buy|reserve|make|send|call|grab|bring)\s+me\s+(?=\S)/i, "$1 ") : whole).split("\n").find((l) => l.trim())?.trim().replace(/[.!]+$/, "") ?? "";
    const max = kind === "note" ? 80 : 160, name = said.length > max ? said.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : said, title = titleCase(name.charAt(0).toUpperCase() + name.slice(1));
    return { kind, title, result: { kind, title, ...(kind === "note" ? { notes: whole } : {}) }, write: { raw: whole, ...(kind === "task" && (said.length > max || whole.includes("\n")) ? { details: whole } : {}) } };
  };
  const all = typeof text === "string" ? [text] : text;
  return { kind: "save", plan: kind === "note" ? [one(all.join("\n"))] : all.map(one) };
};
/** The two ways to keep a line the app could not read, for a choice of his. */
export const keepAs = (text: string): AskOption[] => [
  { key: "task", label: "Save as Task", act: keepAct(filedAs("task", text)) }, { key: "note", label: "Save as Note", act: keepAct(filedAs("note", text)) },
];

/** What he asked for, as the head of a plan: his own words, on one line. */
export function outcomeOf(text: string): string {
  const one = text.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  const cut = one.length > 90 ? one.slice(0, 89).replace(/\s+\S*$/, "") + "…" : one;
  return cut.charAt(0).toUpperCase() + cut.slice(1);
}

const PARTS = /\s*(?:\n+|;\s*|,\s*(?:and\s+then\s+|and\s+|then\s+)?|\s+and\s+then\s+|\s+then\s+|\s+and\s+(?:also\s+)?)\s*/i;
const DOES = /^(?:please\s+)?(?:add|buy|get|call|text|email|send|pay|book|pick\s+up|drop\s+off|finish|check|review|order|sign|submit|confirm|fix|renew|make|take|bring|clean|wash|write|remind\s+me|schedule|return|mail|ship|print|cancel\s+my)\b/i;
/**
 * WITH THE AI OUT OF REACH, a line that holds several things is only taken apart when every part of it stands by itself: it opens with
 * something to do, or it is a day and a time the app is sure of. "Buy milk, eggs and bread" is one thing and is never cut up. Null: it is
 * not sure, and the line is kept whole.
 */
export function sureParts(text: string, today: string): string[] | null {
  if (text.length > 400) return null;
  const parts = text.trim().replace(/[.!]+$/, "").split(PARTS).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 8) return null;
  return parts.every((p) => {
    if (/^(?:don['’]?t|do not|if|unless|except|but|or)\b/i.test(p) || p.split(/\s+/).length < 2) return false;
    const e = classifyLine(p, today);
    return DOES.test(p) || (e.confident && e.kind === "event" && !!e.date && !!e.start);
  }) ? parts : null;
}
