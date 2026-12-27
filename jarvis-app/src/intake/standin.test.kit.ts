// THE DATABASE BEHIND THE ASSISTANTS' DOOR, STOOD IN FOR (tests only). His records, the intake's reading and answering (0093's intake_rows,
// intake_answer, intake_digest and intake_digest_dismiss, rule for rule: which answers stand, who holds one, what brings one back), the one row a visit
// is kept in, and the few functions every call goes through. The SQL itself is proven on real Postgres in jarvis-core/supabase/tests/intake.sh; this is
// here so the real edge function (api/agent.ts) and his real conversation can be run against one another, both sides of it, with nothing else pretended.
//
// The clock is Date.now(): a test that moves time moves both sides.

export interface Rec { id: string; type: "task" | "event" | "waiting"; data: Record<string, unknown>; at: number }
interface Finding { key: string; rev: string; conn: string; by: string; disposition: string; reason: string | null; until: string | null; expires: string | null; answered: string; dismissed: string | null }
export interface Seat { id: string; name: string; token: string; day?: "free" | "never"; read?: "free" | "never" }
type Args = Record<string, unknown>;

const OWNER = "00000000-0000-4000-8000-00000000000a";
const iso = (ms: number) => new Date(ms).toISOString();
const pick = (d: Record<string, unknown> | undefined, keys: string[]) => Object.fromEntries(keys.filter((k) => d && k in d).map((k) => [k, d![k]]));
const KEY = /^(task|reminder|event|waiting|question|request|flag):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$|^clash:[0-9a-f-]{36}\+[0-9a-f-]{36}$/;
/** 0093, intake_data: what of a record leaves, and nothing else. */
const HANDED: Record<string, (d: Record<string, unknown>) => Record<string, unknown>> = {
  task: (d) => pick(d, ["text", "due", "recurrence", "lastDone", "category", "projectId", "priority", "slips"]),
  reminder: (d) => ({ ...pick(d, ["text", "category", "done"]), reminder: pick(d.reminder as Record<string, unknown>, ["time", "days", "lastDone", "snoozedTo", "snoozeDate", "scheduleKind", "startDate", "repeat", "paused", "skippedDates", "movedTimes", "extraDates", "tz"]) }),
  event: (d) => pick(d, ["title", "date", "start", "end", "category", "recurrence", "until", "days", "interval", "exdates", "location", "travelMin", "bufferMin", "zone"]),
  waiting: (d) => pick(d, ["title", "waitingFor", "counterpartyDisplay", "startedAt", "followUpOn"]),
};

