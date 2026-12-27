import { describe, it, expect } from "vitest";
import { eventsNamed, landing, readEventChange } from "./eventChange";
import type { EventItem } from "../schedule/types";

// A CHANGE TO HIS CALENDAR, SAID ANY WAY (Dave, 26 December 2026: "SCHEDULE: state, add, move, cancel, and ask about events, any wording").
// Labelled by what a person means by it. 26 December 2026 was a Saturday; the day is fixed because the sentences name weekdays.
const TODAY = "2026-12-26";
const ev = (id: string, title: string, date: string, start: string, end?: string, more: object = {}): EventItem =>
  ({ id, data: { title, date, start, category: "", ...(end ? { end } : {}), ...more } }) as unknown as EventItem;
const HIS = [
  ev("dinner", "Dinner with Marco", "2026-12-27", "19:00", "20:30"),
  ev("kim", "Session with Kim", "2026-12-27", "10:00", "11:00"),
  ev("team", "Team Practice", "2026-12-28", "17:00", "19:00"),
  ev("lesson", "Lesson with Ryan Lem", "2026-12-27", "12:30", "13:30"),
  ev("lift", "Elite Squad Workout", "2026-12-22", "06:30", "07:30", { recurrence: "weekly", days: [2, 4] }),
  ev("flight", "Flight to Boston", "2027-01-08", "08:00"),
];
/** "dinner > 2026-12-27 20:00-21:30", "cancel team 2026-12-28", "?" when nothing of his fits. */
const does = (line: string): string => {
  const c = readEventChange(line);
  if (!c) return "none";
  const hits = eventsNamed(c.query, HIS, TODAY);
  if (hits.length !== 1) return hits.length ? "which" : "?";
  const { ev: e, on, named } = hits[0]!, r = e.data.recurrence ? (c.scope ?? (named ? "one" : "ask")) + " " : "";
  if (c.kind === "cancel") return `cancel ${r}${e.id} ${on}`;
  const to = landing({ ...e.data, date: on }, c.when, TODAY);
  return to ? `${r}${e.id} > ${to.date} ${to.start}${to.end ? "-" + to.end : ""}` : `${e.id} > when`;
};

