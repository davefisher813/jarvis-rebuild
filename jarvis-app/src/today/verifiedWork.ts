// WHILE YOU WERE AWAY, AS PROOF (the agent layer, Phase 4, migration 0077). Dave's balance rule names While You Were Away as the first
// of the four places the agents show up: as proof. Work an assistant finished and someone else checked (verified, or read back on
// the calendar) in the last day is one row: what it was, and who checked it. Never a stage list, never a count of attempts.
//
// Read straight from his own rows (work_stage and work_item are readable by their owner); continuity_overview is not called here,
// because it marks his questions delivered and this band is not where they are shown. Nothing to read, nothing drawn.

import { useEffect, useState } from "react";

export interface ProofRow { id: string; title: string; facts: string[] }
export interface StageRow { evidence?: string; work_item_id: string; track: string; stage: string; outcome: string; actor_display: string; created_at: string }

/** The newest check of each piece of work's track decides: a later failed check takes the proof away. */
export function proofRows(stages: readonly StageRow[], titles: ReadonlyMap<string, string>): ProofRow[] {
  const newest = new Map<string, StageRow>();
  for (const s of stages) {
    const k = `${s.work_item_id}:${s.track}`;
    const was = newest.get(k);
    if (!was || s.created_at > was.created_at) newest.set(k, s);
  }
  const seen = new Set<string>();
  return [...newest.values()]
    .filter((s) => s.outcome === "reached" && titles.has(s.work_item_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .filter((s) => (seen.has(s.work_item_id) ? false : (seen.add(s.work_item_id), true)))
    .map((s) => ({ id: s.work_item_id, title: titles.get(s.work_item_id)!, facts: [`${s.stage === "read_back" ? "Checked" : "Verified"} by ${s.actor_display}`, ...saveLine(s.evidence)] }));
}

// Only an explicit attestation can name a save. Never quote arbitrary evidence on Home.
function saveLine(evidence?: string): string[] {
  const issue = evidence?.trim().split(/[.\n]/)[0]?.trim().toLowerCase();
  switch (issue) {
    case "duplicate prevented": case "duplicate skipped": case "prevented: duplicate": return ["Stopped a duplicate."];
    case "wrong recipient blocked": case "prevented: wrong recipient": return ["Stopped a message to the wrong recipient."];
    case "stale version blocked": case "prevented: stale version": return ["Caught an outdated version."];
    case "double booking prevented": case "prevented: double booking": return ["Prevented a double booking."];
    default: return [];
  }
}

type Q = PromiseLike<{ data: unknown; error: unknown }>;
interface Table { select(cols: string): { in(col: string, vals: readonly string[]): { gte(col: string, v: string): { order(col: string, o: { ascending: boolean }): { limit(n: number): Q } } } & Q } }
export interface ProofClient { from(table: string): Table }

export const PROOF_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function readProof(client: ProofClient, now: number): Promise<ProofRow[]> {
  const since = new Date(now - PROOF_WINDOW_MS).toISOString();
  const s = await client.from("work_stage").select("work_item_id,track,stage,outcome,actor_display,evidence,created_at")
    .in("stage", ["verified", "read_back"]).gte("created_at", since).order("created_at", { ascending: false }).limit(50);
  if (s.error || !Array.isArray(s.data) || s.data.length === 0) return [];
  const stages = s.data as StageRow[];
  const ids = [...new Set(stages.map((x) => x.work_item_id))];
  const w = await client.from("work_item").select("id,title").in("id", ids);
  if (w.error || !Array.isArray(w.data)) return [];
  return proofRows(stages, new Map((w.data as { id: string; title: string }[]).map((x) => [x.id, x.title])));
}

/** Read once when the page opens. A database without the agent layer answers an error, and the band draws nothing. */
export function useVerifiedWork(client: ProofClient | null): ProofRow[] {
  const [rows, setRows] = useState<ProofRow[]>([]);
  useEffect(() => {
    if (!client) return;
    let on = true;
    readProof(client, Date.now()).then((r) => { if (on) setRows(r); }, () => {});
    return () => { on = false; };
  }, [client]);
  return rows;
}
