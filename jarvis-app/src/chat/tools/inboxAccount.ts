import { supabase } from "../../auth/supabaseClient";

export type DigestLink = { id: string; thread?: string | null; kind?: "chat" | "trouble" | "question" | "request" };
export type Digest = { id: string; day: string; published: boolean; changes: DigestLink[]; issues: DigestLink[];
  incident: "retry" | "missing" | "unread" | null };
type Answer = { ok: true; grant: string | null; ends: number | null; count: number | null; paused: boolean;
  reports: Digest[]; token?: string | null };
export type InboxAction = "add" | "move" | "complete";
export const hasAccount = (owner?: string | null) => !!owner && !!supabase;
export async function inboxAccount(owner: string, op: "read" | "allow" | "revoke" | "reserve" | "release" | "ack",
  id?: string, action?: InboxAction): Promise<Answer | null> {
  if (!supabase || !owner) return null;
  try {
    const { data, error } = await supabase.rpc("catalog_inbox", { p_owner: owner, p_do: op, p_id: id ?? null,
      p_action: action ?? null, p_zone: op === "allow" ? Intl.DateTimeFormat().resolvedOptions().timeZone : null });
    return !error && data?.ok === true && Array.isArray(data.reports) ? data : null;
  } catch { return null; }
}