const LINES: [string, string][] = [
  // Asked for.
  ["move dinner with Marco to 8", "dinner > 2026-12-27 20:00-21:30"],
  ["move dinner to 8", "dinner > 2026-12-27 20:00-21:30"],
  ["push my session with Kim to 11", "kim > 2026-12-27 11:00-12:00"],
  ["bump kim's session to 11:30", "kim > 2026-12-27 11:30-12:30"],
  ["move my 10am to 11", "kim > 2026-12-27 11:00-12:00"],
  ["move my 10am to 1", "kim > 2026-12-27 13:00-14:00"],
  ["um so yeah can you like move that dinner thing to 8", "dinner > 2026-12-27 20:00-21:30"],
  ["can you move the dinner with Marco to 8:30pm please", "dinner > 2026-12-27 20:30-22:00"],
  ["I need you to move team practice to Tuesday", "team > 2026-12-29 17:00-19:00"],
  ["reschedule team practice for Tuesday at 6", "team > 2026-12-29 18:00-20:00"],
  ["change team practice from 5 to 6", "team > 2026-12-28 18:00-20:00"],
  ["change the time of team practice to 6", "team > 2026-12-28 18:00-20:00"],
  ["make dinner with Marco 7:30", "dinner > 2026-12-27 19:30-21:00"],
  ["move team practice to 6 to 8", "team > 2026-12-28 18:00-20:00"],
  ["move my flight to Boston to the 9th", "flight > 2027-01-09 08:00"],
  ["push team practice back an hour", "team > 2026-12-28 18:00-20:00"],
  ["push team practice an hour", "team > 2026-12-28 18:00-20:00"],
  ["move team practice up 30 minutes", "team > 2026-12-28 16:30-18:30"],
  ["start team practice half an hour earlier", "team > 2026-12-28 16:30-18:30"],
  ["push dinner with Marco back a week", "dinner > 2027-01-03 19:00-20:30"],
  ["move dinner with Marco to next week", "dinner > 2027-01-03 19:00-20:30"],
  ["move tomorrow's lesson to 2", "lesson > 2026-12-27 14:00-15:00"],
  ["move the lesson with Ryan tomorrow to 2", "lesson > 2026-12-27 14:00-15:00"],
  ["move dinner with Marco to tomorrow morning", "dinner > when"],
  // Told as news.
  ["practice got moved to 6", "team > 2026-12-28 18:00-20:00"],
  ["practice has been pushed back to 6:30", "team > 2026-12-28 18:30-20:30"],
  ["practice is now at 6", "team > 2026-12-28 18:00-20:00"],
  ["practice is at 6 instead", "team > 2026-12-28 18:00-20:00"],
  ["practice is an hour later", "team > 2026-12-28 18:00-20:00"],
  ["Kim moved our session to 11", "kim > 2026-12-27 11:00-12:00"],
  ["they moved practice to Tuesday", "team > 2026-12-29 17:00-19:00"],
  // Cancels.
  ["cancel team practice", "cancel team 2026-12-28"],
  ["cancel practice Monday", "cancel team 2026-12-28"],
  ["cancel my 10am tomorrow", "cancel kim 2026-12-27"],
  ["take dinner with Marco off my calendar", "cancel dinner 2026-12-27"],
  ["scratch the lesson with Ryan", "cancel lesson 2026-12-27"],
  ["team practice is cancelled", "cancel team 2026-12-28"],
  ["practice is off Monday", "cancel team 2026-12-28"],
  ["no practice Monday", "cancel team 2026-12-28"],
  ["there's no practice Monday", "cancel team 2026-12-28"],
  ["we don't have practice Monday", "cancel team 2026-12-28"],
  // One of a repeat: the day says which; without one it is asked, unless he says every one.
  ["cancel the workout Tuesday", "cancel one lift 2026-12-29"],
  ["move the workout Thursday to 7", "one lift > 2026-12-31 07:00-08:00"],
  ["move the elite squad workout to 7", "ask lift > 2026-12-29 07:00-08:00"],
  ["move the elite squad workout to 7 from now on", "all lift > 2026-12-29 07:00-08:00"],
  ["move just this one elite squad workout to 7", "one lift > 2026-12-29 07:00-08:00"],
  // Not on his calendar: said so, or read as what it is.
  ["cancel yoga friday at 6", "?"],
  ["move the dentist to friday", "?"],
  ["cancel practice Friday", "?"],
  // Which one "it" is comes from what the two of them were just on about, never from its name.
  ["move it to 9", "?"],
  // Not a change to an event at all.
  ["Dinner with Marco Thursday 7pm", "none"],
  ["I'm off Friday", "none"],
  // With nothing before it this was saved as an event called "Make It" (26 December 2026). Which one he means is asked.
  ["make it 8:30", "?"], ["actually make it 8:30", "?"], ["do it Friday instead", "?"], ["do that tomorrow", "?"], ["make it happen", "none"], ["do it again", "none"],
  ["I have practice at 6 tomorrow", "none"],
];
describe("a change to his calendar, said any way", () => {
  for (const [line, want] of LINES) it(line, () => { expect(does(line)).toBe(want); });

  it("news is news: with nothing of his to change it is not a change, and a request says it was not found", () => {
    for (const line of ["practice got moved to 6", "no practice tomorrow", "practice is cancelled"]) expect(readEventChange(line)?.stated, line).toBe(true);
    for (const line of ["move practice to 6", "cancel practice"]) expect(readEventChange(line)?.stated, line).toBeUndefined();
  });
  it("two that fit are asked about, and the next one is the next one", () => {
    const two = [...HIS, ev("team2", "Team Practice", "2026-12-30", "17:00")];
    expect(eventsNamed("practice", two, TODAY).map((h) => h.ev.id)).toEqual(["team", "team2"]);
    expect(eventsNamed("next practice", two, TODAY).map((h) => h.ev.id)).toEqual(["team"]);
    expect(eventsNamed("practice Wednesday", two, TODAY).map((h) => h.ev.id)).toEqual(["team2"]);
  });
});
