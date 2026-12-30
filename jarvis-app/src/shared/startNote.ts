// WHY THE APP STARTED (26 December 2026). Once, while Dave typed, the app was gone and he was on the Home Screen, and nothing it kept could say
// why (docs/catalog/CHAT-GLITCH-2026-12-24.md, "The Home Screen exit"). So each start now keeps one short line on this phone: what started it,
// and how the one before it ended. Put away is him (or iOS) sending it to the back; stopped while open is a crash, or iOS killing the page.
// It holds times and these few words only: never a word he typed, never an error's text, and it leaves the phone only when he taps Copy.

export type ReloadWhy = "deploy" | "worker" | "page" | "asked";
export type StartWhy = ReloadWhy | "opened" | "refreshed";
export type EndHow = "away" | "stopped" | "error" | null;
export interface Start { at: number; why: StartWhy; before: EndHow; }

export const STARTS_KEY = "jarvis.starts.v1";
const NOW_KEY = "jarvis.starts.now.v1";
const NEXT_KEY = "jarvis.starts.next.v1";
const KEEP = 12, NEXT_MS = 60_000;

const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? "null") as T | null; } catch { return null; } };
const write = (key: string, v: unknown): void => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* a full or barred store: the note is a help, never a need */ } };

/** The app is about to reload itself, and says which of its own reasons it is. */
export function noteReload(why: ReloadWhy, now = Date.now()): void { write(NEXT_KEY, { why, at: now }); }

const navType = (): string => { try { return (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type ?? ""; } catch { return ""; } };

/** Once, at the start: write down why, then keep track of whether the app is in front, so the next start can say how this one ended. */
export function noteStart(now = Date.now(), nav = navType()): Start {
  const last = read<{ front: boolean; error?: boolean }>(NOW_KEY), next = read<{ why: ReloadWhy; at: number }>(NEXT_KEY);
  try { localStorage.removeItem(NEXT_KEY); } catch { /* see write */ }
  const own = next && Math.abs(now - next.at) < NEXT_MS ? next.why : null;
  // Its own reload ends the page while it is in front, which is no crash.
  const before: EndHow = own || !last ? null : !last.front ? "away" : last.error ? "error" : "stopped";
  const start: Start = { at: now, why: own ?? (nav === "reload" ? "refreshed" : "opened"), before };
  write(STARTS_KEY, [start, ...starts()].slice(0, KEEP));
  const state = { front: true, error: false };
  const mark = (change: Partial<typeof state>) => { Object.assign(state, change); write(NOW_KEY, state); };
  mark({ front: document.visibilityState !== "hidden" });
  document.addEventListener("visibilitychange", () => mark({ front: document.visibilityState !== "hidden", error: false }));
  window.addEventListener("pagehide", () => mark({ front: false }));
  window.addEventListener("pageshow", () => mark({ front: true }));
  window.addEventListener("error", (e) => { if (e.error) mark({ error: true }); });
  return start;
}

export function starts(): Start[] { const s = read<Start[]>(STARTS_KEY); return Array.isArray(s) ? s : []; }

const WHY: Record<StartWhy, string> = { deploy: "New Build", worker: "New Build", page: "A Page Would Not Load", asked: "Reload Tapped", opened: "Opened", refreshed: "Refreshed" };
const BEFORE: Record<Exclude<EndHow, null>, string> = { away: "Was Put Away", stopped: "Had Stopped While Open", error: "Had Stopped After an Error" };
const when = (at: number) => new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).replace(/\u202f/g, " ");

/** The last starts, newest first, for This Device and its Copy. */
export function startLines(limit = 5): { label: string; parts: string[] }[] {
  return starts().slice(0, limit).map((s, i) => ({ label: i === 0 ? "Last Start" : `Start ${i + 1}`, parts: [when(s.at), WHY[s.why] ?? "Opened", ...(s.before ? [BEFORE[s.before]] : [])] }));
}
