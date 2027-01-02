// WHAT IS ON HIS CALENDAR, ASKED ANY WAY (Dave, 26 December 2026: "ask about events, any wording ... with times worked out in code"). A day, a
// week, what is left, when he is free, what is next, when one thing is and how long, and being got ready for a day. Each is read from what the
// question is about (question.ts), the day it names is worked out from the clock (askSpan.ts), and every answer is built from the events
// themselves. A calendar that could not be read is said so, never shown as a clear day.
import type { EventItem } from "../../schedule/types";
import type { TaskItem } from "../../tasks/TasksService";
import type { Read, Refs } from "../oneThing";
import { addDays, addMinutes, daysBetween, fmtTime, isAllDay, minToHHMM, minutesBetween, nextOccurrence, occursOn } from "../../schedule/calendar";
import { leaveByOf, leadFor } from "../../schedule/leaveBy";
import { lineCase, titleCase } from "../../shared/casing";
import { againWords, type Again } from "../../shared/rhythm";
import { holidaysIn } from "../../shared/holidays";
import { mentions } from "../../people/mentions";
import { shortDate, weekdayShortDate } from "../../shared/dateFormat";
import { readWhen } from "../../paste/when";
import { eventsNamed, slotWords, type NamedEvent } from "../eventChange";
import type { Desk } from "../desk";
import { dayAskAnswer } from "../readLine";
import { dayLabel, eachDayOf, readPart, readSpan, type AskSpan, type DayPart } from "../askSpan";
import { whichNamed } from "../matching";
import { aTopic, answered, several, subjectOf } from "./question";
import { peopleSaid } from "./who";
import type { World } from "./world";

export const clock = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
export const eventRef = (e: { id: string; data: { title: string } }) => ({ kind: "event", id: e.id, label: e.data.title });
const lengthOf = (e: EventItem) => (e.data.end && e.data.end > e.data.start ? minutesBetween(e.data.start, e.data.end) : 60);
const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const at = (e: EventItem) => (isAllDay(e.data) ? "All Day" : clock(e.data.start) + (e.data.end ? ` to ${clock(e.data.end)}` : ""));
/** "2 Hr 30 Min". */
export const span = (n: number) => (n < 60 ? `${n} Min` : `${Math.floor(n / 60)} Hr` + (n % 60 ? ` ${n % 60} Min` : ""));
const PAST = /\b(?:did|was|were|had|happened|went|been)\b/;
/** The calendar could not be read: said, in place of an answer that would call it clear. */
export const unread = (w: World) => (w.desk.missed.has("calendar") ? answered(["Couldn’t read your calendar · Nothing is worked out from it"]) : null);
const inOrder = (rows: readonly EventItem[]) => [...rows].sort((a, b) => a.data.start.localeCompare(b.data.start));

/** "Tomorrow Afternoon", "This Afternoon", "Thursday Afternoon, Jan 1", "Friday, Jan 2, 2:00 PM to 4:00 PM". */
export function dayAndPart(s: AskSpan, today: string): string {
  const p = s.part;
  if (!p) return s.label;
  if (p.label) {
    if (s.from === today) return p.label === "Evening" ? "Tonight" : `This ${p.label}`;
    const m = /^(\w+), (.+)$/.exec(s.label);
    return m ? `${m[1]} ${p.label}, ${m[2]}` : `${s.label} ${p.label}`;
  }
  const when = p.to === "24:00" ? `After ${clock(p.from)}` : p.from === "00:00" ? `Before ${clock(p.to)}` : `${clock(p.from)} to ${clock(p.to)}`;
  return `${s.label}, ${when}`;
}

// ---- FREE OR BUSY ----

const FREE = /\b(?:free|busy|available|availability|openings?(?!\s+(?:day|night|weekend|week|game|match|season|ceremony|party|line|act|pitch|remarks)\b)|open slots?|booked(?: up)?|slammed|packed|gaps?|tied up|(?:have|got|any|enough|there) (?:room|time)|time for|squeeze|fit)\b/, OPEN = /\bopen\b/;
interface Gap { from: number; to: number }
/** The stretches of a window nothing stands in, half an hour or more. */
function gapsIn(rows: readonly EventItem[], from: number, to: number): Gap[] {
  const out: Gap[] = [];
  let open = from;
  for (const e of inOrder(rows).filter((x) => !isAllDay(x.data))) {
    const s = mins(e.data.start) - (leadFor(e.data) ?? 0), end = mins(e.data.start) + lengthOf(e);
    if (s - open >= 30 && open < to) out.push({ from: open, to: Math.min(s, to) });
    open = Math.max(open, end);
  }
  if (to - open >= 30) out.push({ from: open, to });
  return out.filter((g) => g.to - g.from >= 30);
}
const gapWords = (g: Gap) => `${clock(minToHHMM(g.from))} to ${g.to >= 1440 ? "Midnight" : clock(minToHHMM(g.to))}`;
const DAY_FROM = 8 * 60, DAY_TO = 21 * 60;

/** The open stretches of a day something of `need` minutes fits in: 8 in the morning to 9 at night, from now on, around his calendar and around
 *  the time he keeps for himself. */
export async function openings(desk: Desk, kept: World["kept"], day: string, need: number, part?: DayPart | null): Promise<Gap[]> {
  const mine = await (kept?.(day).catch(() => []) ?? []), rows = [...await desk.eventsOn(day), ...mine.map((k): EventItem => ({ id: "kept", data: { title: k.label, date: day, start: k.start, end: k.end === "00:00" ? "23:59" : k.end, category: "" } }) as EventItem)];
  const now = Math.ceil((mins(desk.now) + 1) / 30) * 30, from = Math.max(part ? mins(part.from) || DAY_FROM : DAY_FROM, day === desk.today ? now : 0), to = part ? (part.to === "24:00" ? DAY_TO : mins(part.to)) : DAY_TO;
  return from >= to ? [] : gapsIn(rows, from, to).filter((g) => g.to - g.from >= need);
}
/** What to do with an hour, when he has not said: high first, then the soonest day. Reminders and what he set aside are not that. */
const rankOpen = (tasks: readonly TaskItem[], day: string) => tasks.filter((t) => !t.data.reminder && !t.data.bill && (!t.data.due || t.data.due >= day)).sort((a, b) => Number(b.data.priority === "high") - Number(a.data.priority === "high") || (a.data.due ?? "9999").localeCompare(b.data.due ?? "9999"));

