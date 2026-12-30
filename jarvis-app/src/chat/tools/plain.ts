// WHAT A CARD SAYS IS WHAT HE SEES (chat box order, 2026-10-24). One small reader of text, on its own because the card's words, the change
// it holds and the checks on it all need it.

// Text a person cannot see (zero-width characters, a soft hyphen, the byte-order mark, the blank fillers, tag characters, control codes) or
// that reorders what they read (the bidirectional marks, overrides and isolates). Written as escapes, never literal bytes
// (laws/controlBytes.test.ts). The tab, line feed and the rest of the ordinary whitespace are collapsed to one space below.
const HIDDEN = /[\u0000-\u0008\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0\u{E0000}-\u{E007F}]/gu;
// A zero-width joiner is real inside an emoji sequence and a word in a script that needs one, and does nothing in Latin text, where it can
// only hide. One with plain ASCII beside it is removed; one between two such characters is left alone.
const LATIN_JOINER = /(?<=[\u0000-\u007F])[\u200C\u200D]|[\u200C\u200D](?=[\u0000-\u007F])/g;

/**
 * One line of plain, visible words. A task's words can come from a stranger (an email subject filed as a task), and a card is the one place
 * the person decides on what they read, so a line break inside a title cannot forge a second line of the card, and nothing invisible rides
 * along. New text is made plain BEFORE it is hashed, so what the card shows is exactly what would be saved.
 */
export function plain(s: string): string {
  return s.replace(HIDDEN, "").replace(LATIN_JOINER, "").replace(/\s+/g, " ").trim();
}
