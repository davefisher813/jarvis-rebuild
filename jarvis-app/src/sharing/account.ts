import { supabase } from "../auth/supabaseClient";
import { definition, readPackage, type Plan, type Session } from "../gym/coaching";

export type Audience = "coach" | "parent";
export type Package = { plan: Plan; session?: Session };
export type HealthLine = { category: "medication" | "fuel" | "load" | "body" | "sleep"; at: number;
  ate?: boolean; date?: string; side?: "front" | "back"; rpe?: number };
export type Choice = { id: string; body: HealthLine };
export type Entry = { id: string; source: string; sent: string; revision: string; accepted: string | null } &
  ({ kind: "health"; body: HealthLine } | { kind: "plan" | "log" | "draft"; body: Package });
export type Link = { id: string; client: boolean; peer: string | null; ended: string | null; permission: string | null;
  until: string | null; session: string | null; entries: Entry[] };
export type Snapshot = { links: Link[]; choices: Choice[]; code?: string; peer?: string };
export type Command = "list" | "check" | "connect" | "invite" | "publish" | "health" | "disconnect" |
  "withdraw" | "permit" | "stop" | "accept";
export const available = (owner: string) => !!supabase && !!owner;

export async function sharing(owner: string, audience: Audience, command: Command,
  input: object = {}): Promise<Snapshot | null> {
  if (!supabase || !owner) return null;
  try {
    const { data, error } = await supabase.rpc("catalog_share", {
      p_owner: owner, p_kind: audience, p_do: command, p_input: input,
    });
    if (error || data?.ok !== true) return null;
    if (command === "check") return data.peer ? { links: [], choices: [], peer: data.peer } : null;
    if (!Array.isArray(data.links) || !Array.isArray(data.choices)) return null;
    for (const link of data.links) {
      link.entries = link.entries.filter((row: Entry) => {
        if (row.kind === "health") return audience === "parent";
        if (audience !== "coach") return false;
        try {
          row.body = readPackage(JSON.stringify(row.body));
          return row.kind === "plan" ? !row.body.session : !!row.body.session &&
            (row.kind === "log") === !!row.body.session.signed;
        } catch { return false; }
      });
    }
    return data;
  } catch { return null; }
}

export function publication(link: Link, pack: Package) {
  const { plan, session } = pack;
  const kind = !session ? "plan" : session.signed ? "log" : "draft";
  if (!link.peer || link.ended || link.client !== (kind === "log")) return null;
  const row = link.entries.find(e => e.kind === kind && e.source === (session?.id ?? plan.id));
  if (kind === "draft") {
    if (row?.accepted || (link.session && link.session !== session?.id) ||
        !link.entries.some(e => e.kind === "plan" && e.source === plan.id && e.id === link.permission)) return null;
  } else if (row) return null;
  return { link: link.id, peer: link.peer, kind, body: { version: definition, ...pack }, revision: row?.revision };
}
