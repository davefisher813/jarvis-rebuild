import { addDays } from "../schedule/calendar";
import { todayISO } from "../tasks/grouping";

// THE FOUR DAYS EVERY DATE FIELD OFFERS (M034 "Date chips", Dave, 22 December 2026). One place for the arithmetic, stepped in calendar
// days (addDays), so a clocks-back Sunday cannot fold Tomorrow into Today (LIFE-F-12).
export type DateChipKey = "today" | "tomorrow" | "weekend" | "nextweek";
export const DATE_CHIP_WORD: Record<DateChipKey, string> = { today: "Today", tomorrow: "Tomorrow", weekend: "This Weekend", nextweek: "Next Week" };
export const DATE_CHIPS: readonly DateChipKey[] = ["today", "tomorrow", "weekend", "nextweek"];

const dow = (iso: string) => new Date(iso + "T12:00:00").getDay();
/** The day a chip means: the coming Saturday (today, when today is one) and the coming Monday for the last two. */
export function chipDay(key: DateChipKey, today: string = todayISO()): string {
  if (key === "today") return today;
  if (key === "tomorrow") return addDays(today, 1);
  if (key === "weekend") return addDays(today, (6 - dow(today) + 7) % 7);
  return addDays(today, ((8 - dow(today)) % 7) || 7);
}
