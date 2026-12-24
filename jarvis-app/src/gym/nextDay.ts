import type { Program, ProgramDay, Workout } from "./types";
import { nextPinnedDay, pinnedTo, WEEKDAY_ABBR } from "./pins";

// UP NEXT, one derivation (PINS, D4, approved 2026-08-31; lifted out of
// GymFlow 2026-09-02 so the Health page can lead with the same session the
// gym would offer). "Up Next follows the pins; unpinned programs keep the
// current rotation." A day pinned to today wins outright; a program with
// pins but none today offers the soonest pinned day; a program with no pins
// keeps rotating from the last session. Multi-week blocks return null: which
// day comes next across weeks is a product decision the catalog left open.

// START ONE FROM SCRATCH (Dave 2026-09-10: the Health page "should encourage
// the user to select a workout for the day or begin one from scratch"). A
// session that belongs to no program day: it starts empty and SessionScreen's
// Add Exercise fills it, which is the path an empty program day already takes
// (GymFlow.requestStart skips the fit sheet when there is nothing to price).
// The id is a sentinel, never a real day's, so the rotation simply does not
// find it and offers day one next, and nothing else in the gym has to know.
export const SCRATCH_DAY_ID = "scratch";
// One vocabulary (Dave 2026-10-09, item 13): a visit is a Workout, never a
// Session. A workout from scratch is simply called Workout until he names it.
export const SCRATCH_DAY_NAME = "Workout";

export interface NextDay {
  day: ProgramDay;
  /** "today" when pinned to today, "tomorrow", a weekday abbreviation when
   *  pinned further out, or null when the rotation offered it. */
  when: "today" | "tomorrow" | string | null;
}

export function nextDayFor(program: Program | null, workouts: Workout[], dow: number, today?: string): NextDay | null {
  if (!program) return null;
  const weeks = program.data.weeks;
  if (weeks.length !== 1) return null;
  const week = weeks[0]!;
  if (week.days.length === 0) return null;
  const pinnedToday = pinnedTo(week.days, dow);
  // Trained already today, it is not what comes next (24 December 2026: Training offered the workout he had just finished).
  const trained = pinnedToday && today ? workouts.some((w) => w.data.date === today && w.data.dayId === pinnedToday.id) : false;
  if (pinnedToday && !trained) return { day: pinnedToday, when: "today" };
  const upcoming = nextPinnedDay(week.days, dow, trained ? 1 : 0);
  if (upcoming) return { day: upcoming.day, when: upcoming.inDays === 1 ? "tomorrow" : (WEEKDAY_ABBR[(dow + upcoming.inDays) % 7] ?? null) };
  // The rotation reads the newest session of any program, as the gym page
  // always has; a session from another program simply restarts at day one.
  const recent = [...workouts].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.data.startedAt - a.data.startedAt);
  const last = recent[0];
  if (!last) return { day: week.days[0]!, when: null };
  const i = week.days.findIndex((d) => d.id === last.data.dayId);
  return { day: week.days[(i + 1) % week.days.length] ?? week.days[0]!, when: null };
}
