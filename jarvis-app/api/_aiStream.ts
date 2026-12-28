// AN ANSWER SENT AS IT IS WRITTEN (line 19 of his list of 26 December 2026). A branch of the one AI route, api/ai.ts: the function budget
// allows no new route file, and every gate, count and hold is still made there, before any of this runs.
//
// Three parts. readProvider reads the provider's own stream into the same things a reply that did not stream is read for (its content
// blocks, whole and in order, which model answered, why it stopped, what it used), handing each run of words on as it lands. streamAnswer
// is the reply to the app: the words as they come, then ONE closing frame, which is either the whole reply in the envelope every call
// gets or the typed failure body. streamLater is the same reply opened before the provider has begun, for a model that takes its time.
//
// EVERY BLOCK IS KEPT WHOLE. A model that thinks leaves what it had worked out sealed in its turn (chat/tools/wire.ts, OwnBlock), and the
// seal arrives in pieces like everything else. One that is not put back together exactly as it was sent cannot go back with the result of
// a lookup, and the model would start over.
//
// THE MONEY DOES NOT MOVE HERE. What becomes of the hold is decided by the two callbacks api/ai.ts passes in: `whole` settles on the
// provider's final usage exactly as a reply that did not stream is settled; `failed` settles nothing and releases nothing, so a stream
// that broke part-way (the provider's own error frame, or a connection that dropped) keeps its hold until it is reconciled.

import { STREAM_TYPE, frame, frames } from "../src/ai/streamWire";

/** One block of the reply, with everything the provider said about it. */
export interface StreamBlock { type: string; text?: string; id?: string; name?: string; input?: unknown; [more: string]: unknown }
export type StreamUsage = Record<string, unknown>;

export interface ProviderRead {
  /** whole: the provider said the message was over. error: it said it failed (its body is `said`). dropped: the body ended, or broke, first. */
  ended: "whole" | "error" | "dropped";
  content: StreamBlock[];
  /** The model whose answer this is: the last one that took over, where one declined part-way and another went on. */
  model: string | null;
  stop: string | null;
  usage: StreamUsage | undefined;
  /** The provider's own error body, when it sent one. */
  said: string;
}

// The counts arrive in two frames: what was read when the message starts, what was written when it ends. A later count stands over an
// earlier one; a frame that leaves one out, or sends null for it, changes nothing.
function counted(now: StreamUsage | undefined, next: unknown): StreamUsage | undefined {
  if (!next || typeof next !== "object" || Array.isArray(next)) return now;
  const out: StreamUsage = { ...(now ?? {}) };
  for (const [k, v] of Object.entries(next as StreamUsage)) if (v !== null && v !== undefined) out[k] = v;
  return out;
}

const named = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** The provider's stream, read to its end. `on.text` is handed each run of words in order; `on.tool` is told when the model begins asking for a tool. */
export async function readProvider(body: ReadableStream<Uint8Array>, on: { text(t: string): void; tool(): void }): Promise<ProviderRead> {
  const blocks: (StreamBlock & { json?: string })[] = [];
  let usage: StreamUsage | undefined;
  let stop: string | null = null;
  let model: string | null = null;
  let asked = false;
  // A tool's input arrives as pieces of one JSON text. One that does not parse is no input, and the call is dropped where every call is judged (wire.ts shapeReply).
  const content = (): StreamBlock[] => blocks.filter(Boolean).map(({ json, ...b }) => {
    if (b.type !== "tool_use" || !json) return b as StreamBlock;
    try { return { ...b, input: JSON.parse(json) as unknown } as StreamBlock; } catch { return { ...b, input: undefined } as StreamBlock; }
  });
  const read = (ended: ProviderRead["ended"], said = ""): ProviderRead => ({ ended, content: content(), model, stop, usage, said });
  try {
    for await (const f of frames(body)) {
      let j: Record<string, unknown>;
      try { j = JSON.parse(f.data) as Record<string, unknown>; } catch { continue; }
      if (!j || typeof j !== "object") continue;
      const at = typeof j.index === "number" ? j.index : -1;
      switch (typeof j.type === "string" ? j.type : f.event) {
        case "message_start": {
          const m = j.message as { usage?: unknown; model?: unknown } | undefined;
          model = named(m?.model) ?? model;
          usage = counted(usage, m?.usage);
          break;
        }
        case "content_block_start": {
          const b = j.content_block as StreamBlock | undefined;
          if (at < 0 || !b || typeof b !== "object") break;
          blocks[at] = { ...b };
          if (b.type === "text") {
            blocks[at]!.text = typeof b.text === "string" ? b.text : "";
            if (blocks[at]!.text) on.text(blocks[at]!.text!);
          } else if (b.type === "tool_use") {
            blocks[at]!.json = "";
            if (!asked) { asked = true; on.tool(); }
          } else if (b.type === "fallback") {
            // One declined and another goes on from here, on the same stream: what the first had asked for is not the answer's (wire.ts shapeReply).
            model = named((b.to as { model?: unknown } | undefined)?.model) ?? model;
            asked = false;
          }
          break;
        }
        case "content_block_delta": {
          const b = blocks[at];
          const d = j.delta as { type?: unknown; text?: unknown; partial_json?: unknown; thinking?: unknown; signature?: unknown } | undefined;
          if (!b || !d) break;
          if (d.type === "text_delta" && b.type === "text" && typeof d.text === "string" && d.text) { b.text += d.text; on.text(d.text); }
          else if (d.type === "input_json_delta" && b.type === "tool_use" && typeof d.partial_json === "string") b.json = (b.json ?? "") + d.partial_json;
          else if (d.type === "thinking_delta" && b.type === "thinking" && typeof d.thinking === "string") b.thinking = (typeof b.thinking === "string" ? b.thinking : "") + d.thinking;
          else if (d.type === "signature_delta" && b.type === "thinking" && typeof d.signature === "string") b.signature = (typeof b.signature === "string" ? b.signature : "") + d.signature;
          break;
        }
        case "message_delta": {
          stop = named((j.delta as { stop_reason?: unknown } | undefined)?.stop_reason) ?? stop;
          usage = counted(usage, j.usage);
          break;
        }
        case "message_stop":
          return read("whole");
        case "error":
          return read("error", f.data);
      }
    }
  } catch { /* the connection to the provider broke: read as dropped, below */ }
  return read("dropped");
}

