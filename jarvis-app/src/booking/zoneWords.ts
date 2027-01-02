import { zonePlace } from "../schedule/eventZone";

// A TIME ZONE IS SAID THE WAY A PERSON SAYS IT (2 January 2027; Dave, 28 December 2026: "Everything should be EASY for users").
// The guest's pages said "times are shown in America/New_York": a database's name for a clock, put to a stranger who only wants to
// know whose morning it is. The phone knows the plain name ("Eastern Time"), so that is what is said. A phone too old to know it, or
// a zone with no name of its own, says the place ("New York Time"). What is SENT to the server is still the zone's id: only the
// words on the page change.

/** "America/New_York" is Eastern Time to a person. Empty in, empty out: the caller has its own words for a phone that will not say. */
export function zoneSays(zone: string): string {
  if (!zone) return "";
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" })
      .formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? "";
    // "GMT-5" is an offset, not a name: the place says more.
    if (name && !/^(GMT|UTC)/i.test(name)) return name;
  } catch { /* an older phone, or a zone it does not keep: the place */ }
  return zone.includes("/") ? `${zonePlace(zone)} Time` : zone;
}
