// THE PHONE'S HALF OF THE TIMING PROOF (Alfred's settled design, Dec 21: "Two times logged apart: sender to agent received, sender to
// phone rendered"). When the live feed carries a new Room message or a new job, the event names the moment the database committed it;
// once the Room has read it again and painted, the gap is measured here. Kept on this device only, the last 20 of each, and shown on
// Settings, Advanced, This Device (so Copy carries it). The two clocks are the database's and the phone's: a few hundred milliseconds of
// skew on a phone is possible, so a number is read together with its spread, never alone.

export type ArrivalKind = "message" | "job";
const KEEP = 20;
const seen: Record<ArrivalKind, number[]> = { message: [], job: [] };

export function recordArrival(kind: ArrivalKind, ms: number): void {
  if (!Number.isFinite(ms) || ms < -5000 || ms > 600_000) return;
  const list = seen[kind];
  list.push(Math.round(ms));
  if (list.length > KEEP) list.shift();
}

/** The commit time an event names, or null. */
export function commitOf(payload: unknown): number | null {
  const at = (payload as { commit_timestamp?: unknown } | null)?.commit_timestamp;
  const ms = typeof at === "string" ? Date.parse(at) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

const secs = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
/** The readout's lines: median and slowest, with the count. Nothing measured says so. */
export function arrivalLines(): Array<{ label: string; parts: string[] }> {
  const line = (label: string, list: number[]) => {
    if (!list.length) return { label, parts: ["Not Measured Yet"] };
    const s = [...list].sort((a, b) => a - b);
    return { label, parts: [`Median ${secs(s[Math.floor(s.length / 2)]!)}`, `Slowest ${secs(s[s.length - 1]!)}`, `${s.length} Measured`] };
  };
  return [line("Room Post to Screen", seen.message), line("Job to Screen", seen.job)];
}

export function resetArrivals(): void { seen.message = []; seen.job = []; }