export interface StreamEnds {
  /** The provider finished. Settles and accounts (api/ai.ts), and answers the envelope a reply that did not stream carries. */
  whole(read: ProviderRead): Promise<Record<string, unknown>>;
  /** The stream broke after it began. Answers the typed failure body; the hold is left as it stands. */
  failed(read: ProviderRead): Record<string, unknown>;
}

const HEADERS = { "content-type": STREAM_TYPE + "; charset=utf-8", "cache-control": "no-cache, no-store, no-transform", "x-accel-buffering": "no" };
// A line nobody reads. The first says the reply has begun; the rest keep the line open while a model thinks, which it does out of sight.
const OPEN = ": on the way\n\n", BEAT = ": still on the way\n\n";

/** Is this reply one that is being sent as it is written? */
export const inPieces = (res: Response): boolean => (res.headers.get("content-type") ?? "").includes(STREAM_TYPE);

/** A reply being written: `put` after it is closed, or after he has gone, does nothing. */
function open(beatMs: number, gone?: () => void): { res: Response; put(s: string | Uint8Array): void; close(): void } {
  const bytes = new TextEncoder();
  let out!: ReadableStreamDefaultController<Uint8Array>, on = true;
  const over = () => { on = false; clearInterval(beat); };
  const body = new ReadableStream<Uint8Array>({ start(c) { out = c; }, cancel() { over(); gone?.(); } });
  const put = (s: string | Uint8Array) => { if (on) try { out.enqueue(typeof s === "string" ? bytes.encode(s) : s); } catch { over(); } };
  const beat = setInterval(() => put(BEAT), beatMs);
  put(OPEN);
  return { res: new Response(body, { status: 200, headers: HEADERS }), put, close() { if (on) { over(); try { out.close(); } catch { /* he has gone */ } } } };
}

/**
 * The reply to the app. The provider is read to its end whether or not the app is still listening (he may have tapped Stop, or his
 * phone may have dropped the request), so a reply that was paid for is settled on what it actually used. `stay` is the platform's
 * way to keep the work alive past a reply nobody is reading; without it the work simply goes on for as long as the platform lets it,
 * and a hold nobody settled stays held, which is the safe side.
 */
export function streamAnswer(upstream: ReadableStream<Uint8Array>, ends: StreamEnds, beatMs: number, stay?: (work: Promise<unknown>) => void): Response {
  const { res, put, close } = open(beatMs);
  const work = (async () => {
    const read = await readProvider(upstream, { text: (t) => put(frame("text", { t })), tool: () => put(frame("tool", {})) });
    // A reply that is whole is never thrown away over bookkeeping: `whole` answers either way (accounting: "pending" when the ledger did not confirm).
    put(read.ended === "whole" ? frame("done", await ends.whole(read)) : frame("error", ends.failed(read)));
  })().catch(() => put(frame("error", ends.failed({ ended: "dropped", content: [], model: null, stop: null, usage: undefined, said: "" })))).finally(close);
  stay?.(work);
  return res;
}

/**
 * The same reply, opened before it is known how it will go (api/ai.ts, inTime): the platform wants a first byte sooner than a model may
 * give one. Whatever comes is passed on as it stands when it is being written, as its closing frame when it came whole, and as the failure
 * it is, with the status it would have had, when it was refused.
 */
export function streamLater(work: Promise<Response>, beatMs: number, busy: Record<string, unknown>): Response {
  let from: ReadableStreamDefaultReader<Uint8Array> | null = null, left = false;
  const { res, put, close } = open(beatMs, () => { left = true; void from?.cancel().catch(() => undefined); });
  void (async () => {
    const r = await work;
    if (r.ok && inPieces(r) && r.body) {
      from = r.body.getReader();
      // He had gone before it began. Its own work goes on to the end all the same (streamAnswer).
      if (left) return from.cancel();
      for (;;) { const { done, value } = await from.read(); if (value) put(value); if (done) return; }
    }
    const said = JSON.parse(await r.text()) as Record<string, unknown>;
    put(frame(r.ok ? "done" : "error", r.ok ? said : { ...said, status: r.status }));
  })().catch(() => put(frame("error", busy))).finally(close);
  return res;
}
