import { zonePlace } from "./eventZone";
import { knownZone } from "../travel/zones";

// THE ZONE AN EVENT HAPPENS IN, PICKED BY HAND (his pick, fine:37, "Local with event zone if different"; 29 December 2026). An event
// from Google has carried its zone since 22 December; one he made himself had no way to say it. The time on the sheet stays his own
// clock's. The zone only adds what that place's clock says, on the event's page, when the two differ (schedule/eventZone.ts `ownClock`).

/** The zones offered when the phone will not list its own: one for each clock most people fly to. */
const COMMON = [
  "Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Vancouver", "America/Phoenix", "America/Denver", "America/Chicago",
  "America/Mexico_City", "America/New_York", "America/Toronto", "America/Halifax", "America/Bogota", "America/Sao_Paulo", "America/Buenos_Aires",
  "Atlantic/Reykjavik", "Europe/London", "Europe/Dublin", "Europe/Lisbon", "Europe/Paris", "Europe/Madrid", "Europe/Berlin", "Europe/Rome",
  "Europe/Amsterdam", "Europe/Stockholm", "Europe/Athens", "Europe/Istanbul", "Europe/Moscow", "Africa/Lagos", "Africa/Cairo", "Africa/Nairobi",
  "Africa/Johannesburg", "Asia/Dubai", "Asia/Karachi", "Asia/Kolkata", "Asia/Dhaka", "Asia/Bangkok", "Asia/Singapore", "Asia/Hong_Kong",
  "Asia/Shanghai", "Asia/Manila", "Asia/Seoul", "Asia/Tokyo", "Australia/Perth", "Australia/Sydney", "Pacific/Auckland",
];

function everyZone(): string[] {
  try {
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (all && all.length > COMMON.length) return all;
  } catch { /* an older phone: the short list */ }
  return COMMON;
}

/** The menu: his own clock first, then every place this phone can keep time in, by name. The event's own zone is always on it. */
export function zoneOptions(current: string): { value: string; label: string }[] {
  const zones = new Set(everyZone().filter((z) => z.includes("/") && !z.startsWith("Etc/") && knownZone(z)));
  if (current && knownZone(current)) zones.add(current);
  const rows = [...zones].map((z) => ({ value: z, label: zonePlace(z) })).sort((a, b) => a.label.localeCompare(b.label));
  return [{ value: "", label: "Same as Yours" }, ...rows];
}
