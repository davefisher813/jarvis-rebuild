// THE KNOCK (migration 0087, Dave's order of 22 December 2026). Postgres calls this, every five seconds and only while a message is owed one;
// it takes the knocks that are due and presses each assistant's own start button. A module, not a route: it lives behind POST /api/agent with
// x-jarvis-worker: knock (the host plan caps the function files).
//
// What a knock carries: one fixed sentence, and since 0107 (27 December 2026, a door per named agent) the two names on the DOOR'S OWN ROW: who
// the door answers for and the seat its session takes. Both were written when the door was made, both are checked against a plain-name
// shape here, and neither is read from a message. Never the message, who wrote it, a subject or a permission. What it can never do: decide who is knocked
// or how often (the database does, before anything is sent), or try again after an unclear answer (the provider has no idempotency key, so a
// second press could be a second session). The provider's key is read from the server's environment and never logged, stored or answered.

//
// Since 0110 (29 December 2026, the knock for everyone) there are four kinds of door. `claude_task` and `wake_email` as before; `webhook`
// posts the same sentence to an HTTPS address the server holds as a setting (JARVIS_KNOCK_<NAME>_URL, with JARVIS_KNOCK_<NAME>_TOKEN as
// its bearer), and only to a public name: never an address, never a home network, never a redirect; `poll` sends nothing at all, because
// that machine asks for its knock itself (knock.wait). And the sentence says one thing more when the message is a question (`ask`, the
// message's kind from the database, never a word of it): that an answer is owed first and short. The worker also tells the database which
// setting NAMES it holds (never a value), so the Room can say which doors can work.

export const KNOCK_WORKER = "knock";
export const KNOCK_SENTENCE = "You have a message in the Room. Check in.";
/** Said after the sentence when the message is a question (Dave, 27 December 2026: "Response time has got to be under a minute in here for
 *  all"). The answer is timed from the moment the question landed. */
export const ASK_TAIL = "It is a question. Answer it first, in one short line, before anything else.";
/** Dot's own spec (the Room, 22 December 2026): the subject is this and the one-use ID. Since 0110 the body is the knock's fixed sentence. */
export const WAKE_SUBJECT = "HAiGEN-DOT-WAKE";
const FIRE_TIMEOUT_MS = 12_000;
const HOOK_TIMEOUT_MS = 8_000;
/** A door names its start key; the server holds it as the setting JARVIS_KNOCK_<NAME>_TOKEN. "dot" is the wake email's. */
export type KeyName = string;
const PLAIN_NAME = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/;

export interface KnockRow { id: string; kind: string; address: string; key?: string; wake?: string; for?: string; as?: string; ask?: boolean; proof?: boolean }
/** What the woken session is told. With a named door: who the message is for and the seat to take. A name that is not a plain name is not said.
 *  A question adds the one fixed tail. Nothing else is ever said: not the message, not who wrote it. */
export function knockSentence(k: Pick<KnockRow, "for" | "as" | "ask">): string {
  const named = !!k.for && !!k.as && PLAIN_NAME.test(k.for) && PLAIN_NAME.test(k.as);
  const base = named ? `You have a message in the Room for ${k.for}. Check in as ${k.as}.` : KNOCK_SENTENCE;
  return k.ask === true ? `${base} ${ASK_TAIL}` : base;
}
/** Every start key the server holds, by the name a door's row carries: JARVIS_KNOCK_CLAUDE_TOKEN is "claude", JARVIS_KNOCK_DUET_TOKEN is
 *  "duet", JARVIS_KNOCK_P1_TOKEN would be "p1". Read by their shape, so a new door's key needs no change here. Values are never logged or answered. */
export function knockTokens(env: Record<string, string | undefined>): Record<KeyName, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) {
    const m = /^JARVIS_KNOCK_([A-Z][A-Z0-9_]{0,23})_TOKEN$/.exec(k);
    if (m?.[1] && v) out[m[1].toLowerCase()] = v;
  }
  return out;
}
/** Every webhook door's address the server holds, by the name a door's row carries: JARVIS_KNOCK_ALFRED_URL is "alfred". Never logged or answered. */
export function knockUrls(env: Record<string, string | undefined>): Record<KeyName, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) {
    const m = /^JARVIS_KNOCK_([A-Z][A-Z0-9_]{0,23})_URL$/.exec(k);
    if (m?.[1] && v) out[m[1].toLowerCase()] = v;
  }
  return out;
}
export interface KnockOutcome { outcome: "accepted" | "refused" | "unclear"; code: string; session?: string }
export interface KnockDeps {
  rpc(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { code?: string } | null }>;
  fetch: typeof fetch;
  /** Each door's own key, by the name its row carries. Empty is not set up. */
  tokens: Record<KeyName, string>;
  /** The wake email's one dedicated sender and the one mailbox it goes to. Settings, never in the database or an answer. */
  mail: { from: string; to: string };
  /** Each webhook door's address, by the name its row carries. Absent or empty: no webhook door is set up. */
  urls?: Record<KeyName, string>;
  /** The addresses a host name answers with. Handed in by the edge wrapper; absent, only the name itself is checked. */
  lookup?: (host: string) => Promise<string[]>;
}

