// WHAT HIS OWN WORDS JUST ADDED (Dave, 26 December 2026), per signed-in user, for a few minutes and on this phone only. Ids and the
// words the task was given, in memory: nothing here is stored, and nothing here writes a record.
//
// Two things read it. A correction right after ("the due date is this Friday, not tomorrow") changes those tasks, and no others, without
// a card: a correction edits what was just said, as "Actually six" changes the set he just logged. And the same task asked for twice in
// a row (a Try Again after a reply that failed half-way through a list) is not put on his list twice.

export const JUST_MADE_MS = 10 * 60_000;

interface Made { text: string; due: string; at: number }
const byUser = new Map<string, Map<string, Made>>();

function mine(userId: string, now: number): Map<string, Made> {
  let m = byUser.get(userId);
  if (!m) { m = new Map(); byUser.set(userId, m); }
  for (const [id, v] of m) if (now - v.at > JUST_MADE_MS) m.delete(id);
  return m;
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A task his own words added just now. */
export function noteMade(userId: string, taskId: string, text: string, due: string | undefined, now = Date.now()): void {
  mine(userId, now).set(taskId, { text, due: due ?? "", at: now });
}
/** It was changed since (his correction): what it says now, so a second ask for the same thing is still known. */
export function noteFixed(userId: string, taskId: string, change: { text?: string; due?: string | null }, now = Date.now()): void {
  const m = mine(userId, now), was = m.get(taskId);
  if (was) m.set(taskId, { text: change.text ?? was.text, due: change.due === undefined ? was.due : change.due ?? "", at: was.at });
}
/** Did his own words add this task in the last few minutes? */
export function justMade(userId: string, taskId: string, now = Date.now()): boolean {
  return mine(userId, now).has(taskId);
}
/** Is a task with these words and this day one he just added? */
export function alreadyMade(userId: string, text: string, due: string | undefined, now = Date.now()): boolean {
  return [...mine(userId, now).values()].some((v) => same(v.text, text) && v.due === (due ?? ""));
}
/** For tests. */
export function forgetJustMade(): void { byUser.clear(); }
