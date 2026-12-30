// THE FIRST WIN (10/10 item 28, Astra: "Offer Tell me one thing you don't want to forget. Show where it went, how to correct it and
// how to find it tomorrow."). A person who has never told HAiGEN anything is asked for one thing, in the conversation's empty space
// where the example questions stand for everyone else (those questions answer nothing for an account that holds nothing). The first
// thing they save is answered once with where it is, how to change it and the words that find it again. Then this is over for good.
//
// Who is new is the ACCOUNT's own state, never a date and never a list of people: no task in it, and nothing told on this phone. So
// an account that already holds his things never sees any of this, on any phone.

import { weekdayShortDate } from "../shared/dateFormat";

const KEY = (owner: string) => `haigen.firstWin.v1.${owner}`;

export function firstWinDone(owner: string): boolean {
  try { return localStorage.getItem(KEY(owner)) === "1"; } catch { return true; }
}
export function closeFirstWin(owner: string): void {
  try { localStorage.setItem(KEY(owner), "1"); } catch { /* private mode: the line may be said once more, never less */ }
}

/** Her sentence, as HAiGEN says it. */
export const FIRST_WIN_ASK = "Tell me one thing you don’t want to forget.";
/** The box's own hint while that stands: short enough to fit the box at 390, and its first words on the smallest phone. */
export const FIRST_WIN_HINT = "One thing you can’t forget…";
export const FIRST_WIN_HINT_SHORT = "One thing…";

export interface FirstSaved { kind: string; title: string; due?: string | null; date?: string; /** Left out for one that is all day. */ start?: string }

const weekday = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" });
const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h! + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h! < 12 ? "AM" : "PM"}`;
};
/** The day as he would ask for it: "today", or the weekday inside a week (the day's own name, which is most likely the word he
 *  used: he typed "Friday" and was told "tomorrow"); past that, no day is offered as words to ask. */
function askDay(iso: string, today: string): string | null {
  const days = Math.round((Date.parse(iso + "T12:00:00") - Date.parse(today + "T12:00:00")) / 86_400_000);
  return days === 0 ? "today" : days > 0 && days < 7 ? weekday(iso) : null;
}

/** Where the first thing went, how to change it, and the words that find it again. Every phrase in it is one the app reads in code,
 *  with the AI on or off (chat/readLine.readDueAsk and readDayAsk, oneDoor.readTaskList, paste/correction). Null for a kind that has
 *  no such words: saying nothing beats promising a way back that does not work. */
export function firstWinLine(s: FirstSaved, today: string): string | null {
  if (s.kind === "task") {
    const day = s.due ? askDay(s.due, today) : null;
    // A real place, by the name on its door (Dave, 28 December 2026: "Everything should be EASY for users"): "your tasks" named nothing he could tap.
    const where = s.due ? `It’s in All Tasks, in the menu, due ${day === "today" ? day : weekday(s.due)}` : "It’s in All Tasks, in the menu";
    const find = day === "today" ? "what’s due today?" : day ? `what’s due ${day}?` : "what’s open?";
    return `${where} · Say “change it to …” to fix it · Ask “${find}” to find it again`;
  }
  if (s.kind === "event" && s.date) {
    const day = askDay(s.date, today);
    // An all-day one has no hour, and "Monday" is said only of the next one.
    const where = `It’s on your schedule, ${day === "today" ? day : day ? weekday(s.date) : weekdayShortDate(s.date)}${s.start ? " at " + clock(s.start) : ""}`;
    return `${where} · Say “move it to …” to change it` + (day ? ` · Ask “what’s on ${day}?” to find it again` : "");
  }
  return null;
}
