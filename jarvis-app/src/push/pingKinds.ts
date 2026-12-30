// WHICH OF THE SERVER'S PINGS BUZZ (Settings B, Dave 25 December 2026; migration 0099). His phone is pinged by the server for four things: a
// message to him, a question for him, a request waiting on his OK, and trouble. Each is Buzz or Quiet, and quiet is not lost: the thing is
// on Needs You when he next opens the app. The choice lives with the server, because the server is what sends.
import type { RpcClient } from "../substrate/agentClient";

export type PingKind = "message" | "question" | "request" | "trouble";
export type PingHow = "buzz" | "quiet";
export type PingKinds = Record<PingKind, PingHow>;
export const PING_KINDS: readonly PingKind[] = ["message", "question", "request", "trouble"];

/** His choices, or null while the server is not reading them (0099 not run, or the network): then there is nothing honest to draw. */
export async function readPingKinds(client: RpcClient | null): Promise<PingKinds | null> {
  if (!client) return null;
  try {
    const { data, error } = await client.rpc("owner_ping_kinds", {});
    const r = data as { ok?: boolean; live?: boolean; kinds?: Partial<Record<PingKind, unknown>> } | null;
    if (error || !r || r.ok !== true || r.live !== true) return null;
    return Object.fromEntries(PING_KINDS.map((k) => [k, r.kinds?.[k] === "quiet" ? "quiet" : "buzz"])) as PingKinds;
  } catch { return null; }
}

/** One choice. True only when the server says it holds it and is reading it. */
export async function setPingKind(client: RpcClient | null, kind: PingKind, how: PingHow): Promise<boolean> {
  if (!client) return false;
  try {
    const { data, error } = await client.rpc("owner_ping_kind_set", { p_kind: kind, p_how: how });
    const r = data as { ok?: boolean; live?: boolean } | null;
    return !error && r?.ok === true && r.live === true;
  } catch { return false; }
}
