import type { ChatMessage } from "./ChatService";
import type { ChatProvenance } from "./types";

// Only an explicit inbox destination. Other requests keep the existing date,
// reminder, capture and model routes. Never parse a quoted or partial transcript.
export function inboxTitle(text: string): string | null {
  const match = /^(?:(?:haigen|jarvis)[, ]+)?(?:please |can you |could you )?(?:add|put|save) (?:a |this )?task (?:to|in|into) (?:my |the )?(?:task )?inbox\b(.*)$/i.exec(text.trim());
  if (!match) {
    // "Add buy stamps to my inbox": the same request with the thing said first.
    const other = /^(?:(?:haigen|jarvis)[, ]+)?(?:please |can you |could you )?(?:add|put|save) (?!(?:a |this )?task\b)(.+?) (?:to|in|into|on) my (?:task )?(?:inbox|tasks|task list|to-?do list)[.!]*$/i.exec(text.trim());
    return other ? other[1]!.trim() : null;
  }
  if (/^[\s.,:!?]*$/.test(match[1]!)) return "";
  return match[1]!.replace(/^[\s,:\p{Pd}]+/u, "").replace(/^to\s+/i, "").trim();
}

export const asksHandled = (text: string) =>
  /^(?:(?:haigen|jarvis)[, ]+)?(?:what (?:did you (?:handle|do)|have you (?:handled|done))|show (?:me )?(?:my |the )?(?:recent )?receipts)(?: today)?[?.!]*$/i.test(text.trim());

export function handled(history: ChatMessage[], today: boolean, now = new Date()) {
  const events = history.filter(m => m.data.role === "jarvis" && m.data.provenance?.kind === "action" && m.data.provenance.operation);
  const reversed = new Set(events.filter(m => m.data.provenance!.operation!.state === "undone")
    .map(m => m.data.provenance!.operation!.id));
  const refs: NonNullable<ChatProvenance["refs"]> = [];
  const lines: string[] = [];
  for (const { data } of [...events].reverse()) {
    const at = new Date(data.ts);
    if (!Number.isFinite(at.getTime()) || (today && at.toDateString() !== now.toDateString())) continue;
    const { operation, refs: links } = data.provenance!;
    if (operation!.state === "saved" && reversed.has(operation!.id)) continue;
    const when = at.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    lines.push(when + " · " + data.text);
    if (operation!.state === "saved" && links?.[0]) refs.push(links[0]);
    if (lines.length === 5) break;
  }
  const scope = today ? "today" : "in this chat";
  return { text: lines.length ? ["Latest card receipts " + scope, ...lines].join("\n") : "No saved card receipts " + scope, refs };
}

/** Only the user's explicit instruction, with no inferred reasons or targets. */
export function decisionWords(text: string): string | null {
  const match = /^(?:(?:haigen|jarvis)[, ]+)?(?:please )?(?:record|save|log) (?:this |a |my )?decision\b(.*)$/i.exec(text.trim());
  if (!match) return null;
  const words = match[1]!.replace(/^[\s,:\p{Pd}]+/u, "").trim();
  return /^[.?!]*$/.test(words) ? "" : words;
}
