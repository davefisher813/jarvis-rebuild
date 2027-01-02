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
// WHO CALLS IT. `chat/tools/limits.ts`, through `grantServer` below, and nothing else. This module grants nothing by itself and cannot widen anything: the server answers
// yes only while the owner's own grant is live and under its five.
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

/** The four of them on one grant, as the phone's own count asks for them (chat/tools/limits.ts). Each gives up by itself, so a server that does not answer holds nothing up. */
export interface GrantServer { give(): Promise<OwnerGrant | null>; end(): Promise<boolean>; use(id: string): Promise<UseAnswer | null>; read(): Promise<OwnerGrant[] | null> }
const WAIT_MS = 4_000;
const within = <T,>(p: Promise<T>, or: T): Promise<T> => new Promise((done) => { const t = setTimeout(() => done(or), WAIT_MS); p.then((v) => { clearTimeout(t); done(v); }, () => { clearTimeout(t); done(or); }); });
export const grantServer = (client: RpcClient, k: GrantKey = INBOX_GRANT): GrantServer => ({
  give: () => within(giveGrant(client, k), null), end: () => within(endGrant(client, k), false), use: (id) => within(useGrant(client, id, k), null),
  read: () => within(readGrants(client), null).then((all) => all?.filter((g) => sameGrant(g, k)) ?? null),
});
