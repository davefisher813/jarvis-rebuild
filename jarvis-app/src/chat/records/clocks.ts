// WHAT TIME IT IS SOMEWHERE ELSE, AND WHAT ONE PLACE'S TIME IS IN ANOTHER'S (Dave, 26 December 2026: "with times worked out in code (date, weekday,
// timezone always known)"). "What time is it in London", "what's 3pm eastern in LA", "if it's noon here what time is it in Tokyo". Every zone is the
// phone's own list, so the clock change is right wherever it is. A place it does not know is not guessed at.
//
// Pure.
import { lineCase, titleCase } from "../../shared/casing";
import { clock12 } from "../../shared/clock";
import { homeZone } from "../../schedule/reality";

/** What people call a place, for the ones the zone list calls something else. */
const ALIAS: Record<string, string> = {
  eastern: "America/New_York", est: "America/New_York", edt: "America/New_York", et: "America/New_York", "east coast": "America/New_York", nyc: "America/New_York", boston: "America/New_York", miami: "America/New_York", atlanta: "America/New_York", philadelphia: "America/New_York", philly: "America/New_York", washington: "America/New_York", dc: "America/New_York", orlando: "America/New_York", charlotte: "America/New_York", pittsburgh: "America/New_York", cleveland: "America/New_York", cincinnati: "America/New_York", florida: "America/New_York", georgia: "America/New_York", ohio: "America/New_York", "new jersey": "America/New_York", virginia: "America/New_York", "north carolina": "America/New_York", "south carolina": "America/New_York", massachusetts: "America/New_York", connecticut: "America/New_York", maine: "America/New_York", vermont: "America/New_York", maryland: "America/New_York", pennsylvania: "America/New_York", michigan: "America/Detroit",
  central: "America/Chicago", cst: "America/Chicago", cdt: "America/Chicago", ct: "America/Chicago", dallas: "America/Chicago", houston: "America/Chicago", austin: "America/Chicago", "san antonio": "America/Chicago", texas: "America/Chicago", "new orleans": "America/Chicago", louisiana: "America/Chicago", nashville: "America/Chicago", memphis: "America/Chicago", "st louis": "America/Chicago", "kansas city": "America/Chicago", minneapolis: "America/Chicago", minnesota: "America/Chicago", milwaukee: "America/Chicago", wisconsin: "America/Chicago", illinois: "America/Chicago", iowa: "America/Chicago", missouri: "America/Chicago", oklahoma: "America/Chicago", alabama: "America/Chicago", mississippi: "America/Chicago", arkansas: "America/Chicago",
  mountain: "America/Denver", mst: "America/Denver", mdt: "America/Denver", mt: "America/Denver", colorado: "America/Denver", utah: "America/Denver", "salt lake city": "America/Denver", "new mexico": "America/Denver", albuquerque: "America/Denver", montana: "America/Denver", wyoming: "America/Denver", arizona: "America/Phoenix", scottsdale: "America/Phoenix", tucson: "America/Phoenix",
  pacific: "America/Los_Angeles", pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pt: "America/Los_Angeles", "west coast": "America/Los_Angeles", la: "America/Los_Angeles", california: "America/Los_Angeles", "san francisco": "America/Los_Angeles", sf: "America/Los_Angeles", "san diego": "America/Los_Angeles", "las vegas": "America/Los_Angeles", vegas: "America/Los_Angeles", nevada: "America/Los_Angeles", seattle: "America/Los_Angeles", portland: "America/Los_Angeles", oregon: "America/Los_Angeles", sacramento: "America/Los_Angeles", hawaii: "Pacific/Honolulu", alaska: "America/Anchorage",
  gmt: "UTC", utc: "UTC", zulu: "UTC", england: "Europe/London", uk: "Europe/London", britain: "Europe/London", scotland: "Europe/London", manchester: "Europe/London", ireland: "Europe/Dublin", france: "Europe/Paris", germany: "Europe/Berlin", munich: "Europe/Berlin", frankfurt: "Europe/Berlin", spain: "Europe/Madrid", barcelona: "Europe/Madrid", italy: "Europe/Rome", milan: "Europe/Rome", venice: "Europe/Rome", florence: "Europe/Rome", greece: "Europe/Athens", portugal: "Europe/Lisbon", netherlands: "Europe/Amsterdam", switzerland: "Europe/Zurich", geneva: "Europe/Zurich", sweden: "Europe/Stockholm", norway: "Europe/Oslo", denmark: "Europe/Copenhagen", poland: "Europe/Warsaw", ukraine: "Europe/Kyiv", kyiv: "Europe/Kyiv", kiev: "Europe/Kyiv", turkey: "Europe/Istanbul", israel: "Asia/Jerusalem", "tel aviv": "Asia/Jerusalem", "abu dhabi": "Asia/Dubai", india: "Asia/Kolkata", mumbai: "Asia/Kolkata", delhi: "Asia/Kolkata", "new delhi": "Asia/Kolkata", bangalore: "Asia/Kolkata", japan: "Asia/Tokyo", china: "Asia/Shanghai", beijing: "Asia/Shanghai", korea: "Asia/Seoul", "south korea": "Asia/Seoul", philippines: "Asia/Manila", thailand: "Asia/Bangkok", vietnam: "Asia/Ho_Chi_Minh", bali: "Asia/Makassar", "new zealand": "Pacific/Auckland", canada: "America/Toronto", montreal: "America/Toronto", ottawa: "America/Toronto", cabo: "America/Mazatlan", cancun: "America/Cancun", mexico: "America/Mexico_City", brazil: "America/Sao_Paulo", rio: "America/Sao_Paulo", argentina: "America/Argentina/Buenos_Aires", "buenos aires": "America/Argentina/Buenos_Aires", colombia: "America/Bogota", "south africa": "Africa/Johannesburg", "cape town": "Africa/Johannesburg", egypt: "Africa/Cairo", kenya: "Africa/Nairobi", nigeria: "Africa/Lagos", "puerto rico": "America/Puerto_Rico", "dominican republic": "America/Santo_Domingo", punta: "America/Santo_Domingo", "punta cana": "America/Santo_Domingo", jamaica: "America/Jamaica", bahamas: "America/Nassau", aruba: "America/Aruba", bermuda: "Atlantic/Bermuda",
};
let zones: Map<string, string> | null = null;
/** The zone of a place he names, or null. */
export function zoneOf(place: string): string | null {
  const p = place.toLowerCase().replace(/[.,]/g, "").replace(/^the\s+/, "").replace(/\s+(?:time(?: zone)?|standard time|daylight time|right now|now|today|then)$/g, "").trim();
  if (ALIAS[p]) return ALIAS[p]!;
  if (!zones) {
    zones = new Map();
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
    for (const z of all) if (z.includes("/")) zones.set(z.split("/").at(-1)!.replace(/_/g, " ").toLowerCase(), z);
  }
  return zones.get(p) ?? null;
}
/** The clock on the wall in a zone at an instant, as if it were UTC, so two walls can be taken from each other. */
function wall(at: Date, zone: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at).map((x) => [x.type, x.value]));
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
}
const SHORT = /^(?:la|nyc|sf|dc|uk|est|edt|et|cst|cdt|ct|mst|mdt|mt|pst|pdt|pt|gmt|utc)$/i, ZONE = /^(?:eastern|central|mountain|pacific|est|edt|et|cst|cdt|ct|mst|mdt|mt|pst|pdt|pt|gmt|utc|zulu)(?: time)?$/i;
/** "LA", "Tokyo", "Eastern": as it is written. "3 PM Eastern" takes no "in". */
const called = (p: string) => (SHORT.test(p.trim()) ? p.trim().toUpperCase() : titleCase(p.trim()));
const inPlace = (p: string) => (HERE.test(p.trim()) ? "Here" : ZONE.test(p.trim()) ? called(p) : `in ${called(p)}`);
const hm = (ms: number) => { const d = new Date(ms); return clock12(`${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`); };
const dayOf = (ms: number) => new Date(ms).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });
function apart(mins: number): string {
  const m = Math.abs(mins), h = Math.floor(m / 60), rest = m % 60;
  return [h ? `${h} Hour${h === 1 ? "" : "s"}` : null, rest ? `${rest} Minutes` : null].filter(Boolean).join(" ");
}
const PLACE = "([a-z][a-z .']{1,30}?)";
const NOW_THERE = [new RegExp(`^what time is it (?:now |right now )?(?:in|over in|at) ${PLACE}(?: right now| now)?$`), new RegExp(`^(?:what is )?(?:the )?(?:current )?time (?:right now )?in ${PLACE}(?: right now| now)?$`), new RegExp(`^what is the time (?:right now )?in ${PLACE}$`)];
const CLOCK = "(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)|noon|midnight";
const MOVED = [
  new RegExp(`^what (?:time )?is (?:it )?(?:in ${PLACE} )?(?:when|if) it is (${CLOCK}) (?:in )?${PLACE}$`),
  new RegExp(`^(?:what (?:time )?is|convert) (${CLOCK}) (?:in )?${PLACE} (?:in|to) ${PLACE}$`),
  new RegExp(`^(?:when|if) it is (${CLOCK}) (?:in )?${PLACE},? what time is it (?:in )?${PLACE}$`),
];
const HERE = /^(?:here|my time|local|our time|home)$/;

