import { todayISO } from "../tasks/grouping";

const KEY = "jarvis.day.opened.v1";
let asked = false;

/** Whether this opening of the app stands on the newest message: the app was opened earlier today and something was said today. Asked once
 *  each time the app is loaded; after that a visit keeps the place he left. */
export function opensOnNewest(lastTs: string, today = todayISO()): boolean {
  if (asked) return false;
  asked = true;
  let before: string | null = null;
  try { before = localStorage.getItem(KEY); localStorage.setItem(KEY, today); } catch { /* it opens on the day */ }
  return before === today && todayISO(new Date(lastTs)) === today;
}

/** A fresh load of the app, for tests. */
export function resetDayOpen(): void { asked = false; }
