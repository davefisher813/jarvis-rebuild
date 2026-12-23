import type { EventItem } from "../schedule/types";

const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return h! * 60 + m!; };

/** N1, "Also imminent blockers": two of today's events that overlap, when the later one starts within two hours. Only times both events hold
 *  are compared, so nothing is guessed from an event with no end. */
export function imminentClash(events: EventItem[], now: string): { first: EventItem; second: EventItem } | null {
  const at = mins(now);
  const timed = events.filter((e) => e.data.start).sort((a, b) => a.data.start.localeCompare(b.data.start));
  for (let j = 1; j < timed.length; j++) {
    const second = timed[j]!, start = mins(second.data.start);
    if (start < at || start > at + 120) continue;
    const first = timed.slice(0, j).find((e) => e.data.end && e.data.end > e.data.start && mins(e.data.end) > start);
    if (first) return { first, second };
  }
  return null;
}
