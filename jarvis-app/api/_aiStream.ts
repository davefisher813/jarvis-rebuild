// AN ANSWER SENT AS IT IS WRITTEN (line 19 of his list of 26 December 2026). A branch of the one AI route, api/ai.ts: the function budget
// allows no new route file, and every gate, count and hold is still made there, before any of this runs.
//
// Two halves. readProvider reads the provider's own stream into the same three things a reply that did not stream is read for (its
// content blocks, why it stopped, what it used), handing each run of words on as it lands. streamAnswer is the reply to the app: the words
// as they come, then ONE closing frame, which is either the whole reply in today's envelope or the typed failure body.
//
// THE MONEY DOES NOT MOVE HERE. What becomes of the hold is decided by the two callbacks api/ai.ts passes in: `whole` settles on the
// provider's final usage exactly as a reply that did not stream is settled; `failed` settles nothing and releases nothing, so a stream
// that broke part-way (the provider's own error frame, or a connection that dropped) keeps its hold until it is reconciled.

import { STREAM_TYPE, frame, frames } from "../src/ai/streamWire";

export interface StreamBlock { type: string; text?: string; id?: string; name?: string; input?: unknown }
export type StreamUsage = Record<string, unknown>;

export interface ProviderRead {
  /** whole: the provider said the message was over. error: it said it failed (its body is `said`). dropped: the body ended, or broke, first. */
  ended: "whole" | "error" | "dropped";
  content: StreamBlock[];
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

/** The provider's stream, read to its end. `on.text` is handed each run of words in order; `on.tool` is told once when the model begins asking for a tool. */
export async function readProvider(body: ReadableStream<Uint8Array>, on: { text(t: string): void; tool(): void }): Promise<ProviderRead> {
  const blocks: (StreamBlock & { json?: string })[] = [];
  let usage: StreamUsage | undefined;
  let stop: string | null = null;
  let asked = false;
  // A tool's input arrives as pieces of one JSON text. One that does not parse is no input, and the call is dropped where every call is judged (wire.ts shapeReply).
  const content = (): StreamBlock[] => blocks.filter(Boolean).map(({ json, ...b }) => {
    if (b.type !== "tool_use" || !json) return b;
    try { return { ...b, input: JSON.parse(json) as unknown }; } catch { return { ...b, input: undefined }; }
  });
  const read = (ended: ProviderRead["ended"], said = ""): ProviderRead => ({ ended, content: content(), stop, usage, said });
  try {
    for await (const f of frames(body)) {
      let j: Record<string, unknown>;
      try { j = JSON.parse(f.data) as Record<string, unknown>; } catch { continue; }
      if (!j || typeof j !== "object") continue;
      const at = typeof j.index === "number" ? j.index : -1;
      switch (typeof j.type === "string" ? j.type : f.event) {
        case "message_start":
          usage = counted(usage, (j.message as { usage?: unknown } | undefined)?.usage);
          break;
        case "content_block_start": {
          const b = j.content_block as StreamBlock | undefined;
          if (at < 0 || !b || typeof b !== "object") break;
          if (b.type === "text") {
            blocks[at] = { type: "text", text: typeof b.text === "string" ? b.text : "" };
            if (blocks[at]!.text) on.text(blocks[at]!.text!);
          } else if (b.type === "tool_use") {
            blocks[at] = { type: "tool_use", id: b.id, name: b.name, input: b.input, json: "" };
            if (!asked) { asked = true; on.tool(); }
          }
          break;
        }
        case "content_block_delta": {
          const b = blocks[at];
          const d = j.delta as { type?: unknown; text?: unknown; partial_json?: unknown } | undefined;
          if (!b || !d) break;
          if (d.type === "text_delta" && b.type === "text" && typeof d.text === "string" && d.text) { b.text += d.text; on.text(d.text); }
          else if (d.type === "input_json_delta" && b.type === "tool_use" && typeof d.partial_json === "string") b.json = (b.json ?? "") + d.partial_json;
          break;
        }
        case "message_delta": {
          const why = (j.delta as { stop_reason?: unknown } | undefined)?.stop_reason;
          if (typeof why === "string") stop = why;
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

/**
 * The reply to the app. The provider is read to its end whether or not the app is still listening (he may have tapped Stop, or his
 * phone may have dropped the request), so a reply that was paid for is settled on what it actually used. `stay` is the platform's
 * way to keep the work alive past a reply nobody is reading; without it the work simply goes on for as long as the platform lets it,
 * and a hold nobody settled stays held, which is the safe side.
 */
export function streamAnswer(upstream: ReadableStream<Uint8Array>, ends: StreamEnds, stay?: (work: Promise<unknown>) => void): Response {
  const bytes = new TextEncoder();
  let out!: ReadableStreamDefaultController<Uint8Array>;
  let open = true;
  const body = new ReadableStream<Uint8Array>({ start(c) { out = c; }, cancel() { open = false; } });
  const put = (text: string) => {
    if (!open) return;
    try { out.enqueue(bytes.encode(text)); } catch { open = false; }
  };
  // A comment first, so the reply has begun before the provider's first word.
  put(": on the way\n\n");
  const work = (async () => {
    const read = await readProvider(upstream, { text: (t) => put(frame("text", { t })), tool: () => put(frame("tool", {})) });
    if (read.ended === "whole") {
      // A reply that is whole is never thrown away over bookkeeping: `whole` answers either way (accounting: "pending" when the ledger did not confirm).
      put(frame("done", await ends.whole(read)));
    } else {
      put(frame("error", ends.failed(read)));
    }
  })().catch(() => put(frame("error", ends.failed({ ended: "dropped", content: [], stop: null, usage: undefined, said: "" }))))
    .finally(() => { if (open) { open = false; try { out.close(); } catch { /* already closed */ } } });
  stay?.(work);
  return new Response(body, {
    status: 200,
    headers: { "content-type": STREAM_TYPE + "; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" },
  });
}