/** True for an address the open internet can reach: not loopback, not a private or link-local range, not a carrier or test block. */
export function publicAddress(ip: string): boolean {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if ([a, b, Number(v4[3]), Number(v4[4])].some((n) => n > 255)) return false;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)));
  }
  const v6 = ip.toLowerCase();
  if (!/^[0-9a-f:.]+$/.test(v6) || !v6.includes(":")) return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6);
  if (mapped?.[1]) return publicAddress(mapped[1]);
  return !(v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff") || v6.startsWith("::ffff:") || v6.startsWith("64:ff9b:") || v6.startsWith("2001:db8:"));
}

/** The webhook's address, if it is one a knock may be sent to: https, a public host NAME (never an address, never a single word, never a
 *  name kept for a home or inside network), no sign-in in it. Null for anything else. */
export function hookTarget(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  if (!host.includes(".") || host.includes(":") || host.startsWith("[") || /^[0-9.]+$/.test(host) || /^0x/.test(host)) return null;
  if (/(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|test|invalid|example|onion)$/.test(host) || host.endsWith(".home.arpa")) return null;
  return u;
}

/** The addresses a host name answers with, asked of a public resolver over HTTPS (the edge has no resolver of its own to ask). Only the
 *  host's name is sent. Anything but plain answers is an empty list, and an empty list sends nothing. */
export function hostLookup(doFetch: typeof fetch): (host: string) => Promise<string[]> {
  return async (host) => {
    const ask = async (type: "A" | "AAAA"): Promise<string[]> => {
      const res = await doFetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(3_000) });
      if (!res.ok) throw new Error("lookup");
      const body = (await res.json()) as { Status?: number; Answer?: { type?: number; data?: string }[] };
      if (body.Status !== 0) return [];
      return (body.Answer ?? []).filter((a) => (a.type === 1 || a.type === 28) && typeof a.data === "string").map((a) => a.data as string);
    };
    const [a, b] = await Promise.all([ask("A"), ask("AAAA")]);
    return [...a, ...b];
  };
}

/** Start one assistant by its own HTTPS door. The fixed sentence and nothing else; a redirect is a no, never followed. */
export async function fireHook(raw: string, token: string, doFetch: typeof fetch, text: string, lookup?: (host: string) => Promise<string[]>): Promise<KnockOutcome> {
  if (!raw || !token) return { outcome: "refused", code: "NOT_SET_UP" };
  const u = hookTarget(raw);
  if (!u) return { outcome: "refused", code: "BAD_ADDRESS" };
  if (lookup) {
    // Nothing is sent to a name that answers with a private address, or that could not be looked up.
    const ips = await lookup(u.hostname).catch(() => [] as string[]);
    if (!ips.length) return { outcome: "refused", code: "NO_LOOKUP" };
    if (!ips.every(publicAddress)) return { outcome: "refused", code: "BAD_ADDRESS" };
  }
  try {
    const res = await doFetch(u.toString(), {
      method: "POST", redirect: "manual",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(HOOK_TIMEOUT_MS),
    });
    if (res.ok) return { outcome: "accepted", code: String(res.status) };
    if (res.status >= 300 && res.status < 400 || res.type === "opaqueredirect") return { outcome: "refused", code: "REDIRECT" };
    return { outcome: res.status >= 400 && res.status < 500 && res.status !== 408 ? "refused" : "unclear", code: String(res.status) };
  } catch {
    return { outcome: "unclear", code: "NO_ANSWER" };
  }
}

/** WHAT THE WORKER HOLDS, BY NAME (0110). Names of settings and yes or no, never a value: which start keys, which webhook addresses, and
 *  whether the mail sender's three settings are all there. Told when it changes and once an hour, so the Room can say which doors can work.
 *  A database without 0110 answers an error and nothing else changes. */
