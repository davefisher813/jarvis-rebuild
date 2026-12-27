// Vercel Edge function: the ONLY place that calls Anthropic. The API key stays
// server-side (set ANTHROPIC_API_KEY in Vercel). Requires a signed-in user,
// enforces the cost bounds below, then forwards the request.
//
// READ THIS BEFORE TRUSTING THE CAPS: bounds 1 and 2 are enforced only when
// SUPABASE_SERVICE_ROLE_KEY is set. Without it the whole rate-limit block is
// skipped and this endpoint serves an authenticated user an UNLIMITED number
// of Anthropic calls. The size caps still apply, so a request cannot be large,
// but nothing stops it being frequent. That is a config gap, not a code one,
// and it used to fail silently; it now shouts into the Vercel logs on every
// request. UP-LAUNCH-04 (2026-09-05) revisited the tradeoff the line below
// used to describe: with strangers on the app a deploy that cannot count
// refuses to serve, because uncapped now means every user at once against one
// key. AI_REQUIRE_LIMITS=0 restores the old behaviour for local development.
//
// The bounds:
//   1. per-user hourly cap   (AI_RATE_PER_HOUR, default 120)
//   2. global daily ceiling  (AI_GLOBAL_PER_DAY, default 2000) - the kill switch
//   3. input size cap        (AI_MAX_INPUT_BYTES, default 32768) + output cap
// Usage is logged BEFORE the upstream call so a failed or concurrent call can
// never slip under the counter (the old version logged after, which under-counted).
export const config = { runtime: "edge" };

import { aiCallAllowed, effectiveLevel, refusalCode, refusalMessage, adminAiAllowed, ADMIN_AI_CODE, ADMIN_AI_MESSAGE, AI_PIN_KEYS, SEE_KEYS, closedRead, closedIn, readOffMessage, readsOf, READS_MOVED, DEFAULT_AI_LEVEL, type AIControlState, type AIPinKey, type AIReads, type ReadFields, type SeeKey } from "../src/ai/aiGate";
import { classifyUpstream, outageCode, providerWords, retryableCode, type ProviderFailure } from "../src/ai/providerFailure";
import { schemaOk, toolPayload, extractText } from "../src/ai/structured";
import { wireTools } from "../src/chat/tools/registry";
import { shapeReply, toolBlockOk, utf8Bytes } from "../src/chat/tools/wire";
import { tokenRow, withoutCacheCounts } from "../src/ai/tokenLog";
import { systemPayload } from "../src/ai/systemPrompt";
import {
  PRICE_VERSION, actualCostMicrousd, budgetMessage, maxCostMicrousd, multiplierPermille,
  type BudgetErrorCode,
} from "../src/ai/aiBudget";
import { TRANSCRIBE_HEADER, TRANSCRIBE_LIVE } from "../src/speech/wire";
import { liveRequest, transcribeRequest } from "./_transcribe";
import { capEnforced, markDispatched, releaseBudget, requestHash, reserveBudget, settleBudget } from "./_aiBudget";
import { streamAnswer } from "./_aiStream";

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MODEL = process.env.AI_MODEL || "claude-sonnet-4-6";
// Routing (Email 2): words that go out in the USER'S voice earn the strongest
// model; classification and extraction stay on the default. Unset, both tiers
// are the same model, so this costs nothing until AI_MODEL_WRITE is set.
const WRITE_MODEL = process.env.AI_MODEL_WRITE || MODEL;
// Not raised for a long answer: this function answers only when the whole reply is in, and the edge gives it about 25 s to begin. The app
// asks for the rest in further calls (chat/tools/turn.ts). A reply that streams (below) begins at once, and keeps the same ceiling: the
// hold is sized by it.
const MAX_TOKENS = 1024;

/** What the platform hands a function beside the request: a way to keep work alive past a reply nobody is reading any more. */
interface Platform { waitUntil?(work: Promise<unknown>): void }

