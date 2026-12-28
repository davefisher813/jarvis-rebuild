// AN ANSWER ON ITS WAY (line 19 of his list of 26 December 2026: answers word by word).
//
// The proxy can send an answer as it is written: a body of server-sent events, one frame at a time. Both ends read the same framing,
// so it lives here, pure and dependency-free like providerFailure: the proxy reads the provider's frames with it (api/_aiStream.ts) and
// the app reads the proxy's (ai/AIService.ts).
//
// WHAT THE PROXY SENDS THE APP, and nothing else:
//   text   { t }                     the next words of the answer, in order
//   tool   {}                        the model has begun asking for a tool: what was heard so far is not the answer
//   done   { text, toolCalls?, stop?, raw?, model?, accounting? }   the whole reply, in exactly the envelope a call that did not stream gets
//   error  { error, code, retryable, detail, status? }   it was refused, or failed, after the reply had begun (providerFailure's body; `status` is the one
//                                    it would have had at the door)
// A line that opens with a colon says nothing: it keeps the reply open while a model thinks. A body that ends with neither `done` nor `error` is a
// connection that dropped, and is read as one.

/** The content type of an answer sent as it is written. */
export const STREAM_TYPE = "text/event-stream";

export interface Frame { event: string; data: string }

/** One frame as it goes on the wire. */
export function frame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function frameOf(block: string): Frame | null {
  let event = "message";
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    // A line that opens with a colon is a comment (the proxy sends one first, so the reply begins at once).
    if (!line || line.startsWith(":")) continue;
    const at = line.indexOf(":");
    const name = at < 0 ? line : line.slice(0, at);
    const value = at < 0 ? "" : line.slice(at + 1).replace(/^ /, "");
    if (name === "event") event = value;
    else if (name === "data") data.push(value);
  }
  return data.length ? { event, data: data.join("\n") } : null;
}

/** The frames of a body, as each is complete. A frame cut off by the end of the body is not a frame and is not given. */
export async function* frames(body: ReadableStream<Uint8Array>): AsyncGenerator<Frame> {
  const reader = body.getReader();
  const words = new TextDecoder();
  let held = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (value) held += words.decode(value, { stream: true });
      for (let cut = /\r?\n\r?\n/.exec(held); cut; cut = /\r?\n\r?\n/.exec(held)) {
        const f = frameOf(held.slice(0, cut.index));
        held = held.slice(cut.index + cut[0].length);
        if (f) yield f;
      }
      if (done) return;
    }
  } finally {
    // Whoever stops reading early lets go of the body, so nothing is left holding the connection.
    try { await reader.cancel(); } catch { /* already closed, or never opened */ }
  }
}
