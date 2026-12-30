// WHERE THE PHONE IS, AND WHAT ITS CLOCK IS CALLED (the travel pass, line 33 of his 34: "Dates, times and zones across travel", 27 December
// 2026). Pure, and every zone is handed in or read from the phone at the moment of asking: nothing here remembers one.
import { wallIn } from "../schedule/eventZone";
import { instantOf } from "../schedule/reality";

/** The zone the phone's own clock is in now. Empty when the phone will not say. */
export function phoneZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
}

/** A zone this phone can keep time in. */
export function knownZone(zone: string | null | undefined): zone is string {
  if (!zone) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); return true; } catch { return false; }
}

/** What a person calls a zone's clock: "Pacific Time", "Eastern Time", "Japan Standard Time". The same name in summer and in winter, so
 *  the line does not change when the clocks do. A phone too old to name it says the place: "Los Angeles Time". */
export function zoneName(zone: string, at: Date = new Date()): string {
  for (const style of ["longGeneric", "long"] as const) {
    try {
      const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: style }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "";
      // "GMT-8" and "United States Time" are not a name anybody uses.
      if (name && !/^(GMT|UTC)[+-]/.test(name)) return style === "long" ? name.replace(/ (Standard|Daylight|Summer) Time$/, " Time") : name;
    } catch { /* this phone does not know the style, or the zone */ }
  }
  return `${(zone.split("/").pop() ?? zone).replace(/_/g, " ")} Time`;
}

/** A wall clock in one zone as the wall clock of the same instant in another. Null when either zone is not known. */
export function wallAcross(date: string, hhmm: string, from: string, to: string): { date: string; start: string } | null {
  const at = instantOf(date, hhmm, from);
  if (at === null) return null;
  const wall = wallIn(new Date(at), to);
  return wall ? { date: wall.slice(0, 10), start: wall.slice(11) } : null;
}
