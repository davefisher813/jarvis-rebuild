// THE PHONE'S HALF OF THE TIMING PROOF (Alfred's settled design, Dec 21: "Two times logged apart: sender to agent received, sender to
// phone rendered"). When the live feed carries a new Room message or a new job, the event names the moment the database committed it;
// once the Room has read it again and painted, the gap is measured here. Shown on Settings, Advanced, This Device (so Copy carries it).
//
// 10/10 ITEM 15 (Astra: "Sample at least 200 deliveries per supported live route with measured clock uncertainty. ... under 2 seconds to
// foreground phone render from server save. Count losses separately."). So, on this phone, for the route "the Room is open":
//   - the last 400 are KEPT ON THE DEVICE across visits, so 200 can be reached by using the Room, with nobody running a test;
//   - a 95th is said only once there are 200, and before that it says there are too few;
//   - THE TWO CLOCKS ARE MEASURED, not assumed: each read of the Room's state carries the server's own time, and the round trip it rode
//     bounds how far the phone's clock is from it. Every time is corrected by that offset and carries its own plus-or-minus;
//   - A MESSAGE THE LIVE FEED NEVER ANNOUNCED, found only by the 15-second read, is a miss. It is counted on its own line and is in no time.
// Nothing here leaves the device. It holds numbers, never a word of a message.

export type ArrivalKind = "message" | "job";
/** One measured arrival: milliseconds from the server's save to this screen's paint, and how sure the two clocks let that be (null: not measured). */
interface Sample { ms: number; u: number | null }
const KEEP = 400;
/** A 95th from fewer than this is not said (Astra's floor). */
export const ENOUGH = 200;
const KEY = "haigen.roomTiming.v2";

interface Kept { message: Sample[]; job: Sample[]; missed: number }
const empty = (): Kept => ({ message: [], job: [], missed: 0 });
function load(): Kept {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Kept> | null;
    const list = (x: unknown): Sample[] => (Array.isArray(x) ? x.filter((s): s is Sample => !!s && Number.isFinite((s as Sample).ms)).slice(-KEEP) : []);
    return v ? { message: list(v.message), job: list(v.job), missed: Number.isFinite(v.missed) ? Number(v.missed) : 0 } : empty();
  } catch { return empty(); }
}
let kept: Kept = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private mode: the numbers live for the visit */ } };

// ---- the clocks ----
/** server minus phone, and half the round trip it was read over. Good for ten minutes; the tightest reading in that time is the one used. */
let clock: { offset: number; u: number; at: number } | null = null;
const CLOCK_MS = 10 * 60_000;
/** `serverAt`: the server's own now, as a read answered it. `t0`, `t1`: this phone's clock as the read left and came back. */
export function noteClock(serverAt: number, t0: number, t1: number): void {
  if (!Number.isFinite(serverAt) || !(t1 >= t0) || t1 - t0 > 10_000) return;
  const u = (t1 - t0) / 2, offset = serverAt - (t0 + t1) / 2;
  if (!clock || t1 - clock.at > CLOCK_MS || u <= clock.u) clock = { offset, u, at: t1 };
}

/** `ms`: this phone's clock at paint, minus the commit time the event named. */
export function recordArrival(kind: ArrivalKind, ms: number, now: number = Date.now()): void {
  const live = clock && now - clock.at <= CLOCK_MS ? clock : null;
  const fixed = ms + (live ? live.offset : 0);
  if (!Number.isFinite(fixed) || fixed < -5000 || fixed > 600_000) return;
  const list = kept[kind];
  list.push({ ms: Math.round(Math.max(0, fixed)), u: live ? Math.round(live.u) : null });
  if (list.length > KEEP) list.shift();
  save();
}

// ---- what the live feed missed ----
const announced = new Set<string>();
const known = new Set<string>();
let seeded = false;
/** Found by a read, not yet announced; judged at the NEXT read, so a live event a moment behind its own read is not called a miss. */
let pending = new Set<string>();
/** The live feed announced this message. */
export function noteAnnounced(payload: unknown): void {
  const id = (payload as { new?: { id?: unknown } } | null)?.new?.id;
  if (typeof id === "string") announced.add(id);
}
/** A read of the Room came back holding these messages from his assistants. The first read of a visit is what was already there. */
export function noteRead(ids: readonly string[]): void {
  if (!seeded) { for (const id of ids) known.add(id); seeded = true; return; }
  let missed = 0;
  for (const id of pending) if (!announced.has(id)) missed++;
  pending = new Set();
  for (const id of ids) { if (known.has(id)) continue; known.add(id); if (!announced.has(id)) pending.add(id); }
  if (missed) { kept.missed += missed; save(); }
}
/** The Room closed: the next visit starts from what is there then. */
export function endVisit(): void { seeded = false; known.clear(); announced.clear(); pending = new Set(); }

/** The commit time an event names, or null. */
export function commitOf(payload: unknown): number | null {
  const at = (payload as { commit_timestamp?: unknown } | null)?.commit_timestamp;
  const ms = typeof at === "string" ? Date.parse(at) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

const secs = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
/** The 95th of a sorted list, nearest rank. */
export const p95 = (sorted: readonly number[]): number => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)]!;

/** The readout's lines. Nothing measured says so; a 95th waits for 200; the clocks' doubt and the misses are said, never folded in. */
export function arrivalLines(): Array<{ label: string; parts: string[] }> {
  const line = (label: string, list: Sample[], missed?: number) => {
    const miss = missed ? [`${missed} Missed by Live Feed`] : [];
    if (!list.length) return { label, parts: ["Not Measured Yet", ...miss] };
    const s = list.map((x) => x.ms).sort((a, b) => a - b);
    const sure = list.filter((x) => x.u !== null);
    const doubt = sure.length === list.length ? `Clock ± ${Math.max(...sure.map((x) => x.u!))} ms` : sure.length ? `Clock Measured for ${sure.length}` : "Clock Not Measured";
    return { label, parts: [`Median ${secs(s[Math.floor(s.length / 2)]!)}`, s.length >= ENOUGH ? `95th ${secs(p95(s))}` : "Too Few for a 95th", `Slowest ${secs(s[s.length - 1]!)}`, `${s.length} Measured`, doubt, ...miss] };
  };
  return [line("Room Post to Screen", kept.message, kept.missed), line("Job to Screen", kept.job)];
}

export function resetArrivals(): void { kept = empty(); clock = null; endVisit(); try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } }
