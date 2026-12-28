// WHERE AN ASSISTANT'S VISITS ARE KEPT (src/substrate/gateway/entry.ts says what one is). One small row per connection in the owner's own settings
// table, by the service key like every other server read here: `agent.entry.v1:<connection>`, holding when each seat was last handed the intake. His
// conversation reads it when he asks who looked at his day (src/chat/flagged.ts); no page reacts to it, and it goes with the account. No migration: the table has been there since the first one.
//
// Written only over exactly what was read (its updated_at, which the database moves on every write), so two calls side by side are one visit.
import type { Visits } from "../src/substrate/gateway/entry";

/** One row by its key: a tenth of a second when all is well, and never what an answer waits for. */
const MS = 1_500;
const KEY = "agent.entry.v1:";
/** Kept by this server between calls, while it lives. */
const HERE = new Map<string, number>();

export interface RestDeps { url: string; service: string; fetch?: typeof fetch; here?: Map<string, number> }

/** One read or write of a table. Null when it did not answer, or not with rows. */
async function rows(d: RestDeps, path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<Record<string, unknown>[] | null> {
  try {
    const res = await (d.fetch ?? fetch)(`${d.url}/rest/v1/${path}`, {
      method: init.method ?? "GET",
      headers: { apikey: d.service, Authorization: `Bearer ${d.service}`, ...(init.body === undefined ? {} : { "content-type": "application/json" }), ...(init.prefer ? { Prefer: init.prefer } : {}) },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      signal: AbortSignal.timeout(MS),
    });
    if (!res.ok) return null;
    const out = (await res.json()) as unknown;
    return Array.isArray(out) ? (out as Record<string, unknown>[]) : null;
  } catch { return null; }
}
const eq = (v: string) => `eq.${encodeURIComponent(v)}`;

export function visitsOf(d: RestDeps): Visits {
  const one = (owner: string, conn: string) => `scalar_setting?owner_id=${eq(owner)}&key=${eq(KEY + conn)}`;
  return {
    here: d.here ?? HERE,
    async read(owner, conn) {
      const got = await rows(d, `${one(owner, conn)}&select=value,updated_at`);
      if (!got) return undefined;
      const row = got[0];
      if (!row) return null;
      const seats = (row.value as { seats?: unknown } | null)?.seats;
      return {
        updated_at: String(row.updated_at ?? ""),
        seats: Object.fromEntries(Object.entries(seats && typeof seats === "object" ? (seats as Record<string, unknown>) : {}).filter((e): e is [string, string] => typeof e[1] === "string" && !Number.isNaN(Date.parse(e[1])))),
      };
    },
    async write(owner, conn, seats, was) {
      const got = was
        ? await rows(d, `${one(owner, conn)}&updated_at=${eq(was.updated_at)}&select=key`, { method: "PATCH", body: { value: { seats } }, prefer: "return=representation" })
        : await rows(d, "scalar_setting?on_conflict=owner_id,key&select=key", { method: "POST", body: { owner_id: owner, key: KEY + conn, value: { seats } }, prefer: "resolution=ignore-duplicates,return=representation" });
      return !got ? "failed" : got.length ? "written" : "beaten";
    },
  };
}

/** The findings this assistant raised in the last few days that he took off his list himself (0093's `dismissed_at`, which no function hands over). */
export async function leftAloneOf(d: RestDeps, owner: string, conn: string, sinceMs: number): Promise<string[] | null> {
  const got = await rows(d, `intake_finding?owner_id=${eq(owner)}&connection_id=${eq(conn)}&disposition=eq.raised&dismissed_at=not.is.null&answered_at=gte.${encodeURIComponent(new Date(sinceMs).toISOString())}&select=key&limit=200`);
  return got ? got.map((r) => String(r.key ?? "")).filter(Boolean) : null;
}