let told = { sig: "", at: 0 };
export function forgetSetup(): void { told = { sig: "", at: 0 }; }
export function setupOf(deps: Pick<KnockDeps, "tokens" | "urls" | "mail">): { p_keys: string[]; p_urls: string[]; p_mail: boolean } {
  const names = (o: Record<string, string> | undefined) => Object.entries(o ?? {}).filter(([k, v]) => !!v && /^[a-z][a-z0-9_]{0,23}$/.test(k)).map(([k]) => k).sort();
  return { p_keys: names(deps.tokens), p_urls: names(deps.urls), p_mail: !!deps.tokens.dot && !!deps.mail.from && !!deps.mail.to };
}
async function tellSetup(deps: KnockDeps, now: number): Promise<void> {
  const setup = setupOf(deps), sig = JSON.stringify(setup);
  if (sig === told.sig && now - told.at < 3_600_000) return;
  const r = await deps.rpc("room_knock_setup", setup).catch(() => ({ data: null, error: { code: "network" } }));
  if (!r.error) told = { sig, at: now };
}

/** Start one Claude session. A plain no is refused (it can be asked again); anything that may have started one is unclear. */
export async function fireClaude(address: string, token: string, doFetch: typeof fetch, text: string = KNOCK_SENTENCE): Promise<KnockOutcome> {
  if (!token) return { outcome: "refused", code: "NOT_SET_UP" };
  if (!/^trig_[A-Za-z0-9]+$/.test(address)) return { outcome: "refused", code: "BAD_ADDRESS" };
  try {
    const res = await doFetch(`https://api.anthropic.com/v1/claude_code/routines/${address}/fire`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(FIRE_TIMEOUT_MS),
    });
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as { claude_code_session_id?: unknown } | null;
      const id = body?.claude_code_session_id;
      return { outcome: "accepted", code: String(res.status), ...(typeof id === "string" ? { session: id.slice(0, 120) } : {}) };
    }
    return { outcome: res.status >= 400 && res.status < 500 && res.status !== 408 ? "refused" : "unclear", code: String(res.status) };
  } catch {
    return { outcome: "unclear", code: "NO_ANSWER" };
  }
}

/** One wake email: a fixed subject with the one-use ID, and the knock's fixed sentence as its body (never his words, never a key). The provider
 *  is given the ID as its idempotency key too, and an answer that is not a plain yes or no is never sent again. */
export async function sendWake(wake: string, key: string, mail: { from: string; to: string }, doFetch: typeof fetch, text = " "): Promise<KnockOutcome> {
  if (!key || !mail.from || !mail.to) return { outcome: "refused", code: "NOT_SET_UP" };
  if (!/^[0-9a-f]{32}$/.test(wake)) return { outcome: "refused", code: "BAD_WAKE" };
  try {
    const res = await doFetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": wake },
      body: JSON.stringify({ from: mail.from, to: [mail.to], subject: `${WAKE_SUBJECT} ${wake}`, text }),
      signal: AbortSignal.timeout(FIRE_TIMEOUT_MS),
    });
    return { outcome: res.ok ? "accepted" : res.status >= 400 && res.status < 500 && res.status !== 408 ? "refused" : "unclear", code: String(res.status) };
  } catch {
    return { outcome: "unclear", code: "NO_ANSWER" };
  }
}

export async function runKnocks(token: string, deps: KnockDeps): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!token) return { status: 401, body: { error: "Unauthorized" } };
  const ok = await deps.rpc("knock_cron_ok", { p_token: token });
  if (ok.error) return { status: 503, body: { error: "Unavailable" } };
  if (ok.data !== true) return { status: 401, body: { error: "Unauthorized" } };
  const [taken] = await Promise.all([deps.rpc("room_knock_take", {}), tellSetup(deps, Date.now()).catch(() => undefined)]);
  if (taken.error || !Array.isArray(taken.data)) return { status: 503, body: { error: "Unavailable" } };
  const counts = { accepted: 0, refused: 0, unclear: 0 };
  let waiting = 0;
  await Promise.all((taken.data as KnockRow[]).map(async (k) => {
    // A poll door is sent nothing: its own machine asks for the knock (knock.wait), and the database writes the pickup down.
    if (k.kind === "poll") { waiting++; return; }
    const out: KnockOutcome = k.kind === "claude_task" ? await fireClaude(k.address, deps.tokens[k.key || "claude"] ?? "", deps.fetch, knockSentence(k))
      : k.kind === "wake_email" ? await sendWake(k.wake ?? "", deps.tokens.dot ?? "", deps.mail, deps.fetch, knockSentence(k))
      : k.kind === "webhook" ? await fireHook(deps.urls?.[k.key || ""] ?? "", deps.tokens[k.key || ""] ?? "", deps.fetch, knockSentence(k), deps.lookup)
      : { outcome: "refused", code: "NO_SUCH_DOOR" };
    counts[out.outcome]++;
    await deps.rpc("room_knock_settle", { p_knock: k.id, p_outcome: out.outcome, p_code: out.code, p_session: out.session ?? null });
  }));
  return { status: 200, body: waiting ? { ...counts, waiting } : counts };
}
