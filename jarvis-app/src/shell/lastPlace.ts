import { useEffect, useSyncExternalStore } from "react";
import { MORE_ROUTES } from "../more/routes";

// A RETURN IS NOT A FRESH OPEN (line 25 of Dave's list of 26 December 2026, "Reopen where you left off"; built 27 December 2026).
//
// His redesign stands: "The app opens on the conversation and nothing is stacked on it." A fresh open still does. But iOS throws a page
// away while he is in another app, and when he comes back a minute later the app loads from nothing. To him he never left, and he was
// put on the conversation with the page he was reading gone. So the phone keeps the last place he stood in, per account, and a load
// that finds one newer than RETURN_WINDOW_MS puts him back in it: the same place, the record's own page where one was open, and how far
// down he was. Past the window, or after he left on the main conversation, nothing is kept to return to and the app opens as the redesign says.
//
// It is read from the phone only (the boot never asks a server where he was), it is written when the place changes and when the page
// is hidden, never as he scrolls, and it draws nothing: no line, no notice. A place that cannot be opened any more is simply not
// returned to. A sheet is never brought back: what he had typed in one is the draft store's (shared/draftStore.ts) and the box's.

/** How long after he was last seen a load still counts as him coming back. The one number. */
export const RETURN_WINDOW_MS = 30 * 60_000;
/** How long the boot asks whether a kept record is still there before it opens the place without it. */
export const RECORD_CHECK_MS = 1_200;

/** A whole list the menu opens as a page of its own: every goal, every project, every task (All Tasks, 28 December 2026). */
export type LifeList = "goals" | "projects" | "tasks";
/** A place, named the way the menu opens it (shell/Sidebar.tsx's doors), so returning to it is the same walk. */
export type Place =
  | { at: "room" }
  | { at: "chat"; id: string }
  | { at: "needs" }
  | { at: "reminders" }
  | { at: "place"; key: string }
  | { at: "list"; key: LifeList }
  | { at: "brain"; key: string }
  | { at: "area"; id: string }
  | { at: "training"; id: string }
  | { at: "setting"; route: string };
export type RecordKind = "note" | "person" | "project" | "goal" | "decision";
export interface OpenRecord { kind: RecordKind; id: string }
export interface Kept { place: Place; record?: OpenRecord; scroll: number; when: number }

/** The pages a kept place may name. One that is not here is a page that is gone, and is not returned to. */
const PLACES = ["today", "schedule", "messages", "money", "life", "brain", "notes"];
const BRAIN_PAGES = ["aihub", "contacts", "decisions", "routine", "philosophy", "writing", "values", "knows", "month"];
const RECORD_KINDS: readonly string[] = ["note", "person", "project", "goal", "decision"];
/** Settings pages that are read, never a step of something: the tour and the admin's page are not a place to be put back in. */
const SETTINGS = (MORE_ROUTES as readonly string[]).filter((r) => r !== "tour" && r !== "admin" && r !== "hub");

const KEY = "jarvis.place.last.v1";
const keyOf = (owner: string) => `${KEY}:${owner}`;
function storage(): Storage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

const text = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length < 200;
/** A kept place as it was written, or null for anything this build does not know how to open. */
function placeOf(v: unknown): Place | null {
  const p = v as { at?: unknown; key?: unknown; id?: unknown; route?: unknown } | null;
  if (!p || typeof p !== "object") return null;
  switch (p.at) {
    case "room": return { at: "room" };
    case "needs": return { at: "needs" };
    case "reminders": return { at: "reminders" };
    case "chat": return text(p.id) ? { at: "chat", id: p.id } : null;
    case "place": return text(p.key) && PLACES.includes(p.key) ? { at: "place", key: p.key } : null;
    case "list": return p.key === "goals" || p.key === "projects" || p.key === "tasks" ? { at: "list", key: p.key } : null;
    case "brain": return text(p.key) && BRAIN_PAGES.includes(p.key) ? { at: "brain", key: p.key } : null;
    case "area": return text(p.id) ? { at: "area", id: p.id } : null;
    case "training": return text(p.id) ? { at: "training", id: p.id } : null;
    case "setting": return text(p.route) && SETTINGS.includes(p.route) ? { at: "setting", route: p.route } : null;
    default: return null;
  }
}

/**
 * Where he is, kept for this account. Null is the main conversation: nothing is kept, so the next open is a fresh one.
 * Called when the place changes and when the page is hidden; never from a scroll.
 */
