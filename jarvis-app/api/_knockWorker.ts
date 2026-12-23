// THE KNOCK (migration 0087, Dave's order of 22 December 2026). Postgres calls this, every five seconds and only while a message is owed one;
// it takes the knocks that are due and presses each assistant's own start button. A module, not a route: it lives behind POST /api/agent with
// x-jarvis-worker: knock (the host plan caps the function files).
//
// What a knock carries: one fixed sentence. Never the message, a name, a subject or a permission. What it can never do: decide who is knocked
// or how often (the database does, before anything is sent), or try again after an unclear answer (the provider has no idempotency key, so a
// second press could be a second session). The provider's key is read from the server's environment and never logged, stored or answered.

export const KNOCK_WORKER = "knock";
export const KNOCK_SENTENCE = "You have a message in the Room. Check in.";
/** Dot's own spec (the Room, 22 December 2026): the subject is this and the one-use ID, and the body says nothing. */
export const WAKE_SUBJECT = "HAiGEN-DOT-WAKE";
const FIRE_TIMEOUT_MS = 12_000;
export type KeyName = "claude" | "duet" | "dot";

export interface KnockRow { id: string; kind: string; address: string; key?: string; wake?: string }
export interface KnockOutcome { outcome: "accepted" | "refused" | "unclear"; code: string; session?: string }
export interface KnockDeps {
  rpc(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { code?: string } | null }>;
  fetch: typeof fetch;
  /** Each door's own key, by the name its row carries. Empty is not set up. */
  tokens: Record<KeyName, string>;
  /** The wake email's one dedicated sender and the one mailbox it goes to. Settings, never in the database or an answer. */
  mail: { from: string; to: string };
}

/** Start one Claude session. A plain no is refused (it can be asked again); anything that may have started one is unclear. */
export async function fireClaude(address: string, token: string, doFetch: typeof fetch): Promise<KnockOutcome> {
  if (!token) return { outcome: "refused", code: "NOT_SET_UP" };
  if (!/^trig_[A-Za-z0-9]+$/.test(address)) return { outcome: "refused", code: "BAD_ADDRESS" };
  try {
    const res = await doFetch(`https://api.anthropic.com/v1/claude_code/routines/${address}/fire`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01" },
      body: JSON.stringify({ text: KNOCK_SENTENCE }),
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

/** One wake email: a fixed subject, the one-use ID and nothing else. The provider is given the ID as its idempotency key too, and an answer that
 *  is not a plain yes or no is never sent again. */
export async function sendWake(wake: string, key: string, mail: { from: string; to: string }, doFetch: typeof fetch): Promise<KnockOutcome> {
  if (!key || !mail.from || !mail.to) return { outcome: "refused", code: "NOT_SET_UP" };
  if (!/^[0-9a-f]{32}$/.test(wake)) return { outcome: "refused", code: "BAD_WAKE" };
  try {
    const res = await doFetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": wake },
      body: JSON.stringify({ from: mail.from, to: [mail.to], subject: `${WAKE_SUBJECT} ${wake}`, text: " " }),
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
  const taken = await deps.rpc("room_knock_take", {});
  if (taken.error || !Array.isArray(taken.data)) return { status: 503, body: { error: "Unavailable" } };
  const counts = { accepted: 0, refused: 0, unclear: 0 };
  await Promise.all((taken.data as KnockRow[]).map(async (k) => {
    const out: KnockOutcome = k.kind === "claude_task" ? await fireClaude(k.address, k.key === "duet" ? deps.tokens.duet : deps.tokens.claude, deps.fetch)
      : k.kind === "wake_email" ? await sendWake(k.wake ?? "", deps.tokens.dot, deps.mail, deps.fetch) : { outcome: "refused", code: "NO_SUCH_DOOR" };
    counts[out.outcome]++;
    await deps.rpc("room_knock_settle", { p_knock: k.id, p_outcome: out.outcome, p_code: out.code, p_session: out.session ?? null });
  }));
  return { status: 200, body: counts };
}
