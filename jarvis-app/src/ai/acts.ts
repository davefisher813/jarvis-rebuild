import { activityFeed, type FeedRow } from "../substrate/commands/receipts";
import type { RpcClient } from "../substrate/commands/errors";

// WHAT COUNTS TOWARD THE ALLOWANCE (Dave's ruling, relayed 1 January 2027, "Conflict 1: repair (i). The managed-AI allowance counts diary-filed
// acts only (AI Actions plus Copied briefs), and the card says so, so he can recount it from his own record.").
//
// The diary is Activity on the AI Hub: every receipt the server filed. An ACT is one thing that was done and filed there: an AI action that
// finished (the diary's Actions filter, its status Done), or a brief that was copied out to his own assistant (`export_context`). A read, a
// draft, a thing that failed, was cancelled or is still working is not an act. One action is one act however many receipt lines it has.
//
// This module counts nothing of its own. It reads the same feed the Activity page draws and counts what he can count there himself, so the two
// can never disagree. It says when it could not read the whole of the period, and then no number is drawn: a count is a fact or absent.

export interface Acts { actions: number; briefs: number }

const BRIEF = "export_context";
const NOT_AN_ACT = new Set(["read_context", "draft"]);

/** The acts in these diary rows made on or after `since`. Pure. */
export function countActs(rows: readonly FeedRow[], since: string): Acts {
  const from = Date.parse(since), seen = new Set<string>();
  let actions = 0, briefs = 0;
  for (const r of rows) {
    if (r.state !== "confirmed" || NOT_AN_ACT.has(r.kind) || seen.has(r.action_id)) continue;
    if (Number.isFinite(from) && Date.parse(r.occurred_at) < from) continue;
    seen.add(r.action_id);
    if (r.kind === BRIEF) briefs++; else actions++;
  }
  return { actions, briefs };
}

const PAGE = 100, PAGES = 30;

/** Every diary row since `since`, read a page at a time, or null when the diary could not be read to the start of the period. */
export async function readActs(client: RpcClient, since: string): Promise<Acts | null> {
  const from = Date.parse(since), all: FeedRow[] = [];
  let before: string | undefined;
  for (let i = 0; i < PAGES; i++) {
    const r = await activityFeed(client, "global", { limit: PAGE, ...(before ? { before } : {}) });
    if (!r.ok) return null;
    const rows = r.value.rows;
    all.push(...rows);
    const last = rows[rows.length - 1];
    if (rows.length < PAGE || !last || (Number.isFinite(from) && Date.parse(last.occurred_at) < from)) return countActs(all, since);
    if (last.occurred_at === before) return null;
    before = last.occurred_at;
  }
  return null;
}

/** "14 Acts", "1 Act". */
export function actsWords(a: Acts): string {
  const n = a.actions + a.briefs;
  return n === 1 ? "1 Act" : `${n} Acts`;
}
