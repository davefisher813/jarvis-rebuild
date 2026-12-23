// WHICH SAVE AN ERROR ANSWERS (M097, "Inline error > Keep edits > Retry"; Dave, 22 December 2026). A form's own Save leaves itself here when
// it is pressed; an error that arrives soon after, while that form is still open with his words in it, is drawn with Retry
// (shared/ToastHost), and Retry is that same Save pressed again. An error that brought its own action keeps it.
const SAVE_ANSWER_MS = 30_000;
export interface SaveTry { again: () => void; at: number; open: boolean }
let last: SaveTry | null = null;

export function noteSave(again: () => void): SaveTry {
  last = { again, at: Date.now(), open: true };
  return last;
}
/** The form closed: nothing is left to retry. */
export function endSave(t: SaveTry | null): void {
  if (t) t.open = false;
  if (last === t) last = null;
}
/** The save this error answers, once, or null. */
export function takeSave(): SaveTry | null {
  const t = last;
  last = null;
  return t && t.open && Date.now() - t.at <= SAVE_ANSWER_MS ? t : null;
}