/** "What time is it in London", "3pm eastern in LA". Null: it is not about that, or a place in it is not one the phone knows. */
export function clocks(q: string, now: Date): string[] | null {
  const home = homeZone(), t = q.replace(/\s+/g, " ").trim();
  for (const re of NOW_THERE) {
    const m = re.exec(t), z = m ? zoneOf(m[1]!) : null;
    if (!m || !z) continue;
    const there = wall(now, z), here = wall(now, home), diff = Math.round((there - here) / 60_000);
    return [`${called(m[1]!)} · ${hm(there)}, ${dayOf(there)}`, diff ? lineCase(`${apart(diff)} ${diff > 0 ? "ahead of" : "behind"} you`) : "Same Time as You"];
  }
  for (const [i, re] of MOVED.entries()) {
    const m = re.exec(t);
    if (!m) continue;
    // The place asked about, the clock, and the place that clock is in.
    const [to, clock, from] = i === 0 ? [m[1] ?? "here", m[2]!, m[6]!] : [m[6]!, m[1]!, m[5]!];
    const zFrom = HERE.test(from.trim()) ? home : zoneOf(from), zTo = HERE.test(to.trim()) ? home : zoneOf(to), c = new RegExp(`^(?:${CLOCK})$`).exec(clock);
    if (!zFrom || !zTo || !c) continue;
    const mins = clock === "noon" ? 720 : clock === "midnight" ? 0 : (Number(c[1]) % 12 + (c[3] === "pm" ? 12 : 0)) * 60 + Number(c[2] ?? 0), a = wall(now, zFrom), b = wall(now, zTo), day = a - (a % 86_400_000), at = day + mins * 60_000 + (b - a);
    const off = Math.floor((at - day) / 86_400_000);
    return [`${hm(day + mins * 60_000)} ${inPlace(from)} Is ${hm(at)} ${inPlace(to)}${off > 0 ? ", the Next Day" : off < 0 ? ", the Day Before" : ""}`];
  }
  return null;
}
