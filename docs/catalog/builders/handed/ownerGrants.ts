// THE GRANT, HELD FOR THE ACCOUNT (his pick G2, 18 December 2026: "One assistant × account × workspace × action. New workspaces require
// their own grant"; migration 0116).
//
// WHAT WAS FOUND. Every tier and grant in the app is the account's, on the server, but one: the free inbox grant (G3: task adds, moves
// and completions; G4: 30 days; G5: five changes) lives in `chat/tools/limits.ts`, in this phone's storage. Given on one phone it does
// not exist on the other, and each phone counts its own five.
//
// WHAT IS HERE. The server's record of that grant, keyed as the pick says, and the four calls on it. `useGrant` is the one that
// matters: the server counts the five in one place, so two phones cannot each spend five, and a use asked twice is one use.
//
// WHERE THIS FILE IS. It is kept beside builder E's record, outside the app, because nothing in the app may call it yet: the one caller
// is `chat/tools/limits.ts`, which is another seat's, and a module nothing reaches fails `laws/laws.test.ts`. The seat that owns the
// chat moves this file and its test to `jarvis-app/src/grants/` and makes the change written in docs/catalog/builders/E.md ("Handed to
// the chat brain seat"). Until then the grant is each phone's own, exactly as before. This module grants nothing by itself and cannot
// widen anything: the server answers yes only while the owner's own grant is live and under its five.
import type { RpcClient } from "../substrate/agentClient";

/** The one grant the app gives today: HAiGEN itself, in his own space, for inbox tasks. */
export const INBOX_GRANT = { assistant: "haigen", workspace: "personal", action: "inbox_task" } as const;
export interface GrantKey { assistant: string; workspace: string; action: string }
export interface OwnerGrant extends GrantKey { until: number; live: boolean; left: number; uses: number; ended: boolean; revision: number }
export type UseAnswer = { allowed: boolean; why: "live" | "again" | "none" | "ended" | "expired" | "spent"; grant: OwnerGrant | null };

const WHY: readonly string[] = ["live", "again", "none", "ended", "expired", "spent"];
function grantOf(v: unknown): OwnerGrant | null {
  const g = v as Record<string, unknown> | null;
  const until = typeof g?.until === "string" ? Date.parse(g.until) : NaN;
  if (!g || typeof g.assistant !== "string" || typeof g.workspace !== "string" || typeof g.action !== "string" || !Number.isFinite(until)
    || typeof g.left !== "number" || typeof g.uses !== "number" || typeof g.revision !== "number") return null;
  return { assistant: g.assistant, workspace: g.workspace, action: g.action, until, live: g.live === true, left: g.live === true ? Math.max(0, g.left) : 0, uses: g.uses, ended: g.ended === true, revision: g.revision };
}
const ask = async (client: RpcClient, fn: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
  try { const { data, error } = await client.rpc(fn, args); const d = data as Record<string, unknown> | null; return !error && d && d.ok === true ? d : null; } catch { return null; }
};
const args = (k: GrantKey) => ({ p_assistant: k.assistant, p_workspace: k.workspace, p_action: k.action });

/** Every grant of his. Null: the server has no 0116, or it could not be read. Null is never "no grants": a caller that cannot read asks him. */
export async function readGrants(client: RpcClient): Promise<OwnerGrant[] | null> {
  const d = await ask(client, "grant_read", {});
  return d && Array.isArray(d.grants) ? d.grants.flatMap((g) => { const x = grantOf(g); return x ? [x] : []; }) : null;
}
export const sameGrant = (a: GrantKey, b: GrantKey): boolean => a.assistant === b.assistant && a.workspace === b.workspace && a.action === b.action;
/** He gives it, by his own tap: 30 days, five changes, counted from nothing. */
export async function giveGrant(client: RpcClient, k: GrantKey = INBOX_GRANT): Promise<OwnerGrant | null> { return grantOf((await ask(client, "grant_give", args(k)))?.grant); }
/** He takes it back. True when the server took it. */
export async function endGrant(client: RpcClient, k: GrantKey = INBOX_GRANT): Promise<boolean> { return (await ask(client, "grant_end", args(k))) !== null; }
/** One change under the grant. `use` names this one change, so a reply that was lost can be asked again and is still one use. Null:
 *  the server could not say. NULL IS NOT YES: a caller treats it as no grant, and asks him. */
export async function useGrant(client: RpcClient, use: string, k: GrantKey = INBOX_GRANT): Promise<UseAnswer | null> {
  const d = await ask(client, "grant_use", { ...args(k), p_use: use });
  if (!d || typeof d.allowed !== "boolean" || typeof d.why !== "string" || !WHY.includes(d.why)) return null;
  return { allowed: d.allowed, why: d.why as UseAnswer["why"], grant: grantOf(d.grant) };
}
/** May this change go without asking? Only on the server's plain yes. */
export const allowed = (a: UseAnswer | null): boolean => a?.allowed === true;
