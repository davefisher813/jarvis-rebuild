import { fmtTime } from "./calendar";

// THE EVENT'S OWN ZONE (fine:37, Dave, 22 December 2026: "Local with event zone if different"). Every time in the app is his own clock's.
// An event that was made in another time zone keeps that zone's name, and says its clock beside his, only when the two differ.

/** The wall clock of an instant in a zone: "2026-12-24T07:00". Null for a zone this browser does not know. */
export function wallIn(at: Date, zone: string): string | null {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(at).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  } catch { return null; }
}

/** "America/Los_Angeles" is Los Angeles to a person. */
export function zonePlace(zone: string): string {
  return (zone.split("/").pop() ?? zone).replace(/_/g, " ");
}

/** What the event's own clock says, or null when it says the same as his. */
export function ownClock(e: { date: string; start: string; zone?: string | undefined }): { place: string; says: string } | null {
  if (!e.zone || !e.start) return null;
  const at = new Date(`${e.date}T${e.start}:00`);
  if (Number.isNaN(at.getTime())) return null;
  const wall = wallIn(at, e.zone);
  if (!wall || wall === `${e.date}T${e.start}`) return null;
  const t = fmtTime(wall.slice(11));
  const day = wall.slice(0, 10) === e.date ? "" : " " + new Date(wall.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" });
  return { place: zonePlace(e.zone), says: `${t.time} ${t.ap}${day}` };
}
