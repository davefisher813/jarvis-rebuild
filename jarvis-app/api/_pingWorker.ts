// DAVE'S PING (migration 0092; Dave, 24 December 2026: "The ping system has to be flawless though. We really, really have to focus on that.").
// The database says a ping is owed the moment something lands for him and calls this at once (ops/owner_ping_cron.sql), and again every five
// seconds while one is still owed. This takes what is due, sends each to his devices, and writes down what each push service answered.
// A module, not a route: POST /api/agent with x-jarvis-worker: ping (the host plan caps the function files).
//
// Honest words: "sent" is the push service saying yes. Only the phone's own receipt is arrival: the service worker posts it back to
// POST /api/agent?got=<ping>&k=<key> the moment the alert is on the screen, and the database stamps the time. Nothing here stores a word of a
// message; the words are read at send time and sealed to the one device.
//
// THE EXACT THING (27 December 2026, line 27 of his list: a notification opens the exact thing). The ledger row has always held what a ping
// is owed for (`owner_ping.source_id`), and the take handed over only the place. So the ids of what was just taken are read from the
// ledger (`sources`, ids only, the server's own key) and each alert's address carries its own: the message, the question, the request or
// the flag (src/push/pingTarget.ts). It needs no migration. A read that fails, or is slow, changes nothing else: the alert goes out with
// the place it always had, on time.

import { sendPush, receiptKey, type Vapid, type Device } from "../src/push/webPushSend";
import { exactUrl } from "../src/push/pingTarget";

export const PING_WORKER = "ping";

export interface PingDevice extends Device { id: string }
export interface PingRow { id: string; owner: string; kind: string; title: string; body: string; tag: string; url: string; devices: PingDevice[] }
export interface PingDeps {
  rpc(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { code?: string } | null }>;
  /** What each of these pings is owed for: ping id to source id, from the ledger. Absent or failing, every alert opens its place. */
  sources?(pings: string[]): Promise<Record<string, string>>;
  fetch: typeof fetch;
  vapid: Vapid;
  /** Keys the receipt. The server's own secret, never sent anywhere: only a short signature of the ping's id rides in the push. */
  secret: string;
  now(): number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The read behind `sources`: this app's own ledger, ids only, with the server's own key (owner_ping is service only, 0092). Its limit is
 *  short on purpose: an alert is never held for it. Anything but a clean answer is no ids, and every alert opens its place. */
const SOURCES_MS = 2500;
export function ledgerSources(base: string, key: string, doFetch: typeof fetch): (pings: string[]) => Promise<Record<string, string>> {
  return async (pings) => {
    const ids = pings.filter((p) => UUID.test(p));
    if (!ids.length || !base || !key) return {};
    const res = await doFetch(`${base}/rest/v1/owner_ping?select=id,source_id&id=in.(${ids.join(",")})`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(SOURCES_MS) });
    if (!res.ok) return {};
    const rows: unknown = await res.json();
    const out: Record<string, string> = {};
    for (const r of Array.isArray(rows) ? (rows as { id?: unknown; source_id?: unknown }[]) : []) {
      if (r && typeof r.id === "string" && typeof r.source_id === "string") out[r.id] = r.source_id;
    }
    return out;
  };
}

export async function runPings(token: string, deps: PingDeps): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!token) return { status: 401, body: { error: "Unauthorized" } };
  const ok = await deps.rpc("knock_cron_ok", { p_token: token });
  if (ok.error) return { status: 503, body: { error: "Unavailable" } };
  if (ok.data !== true) return { status: 401, body: { error: "Unauthorized" } };
  const taken = await deps.rpc("owner_ping_take", {});
  if (taken.error || !Array.isArray(taken.data)) return { status: 503, body: { error: "Unavailable" } };
  const counts = { sent: 0, failed: 0, devices: 0, gone: 0 };
  const ready = !!(deps.vapid.publicKey && deps.vapid.privateKey && deps.secret);
  const rows = taken.data as PingRow[];
  // Only real ping ids are asked about, and only when something will be sent. Never a reason to hold or fail a ping.
  const ids = ready ? rows.map((p) => p.id).filter((id) => UUID.test(id)) : [];
  const source: Record<string, string> = ids.length && deps.sources ? await deps.sources(ids).catch(() => ({})) : {};
  await Promise.all(rows.map(async (p) => {
    if (!ready) {
      counts.failed++;
      await deps.rpc("owner_ping_settle", { p_ping: p.id, p_outcome: "failed", p_code: "NOT_SET_UP", p_devices: 0 });
      return;
    }
    const k = await receiptKey(deps.secret, p.id);
    const payload = { title: p.title, body: p.body, tag: p.tag, url: exactUrl(p.url, p.kind, source[p.id]), ping: p.id, k };
    const results = await Promise.all((p.devices ?? []).map(async (d) => {
      const r = await sendPush(d, payload, deps.vapid, deps.fetch, deps.now());
      await deps.rpc("push_device_result", { p_device: d.id, p_ok: r.ok, p_gone: r.gone });
      return r;
    }));
    const good = results.filter((r) => r.ok).length;
    counts.devices += good;
    counts.gone += results.filter((r) => r.gone).length;
    if (good > 0) {
      counts.sent++;
      await deps.rpc("owner_ping_settle", { p_ping: p.id, p_outcome: "sent", p_code: null, p_devices: good });
    } else {
      counts.failed++;
      await deps.rpc("owner_ping_settle", { p_ping: p.id, p_outcome: "failed", p_code: results[0]?.code ?? "NO_DEVICE", p_devices: 0 });
    }
  }));
  return { status: 200, body: counts };
}

/** The phone's receipt. No sign-in rides on it: the key is a signature of that one ping's id, so it proves the push was opened by a device it
 *  was sealed to and says nothing else. A wrong key and an unknown ping answer the same. */
export async function takeReceipt(ping: string, key: string, opened: boolean, deps: Pick<PingDeps, "rpc" | "secret">): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!UUID.test(ping) || !key || !deps.secret) return { status: 404, body: { ok: false } };
  const want = await receiptKey(deps.secret, ping);
  let diff = want.length ^ key.length;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (key.charCodeAt(i) || 0);
  if (diff !== 0) return { status: 404, body: { ok: false } };
  const r = await deps.rpc("owner_ping_got", { p_ping: ping, p_opened: opened });
  if (r.error) return { status: 503, body: { ok: false } };
  return { status: 200, body: { ok: true } };
}
