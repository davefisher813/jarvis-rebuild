// A DAY THAT REFLECTS REALITY (10/10 item 20, Astra: "Flag the true conflict ... Respect time zones, recurring-event scope and travel
// buffers."). The older conflict check (conflicts.ts) compares minutes on the wall clock of one day, which is right for placing a block
// and wrong in three places a move can land on:
//   - the drive. An event with travel time is busy from when he has to leave, not from when it starts;
//   - a repeat. The meeting that sits on that day because it repeats is as real as one written on it;
//   - the clock itself. On the night the clocks change an hour is missing or said twice, and a series made in another time zone keeps
//     ITS clock, so on his it moves an hour for the weeks the two places disagree.
// So this file compares instants. Pure: the zone is handed in, nothing here reads the device's clock.
import { addDays, eventsForDate, fmtTime } from "./calendar";
import { durationOf } from "./dayEdit";
import { wallIn } from "./eventZone";
import { leadFor } from "./leaveBy";
import type { EventData, EventItem } from "./types";

const MIN = 60_000;
const utcOf = (wall: string) => Date.UTC(Number(wall.slice(0, 4)), Number(wall.slice(5, 7)) - 1, Number(wall.slice(8, 10)), Number(wall.slice(11, 13)), Number(wall.slice(14, 16)));

/** The zone his calendar's clock is in. */
export const homeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The instant a wall clock names in a zone. A time the clocks skip (02:30 on the night they go forward) is the one an hour on, as the
 *  phone's own clock reads it. Null for a zone this browser does not know. */
export function instantOf(date: string, hhmm: string, zone: string): number | null {
  const want = utcOf(`${date}T${hhmm}`);
  if (Number.isNaN(want)) return null;
  let t = want;
  for (let i = 0; i < 3; i++) {
    const wall = wallIn(new Date(t), zone);
    if (!wall) return null;
    const got = utcOf(wall);
    if (got === want) break;
    t -= got - want;
  }
  return t;
}

/** One thing on a day, as real time. */
export interface Span {
  id: string; title: string;
  /** When he has to leave for it: its start less the drive. */
  from: number; start: number; end: number;
  /** Minutes of drive and slack before it. */
  lead: number;
  repeats: boolean;
  /** Its day and start on his own clock. */
  date: string; clock: string;
  /** His clock for it on this day is not the one written on the series (it was made in another zone, and the two places are an hour apart this week). */
  shifted: boolean;
}

/** An event on `date` as real time. A series made in another zone keeps that zone's clock. */
export function spanOf(id: string, e: EventData, date: string, home: string): Span | null {
  let start = instantOf(date, e.start, home);
  if (start === null) return null;
  if (e.zone && e.zone !== home) {
    // What its own clock said on the day it was written, and the same clock on this day.
    const anchor = instantOf(e.date, e.start, home);
    const own = anchor === null ? null : wallIn(new Date(anchor), e.zone);
    if (own) {
      const dayOff = Math.round((utcOf(own.slice(0, 10) + "T00:00") - utcOf(e.date + "T00:00")) / 86_400_000);
      const there = instantOf(addDays(date, dayOff), own.slice(11), e.zone);
      if (there !== null) start = there;
    }
  }
  const wall = wallIn(new Date(start), home) ?? `${date}T${e.start}`;
  const lead = leadFor(e) ?? 0;
  return { id, title: e.title, from: start - lead * MIN, start, end: start + durationOf(e) * MIN, lead, repeats: (e.recurrence ?? "none") !== "none",
    date: wall.slice(0, 10), clock: wall.slice(11), shifted: wall.slice(11) !== e.start };
}

/** Everything on a day and the days either side of it (a late night, or a series another zone puts on the next day), as real time. */
export function spansNear(events: readonly EventItem[], date: string, home: string): Span[] {
  const out: Span[] = [];
  // The day's list hands each repeat back with that day written on it; the series' own first day is what says which clock it keeps.
  const written = new Map(events.map((e) => [e.id, e.data]));
  for (const d of [addDays(date, -1), date, addDays(date, 1)])
    for (const e of eventsForDate(events as EventItem[], d)) { const s = spanOf(e.id, written.get(e.id) ?? e.data, d, home); if (s) out.push(s); }
  return out.sort((a, b) => a.start - b.start);
}

/** overlap: the two are on at once. toThem: his event runs into the drive to theirs. toMine: theirs runs into the drive to his. */
export interface TrueClash { with: Span; why: "overlap" | "toThem" | "toMine"; minutes: number }

/** What a thing placed at `to` really collides with. `ignore`: the event being moved (and, for one occurrence of a series, the series). */
export function trueClashes(events: readonly EventItem[], moving: EventData, to: { date: string; start: string; end?: string }, home: string, ignore?: string): TrueClash[] {
  const mine = spanOf("", { ...moving, date: to.date, start: to.start, ...(to.end ? { end: to.end } : {}), recurrence: "none", zone: undefined } as EventData, to.date, home);
  if (!mine) return [];
  const out: TrueClash[] = [];
  for (const s of spansNear(events, to.date, home)) {
    if (s.id === ignore) continue;
    if (!(mine.from < s.end && s.from < mine.end)) continue;
    const both = Math.min(mine.end, s.end) - Math.max(mine.start, s.start);
    if (both > 0) out.push({ with: s, why: "overlap", minutes: Math.round(both / MIN) });
    else if (s.start >= mine.end) out.push({ with: s, why: "toThem", minutes: Math.round((mine.end - s.from) / MIN) });
    else out.push({ with: s, why: "toMine", minutes: Math.round((s.end - mine.from) / MIN) });
  }
  return out;
}

const at = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
/** One clash in a line. A series on another zone's clock says the time it really is that day. */
export function clashWords(c: TrueClash): string {
  const when = at(c.with.clock) + (c.with.shifted ? " That Day" : "");
  if (c.why === "overlap") return `Overlaps ${c.with.title} at ${when}`;
  if (c.why === "toThem") return `Runs Into the ${c.with.lead} Min Drive to ${c.with.title}`;
  return `No Time to Get There After ${c.with.title}`;
}

/** ONE REPAIR, WITH WHAT IT COSTS (Astra: "Offer one repair with its consequences"). The first start later that day, on the quarter
 *  hour, where it collides with nothing, up to 10 PM. Null when the day has no such room. */
export function repairFor(events: readonly EventItem[], moving: EventData, to: { date: string; start: string; end?: string }, home: string, ignore?: string):
  { slot: { date: string; start: string; end?: string }; costs: string[] } | null {
  const len = to.end ? minutesOf(to.end) - minutesOf(to.start) : null;
  for (let m = Math.ceil((minutesOf(to.start) + 1) / 15) * 15; m + (len ?? 60) <= 22 * 60; m += 15) {
    const slot = { date: to.date, start: hhmm(m), ...(len !== null ? { end: hhmm(m + len) } : {}) };
    if (trueClashes(events, moving, slot, home, ignore).length) continue;
    const lead = leadFor(moving);
    const costs = [`${Math.round(m - minutesOf(to.start))} Min Later`, ...(slot.end ? [`Ends ${at(slot.end)}`] : []), ...(lead ? [`Leave by ${at(hhmm(m - lead))}`] : [])];
    return { slot, costs };
  }
  return null;
}
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
