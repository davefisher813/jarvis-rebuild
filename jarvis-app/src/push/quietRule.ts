// HIS QUIET HOURS REACH THE PING THE SERVER SENDS (10/10 item 21, Astra: "Honor quiet hours and an explicit urgent bypass."; 0096).
// The alerts the phone schedules for itself have always read his quiet hours (shared/alertRules.ts). The ping an assistant causes is sent
// by the server, which could not see them. This hands the server the same setting: when, in which time zone, and whether trouble from
// his assistants still rings. Nothing else of his goes with it.
import type { RpcClient } from "../substrate/agentClient";
import type { AlertRules } from "../shared/alertRules";

export interface QuietArgs { p_from: string | null; p_to: string | null; p_tz: string; p_bypass: string[] }
/** His setting as the server takes it. The one kind of server ping he can let through is trouble; a message, a question and a request wait. */
export function quietArgs(rules: AlertRules, zone: string): QuietArgs {
  return { p_from: rules.quiet?.from ?? null, p_to: rules.quiet?.to ?? null, p_tz: zone, p_bypass: rules.quiet && rules.allow.includes("trouble") ? ["trouble"] : [] };
}

/** set: the server holds his hours and its sender reads them. off: he has none. not_live: saved, and the sender is not reading them.
 *  unknown: could not be saved or checked (0096 not applied, or the network). Never a guess. */
export type QuietSync = "set" | "off" | "not_live" | "unknown";
export async function syncQuietRule(client: RpcClient | null, rules: AlertRules, zone: string = Intl.DateTimeFormat().resolvedOptions().timeZone): Promise<QuietSync> {
  if (!client) return "unknown";
  try {
    const { data, error } = await client.rpc("owner_ping_rule_set", { ...quietArgs(rules, zone) });
    const r = data as { ok?: boolean; quiet?: boolean; live?: boolean } | null;
    if (error || !r || r.ok !== true) return "unknown";
    if (r.live !== true) return "not_live";
    return r.quiet ? "set" : "off";
  } catch { return "unknown"; }
}

/** What the Quiet Hours section says when his hours are on, this phone gets pings, and the server is not holding them. */
export const QUIET_NOT_REACHED = "Pings From Your Assistants Still Ring in Quiet Hours";
