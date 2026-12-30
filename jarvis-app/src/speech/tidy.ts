// WHAT WAS SAID, TIDIED BY RULE (speech, 26 December 2026). The transcriber already writes capitals and full stops. This adds the three things the
// best dictation products do that can be done without guessing, in code, with no second model and nothing more sent anywhere:
//   - a filler that is only a noise (um, uh) is left out
//   - "new line" and "new paragraph", said as their own phrase, are the break they name
//   - "scratch that", said as its own sentence, takes back the sentence before it
// Each rule fires only when the words stand alone between pauses, so "a new line of shoes" and "scratch that itch" are left as said. A rule that would
// have to guess what he meant ("at five, no, six") is not here on purpose: a wrong guess changes his words, and the draft is his to fix. The words as
// the transcriber wrote them are handed on beside the tidied ones (the hook's `raw`).

const EDGE = String.raw`(^|[.!?,;:\n]\s*)`;
const AFTER = String.raw`(?=\s*(?:[.!?,;:\n]|$))`;

/** Takes [from, to) out. Where that leaves a sentence opening on a small letter (the filler had the capital), the letter is raised. */
function without(s: string, from: number, to: number): string {
  const before = s.slice(0, from), after = s.slice(to).replace(/^[ \t]+/, "");
  const opens = /(^|[.!?]\s*|\n)$/.test(before);
  const next = opens ? after.replace(/^[a-z]/, (c) => c.toUpperCase()) : after;
  return before + (before && !/\s$/.test(before) && next && !/^[\n,.;:!?]/.test(next) ? " " : "") + next;
}

export function tidySpoken(raw: string): string {
  let s = raw;
  // Fillers: um, umm, uh, uhh always; er and erm only when a pause follows, because ER is also a place.
  for (let i = 0; i < 200; i++) {
    const m = /(?<=^|[\s,.;:!?])(?:(?:u+m+|u+h+)(?![A-Za-z'’])[,.…]*|(?:[Ee]r+m?)(?:,|\.\.\.|…))(?=\s|$)/i.exec(s);
    if (!m) break;
    s = without(s, m.index, m.index + m[0].length);
  }
  s = s.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+([,.;:!?])/g, "$1").replace(/^[,;:\s]+/, "").replace(/([.!?])\s*,/g, "$1");
  // "Scratch that." as its own sentence: it and the sentence before it go. Said first, with nothing before it, only the two words go.
  for (let i = 0; i < 20; i++) {
    const m = new RegExp(String.raw`(^|[.!?\n]\s*)(scratch that)${AFTER}[.!?,]?\s*`, "i").exec(s);
    if (!m) break;
    const before = s.slice(0, m.index + m[1]!.length).replace(/\s+$/, "");
    // The sentence before: back to the full stop (or break) before its own.
    const body = before.replace(/[.!?]+$/, "");
    const cut = Math.max(body.lastIndexOf(". "), body.lastIndexOf("! "), body.lastIndexOf("? "), body.lastIndexOf("\n"));
    const kept = cut < 0 ? "" : body.slice(0, cut + 1);
    const rest = s.slice(m.index + m[0].length).replace(/^[a-z]/, (c) => c.toUpperCase());
    s = kept + (kept && rest && !/\n$/.test(kept) ? " " : "") + rest;
  }
  // The breaks. The pause before one keeps its full stop and loses its comma; the words after one open on a capital.
  const br = (words: string, to: string) => {
    s = s.replace(new RegExp(String.raw`${EDGE}(?:${words})${AFTER}[.!?,;:]?[ \t]*([a-z])?`, "gi"),
      (_, a: string, c: string | undefined) => a.replace(/[,;:]\s*$/, "").replace(/[ \t]+$/, "") + to + (c ? c.toUpperCase() : ""));
  };
  br("new paragraph|next paragraph", "\n\n");
  br("new line|newline|next line", "\n");
  s = s.replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n").replace(/\n{3,}/g, "\n\n");
  return s.trim();
}
