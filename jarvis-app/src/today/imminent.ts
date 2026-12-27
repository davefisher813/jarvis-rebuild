import type { EventItem } from "../schedule/types";
import { leadFor, leaveByOf } from "../schedule/leaveBy";

const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return h! * 60 + m!; };

/** N1, "Also imminent blockers": two of today's events that overlap, when the later one starts within two hours. Only times both events hold
 *  are compared, so nothing is guessed from an event with no end.
 *  THE DRIVE COUNTS (10/10 item 20, "realistic time to leave when reliable data exists"): where the later one has travel time he typed, it
 *  starts for him when he has to leave. `drive` is set, in minutes, when the two only collide because of it. */
export function imminentClash(events: EventItem[], now: string): { first: EventItem; second: EventItem; drive?: number; leaveBy?: string } | null {
  const at = mins(now);
  const timed = events.filter((e) => e.data.start).sort((a, b) => a.data.start.localeCompare(b.data.start));
  for (let j = 1; j < timed.length; j++) {
    const second = timed[j]!, start = mins(second.data.start), lead = leadFor(second.data) ?? 0;
    if (start < at || start > at + 120) continue;
    const before = timed.slice(0, j).filter((e) => e.data.end && e.data.end > e.data.start);
    const first = before.find((e) => mins(e.data.end!) > start);
    if (first) return { first, second };
    const cut = lead ? before.find((e) => mins(e.data.end!) > start - lead) : undefined;
    if (cut) return { first: cut, second, drive: lead, leaveBy: leaveByOf(second.data) ?? second.data.start };
  }
  return null;
}

/** The clash in one line, as Needs You and the handover both say it: two that are on at once, or one that ends after he has to leave for the next. */
export const clashWords = (c: NonNullable<ReturnType<typeof imminentClash>>): string =>
  c.drive ? `${c.first.data.title} Ends After You Leave for ${c.second.data.title}` : `${c.second.data.title} Overlaps ${c.first.data.title}`;
