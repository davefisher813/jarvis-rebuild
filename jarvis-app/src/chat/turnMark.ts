// THE APP CLOSED ON HIS LINE (Dave, 26 December 2026: his words are "never lost"). A line is in the conversation the moment he sends it; what comes of
// it can still be on its way when the phone puts the app away. This remembers, on this phone, which line that is, so the next opening finishes it by
// itself instead of leaving it there with nothing under it. Per account and conversation, one line, gone as soon as the turn is over.
export interface TurnMark { id: string; text: string; at: number; pasted?: true }
const key = (boxKey: string) => `haigen.turn.v1:${boxKey}`;

export function beginTurn(boxKey: string, m: TurnMark): void {
  try { localStorage.setItem(key(boxKey), JSON.stringify(m)); } catch { /* private mode: nothing to come back to */ }
}
/** Over. Only the turn that is marked takes its own mark away. */
export function endTurn(boxKey: string, id: string): void {
  try { if (unfinished(boxKey)?.id === id) localStorage.removeItem(key(boxKey)); } catch { /* private mode */ }
}
export function unfinished(boxKey: string): TurnMark | null {
  try {
    const m = JSON.parse(localStorage.getItem(key(boxKey)) ?? "null") as TurnMark | null;
    return m && typeof m.id === "string" && typeof m.text === "string" && typeof m.at === "number" ? m : null;
  } catch { return null; }
}
