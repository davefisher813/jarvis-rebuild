// THE EXACT THING A PING IS ABOUT (Dave's list of 26 December 2026, line 27: a notification opens the exact thing, not only its place).
//
// A ping's ledger row has always known what it is owed for: a kind and the id of the message, the question, the request or the flag
// (0092, `owner_ping.source_id`). The address in the alert named only the place, so a tap on "Dot: Practice moved to five" opened the
// Room and left him to find the line. The id now rides in that address, and nothing else does: an id is allowed, a word is not ("The
// ledger holds ids and times, never a word").
//
//   /?open=room&what=message&id=<uuid>     the Room, at that message
//   /?open=hub&what=question&id=<uuid>     the Hub, that question's own sheet
//   /?open=hub&what=request&id=<uuid>      the Hub, that request's own card
//   /?open=hub&what=trouble&id=<uuid>      Needs You, at that line
//   /?open=needs                           Needs You itself (0112: two events about to overlap lead that page)
//   /?open=hub&what=digest&id=<uuid>       Needs You, his morning report opened (0114; today/MorningReport.tsx)
//
// `open` is still the place, so a phone running an older build of the app lands where it always did. An address with no id, or one
// whose kind does not belong in its place, is the place and no more. Nothing here grants anything: a tap opens a page.
//
// Pure, and shared by the sender (api/_pingWorker.ts builds the address) and the phone (push/usePhonePings.ts reads it). What a tap
// still owes the screen is push/pingOwed.ts.

/** needs: the Needs You page itself, for a moment his phone left the server (0112) that has no id the server could name, a clash. */
export type PingPlace = "room" | "hub" | "needs";
export type ThingKind = "message" | "question" | "request" | "trouble" | "digest";
export interface PingThing { kind: ThingKind; id: string }
export interface PingTarget { place: PingPlace; thing: PingThing | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The place each kind's alert has always pointed at (0092, owner_ping_words). */
const PLACE: Readonly<Record<ThingKind, PingPlace>> = { message: "room", question: "hub", request: "hub", trouble: "hub", digest: "hub" };
const isKind = (k: unknown): k is ThingKind => typeof k === "string" && Object.prototype.hasOwnProperty.call(PLACE, k);

function params(url: string): URLSearchParams | null {
  try { return new URL(url, "https://app.invalid").searchParams; } catch { return null; }
}

/** Where an alert's address points, or null for anything else. Only the two places a ping is ever about. */
export function placeOf(url: string): PingPlace | null {
  const open = params(url)?.get("open");
  return open === "room" || open === "hub" || open === "needs" ? open : null;
}

/** The place, and the one thing in it when the address names one that belongs there. */
export function targetOf(url: string): PingTarget | null {
  const place = placeOf(url);
  if (!place) return null;
  const q = params(url)!, kind = q.get("what"), id = q.get("id") ?? "";
  return { place, thing: isKind(kind) && PLACE[kind] === place && UUID.test(id) ? { kind, id: id.toLowerCase() } : null };
}

/** The address an alert opens, with the id of what it is about. Anything that does not fit is the server's own address, unchanged:
 *  a ping with no source, a test alert, a kind this build does not know, or an address that is not that kind's place. */
export function exactUrl(url: string, kind: unknown, source: unknown): string {
  if (!isKind(kind) || typeof source !== "string" || !UUID.test(source) || placeOf(url) !== PLACE[kind] || params(url)?.has("what")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}what=${kind}&id=${source.toLowerCase()}`;
}

/** What is taken off the address once it has been read, so a reload does not jump again. */
export const TARGET_PARAMS: readonly string[] = ["open", "what", "id"];

/** What is said when the thing an alert named is not there to open, or could not be read. Drawn as a toast, the app's one transient
 *  alert: the place is open behind it either way. */
export const PING_WORDS = {
  gone: {
    message: "That Message Is No Longer in the Room",
    question: "That Question Is No Longer Waiting",
    request: "That Request Is No Longer Waiting",
    trouble: "That Is No Longer Waiting on You",
    digest: "That Report Is No Longer Waiting",
  },
  unread: {
    message: "Couldn’t Open That Message",
    question: "Couldn’t Open That Question",
    request: "Couldn’t Open That Request",
    trouble: "Couldn’t Open What Needs You",
    digest: "Couldn’t Open Your Morning Report",
  },
  again: "Try Again",
} as const satisfies { gone: Record<ThingKind, string>; unread: Record<ThingKind, string>; again: string };