/** Which night, evening, morning or afternoon is open. */
const EACH = "(?:first|next|soonest|earliest|free|open|clear|empty|other)", WHICH_PART = new RegExp(`\\b(?:(?:which|what|any)\\s+(?:${EACH}\\s+)*(nights?|evenings?|mornings?|afternoons?)|(?:first|next|soonest|earliest)\\s+(?:${EACH}\\s+)*(days?|nights?|evenings?|mornings?|afternoons?)|${EACH}\\s+(nights?|evenings?|mornings?|afternoons?))\\b`);
const PART_OF: Record<string, readonly [number, number, string]> = { day: [0, 1440, "Day"], night: [17 * 60, 1440, "Night"], evening: [17 * 60, 1440, "Evening"], morning: [5 * 60, 12 * 60, "Morning"], afternoon: [12 * 60, 17 * 60, "Afternoon"] };
/** "What's the next Saturday with nothing on it": the first of them that is clear, however far off, and what each one before it holds. */
const FREE_DAY = new RegExp(`\\b(?:first|next|soonest|earliest)\\s+(?:${EACH}\\s+)*(sun|mon|tues|wednes|thurs|fri|satur)days?\\b`), WEEKDAY = ["sun", "mon", "tues", "wednes", "thurs", "fri", "satur"], HALF_YEAR = 26;
async function freeDay(desk: World["desk"], q: string): Promise<Read | null> {
  const m = FREE_DAY.exec(q);
  if (!m || !/\b(?:free|open|clear|empty)\b/.test(q)) return null;
  // Asked on a Saturday, "the next Saturday" is the one after. So is the first one, once the day is half gone.
  const today = desk.today, soonest = /\bnext\b/.test(m[0]) || mins(desk.now) >= 12 * 60 ? addDays(today, 1) : today;
  const dow = WEEKDAY.indexOf(m[1]!), first = addDays(soonest, (dow - new Date(`${soonest}T12:00:00`).getDay() + 7) % 7), taken: string[] = [], refs: Refs = [];
  for (let n = 0; n < HALF_YEAR; n++) {
    const day = addDays(first, n * 7), on = inOrder(await desk.eventsOn(day));
    if (!on.length) return answered([`First Free ${titleCase(`${m[1]}day`)} · ${weekdayShortDate(day)}`, ...taken.slice(-4)], refs.slice(-4));
    taken.push(`${weekdayShortDate(day)} · ${on.map((e) => e.data.title).join(", ")}`); refs.push(...on.slice(0, 1).map(eventRef));
  }
  return answered([`Every ${titleCase(`${m[1]}day`)} Has Something on It`, ...taken.slice(0, 4)], refs.slice(0, 4));
}
async function free(w: World, s: AskSpan, q: string): Promise<Read> {
  const { desk } = w, today = desk.today, aDay = await freeDay(desk, q);
  if (aDay) return aDay;
  const yes = /^(?:am i|are we|is there|do i|do we|can i|can we|would i|will i|is|have i)\b/.test(q), busy = /\b(?:busy|booked|slammed|packed|tied up)\b/.test(q), any = /\b(?:do i|do we) have\b(?!.*\b(?:time|room|opening|gap)s?\b)/.test(q);
  // "Do I have time for a run": three quarters of an hour is time for something he gave no length.
  const timeFor = /\b(?:time|room) (?:for|to) /.test(q), fit = /\b(?:for|to) (?:a |an )?(\d+(?:\.5)?|half an|an?|one|two|three) ?(hours?|hrs?|minutes?|mins?)\b/.exec(q);
  // "WHAT'S THE FIRST NIGHT THIS WEEK I DON'T HAVE ANYTHING ON" asks for a night, and got a list of hours for every day there is.
  // With no day named it is the first one coming, however far off that is.
  const which = WHICH_PART.exec(q), told = which && s.from === s.to && !readSpan(q, today) ? { from: today, to: addDays(today, 13), label: "The Next Two Weeks" } : s;
  if (which && told.from !== told.to) {
    const [from, to, one] = PART_OF[(which[1] ?? which[2] ?? which[3])!.replace(/s$/, "")]!, clear: string[] = [], taken: string[] = [], refs: Refs = [];
    for (const day of eachDayOf(told, 14)) {
      if (day < today || (day === today && mins(desk.now) >= to)) continue;
      const on = inOrder(await desk.eventsOn(day)).filter((e) => isAllDay(e.data) || (mins(e.data.start) < to && mins(e.data.start) + lengthOf(e) > Math.max(from, day === today ? mins(desk.now) : 0)));
      (on.length ? taken : clear).push(on.length ? `${weekdayShortDate(day)} · ${on.map((e) => e.data.title).join(", ")}` : weekdayShortDate(day));
      refs.push(...on.map(eventRef));
    }
    if (!clear.length) return answered([`No Free ${one} · ${told.label}`, ...taken.slice(0, 7)], refs);
    const first = /\b(?:first|soonest|earliest|next(?!\s+(?:week|weekend|month|few|couple|two|three|seven|\d+)\b))\b/.test(q);
    return answered(first ? [`First Free ${one} · ${clear[0]}`, clear.length > 1 ? `Then ${clear.slice(1, 4).join(" · ")}` : `The Only One, ${told.label}`] : [`Free ${one}s · ${told.label}`, ...clear], first ? [] : refs);
  }
  if (s.from !== s.to) {
    const lines: string[] = [], refs: Refs = [];
    for (const day of eachDayOf(s, 14)) {
      if (day < today) continue;
      const rows = inOrder(await desk.eventsOn(day)), gaps = gapsIn(rows, day === today ? Math.max(DAY_FROM, mins(desk.now)) : DAY_FROM, DAY_TO);
      refs.push(...rows.map(eventRef));
      const wd = new Date(day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" });
      const whole = rows.filter((e) => isAllDay(e.data)), timed = rows.length - whole.length;
      lines.push(`${wd} ${shortDate(day)} · ${[...whole.map((e) => `${e.data.title}, All Day`), timed ? (gaps.length ? `Free ${gaps.map(gapWords).join(", ")}` : "Full") : whole.length ? "Nothing Else" : "Free All Day"].join(" · ")}`);
    }
    return answered([`${s.label} · When You’re Free`, ...lines], refs);
  }
  // "Am I free at 3": the hour from then.
  let said = !s.part ? readWhen(q, today).time : null;
  // "Am I free tomorrow at 7" says neither morning nor night. Where only one of the two is taken, that is the one he would want to hear about, and the other is said too.
  let open: string | null = null;
  if (said && !said.end && !/\b(?:noon|midnight|morning|afternoon|evening|night|tonight)\b|\d\s?[ap]\.?m\b/.test(q)) {
    const other = addMinutes(said.hhmm, 720), timed = (await desk.eventsOn(s.from)).filter((e) => !isAllDay(e.data)), taken = (at: string) => timed.some((e) => mins(e.data.start) <= mins(at) && mins(e.data.start) + lengthOf(e) > mins(at)), gone = (at: string) => s.from === today && mins(at) < mins(desk.now);
    if ((gone(said.hhmm) && !gone(other)) || (!taken(said.hhmm) && taken(other) && !gone(other))) { open = gone(said.hhmm) ? null : `Free at ${clock(said.hhmm)}`; said = { ...said, hhmm: other }; }
  }
  const part: DayPart | undefined = s.part ?? (said ? { from: said.hhmm, to: said.end ?? addMinutes(said.hhmm, 60), label: "" } : undefined);
  const all = inOrder(await desk.eventsOn(s.from)), whole = all.filter((e) => isAllDay(e.data)), rows = all.filter((e) => !isAllDay(e.data));
  const start = Math.max(part ? Math.max(mins(part.from), part.from === "00:00" ? DAY_FROM : 0) : DAY_FROM, s.from === today ? mins(desk.now) : 0);
  const end = part ? (part.to === "24:00" ? 24 * 60 : mins(part.to)) : DAY_TO;
  const hits = rows.filter((e) => mins(e.data.start) < end && mins(e.data.start) + lengthOf(e) > start);
  const label = said && !s.part ? `${s.label} at ${clock(said.hhmm)}` : dayAndPart(part ? { ...s, part } : s, today), gaps = gapsIn(rows, start, end);
  const next = rows.find((e) => mins(e.data.start) >= end), leave = next ? leaveByOf(next.data) : null;
  const kept = (await w.kept?.(s.from).catch(() => []) ?? []).filter((k) => mins(k.start) < end && mins(k.end) > start);
  const tail = [
    ...whole.map((e) => `All Day · ${e.data.title}`), ...kept.map((k) => `You Keep ${clock(k.start)} to ${clock(k.end)} for ${titleCase(k.label)}`),
    open,
    leave && mins(leave) < end ? `Leave by ${clock(leave)} for ${next!.data.title}` : next && (hits.length === 0) && part ? `Next After That · ${next.data.title}, ${clock(next.data.start)}` : null,
  ];
  if (!hits.length && whole.length) return answered([`${whole.map((e) => e.data.title).join(" and ")} ${whole.length === 1 ? "Is" : "Are"} All Day ${s.label} · Nothing Else Is on It`, ...tail.filter((l) => !l?.startsWith("All Day"))], whole.map(eventRef));
  if (!hits.length) return answered([`${yes ? (busy || any ? "No · " : "Yes · ") : ""}Nothing on Your Calendar ${label}`, ...tail], [...whole, ...(next ? [next] : [])].map(eventRef));
  if (timeFor && !fit) { const room = gaps.filter((g) => g.to - g.from >= 45); return answered([room.length ? `Yes · ${label} · ${room.map(gapWords).join(", ")}` : `No · ${label} ${gaps.length ? "Has No Stretch of 45 Minutes" : "Is Full"}`, ...hits.map((e) => `${e.data.title} · ${at(e)}`), ...tail], hits.map(eventRef)); }
  if (fit) { const n = Number(fit[1]) || (/^half/.test(fit[1]!) ? 0.5 : ({ a: 1, an: 1, one: 1, two: 2, three: 3 } as Record<string, number>)[fit[1]!] ?? 1), need = n * (/^h/.test(fit[2]!) ? 60 : 1), room = gaps.filter((g) => g.to - g.from >= need); if (room.length) return answered([`Yes · ${label} · ${room.map(gapWords).join(" · ")}`, ...hits.map((e) => `${e.data.title} · ${at(e)}`), ...tail], hits.map(eventRef)); }
  // "AM I FREE AT 4" ASKS ABOUT FOUR O'CLOCK (28 December 2026). With a lesson on until 4:30 it is no, and it said "Partly".
  if (said && !said.end && !s.part && yes && !busy && !any && gaps.length) {
    let free = start;
    for (const e of [...hits].sort((a, b) => mins(a.data.start) - mins(b.data.start))) if (mins(e.data.start) <= free && mins(e.data.start) + lengthOf(e) > free) free = mins(e.data.start) + lengthOf(e);
    const soon = hits.map((e) => mins(e.data.start)).filter((m) => m > start).sort((a, b) => a - b)[0];
    return answered([free > start ? `No · ${label} Is Taken` : `Yes · ${label}${soon ? `, Until ${clock(minToHHMM(soon))}` : ""}`, ...hits.map((e) => `${e.data.title} · ${at(e)}`), free > start ? `Free Again at ${clock(minToHHMM(free))}` : null, ...tail], hits.map(eventRef));
  }
  const head = !gaps.length ? `${yes ? (busy || any ? "Yes · " : "No · ") : ""}${label} Is Full` : `${yes ? (busy || any ? "Yes · " : "Partly · ") : ""}${label}`;
  return answered([head, ...hits.map((e) => `${e.data.title} · ${at(e)}`), gaps.length ? `Free ${gaps.map(gapWords).join(" · ")}` : null, ...tail], hits.map(eventRef));
}

/** The next one of a thing he names, for a day it is not on: "No Practice Today", and when it is. */
export async function nextFor(query: string, desk: Desk): Promise<{ said: string; when: string; ref: Refs[number] } | null> {
  const w = readWhen(query.toLowerCase(), desk.today), name = query.toLowerCase().replace(w.day?.text ?? /$^/, " ").trim(), hit = name ? eventsNamed(name, await desk.events(), desk.today)[0] : undefined;
  if (!hit) return null;
  const day = w.day ? dayLabel(w.day.iso, desk.today) : "Today";
  return { said: `No ${titleCase(name.replace(/^(?:my|the|our)\s+/, ""))} ${day}`, when: slotWords({ date: hit.on, start: hit.ev.data.start }), ref: eventRef(hit.ev) };
}

// ---- NEXT, FIRST, LAST ----

const NEXT = /\bnext (?:thing|event|meeting|appointment|one|up)\b|\bwhat (?:is|do i have|comes?) (?:up )?next\b(?! (?:week|month|year|weekend|\w+day))|\bup next\b|\bhow (?:long|much time) (?:do i have |have i got )?(?:till|until|before|to)\b.*\bnext\b/;
const FIRST = /\b(?:first|earliest) (?:thing|event|meeting|appointment|commitment|one)?\b|\b(?:what time|when|how early) (?:do|does|will|should) (?:i|my day|the day) (?:start|begin|have to be up|need to be up|need to (?:get|wake) up|wake up|get up)\b/;
const LAST = /\blast (?:thing|event|meeting|appointment|commitment)\b|\b(?:what time|when|how late) (?:am|do|does|will|is) (?:i|my day|the day) (?:be )?(?:done|finish(?:ed)?|end|over|through|get (?:off|out|home)|wrap(?: up)?|go(?:ing)?)\b/;
async function edges(w: World, s: AskSpan, which: "first" | "last"): Promise<Read> {
  const { desk } = w, rows = inOrder(await desk.eventsOn(s.from)).filter((e) => !isAllDay(e.data));
  const today = await begun(w, s);
  if (!rows.length) return answered([`Nothing Scheduled ${s.label}`, today?.line], today ? [today.ref] : []);
  const latest = [...rows].sort((a, b) => mins(b.data.start) + lengthOf(b) - mins(a.data.start) - lengthOf(a))[0]!, e = which === "first" ? rows[0]! : latest;
  const leave = which === "first" ? leaveByOf(e.data) : null, over = clock(minToHHMM(Math.min(1439, mins(e.data.start) + lengthOf(e))));
  return answered([which === "first" ? `${s.label} Starts at ${clock(e.data.start)} · ${e.data.title}` : e.data.end ? `${s.label} Ends at ${over} · ${e.data.title}` : `The Last Thing ${s.label} Is ${e.data.title} · ${clock(e.data.start)}`, leave ? `Leave by ${clock(leave)}` : null, today?.line], [eventRef(e), ...(today ? [today.ref] : [])]);
}

/** "What's after practice", "what do I have before dinner": the neighbour of one thing on its own day. */
async function beside(w: World, q: string): Promise<Read | null> {
  const m = /^(?:what (?:is|do i have|have i|am i doing)|anything|do i have anything)(?: (?:right|scheduled|on))? (after|before) (.+)$/.exec(q);
  if (!m || readWhen(m[2]!, w.desk.today).time || !subjectOf(m[2]!).length) return null;
  const hit = eventsNamed(m[2]!, await w.desk.events(), w.desk.today)[0];
  if (!hit) return null;
  const rows = inOrder(await w.desk.eventsOn(hit.on)).filter((e) => !isAllDay(e.data)), i = rows.findIndex((e) => e.id === hit.ev.id), n = rows[m[1] === "after" ? i + 1 : i - 1];
  const gap = n ? (m[1] === "after" ? mins(n.data.start) - mins(hit.ev.data.start) - lengthOf(hit.ev) : mins(hit.ev.data.start) - mins(n.data.start) - lengthOf(n)) : 0;
  const day = hit.on === w.desk.today ? "" : ` ${dayLabel(hit.on, w.desk.today)}`;
  if (!n) return answered([`Nothing ${titleCase(m[1]!)} ${hit.ev.data.title}${day}`], [eventRef(hit.ev)]);
  return answered([`${n.data.title} · ${at(n)}${day}`, gap > 0 ? `${span(gap)} Between` : gap < 0 ? `They Overlap by ${span(-gap)}` : "Back to Back"], [eventRef(n), eventRef(hit.ev)]);
}

// ---- WHEN TO LEAVE ----

const LEAVE = /\b(?:(?:leave|head out|heading out|be on the road|get going|set off|take off|get on the road)\b(?! (?:the|my|a) (?:note|house key|bag))|leave by)/;
async function leaving(w: World, s: AskSpan | null): Promise<Read | null> {
  const { desk } = w, today = desk.today, words = subjectOf(w.ask.q, new RegExp(`${LEAVE.source}|${DROP.source}|\\b(?:road|house|home|there|early|late|by)\\b`)), who = peopleSaid(w.ask.q, await desk.people());
  let hit: { ev: EventItem; on: string } | undefined = words.length || who.length ? (await named(w, words, s, false))[0] : undefined;
  if (!hit && (words.length || who.length)) return null;
  for (const on of hit ? [] : eachDayOf(s ?? { from: today, to: addDays(today, 7) })) { const e = inOrder(await desk.eventsOn(on)).find((x) => !isAllDay(x.data) && (on > today || x.data.start > desk.now)); if (e) { hit = { ev: e, on }; break; } }
  if (!hit) return answered([`Nothing to Leave for ${s?.label ?? "This Week"}`]);
  const { ev, on } = hit, go = leaveByOf(ev.data), day = on === today ? "" : ` ${dayLabel(on, today)}`;
  return answered([go ? `Leave by ${clock(go)}${day} · ${ev.data.title} at ${clock(ev.data.start)}` : `${ev.data.title} Is at ${clock(ev.data.start)}${day} · No Drive Time Saved on It`, go ? `${span(leadFor(ev.data)!)} to Get There${ev.data.location ? `, ${ev.data.location}` : ""}` : ev.data.location ?? null], [eventRef(ev)]);
}

// ---- ONE THING ON THE CALENDAR ----

const LENGTH = /\bhow long (?:is|are|does|do|will|was)\b/, UNTIL = /\bhow (?:long|many \w+|much (?:time|longer))\b.*\b(?:till|until|to|before)\b|\bcountdown\b/, WHERE = /^where\b|\b(?:address|location) (?:of|for)\b/, YESNO = /^(?:do|did|does|is|are|was|were|have|will) /;
const DROP = /\b(?:schedule|calendar|agenda|plans?|plate|meeting up|go(?:ing)? on|happening|planned|scheduled|booked|look(?:s|ing)? like|look(?:s|ing)?|books|deck|docket|line ?up|itinerary|slate|start(?:s|ing)?|end(?:s|ing)?|begin(?:s|ning)?|time|date|next|first|last|left|remaining|appointment|appt|event|events|meetings|appointments|how is|doing|day|still)\b/;
const farOff = (on: string, start: string, w: World): string => {
  const m = Math.round((new Date(`${on}T${start}:00`).getTime() - w.desk.at.getTime()) / 60000);
  if (m <= 0) return "";
  if (m < 60) return `In ${m} Min`;
  if (m < 1440 && on === w.desk.today) return `In ${span(m)}`;
  const d = daysBetween(w.desk.today, on);
  return d === 1 ? "Tomorrow" : `In ${d} Days`;
};
/** How long until something tomorrow, in hours: the day is said beside it. */
const soonIn = (on: string, start: string, w: World): string => { const m = Math.round((new Date(`${on}T${start}:00`).getTime() - w.desk.at.getTime()) / 60000); return m <= 0 ? "" : `In ${span(m >= 180 ? Math.round(m / 60) * 60 : m)}`; };
/** Where an event that names a person, or whose words fit, is on his calendar. Past ones when he asks about what was. */
async function named(w: World, words: string[], s: AskSpan | null, past: boolean): Promise<NamedEvent[]> {
  const events = await w.desk.events(), today = w.desk.today, who = peopleSaid(w.ask.q, await w.desk.people()).map((p) => p.id);
  const fits = (e: EventItem) => {
    if (e.data.personId && who.includes(e.data.personId)) return words.length === 0 || who.length > 0;
    return whichNamed(words.join(" "), [e], (x) => `${x.data.title} ${x.data.location ?? ""}`).length > 0;
  };
  const rows = events.filter(fits);
  if (s) return eachDayOf(s).flatMap((day) => rows.filter((e) => occursOn(e.data, day)).map((ev) => ({ ev, on: day, named: true })));
  const out = rows.flatMap((ev): NamedEvent[] => { const on = past ? lastDay(ev, today) : nextOccurrence(ev.data, today); return on ? [{ ev, on, named: false }] : []; });
  return out.filter((n) => past || n.on > today || mins(n.ev.data.start) + lengthOf(n.ev) >= mins(w.desk.now) || isAllDay(n.ev.data)).sort((a, b) => (past ? -1 : 1) * (a.on + a.ev.data.start).localeCompare(b.on + b.ev.data.start));
}
function lastDay(e: EventItem, today: string): string | null {
  if (!e.data.recurrence || e.data.recurrence === "none") return e.data.date <= today ? e.data.date : null;
  for (let i = 0; i < 60; i++) { const d = addDays(today, -i); if (occursOn(e.data, d)) return d; }
  return null;
}
/** The last day it is really on, which is not always the day it was told to stop. */
function lastOne(e: EventItem["data"]): string | null {
  for (let i = 0; e.until && i < 400; i++) { const d = addDays(e.until, -i); if (d < e.date) break; if (occursOn(e, d)) return d; }
  return e.until ?? null;
}
/** "How often is piano", "what days do I have piano", "does it repeat". */
export const OFTEN = /\bhow often\b|\b(?:what|which) days\b|\bhow many (?:times|days) (?:a|per|every) (?:week|month|year)\b|^(?:does|do|is|are)\b.*\b(?:repeat|recur|repeating|recurring|weekly|monthly|daily|every (?:other )?(?:day|week|month|\w+day))\b/;
const ENDS = /^(?:when|what time|is|are|will|does|do)\b.*\b(?:ends?|over|let(?:s)? out|get(?:s)? out|finish(?:es)?|done|wrap(?:s)? up)\b/;
async function oneEvent(w: World, words: string[], s: AskSpan | null, past: boolean): Promise<Read | null> {
  const { q } = w.ask, { desk } = w, hits = await named(w, words, s, past);
  const e = hits[0], name = titleCase(words.join(" "));
  if (!e) {
    // "What time is practice tomorrow", and there is none tomorrow: that is the answer, and the day it is on is the next thing he would ask.
    if (s && !past && /^(?:when|what time|where)\b/.test(q)) { const next = (await named(w, words, null, false))[0]; return next ? answered([`No ${next.ev.data.title} ${s.label}`, `Next Is ${dayLabel(next.on, desk.today)}, ${at(next.ev)}`], [eventRef(next.ev)]) : null; }
    // "When did I last see Marco", and there has been nothing yet: that is said, and never the next one put up as if it had been.
    if (!s && past && /^(?:when|what day)\b.*\blast\b/.test(q)) { const next = (await named(w, words, null, false))[0], who = peopleSaid(q, await desk.people())[0]?.data.name; return next ? answered([lineCase(who ? `Nothing with ${who} before today` : `No ${name} before today`), `Next Is ${dayLabel(next.on, desk.today)}, ${at(next.ev)} · ${next.ev.data.title}`], [eventRef(next.ev)]) : null; }
    if (!s || !YESNO.test(q)) return null;
    const rows = inOrder(await desk.eventsOn(s.from));
    const who = peopleSaid(q, await desk.people());
    // "Am I open Thursday cause a parent is asking": no thing's name is in what is left, so "Nothing Called Open Parent Asking" is never said.
    if (!who.length && (!aTopic(words.join(" ")) || words.every((x) => new RegExp(`\\b(?:after|before|by|around|between|until|till|since|past)\\s+(?:my\\s+|the\\s+)?${x}\\b`).test(q)))) return null;
    return answered([`No · Nothing ${who.length ? `With ${who.map((p) => p.data.name).join(" or ")}` : `Called ${name}`} ${past ? "Was on" : "Is on"} Your Calendar ${s.label}`, ...(s.from === s.to ? rows.slice(0, 6).map((x) => `${x.data.title} · ${at(x)}`) : [])], rows.map(eventRef));
  }
  const day = dayLabel(e.on, desk.today), ev = e.ev, more = hits.length - 1;
  const again = ev.data.recurrence && ev.data.recurrence !== "none", ends = again ? lastOne(ev.data) : null, last = ends ? `The Last One Is ${weekdayShortDate(ends)}` : null;
  if (OFTEN.test(q)) return answered([again ? `${ev.data.title} · ${againWords(ev.data as Again, ev.data.date)}${isAllDay(ev.data) ? "" : `, ${clock(ev.data.start)}`}` : `${ev.data.title} Does Not Repeat`, last, again ? `Next Is ${day}` : `${day} · ${at(ev)}`], [eventRef(ev)]);
  if (LENGTH.test(q)) return answered([ev.data.end ? `${ev.data.title} · ${span(lengthOf(ev))}` : `${ev.data.title} Has No End Time · Starts ${clock(ev.data.start)}`, `${day} · ${at(ev)}`], [eventRef(ev)]);
  if (ENDS.test(q) && last && !/^what time\b/.test(q)) return answered([lineCase(`${ev.data.title} · ${last}`), `Next Is ${day}, ${at(ev)}`], [eventRef(ev)]);
  if (ENDS.test(q) && !LENGTH.test(q)) return answered([ev.data.end ? `${ev.data.title} Ends at ${clock(ev.data.end)}` : `${ev.data.title} Has No End Time · Starts ${clock(ev.data.start)}`, `${day} · ${at(ev)}`, last], [eventRef(ev)]);
  if (WHERE.test(q)) return answered([ev.data.location ? `${ev.data.title} · ${ev.data.location}` : `${ev.data.title} Has No Place on It`, `${day} · ${at(ev)}`], [eventRef(ev)]);
  const far = past ? "" : farOff(e.on, ev.data.start, w), leave = e.on === desk.today || e.on === addDays(desk.today, 1) ? leaveByOf(ev.data) : null;
  const head = [`${YESNO.test(q) && !past ? "Yes · " : YESNO.test(q) ? "Yes · " : ""}${ev.data.title}`, `${day}, ${at(ev)}`, far && far !== day ? far : UNTIL.test(q) && !past ? soonIn(e.on, ev.data.start, w) : ""].filter(Boolean).join(" · ");
  const rest = hits.slice(1, 5).filter((h) => h.ev.id !== ev.id || h.on !== e.on);
  return answered([head, ev.data.location ?? null, leave ? `Leave by ${clock(leave)}` : null, ...(s || YESNO.test(q) || ev.data.recurrence === undefined || ev.data.recurrence === "none" ? rest.map((h) => `${h.ev.data.title} · ${dayLabel(h.on, desk.today)}, ${at(h.ev)}`) : []), more > 4 ? `${more - 4} More on the Schedule` : null], [e, ...rest].map((h) => eventRef(h.ev)));
}

// ---- HOW FAR OFF A DAY IS ----

/** A holiday by its name, the next time it comes round (shared/holidays.ts). "Until the new year" is its first day. */
function holiday(q: string, today: string): { day: string; name: string } | null {
  const h = holidaysIn(q.replace(/\bnew year\b(?!['\u2019]?s?\s+(?:day|eve)|['\u2019])/g, "new year's day"), today)[0];
  return h ? { day: h.iso, name: h.name } : null;
}
async function howFar(w: World): Promise<Read | null> {
  const { q } = w.ask, today = w.desk.today, day = /\b(?:what|which) day (?:of the week )?(?:is|does|will)\b|\bwhat day'?s?\b|\bwhen is\b|\bwhat (?:date|is the date)\b|\bfall on\b/.test(q);
  if (!UNTIL.test(q) && !day) return null;
  const h = holiday(q, today), s = h ? null : readSpan(q.replace(/\b(?:how (?:long|many|much)|till|until)\b/g, " "), today);
  const on = h?.day ?? (s && s.from === s.to && !subjectOf(q, /\b(?:date|day)\b/).length ? s.from : null);
  if (!on || (on === today && !UNTIL.test(q))) return null;
  const n = daysBetween(today, on), name = h?.name ?? shortDate(on), long = new Date(on + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", ...(on.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) });
  const weeks = n >= 14 ? ` · ${several(Math.floor(n / 7), "Week")}${n % 7 ? ` and ${several(n % 7, "Day")}` : ""}` : "";
  return UNTIL.test(q) ? answered([n === 0 ? `${name} Is Today` : `${several(n, "Day")} Until ${name}${weeks}`, long]) : answered([`${name} Is ${long}`, n ? `In ${several(n, "Day")}` : null]);
}

// ---- GET ME READY ----

const READY = /\b(?:get|help) me (?:get )?(?:ready|prepared|set|organized|prep(?:are)?)\b|\b(?:prep|prepare|brief|ready) me\b|\bprep (?:for|tomorrow|today)\b|\b(?:run|walk|talk|take) me through\b|\bgive me (?:the |a )?(?:run ?down|briefing|game ?plan|overview)\b|^(?:the |a |my )?(?:run ?down|game ?plan|briefing|morning brief)\b|\bwhat do i need (?:to (?:know|bring|have ready)|ready)\b|\bhow should i prepare\b|\bcatch me up\b|^(?:(?:can|could|will) you )?(?:please )?(?:help me )?(?:plan|map out|lay out|organize|structure) (?:out )?(?:my|the|our) (?:day|morning|afternoon|evening|night)\b|\bplan (?:my )?(?:today|tomorrow|tonight)\b|\b(?:morning|daily|evening|day) (?:briefing|brief|summary|update|report|rundown)\b/;
/** What is still open with the people a day holds: a task about them, or something they owe him. */
async function openWith(w: World, e: EventItem): Promise<{ id: string; kind: "task" | "waiting"; text: string }[]> {
  const people = await w.desk.people(), p = people.filter((x) => x.id === e.data.personId || peopleSaid(e.data.title.toLowerCase(), [x]).length > 0);
  if (!p.length) return [];
  const mine = (await w.desk.tasks()).filter((t) => !t.data.done && (p.some((x) => x.id === t.data.personId) || p.some((x) => peopleSaid(t.data.text.toLowerCase(), [x]).length > 0)));
  const theirs = (await w.desk.waiting()).filter((x) => x.data.status === "open" && p.some((y) => y.id === x.data.contactId || peopleSaid(x.data.counterpartyDisplay.toLowerCase(), [y]).length > 0));
  return [...mine.map((t) => ({ id: t.id, kind: "task" as const, text: t.data.text })), ...theirs.map((x) => ({ id: x.id, kind: "waiting" as const, text: `${x.data.waitingFor || x.data.title}, From Them` }))];
}
async function ready(w: World): Promise<Read | null> {
  const { q } = w.ask, { desk } = w, today = desk.today;
  const s = readSpan(q, today), words = subjectOf(q, /\b(?:get|help|prep(?:are|ared)?|brief(?:ing)?|run ?down|run|walk|talk|take|through|catch|give|game ?plan|overview|ready|set|organized|bring|morning|schedule|day|meeting|call|session|plan|map|lay|organize|structure|summary|update|report|daily|evening|afternoon|night)\b/);
  const one = words.length || peopleSaid(q, await desk.people()).length ? (await named(w, words, s, false))[0] : undefined;
  if (one) {
    const e = one.ev, leave = leaveByOf(e.data), with_ = await openWith(w, e), rows = inOrder(await desk.eventsOn(one.on)).filter((x) => !isAllDay(x.data)), i = rows.findIndex((x) => x.id === e.id), prev = rows[i - 1], next = rows[i + 1];
    return answered([`${e.data.title} · ${dayLabel(one.on, today)}, ${at(e)}`, e.data.location ?? null, leave ? `Leave by ${clock(leave)}` : null, prev ? `Right Before It · ${prev.data.title}, ${at(prev)}` : null, next ? `After It · ${next.data.title}, ${at(next)}` : null,
      e.data.notes ? e.data.notes.split("\n")[0]!.slice(0, 140) : null, ...with_.slice(0, 5).map((x) => `Still Open · ${lineCase(x.text)}`), !with_.length && e.data.personId ? "Nothing Open With Them" : null, `As of ${clock(desk.now)}`], [eventRef(e), ...with_.map((x) => ({ kind: x.kind, id: x.id, label: x.text }))]);
  }
  if (words.length) return null;
  const day = s?.from ?? (mins(desk.now) >= 17 * 60 ? addDays(today, 1) : today), label = dayLabel(day, today);
  const all = inOrder(await desk.eventsOn(day)), whole = all.filter((e) => isAllDay(e.data)), rows = all.filter((e) => !isAllDay(e.data) && (day !== today || mins(e.data.start) + lengthOf(e) > mins(desk.now)));
  const tasks = (await desk.tasks()).filter((t) => !t.data.done), due = tasks.filter((t) => t.data.due === day), late = tasks.filter((t) => !!t.data.due && t.data.due < today && t.data.due !== day);
  const first = rows[0], last = [...rows].sort((a, b) => mins(b.data.start) + lengthOf(b) - mins(a.data.start) - lengthOf(a))[0];
  const lines: (string | null)[] = [
    !rows.length ? `${label} Has Nothing on the Calendar` : rows.length === 1 ? `${label} Has One Thing · ${first!.data.title}, ${at(first!)}` : `${label} Starts at ${clock(first!.data.start)} With ${first!.data.title} and Ends at ${clock(minToHHMM(Math.min(1439, mins(last!.data.start) + lengthOf(last!))))}`,
    ...whole.map((e) => `All Day · ${e.data.title}`),
  ];
  if (rows.length > 1) lines.push(...rows.map((e) => `${clock(e.data.start)} · ${e.data.title}${e.data.location ? `, ${e.data.location}` : ""}`));
  const go = first ? leaveByOf(first.data) : null;
  if (go) lines.push(`Leave by ${clock(go)} for ${first!.data.title}`);
  // What runs into what, and where there is no room to breathe.
  rows.forEach((e, i) => {
    const n = rows[i + 1];
    if (!n) return;
    const gap = mins(n.data.start) - mins(e.data.start) - lengthOf(e), drive = leadFor(n.data) ?? 0;
    if (!e.data.end && gap < 0) return;
    if (gap < 0) lines.push(`${e.data.title} Runs Into ${n.data.title} by ${span(-gap)}`);
    else if (drive > gap) lines.push(`Not Enough Time to Get to ${n.data.title} · ${span(drive)} Away, ${gap ? span(gap) : "No Time"} Between`);
    else if (gap === 0) lines.push(`${n.data.title} Starts the Minute ${e.data.title} Ends`);
  });
  const refs: Refs = [...all.map(eventRef)];
  for (const e of rows.slice(0, 6)) for (const x of (await openWith(w, e)).slice(0, 2)) { lines.push(`For ${e.data.title} · ${lineCase(x.text)} Is Still Open`); refs.push({ kind: x.kind, id: x.id, label: x.text }); }
  const some = (rows_: TaskItem[]) => rows_.slice(0, 3).map((t) => t.data.text).join(", ") + (rows_.length > 3 ? ` and ${rows_.length - 3} More` : "");
  if (due.length) { lines.push(`Due · ${some(due)}`); refs.push(...due.map((t) => ({ kind: "task", id: t.id, label: t.data.text }))); }
  if (late.length) { lines.push(`Already Late · ${some(late)}`); refs.push(...late.map((t) => ({ kind: "task", id: t.id, label: t.data.text }))); }
  if (!due.length && !late.length && !rows.length) lines.push("Nothing Due and Nothing Late");
  // Planning a day is where the open time goes: what is open, and what to put in it first.
  const gaps = await openings(desk, w.kept, day, 45), first_ = rankOpen(tasks, day)[0];
  if (gaps.length) lines.push(`Open · ${gaps.slice(0, 4).map(gapWords).join(", ")}`);
  if (first_ && gaps.length && !due.includes(first_) && !late.includes(first_)) { lines.push(`Room for · ${first_.data.text}`); refs.push({ kind: "task", id: first_.id, label: first_.data.text }); }
  else if (gaps.length && (late[0] ?? due[0])) lines.push(`Start With · ${(late[0] ?? due[0])!.data.text}`);
  lines.push(`As of ${clock(desk.now)}`);
  return answered(lines, refs);
}

// ---- THE ANSWER ----

const CALENDAR = /\b(?:schedule|calendar|agenda|events?|meetings?|appointments?|plans?|going on|happening|planned|scheduled|booked|coming up|plate|on|look(?:s|ing)? like|look(?:s|ing)?|have|doing|do|anything|what|be|day|left|else|remaining)\b/;
const OTHER = /\b(?:tasks?|to dos?|due|overdue|reminders?|bills?|spen[dt]|spending|cost|paid|pay|money|weather|forecast|notes?|emails?|goals?|projects?|get done|got done|finish(?:ed)?|accomplish(?:ed)?|(?:how many|how much|last) .*\bworkouts?|worked out|decide|decided|weigh)\b/;
/** What is asked of one thing on a calendar: when, where, how long, whether it is there. "What should I get Marco" is not that. */
const ONE = /^(?:when|where|what (?:time|days?|date)|how long|how often|(?:does|do) .*\b(?:repeat|recur)|how (?:many|much) .*\b(?:till|until|to|before)\b|(?:do|did|will) (?:i|we)(?: still| already)? (?:have|see|meet)|(?:is|are|was|were) |have (?:i|we)|any|anything|what (?:do|did|am|are) (?:i|we) .*\b(?:with|have|doing)\b|what .*\b(?:do|did) (?:i|we) have\b|who (?:am|are|is|do|did)|which|what is (?:the )?(?:time|location|address|next))\b|^how .*\bbefore\b/;

/** "Plan my week": what is on it already is where planning it starts. */
const PLAN_AHEAD = /^(?:please )?(?:help me )?(?:plan|map out|lay out|organize) (?:out )?(?:my|the|our|this|next) (?:next )?(?:week|weekend|month)$/;

export async function aboutDays(w: World): Promise<Read | null> {
  const { q, asks } = w.ask, { desk } = w, today = desk.today;
  if (PLAN_AHEAD.test(q)) { const ahead = readSpan(q, today); return unread(w) ?? list(w, ahead ?? { from: today, to: addDays(today, 6), label: "The Week Ahead" }); }
  if (!asks && !READY.test(q)) return null;
  const past = PAST.test(q) && !/\b(?:did i (?:say|tell))\b/.test(q), s = readSpan(q, today, { past, early: desk.now < "05:00" });
  await desk.events();
  const about = /\b(?:when|schedule|calendar|agenda|free|next|first|practice|meeting|game)\b/.test(q) || !!s;
  if (about || READY.test(q)) { const down = unread(w); if (down) return down; }
  if (READY.test(q)) return ready(w);
  const moved = await movedYet(w);
  if (moved) return moved;
  if (SEEING.test(q)) { const who = await seeing(w, s ?? { from: today, to: addDays(today, 7), label: "The Next 7 Days" }); if (who) return who; }
  const far = await howFar(w);
  if (far) return far;
  if (OTHER.test(q)) return null;
  const near = await beside(w, q);
  if (near) return near;
  if (LEAVE.test(q) && /^(?:when|what time|how (?:early|soon|late)|do i|should i|leave)\b/.test(q)) return leaving(w, s);
  // "Who's at practice Tuesday", and it is not on that day: said, with the next one, before anybody is named.
  if (s && s.from === s.to && /^who(?:'?s| is| all is| else is|'?ll be| will be)? (?:going to be |gonna be )?(?:at|coming to|going to|in|making it to|on)\b/.test(q)) {
    const said = subjectOf(q, new RegExp(`${DROP.source}|\\b(?:coming|going|making|else|gonna)\\b`)), on = said.length ? (await named(w, said, s, false))[0] : undefined, next = said.length && !on ? (await named(w, said, null, false))[0] : undefined;
    // What he told about it is still the answer when he told something.
    const told = next ? (await desk.facts()).some((k) => said.every((x) => k.text.toLowerCase().includes(x))) : false;
    if (next && !told) return answered([`No ${titleCase(said.join(" "))} ${s.label}`, `Next Is ${dayLabel(next.on, today)}, ${at(next.ev)}`], [eventRef(next.ev)]);
  }
  const words = subjectOf(q, OFTEN.test(q) ? new RegExp(`${DROP.source}|\\b(?:often|days?|times|repeat\\w*|recur\\w*|weekly|monthly|daily|every|other|week|month|year|per|\\w+days?)\\b`) : DROP), who = peopleSaid(q, await desk.people()), today_: AskSpan = { from: today, to: today, label: "Today" };
  // Whether somebody else is free is on their calendar, not his. What his says about that time is what can be said.
  if (who.length && FREE.test(q) && /^(?:is|are|will|when (?:is|are)) (?!i\b|we\b)/.test(q)) {
    const mine = await free(w, s ?? today_, "when am i free");
    return mine.kind === "answer" ? { ...mine, text: [`I Can’t See ${who.map((p) => `${p.data.name}’s`).join(" or ")} Calendar`, "Yours", mine.text].join("\n") } : mine;
  }
  // "When do I see Kim": the seeing is no part of what it is called, and with nobody on his calendar by that name he is told so.
  if (who.length && SEES.test(q)) {
    const hit = await oneEvent(w, words.filter((x) => !/^(?:see|seeing|meet|meets|meeting|hang|hanging|talk|talking|get|getting|together|out|up|again|play|playing|train|training)$/.test(x)), s, past);
    return hit ?? answered([`Nothing With ${who.map((p) => p.data.name).join(" or ")} ${s ? s.label : "Coming Up"}`, "From Your Calendar"]);
  }
  const who_ = /^who (?:am|are|do|did) (?:i|we)\b/.test(q) && s && !who.length ? words.filter((x) => !/^(?:meeting|seeing|meet|see|with)$/.test(x)) : words;
  // "Do I have time for a run tomorrow" is about the time, whatever it is for.
  if (/^(?:do|will|would|did) (?:i|we) (?:still )?have (?:any |enough |some |the )?(?:time|room) (?:for|to)\b|^is there (?:any |enough |some )?(?:time|room) (?:for|to)\b/.test(q)) return free(w, s ?? today_, q);
  if ((FREE.test(q) || (s && OPEN.test(q))) && !/\b(?:is|are) (?:it|they|this|that|there) free\b(?!.*\bi\b)/.test(q) && subjectOf(q, new RegExp(`${FREE.source}|${OPEN.source}|${DROP.source}|\\b(?:me|lunch|quick|call|another|fit|in|hour|hours|\\d+(?::\\d{2})?(?:\\s?[ap]m)?)\\b`)).length === 0) return free(w, s ?? today_, q);
  if (!who_.length && !who.length) {
    if (NEXT.test(q) && !(s && s.from !== s.to)) return nextAnswer(w, today);
    if (FIRST.test(q) && (s ? s.from === s.to : true)) return edges(w, s ?? today_, "first");
    if (LAST.test(q) && (s ? s.from === s.to : true)) return edges(w, s ?? today_, "last");
    if (s && (CALENDAR.test(q) || q.split(" ").length <= 4)) return list(w, s);
    if (/\b(?:schedule|calendar|agenda)\b/.test(q) || /^(?:what|how) (?:is |does )?(?:my )?day\b|\bmy day\b|^(?:what|anything|do i have anything) (?:do i have |have i got |is )?(?:going on|happening|planned|scheduled|coming up|on)$/.test(q)) return list(w, today_);
    return null;
  }
  if (/\b(?:should|why)\b/.test(q) || (!ONE.test(q) && !(s && q.split(" ").length <= 6))) return null;
  // "When did I last see Marco" is people.ts's; "what is the plan for camp" may be a note.
  if (/\blast (?:time|see|saw|talk|spoke|met)\b|\bdid i last\b/.test(q)) return null;
  const hit = await oneEvent(w, words, s, past);
  if (hit) return hit;
  return null;
}

const SEES = /^(?:when|what (?:time|day)) (?:am|are|do|will|is|can) (?:i|we|my|our)\b.*\b(?:see|seeing|meet|meeting|get(?:ting)? together|hang(?:ing)? out|talk(?:ing)? to|training)\b/;
const SEEING = /^who(?:m|se)?\b.*\b(?:am|are|do|will|did|have) (?:i|we)\b.*\b(?:see|seeing|meet|meeting|with|have)\b/;
/** "Who am I seeing this week": everybody named on what is on his calendar, by contact or by name in the title. */
async function seeing(w: World, s: AskSpan): Promise<Read | null> {
  const { desk } = w, people = await desk.people(), lines: string[] = [], refs: Refs = [];
  for (const on of eachDayOf(s)) for (const e of inOrder(await desk.eventsOn(on))) {
    const with_ = people.filter((p) => p.id === e.data.personId || mentions(`${e.data.title} ${e.data.notes ?? ""}`, p.data.name, p.data.aliases ?? []));
    if (!with_.length || lines.length >= 12) continue;
    lines.push(`${with_.map((p) => p.data.name).join(", ")} · ${e.data.title}, ${on === desk.today ? "Today" : weekdayShortDate(on)}, ${at(e)}`); refs.push(eventRef(e));
  }
  return answered(lines.length ? [`${s.label} · ${several(new Set(lines.map((l) => l.split(" · ")[0]!)).size, "Person", "People")}`, ...lines] : [`${s.label} · Nobody Named on Your Calendar`], refs);
}
const MOVED = /^(?:did|has|was|is|were|have) (.+?) (?:get |got |been |being |ever )?(?:moved|rescheduled|changed|cancell?ed|called off|pushed(?: back)?|postponed)$/;
/** "Did practice get moved": where it is now, and what was done to it here, by the receipt that says so. */
async function movedYet(w: World): Promise<Read | null> {
  const m = MOVED.exec(w.ask.q.replace(/\?$/, ""));
  if (!m) return null;
  const { desk } = w, hits = await eventsNamed(m[1]!, await desk.events(), desk.today), ev = hits[0]?.ev, said = (await w.allSaid?.().catch(() => null)) ?? [];
  const name = ev?.data.title ?? "", done = [...said].reverse().find((x) => x.data.role === "jarvis" && x.data.provenance?.ask?.state === "done" && /^(?:Moved|Cancelled)\b/.test(x.data.text) && (name ? x.data.text.includes(name) : lower_(x.data.text).includes(m[1]!)));
  if (!ev && !done) return null;
  return answered([done ? done.data.text.split("\n").slice(0, 2).join(" · ") : null, ev ? `${ev.data.title} · ${dayLabel(hits[0]!.on, desk.today)}, ${at(ev)}` : null, done ? `Changed Here ${dayLabel(localISO(new Date(done.data.ts)), desk.today)}` : "No Change to It Made Here"], ev ? [eventRef(ev)] : []);
}
const lower_ = (s: string) => s.toLowerCase(), localISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function nextAnswer(w: World, today: string): Promise<Read> {
  const { desk } = w;
  for (const on of eachDayOf({ from: today, to: addDays(today, 60) })) {
    const e = inOrder(await desk.eventsOn(on)).find((x) => !isAllDay(x.data) && (on > today || x.data.start > desk.now));
    if (!e) continue;
    const day = on === today ? "" : on === addDays(today, 1) ? " Tomorrow" : `, ${dayLabel(on, today)}`, m = Math.round((new Date(`${on}T${e.data.start}:00`).getTime() - desk.at.getTime()) / 60000), leave = on === today || on === addDays(today, 1) ? leaveByOf(e.data) : null;
    return answered([`${e.data.title} · ${clock(e.data.start)}${day} · In ${m < 60 ? `${m} Min` : m < 1440 ? span(m) : several(daysBetween(today, on), "Day")}`, leave ? `Leave by ${clock(leave)}` : null], [eventRef(e)]);
  }
  return answered(["Nothing Coming Up on Your Calendar"]);
}
/** Asked in the small hours, "tomorrow" may be the day already begun: that one is said too, in a line. */
async function begun(w: World, s: AskSpan): Promise<{ line: string; ref: Refs[number] } | null> {
  const { desk } = w;
  if (desk.now >= "05:00" || !s.label.startsWith("Tomorrow")) return null;
  const e = inOrder(await desk.eventsOn(desk.today)).find((x) => !isAllDay(x.data) && x.data.start > desk.now);
  return e ? { line: `Today, ${dayLabel(desk.today, "")} · Starts at ${clock(e.data.start)}, ${e.data.title}`, ref: eventRef(e) } : null;
}

/** A day, or several. The same words the conversation has always answered a day with, with its end and its part of the day. */
async function list(w: World, s: AskSpan): Promise<Read> {
  const { desk } = w, days = eachDayOf(s, 62), tasks = await desk.tasks();
  const inPart = (e: EventItem) => !s.part || isAllDay(e.data) || (e.data.start < s.part.to && minToHHMM(Math.min(1439, mins(e.data.start) + lengthOf(e))) > s.part.from);
  const a = await dayAskAnswer({ days, label: dayAndPart(s, desk.today), ...(s.rest ? { from: desk.now } : {}) }, async (day) => (await desk.eventsOn(day)).filter(inPart), s.part || days[0]! < desk.today ? [] : tasks);
  const shown: Refs = [];
  for (const day of days) shown.push(...inOrder(await desk.eventsOn(day)).filter(inPart).filter((e) => !s.rest || e.data.start >= desk.now).map(eventRef));
  if (!s.part) shown.push(...tasks.filter((t) => !t.data.done && !!t.data.due && days.includes(t.data.due)).map((t) => ({ kind: "task", id: t.id, label: t.data.text })));
  const today = await begun(w, s);
  return answered([a.text, today?.line], [...shown, ...(today ? [today.ref] : [])]);
}
export { readPart };