export default async function handler(req: Request, platform?: Platform): Promise<Response> {
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }
  const key = process.env.ANTHROPIC_API_KEY;
  // THE SPEECH BOX (2026-10-27): a recording is the same door with one header, answered by api/_transcribe.ts. It needs no Anthropic
  // key (its own provider key is checked there), so the check below is for every other call.
  const voice = req.headers.get(TRANSCRIBE_HEADER);
  const speech = voice === "1" || voice === TRANSCRIBE_LIVE;
  if (!key && !speech) return json({ error: "AI not configured on the server" }, 500);

  // Require a Supabase session token, and verify it against Supabase.
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const supaUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supaAnon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!token || !supaUrl || !supaAnon) return json({ error: "Unauthorized" }, 401);
  const who = await fetch(`${supaUrl}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: supaAnon },
  });
  if (!who.ok) return json({ error: "Unauthorized" }, 401);
  const me = (await who.json()) as { id?: string; app_metadata?: unknown };
  if (!me.id) return json({ error: "Unauthorized" }, 401);

  // THE ADMIN SWITCH (Dave 2026-09-30). app_metadata comes back on the very
  // call that verified the token, read fresh from the auth database, so this
  // costs no extra lookup and a flip by the admin bites on the next request.
  // It is checked before the body is read, before the stored profile, before
  // any counting or budget: a blocked account reaches nothing. app_metadata is
  // writable only with the service key, so the account's own user (or a
  // hostile client) cannot clear it, unlike everything in the profile below.
  if (!adminAiAllowed(me.app_metadata)) return json({ error: ADMIN_AI_MESSAGE, code: ADMIN_AI_CODE }, 403);
  // The same header with another value asks for a live session's short secret (the words on the screen while he talks): same door, same gates.
  if (voice === TRANSCRIBE_LIVE) return liveRequest(req, { supaUrl, supaAnon, token, userId: me.id });
  if (speech) return transcribeRequest(req, { supaUrl, supaAnon, token, userId: me.id });
  if (!key) return json({ error: "AI not configured on the server" }, 500); // narrows the type; the speech branch has already returned

  // Parse and size-check the input BEFORE any counting or upstream work.
  // Two size regimes: plain text requests keep the tight cap; a request
  // carrying exactly one bounded image (Brain doc photo reading) is allowed a
  // larger envelope. The absolute ceiling below bounds parse work either way.
  const raw = await req.text();
  const maxInput = parseInt(process.env.AI_MAX_INPUT_BYTES || "32768", 10);
  const maxVision = parseInt(process.env.AI_MAX_VISION_BYTES || "600000", 10);
  // A tool turn carries the tool results of its earlier steps, and a message of his up to 100,000 characters
  // (chat/readLine FIT_TOOLS), so it gets a larger envelope than a plain question. Counted in BYTES; maxVision above still bounds it.
  const maxToolInput = parseInt(process.env.AI_MAX_TOOL_INPUT_BYTES || "400000", 10);
  if (raw.length > maxVision) return json({ error: "Request too large" }, 413);
  let body: { messages?: unknown; system?: unknown; tier?: unknown; kind?: unknown; background?: unknown; schema?: unknown; tools?: unknown; pin?: unknown; reads?: unknown; closed?: unknown; requestId?: unknown; stream?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  // Structured outputs (item 12): a caller-supplied JSON schema turns the
  // upstream request into a forced tool call, so the reply is valid JSON by
  // construction. A malformed schema is a client bug and gets a loud 400, not
  // a silent fall back to prose the caller will then fail to parse.
  if (body.schema !== undefined && !schemaOk(body.schema)) {
    return json({ error: "Bad schema" }, 400);
  }
  // THE TOOLS (chat box order, 2026-10-24). The caller names tools; it never defines one. Each name is looked up in the registry here
  // (src/chat/tools/registry.ts) and the definition attached by this function, so no body can put a tool of its own in front of the
  // model. A name the registry does not know, a repeat, or a list that is not short refuses the whole request. A forced structured
  // call and a tool menu are different requests and are not mixed.
  const toolList = body.tools === undefined ? null : wireTools(body.tools);
  if (body.tools !== undefined && !toolList) return json({ error: "Bad tools" }, 400);
  if (toolList && body.schema !== undefined) return json({ error: "Bad request" }, 400);
  // AS IT IS WRITTEN (line 19 of his list of 26 December 2026): a caller may ask for the answer's words as they come. Only a plain or a
  // tool call can; a forced structured call is one JSON value and is never sent in pieces. A caller that does not ask gets exactly the
  // reply it always got, and every gate, count and hold below is made the same way whichever was asked for.
  const streaming = body.stream === true && body.schema === undefined;
  const allowedTools = new Set((toolList ?? []).map((t) => t.name));
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) return json({ error: "No messages" }, 400);
  if (!visionShapeOk(messages, allowedTools)) return json({ error: "Bad request" }, 400);
  if (countImages(messages) === 0 && (toolList ? utf8Bytes(raw) > maxToolInput : raw.length > maxInput)) return json({ error: "Request too large" }, 413);
  // What the call says it is. kind feeds What Ran (a short slug, bounded and
  // cleaned here because clients lie); background marks anything the user did
  // not just ask for, which is what AI Control gates hardest.
  const kind = typeof body.kind === "string" ? body.kind.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32) : "";
  const background = body.background === true;
  // UP-PLAT-03 (2026-09-06): which per-feature pin this call rides under.
  // Sanitised against the gate's own list rather than trusted: a made-up pin
  // name is simply no pin, which falls back to the master level. Clients lie,
  // same rule as kind above.
  const pin: AIPinKey | undefined = AI_PIN_KEYS.includes(body.pin as AIPinKey) ? (body.pin as AIPinKey) : undefined;

  // What this call is about, cleaned against the gate's own list like the pin above: a made-up name is no name.
  const wants: SeeKey[] = Array.isArray(body.reads) ? SEE_KEYS.filter((k) => (body.reads as unknown[]).includes(k)) : [];

  // AI CONTROL, SERVER SIDE (addendum item 21). The stored profile is the
  // authority, read with the CALLER'S token under RLS, so this works with or
  // without a service key and can only ever see the caller's own record. A
  // client bug (or a hostile client) cannot spend AI the user turned off,
  // because the refusal happens here, before admission and before counting.
  // If the profile cannot be read the default level applies (draft): taking
  // AI down on a transient read failure would hurt more than it protects,
  // and Off is enforced the moment the read succeeds again.
  //
  // UP-PLAT-03 (2026-09-06): the whole `ai` object, not just `level`. The pins
  // were stored on this very row and read by the client only, so "Email
  // Drafts: Off" was a promise the server never kept: a stale build, a
  // background job or a bug could still send that user's mail to the model.
  // effectiveLevel is the same pure function the client uses, so both sides
  // resolve a pin identically and there is one answer to argue with.
  let aiLevel = DEFAULT_AI_LEVEL;
  // The switches on What It Sees, or null when the profile could not be read. Asked twice, because a wrong guess here is not about spend.
  let reads: AIReads | null = null;
  for (let go = 0; go < 2 && !reads; go++) try {
    const pr = await fetch(
      `${supaUrl}/rest/v1/item?entity_type=eq.profile&select=data&order=updated_at.desc&limit=1`,
      { headers: { apikey: supaAnon, Authorization: `Bearer ${token}` } },
    );
    if (pr.ok) {
      const rows = (await pr.json()) as { data?: { ai?: AIControlState } & ReadFields }[];
      aiLevel = effectiveLevel(rows[0]?.data?.ai, pin);
      reads = readsOf(rows[0]?.data);
    }
  } catch { /* default level applies; see above */ }
  if (!aiCallAllowed(aiLevel, background)) {
    // The code travels beside the sentence (aiGate.refusalCode) so the app can tell "AI is off" from "the provider failed".
    return json({ error: refusalMessage(aiLevel, background), code: refusalCode(aiLevel, background) }, 403);
  }

  // WHAT IT SEES, SERVER SIDE: a phone that has not heard he closed his email (or a bug) is refused here, before anything is spent.
  // With the switches unread, a call about his things waits: nothing is sent on a guess.
  if (!reads && wants.length > 0) return json({ error: "AI is temporarily unavailable. Try again later." }, 503);
  const shut = closedIn(reads);
  const closed = closedRead(reads, wants);
  if (closed) return json({ error: readOffMessage(closed), code: "AI_READ_OFF", closed: shut }, 403);
  // Everything else a call carries (his day around a question, what the chat already said) was put together by the phone, by the switches it
  // knew of. It says which those were. One closed that it had not heard about means that thing may be in here: refused, and told.
  const knew = Array.isArray(body.closed) ? (body.closed as unknown[]) : [];
  if (shut.some((k) => !knew.includes(k))) return json({ error: READS_MOVED, code: "AI_READ_OFF", closed: shut }, 403);

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const globalCap = parseInt(process.env.AI_GLOBAL_PER_DAY || "2000", 10);
  const cap = parseInt(process.env.AI_RATE_PER_HOUR || "120", 10);
  let counted = false;
  if (!serviceKey) {
    // The one path where this endpoint has no frequency limit at all. Silence
    // here is how an uncapped proxy stays uncapped for months.
    console.error(
      "[ai] SUPABASE_SERVICE_ROLE_KEY is not set: per-user and global AI rate limits are NOT being enforced. Serving uncapped.",
    );
    // The launch lever (audit 2026-08-07), thrown for Track 3 by UP-LAUNCH-04
    // (2026-09-05). It used to default OFF, which was right while the blast
    // radius was one person: taking AI down app-wide over a missing env var
    // was the worse failure. With strangers on it, "uncapped" means every
    // user at once against one Anthropic key, so a deploy that cannot count
    // refuses to serve rather than serving without a ceiling. Opt out with
    // AI_REQUIRE_LIMITS=0 in local development, where the cost of an uncapped
    // proxy is your own key.
    if (process.env.AI_REQUIRE_LIMITS !== "0") {
      return json({ error: "AI is temporarily unavailable. Try again later." }, 503);
    }
  }
  // THE DOLLAR CAP NEEDS THE SERVICE KEY, ALWAYS. AI_REQUIRE_LIMITS=0 above
  // only relaxes the call-count caps for local development; it never relaxes
  // money. Without the key nothing can hold or settle a balance, so nothing is
  // spent.
  const capOn = capEnforced();
  if (capOn && !serviceKey) return budgetRefusal("AI_BUDGET_UNAVAILABLE");
  if (serviceKey) {
    const svcJson = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json" };
    // Airtight path: one atomic check-and-record in the database (migration
    // 0013). Exact under concurrency. If the function isn't installed yet the
    // call 404s and we fall back to the legacy two-step check below.
    const rpc = await fetch(`${supaUrl}/rest/v1/rpc/ai_try_consume`, {
      method: "POST",
      headers: svcJson,
      body: JSON.stringify({ p_user: me.id, p_user_cap: cap, p_global_cap: globalCap, p_kind: kind }),
    });
    if (rpc.ok) {
      const verdict = (await rpc.json()) as { allowed?: boolean; reason?: string };
      if (!verdict.allowed) {
        return verdict.reason === "user"
          ? json({ error: "Rate limit reached. Try again shortly." }, 429)
          : json({ error: "AI is temporarily unavailable. Try again later." }, 503);
      }
      counted = true;
    } else {
      // Legacy fallback (pre-migration): read counts, then record below.
      const svc = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Prefer: "count=exact", Range: "0-0" };
      const dayAgo = new Date(Date.now() - 86400000).toISOString();
      const gr = await fetch(`${supaUrl}/rest/v1/ai_usage?created_at=gte.${dayAgo}&select=id`, { headers: svc });
      const globalUsed = parseInt((gr.headers.get("content-range") || "*/0").split("/")[1] || "0", 10) || 0;
      if (globalUsed >= globalCap) return json({ error: "AI is temporarily unavailable. Try again later." }, 503);
      if (cap > 0) {
        const since = new Date(Date.now() - 3600000).toISOString();
        const cr = await fetch(
          `${supaUrl}/rest/v1/ai_usage?user_id=eq.${me.id}&created_at=gte.${since}&select=id`,
          { headers: svc });
        const used = parseInt((cr.headers.get("content-range") || "*/0").split("/")[1] || "0", 10) || 0;
        if (used >= cap) return json({ error: "Rate limit reached. Try again shortly." }, 429);
      }
    }
  }

  // Log usage BEFORE calling upstream, so concurrent or failed calls still
  // count toward the caps. Narrows the read-then-act race window and removes
  // the old under-count. If the log write fails we still serve the request
  // (availability over perfect accounting), but we no longer count after the fact.
  //
  // Since migration 0019 the table is service-role only (no user policies),
  // so this legacy fallback writes with the service key. Without a service
  // key nothing can record usage; the uncapped-proxy console.error above has
  // already shouted about that state.
  try {
    if (!counted && serviceKey) await fetch(`${supaUrl}/rest/v1/ai_usage`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: me.id, kind }),
    });
  } catch { /* never block the reply on analytics */ }

  // ---- THE DOLLAR CAP (migration 0043) ----
  //
  // Reserve a defensible MAXIMUM cost atomically before the one provider
  // request, dispatch once, settle from the usage the provider returns. The
  // database serialises per user, so cumulative dispatch cannot pass the cap
  // however many of these run at once. See src/ai/aiBudget.ts for the bound
  // and the price table, and _aiBudget.ts for the calls.
  const model = body.tier === "write" ? WRITE_MODEL : MODEL;
  const upstreamBody = {
    model,
    max_tokens: MAX_TOKENS,
    // UP-PLAT-02 (2026-09-06): a system prompt may arrive as one string, as
    // it always has, or split into { context, instructions }, in which case
    // the context goes first as its own block with cache_control ephemeral.
    // Anything else is dropped rather than forwarded. See
    // src/ai/systemPrompt.ts for why the context has to be the prefix.
    ...(systemPayload(body.system) ?? {}),
    ...(schemaOk(body.schema) ? toolPayload(body.schema) : {}),
    // The model may ask for any of the named tools or answer in words (tool_choice defaults to auto). It only ever ASKS: nothing runs here.
    ...(toolList ? { tools: toolList } : {}),
    messages,
    ...(streaming ? { stream: true } : {}),
  };
  const permille = multiplierPermille(process.env.AI_PRICE_MULTIPLIER_PERMILLE);
  const upstreamJson = JSON.stringify(upstreamBody);
  const benv = { supaUrl: supaUrl as string, serviceKey: serviceKey as string };
  const requestId = pickRequestId(req, body);
  let maxCost = 0;
  if (capOn) {
    const m = maxCostMicrousd({
      model,
      textBytes: new TextEncoder().encode(JSON.stringify(stripImageData(upstreamBody))).length,
      imageCount: countImages(messages),
      usesCache: upstreamJson.includes('"cache_control"'),
      usesTools: schemaOk(body.schema) || !!toolList,
      maxTokens: MAX_TOKENS,
      permille,
    });
    // No defensible maximum (an unpriced model) means no call. Never a guess.
    if (m === null) return budgetRefusal("AI_BUDGET_UNAVAILABLE");
    maxCost = m;

    const verdict = await reserveBudget(benv, {
      user: me.id, requestId, hash: await requestHash(raw), model, priceVersion: PRICE_VERSION, maxCost,
    });
    if (verdict.status === "unavailable") return budgetRefusal("AI_BUDGET_UNAVAILABLE");
    if (verdict.status === "replay" || verdict.status === "hash_mismatch") return budgetRefusal("AI_BUDGET_REPLAY");
    if (verdict.status === "paused") {
      return budgetRefusal(verdict.limit === 0 ? "AI_BUDGET_OFF" : "AI_BUDGET_PAUSED", verdict.limit, verdict.remaining);
    }
    if (verdict.status === "over_limit") {
      return budgetRefusal(verdict.remaining <= 0 ? "AI_BUDGET_REACHED" : "AI_BUDGET_REQUEST_TOO_LARGE", verdict.limit, verdict.remaining);
    }

    // The one-way step. Exactly one caller wins it per request id, so a
    // duplicate can never dispatch twice. If it cannot be recorded, nothing
    // was sent, so the hold goes back.
    if (!(await markDispatched(benv, me.id, requestId))) {
      await releaseBudget(benv, me.id, requestId);
      return budgetRefusal("AI_BUDGET_REPLAY");
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: upstreamJson,
    });
  } catch {
    // The request may or may not have reached the provider, so it may or may
    // not have been billed. The hold STAYS until it is reconciled; releasing
    // on a guess is how a cap gets exceeded.
    return providerRefusal(classifyUpstream(502, ""));
  }
  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    // A 4xx is the provider saying it refused the request: nothing ran,
    // nothing was billed, so the hold can go back. A 5xx or 529 is not that
    // certain, so it stays held.
    if (capOn && upstream.status >= 400 && upstream.status < 500) await releaseBudget(benv, me.id, requestId, true);
    // WHAT IT MEANS comes from the body, not the status (providerFailure): an account out of credit is a 400 here. The hold rule
    // above stays on the status on purpose; only the words, the retry advice and the outage memory read the body.
    const failure = classifyUpstream(upstream.status, detail);
    // The one line the operator reads in the log when the account itself is the problem. The code and the status, never the request.
    if (outageCode(failure.code)) console.error(`[ai] the provider refused: ${failure.code} (status ${upstream.status})`);
    return providerRefusal(failure, detail);
  }
  // WHAT IS DONE WITH A REPLY THAT IS WHOLE, however it arrived (read in one piece, or as it was written): settle, account, and shape
  // the envelope the app parses. One function, so a reply that streamed is settled by the very lines one that did not is.
  const finish = async (data: Reply): Promise<Record<string, unknown>> => {
    // Settle from what the provider says it used. Usage that is missing or
    // malformed settles at the reserved maximum: an unknown cost is assumed to
    // be the worst one. One settlement, never a retried generation.
    let settled = true;
    if (capOn) {
      const actual = actualCostMicrousd(model, data.usage, permille) ?? maxCost;
      settled = await settleBudget(benv, me.id as string, requestId, actual);
    }

    // Token accounting (item 12): record what this call actually cost, into
    // ai_tokens (migration 0026), service-role only, best effort. A failed or
    // impossible accounting write never blocks a served reply; until 0026 runs
    // this insert 404s quietly and the app behaves exactly as before.
    try {
      const row = tokenRow(me.id as string, kind, model, data.usage);
      if (row && serviceKey) {
        const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "content-type": "application/json", Prefer: "return=minimal" };
        const post = (r: unknown) => fetch(`${supaUrl}/rest/v1/ai_tokens`, { method: "POST", headers, body: JSON.stringify(r) });
        const wrote = await post(row);
        // UP-PLAT-02 (2026-09-06): the row gained the two cache counters, and
        // PostgREST rejects an insert naming a column the table does not have
        // yet. One retry without them, so the whole ledger does not go dark
        // between this deploy and Dave running migration 0033.
        if (!wrote.ok) await post(withoutCacheCounts(row));
      }
    } catch { /* accounting must never break the reply */ }

    // extractText returns the forced tool call's input stringified when a
    // schema rode along, and the joined text blocks otherwise: the { text }
    // envelope every existing client parses stays exactly the same shape.
    // A valid answer is never thrown away over bookkeeping: if the ledger did
    // not confirm the settlement the hold stays reserved (it is conservative),
    // and the reply says so.
    if (toolList) {
      // A tool turn answers in words AND in the calls the model asked for, each checked (src/chat/tools/wire.ts). `stop` says why it stopped.
      const reply = shapeReply(data.content, allowedTools);
      return {
        text: reply.text,
        toolCalls: reply.toolCalls,
        stop: typeof data.stop_reason === "string" ? data.stop_reason : null,
        ...(settled ? {} : { accounting: "pending" }),
      };
    }
    return { text: extractText(data.content), ...(settled ? {} : { accounting: "pending" }) };
  };

  if (streaming && upstream.body) {
    // The provider has begun. Its words go on to the app as they land; the hold is settled when it says the message is over, on the
    // usage of that last frame. A stream that breaks before then (the provider's own error frame, or the connection) is the same
    // uncertainty as a 5xx: it may have been billed, so the hold STAYS, and the app is told in the typed body it already reads.
    return streamAnswer(upstream.body, {
      whole: (read) => finish({ stop_reason: read.stop, content: read.content, usage: read.usage as Reply["usage"] }),
      failed: (read) => {
        const failure = classifyUpstream(read.ended === "error" ? 529 : 502, read.said);
        if (outageCode(failure.code)) console.error(`[ai] the provider refused part-way: ${failure.code}`);
        return refusalBody(failure, read.said);
      },
    }, platform?.waitUntil ? (work) => platform.waitUntil!(work) : undefined);
  }

  let data: Reply;
  try {
    data = (await upstream.json()) as Reply;
  } catch {
    // Billed but unreadable: settle at the reserved maximum, the worst case,
    // rather than at zero.
    if (capOn) await settleBudget(benv, me.id, requestId, maxCost);
    return providerRefusal(classifyUpstream(502, ""));
  }
  return json(await finish(data));
}

/** A reply from the provider, as much of it as this function reads. */
interface Reply {
  stop_reason?: unknown;
  content?: { type: string; text?: string; id?: string; name?: string; input?: unknown }[];
  usage?: {
    input_tokens?: unknown;
    output_tokens?: unknown;
    cache_read_input_tokens?: unknown;
    cache_creation_input_tokens?: unknown;
  };
}

// The status each refusal travels under: 402 for "you are out", 409 for a
// repeated request id, 503 when the count itself is unavailable.
const BUDGET_STATUS: Record<BudgetErrorCode, number> = {
  AI_BUDGET_REACHED: 402,
  AI_BUDGET_REQUEST_TOO_LARGE: 402,
  AI_BUDGET_PAUSED: 402,
  AI_BUDGET_OFF: 402,
  AI_BUDGET_UNAVAILABLE: 503,
  AI_BUDGET_REPLAY: 409,
};

// A provider failure, answered as { error, code, retryable, detail }: plain words for a person, a stable code for the app, and the
// provider's own body in `detail` for anything that wants it (failureLine reads it). The status is the code's own (providerFailure).
function providerRefusal(f: ProviderFailure, detail?: string): Response {
  return json(refusalBody(f, detail), f.status);
}

/** The same body, for a failure that arrives after a reply has begun (api/_aiStream.ts): there is no status left to send it under. */
function refusalBody(f: ProviderFailure, detail?: string): Record<string, unknown> {
  return {
    error: providerWords(f.code, f.said),
    code: f.code,
    retryable: retryableCode(f.code),
    ...(detail ? { detail } : {}),
  };
}

function budgetRefusal(code: BudgetErrorCode, limitMicrousd?: number, remainingMicrousd?: number): Response {
  return json({
    error: budgetMessage({ code, limitMicrousd, remainingMicrousd }),
    code,
    ...(limitMicrousd !== undefined ? { limitMicrousd } : {}),
    ...(remainingMicrousd !== undefined ? { remainingMicrousd } : {}),
  }, BUDGET_STATUS[code]);
}

// The client names the logical call so a retried POST is recognised as the
// same call and can never spend twice. A missing or malformed id gets a fresh
// one: it is simply a new call.
function pickRequestId(req: Request, body: { requestId?: unknown }): string {
  const cand = req.headers.get("x-request-id") ?? (typeof body.requestId === "string" ? body.requestId : "");
  return /^[A-Za-z0-9_-]{8,64}$/.test(cand) ? cand : crypto.randomUUID();
}

// The request with the base64 of IMAGE BLOCKS blanked, for sizing the text of
// a call. Image tokens are bounded separately (a fixed per-image ceiling);
// counting the base64 as text would inflate the bound by orders of magnitude.
// Only a real image block's source.data is blanked, never a key that merely
// happens to be called "data", so nothing else can hide bytes from the bound.
function stripImageData(req: { messages: unknown[] } & Record<string, unknown>): unknown {
  const messages = req.messages.map((m) => {
    const c = (m as { content?: unknown }).content;
    if (!Array.isArray(c)) return m;
    return {
      ...(m as object),
      content: c.map((b) => {
        const blk = b as { type?: string; source?: Record<string, unknown> };
        return blk.type === "image" && blk.source ? { ...blk, source: { ...blk.source, data: "" } } : b;
      }),
    };
  });
  return { ...req, messages };
}

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// A message's content may be a plain string, or an array of text blocks plus
// AT MOST ONE bounded base64 image (jpeg/png/webp), plus, on a request that
// NAMES tools, the tool_use and tool_result blocks of the turn so far (each
// judged by chat/tools/wire.ts). Anything else is rejected so the proxy can
// never be used to smuggle arbitrary payloads upstream.
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_B64 = 450000; // ~340KB binary, far above a downscaled screenshot

function countImages(messages: unknown[]): number {
  let n = 0;
  for (const m of messages) {
    const c = (m as { content?: unknown }).content;
    if (Array.isArray(c)) for (const b of c) if ((b as { type?: string }).type === "image") n++;
  }
  return n;
}

function visionShapeOk(messages: unknown[], allowedTools: ReadonlySet<string>): boolean {
  let images = 0;
  for (const m of messages) {
    const c = (m as { content?: unknown }).content;
    if (typeof c === "string") continue;
    if (!Array.isArray(c)) return false;
    for (const b of c) {
      const blk = b as { type?: string; text?: unknown; source?: { type?: string; media_type?: string; data?: unknown } };
      // The two tool kinds are judged by their own rules (chat/tools/wire.ts): the role, the tool NAMED on this request, the shapes and sizes.
      if (blk.type === "tool_use" || blk.type === "tool_result") {
        if (!toolBlockOk(blk as Record<string, unknown>, (m as { role?: unknown }).role, allowedTools)) return false;
      } else if (blk.type === "text") {
        if (typeof blk.text !== "string") return false;
      } else if (blk.type === "image") {
        images++;
        const s = blk.source;
        if (!s || s.type !== "base64" || !IMAGE_TYPES.includes(s.media_type || "")) return false;
        if (typeof s.data !== "string" || s.data.length > MAX_IMAGE_B64) return false;
      } else {
        return false;
      }
    }
  }
  return images <= 1;
}