export function standIn(o: { seats?: Seat[]; timezone?: string | null } = {}) {
  const seats: Seat[] = o.seats ?? [{ id: "60000000-0000-4000-8000-0000000000d0", name: "Dot", token: "jarvis_agent_" + "d".repeat(43) }, { id: "60000000-0000-4000-8000-0000000000c1", name: "Claude", token: "jarvis_agent_" + "c".repeat(43) }];
  const recs = new Map<string, Rec>(), findings = new Map<string, Finding>(), settings = new Map<string, { value: unknown; updated_at: string }>();
  const waiting: { id: string; kind: "question" | "request" | "flag"; title: string; at: number }[] = [];
  const calls: { path: string; args: Args }[] = [];
  /** Names of functions that do not answer (a 500), or never do. */
  const down = new Set<string>(), hung = new Set<string>();
  const room: { id: string; from: string; body: string; at: string }[] = [], posts: Args[] = [];
  let timezone: string | null = o.timezone === undefined ? "America/New_York" : o.timezone, n = 0, tick = 0;
  const hashes = new Map<string, Seat>();
  const hashOf = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const seat = (id: unknown) => seats.find((s) => s.id === id);
  const live = (f: Finding) => (f.disposition === "looking" ? !!f.expires && Date.parse(f.expires) > Date.now() : f.disposition === "later" ? !!f.until && Date.parse(f.until) > Date.now() : true);
  const holds = (f: Finding) => f.disposition !== "not_mine" && f.disposition !== "unavailable" && live(f);
  const micros = (ms: number) => String(Math.round(ms) * 1000);
  const open = (r: Rec) => (r.type === "task" ? !r.data.bill && (!!r.data.reminder || r.data.done !== true) : r.type === "waiting" ? (r.data.status ?? "open") === "open" : true);

  const fns: Record<string, (a: Args) => unknown | Promise<unknown>> = {
    agent_resolve_token: async (a) => {
      for (const s of seats) hashes.set(await hashOf(s.token), s);
      const s = hashes.get(String(a.p_token_hash));
      return s ? { connection_id: s.id, owner_id: OWNER, status: "connected", mode: "help_me", verified_capabilities: ["read_context", "propose"], auth_epoch: 1, display_name: s.name } : null;
    },
    agent_rate_take: () => true,
    agent_hub_tier: (a) => ({ tier: a.p_action === "read" ? seat(a.p_connection)?.read ?? "free" : "free" }),
    access_denied_record: () => null,
    continuity_checkin: (a) => ({ agent: seat(a.p_connection)?.name, room: [], inbox: {}, policy: {} }),
    continuity_board: () => ({ items: [] }),
    continuity_room_deliver: () => ({ messages: [] }),
    continuity_room_seen: () => null,
    continuity_room_post_seat: (a) => { posts.push(a); return { id: `m${posts.length}`, body: a.p_body }; },
    intake_rows: (a) => {
      const s = seat(a.p_connection);
      if ((s?.read ?? "free") !== "free") return { blocked: "read" };
      if ((s?.day ?? "free") !== "free") return { blocked: "day" };
      const items = [...recs.values()].filter(open).sort((x, y) => y.at - x.at).map((r) => {
        const type = r.type === "task" && r.data.reminder ? "reminder" : r.type;
        return { id: r.id, type, rev: micros(r.at), updated_at: iso(r.at), data: HANDED[type]!(r.data) };
      });
      return { version: 1, as_of: iso(Date.now()), timezone, zone_from: timezone ? "owner" : null, items: items.slice(0, 1500), more: items.length > 1500,
        waiting: waiting.map((w) => ({ key: `${w.kind}:${w.id}`, kind: w.kind, rev: micros(w.at), at: iso(w.at), title: w.title })),
        answers: [...findings.values()].filter(live).map((f) => ({ key: f.key, rev: f.rev, disposition: f.disposition, by: f.by, mine: f.conn === a.p_connection, until: f.until, expires_at: f.expires, answered_at: f.answered })), section: [] };
    },
    intake_answer: (a) => {
      const s = seat(a.p_connection), key = String(a.p_key), rev = String(a.p_rev), how = String(a.p_disposition), why = a.p_reason == null ? null : String(a.p_reason).trim() || null;
      const bad = (detail: string) => ({ error: "INVALID_PAYLOAD", detail });
      if (!s || (s.read ?? "free") !== "free" || (s.day ?? "free") !== "free") return { error: "POLICY_NEVER" };
      if (!KEY.test(key)) return bad("key");
      if (!/^[!-~]{1,128}$/.test(rev)) return bad("rev");
      if ((why ?? "").length > 200 || (!why && (how === "no_action" || how === "unavailable"))) return bad("reason");
      const until = how === "later" ? Date.parse(String(a.p_until)) : NaN;
      if (how === "later" && !(until > Date.now() && until <= Date.now() + 30 * 86_400_000)) return bad("until");
      const f = findings.get(key), fresh = !f || f.rev !== rev;
      if (f && f.rev === rev && f.conn !== s.id && holds(f)) return { ok: false, held_by: f.by, disposition: f.disposition };
      const same = !fresh && f.conn === s.id && f.disposition === how, again = fresh || (how === "raised" && f.disposition !== "raised");
      findings.set(key, { key, rev, conn: s.id, by: s.name, disposition: how, reason: why, until: how === "later" ? iso(until) : null, expires: how === "looking" ? iso(Date.now() + 30 * 60_000) : null, answered: same ? f.answered : iso(Date.now()), dismissed: again ? null : f.dismissed });
      return { ok: true, key, disposition: how };
    },
    intake_section_set: () => ({ ok: true, lines: 1 }),
    // HIS SIDE.
    intake_digest: () => {
      const all = [...findings.values()].filter((f) => f.disposition === "raised" && !f.dismissed).sort((x, y) => x.answered.localeCompare(y.answered) || x.key.localeCompare(y.key));
      return { raised: all.slice(0, 50).map((f) => ({ key: f.key, rev: f.rev, by: f.by, reason: f.reason, at: f.answered })), more: all.length > 50, sections: [], grants: seats.map((s) => ({ connection: s.id, name: s.name, day: s.day ?? "free" })) };
    },
    intake_digest_dismiss: (a) => {
      const f = findings.get(String(a.p_key));
      if (!f || f.disposition !== "raised" || (a.p_rev != null && f.rev !== a.p_rev)) return { ok: false, error: "NOT_FOUND" };
      f.dismissed ??= iso(Date.now());
      return { ok: true };
    },
  };
  /** The tables a visit and a dismissal are read from, as PostgREST answers. */
  const table = (method: string, url: URL, init?: RequestInit): Response => {
    const q = (k: string) => (url.searchParams.get(k) ?? "").replace(/^(eq|gte|not\.is)\./, ""), name = url.pathname.split("/").at(-1)!, answer = (rows: unknown[], status = 200) => new Response(JSON.stringify(rows), { status });
    if (name === "intake_finding") return answer([...findings.values()].filter((f) => f.conn === q("connection_id") && f.disposition === q("disposition") && f.dismissed && f.answered >= q("answered_at")).map((f) => ({ key: f.key })));
    if (name !== "scalar_setting") return new Response("{}", { status: 404 });
    const sent = init?.body ? (JSON.parse(String(init.body)) as Args) : {}, key = method === "POST" ? String(sent.key) : q("key"), had = settings.get(key);
    if (method === "GET") return answer(had ? [had] : []);
    if (method === "PATCH" && (!had || had.updated_at !== q("updated_at"))) return answer([]);
    if (method === "POST" && had) return answer([]);
    settings.set(key, { value: sent.value, updated_at: `2030-01-01T00:00:00.${String(++tick).padStart(6, "0")}+00:00` });
    return answer([{ key }]);
  };
  const run = async (fn: string, args: Args): Promise<{ data: unknown; error: { code: string; message: string } | null }> => {
    calls.push({ path: fn, args });
    if (hung.has(fn)) return new Promise(() => undefined);
    if (down.has(fn)) return { data: null, error: { code: "500", message: "down" } };
    return { data: fns[fn] ? await fns[fn]!(args) : { ok: true }, error: null };
  };
  const fetchLike = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input)), fn = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)$/)?.[1], cut = init?.signal;
    const wait = <T,>(p: Promise<T>): Promise<T> => (cut ? Promise.race([p, new Promise<never>((_, no) => cut.addEventListener("abort", () => no(new DOMException("timed out", "TimeoutError"))))]) : p);
    if (fn) { const r = await wait(run(fn, JSON.parse(String(init?.body ?? "{}")) as Args)); return new Response(JSON.stringify(r.data), { status: r.error ? 500 : 200 }); }
    const name = url.pathname.split("/").at(-1)!;
    calls.push({ path: `${init?.method ?? "GET"} ${name}`, args: Object.fromEntries(url.searchParams) });
    if (hung.has(name)) return wait(new Promise<Response>(() => undefined));
    if (down.has(name)) return new Response("{}", { status: 500 });
    return table(init?.method ?? "GET", url, init);
  };
  return {
    OWNER, seats, recs, findings, settings, waiting, calls, down, hung, room, posts, run, fetch: fetchLike as typeof fetch,
    /** Dave's phone, as the app's own client asks. */
    client: { rpc: run },
    zone: (z: string | null) => { timezone = z; },
    put(type: Rec["type"], data: Record<string, unknown>, daysAgo = 1, id = `10000000-0000-4000-8000-${String(++n).padStart(12, "0")}`): Rec { const r = { id, type, data, at: Date.now() - daysAgo * 86_400_000 }; recs.set(id, r); return r; },
    /** A change of his: the record moves, and so does its revision. */
    edit(id: string, patch: Record<string, unknown>) { const r = recs.get(id)!; r.data = { ...r.data, ...patch }; r.at = Math.max(Date.now(), r.at + 1); },
    remove(id: string) { recs.delete(id); },
  };
}
export type StandIn = ReturnType<typeof standIn>;
