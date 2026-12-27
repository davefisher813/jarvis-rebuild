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

/** Only the user's explicit instruction, with no inferred reasons or targets. */
export function decisionWords(text: string): string | null {
  const match = /^(?:(?:haigen|jarvis)[, ]+)?(?:please )?(?:record|save|log) (?:this |a |my )?decision\b(.*)$/i.exec(text.trim());
  if (!match) return null;
  const words = match[1]!.replace(/^[\s,:\p{Pd}]+/u, "").trim();
  return /^[.?!]*$/.test(words) ? "" : words;
}