export function keepPlace(owner: string | null, place: Place | null, record: OpenRecord | null, scroll: number, now: number = Date.now()): void {
  const s = storage();
  if (!s || !owner) return;
  try {
    if (!place) { s.removeItem(keyOf(owner)); return; }
    const kept: Kept = { place, ...(record ? { record } : {}), scroll: Math.max(0, Math.round(scroll) || 0), when: now };
    s.setItem(keyOf(owner), JSON.stringify(kept));
  } catch { /* private mode, or full: he opens on the conversation, as a fresh open does */ }
}

/** The place this account left inside the window, or null. Another account's is under another key and is never read. */
export function returnPlace(owner: string | null, now: number = Date.now()): Kept | null {
  const s = storage();
  if (!s || !owner) return null;
  try {
    const v = JSON.parse(s.getItem(keyOf(owner)) ?? "null") as Partial<Kept> | null;
    if (!v || typeof v.when !== "number") return null;
    const age = now - v.when;
    // A clock set back reads as the future: that is not a return either.
    if (age < 0 || age > RETURN_WINDOW_MS) return null;
    const place = placeOf(v.place);
    if (!place) return null;
    const r = v.record as Partial<OpenRecord> | undefined;
    const record = r && text(r.id) && typeof r.kind === "string" && RECORD_KINDS.includes(r.kind) ? { kind: r.kind as RecordKind, id: r.id } : undefined;
    return { place, ...(record ? { record } : {}), scroll: typeof v.scroll === "number" && v.scroll > 0 ? v.scroll : 0, when: v.when };
  } catch { return null; }
}

/** Sign-out: nobody is put back anywhere after it. Every account's, because the next one in may be another. */
export function forgetPlaces(): void {
  const s = storage();
  if (!s) return;
  try {
    const mine: string[] = [];
    for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k?.startsWith(KEY + ":")) mine.push(k); }
    for (const k of mine) s.removeItem(k);
  } catch { /* nothing to forget */ }
}

// AN EXPLICIT DESTINATION WINS (the one check). A link that names where to go (the capture link, an alert's `open`, a page of its own
// such as /connect or a booking link) and a tap on a notification are him saying where he wants to be, now. The address is read as this
// file loads, before anything tidies it; a tap that arrives while the app boots says so with `destinationAsked`. Whoever adds a new way
// to open the app on a named thing (a notification that opens one message) calls `destinationAsked()` before the shell opens, or puts
// it in the address, and the return below it stands down.
let asked = false;
const bootAddress = (() => { try { return typeof window === "undefined" ? "" : window.location.href; } catch { return ""; } })();
/** The address names somewhere: any page but the root, any words after it. A plain open of the app has neither. */
export function addressAsks(href: string): boolean {
  if (!href) return false;
  try {
    const url = new URL(href, "https://app.invalid");
    return !/^\/(index\.html)?$/.test(url.pathname) || url.search.length > 1 || url.hash.length > 1;
  } catch { return false; }
}
/** Something asked for a place by name as the app opened: a notification's tap, a link read by its own reader. */
export function destinationAsked(): void { asked = true; }
/** Was an explicit destination asked for at this boot? True means: do not return him anywhere, the destination is where he is going. */
export function explicitDestinationAtBoot(href: string = bootAddress): boolean {
  return asked || addressAsks(href);
}
/** Tests only: a boot that nothing has asked anything of. */
export function forgetAsked(): void { asked = false; }

// THE RECORD THAT IS OPEN, SAID BY ITS OWN PAGE. The shell knows the place (the menu's line) and nothing of what a flow has open inside
// it, so the record's page says it while it stands, the shape shell/whereOpen.ts has for the menu. A settings page says its route the
// same way. Only a page says one: a sheet never does, so a sheet is never returned to.
export type Spot = { record: OpenRecord } | { route: string };
const spots = new Map<object, Spot>();
const listeners = new Set<() => void>();
let stamp = 0;
const tell = () => { stamp++; for (const l of listeners) l(); };
const last = (): Spot | null => { let s: Spot | null = null; for (const v of spots.values()) s = v; return s; };

/** Says which record's page, or which settings page, is open, while it is. Null says nothing. */
export function useSaysSpot(kind: RecordKind | "route" | null, id: string | null | undefined): void {
  useEffect(() => {
    if (!kind || !id) return;
    const me = {};
    spots.set(me, kind === "route" ? { route: id } : { record: { kind, id } });
    tell();
    return () => { spots.delete(me); tell(); };
  }, [kind, id]);
}
/** The spot that is open now, for the shell. Redraws the caller when it changes. */
export function useSpotOpen(): Spot | null {
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => stamp, () => 0);
  return last();
}
