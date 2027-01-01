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

// WHAT WAS BEING DONE WHEN THIS PHONE PUT THE APP AWAY. A change that says "Working" may be his other device's, so for a minute it is left alone (ask.ts,
// CUT_OFF_MS). One this phone began in a sitting that is over is nobody's, and it goes on at once.
const DOING = "haigen.doing.v1";
let sitting = Math.random().toString(36).slice(2);
const doing = (): Record<string, string> => { try { const v = JSON.parse(localStorage.getItem(DOING) ?? "{}") as Record<string, string>; return v && typeof v === "object" ? v : {}; } catch { return {}; } };
const keep = (v: Record<string, string>) => { try { if (Object.keys(v).length) localStorage.setItem(DOING, JSON.stringify(v)); else localStorage.removeItem(DOING); } catch { /* private mode: it waits its minute */ } };
export function beginDoing(id: string): void { keep(Object.fromEntries([...Object.entries(doing()).slice(-40), [id, sitting]])); }
export function endDoing(id: string): void { const { [id]: _over, ...rest } = doing(); keep(rest); }
export const leftDoing = (id: string): boolean => { const was = doing()[id]; return !!was && was !== sitting; };
/** The app is opened again: for the tests that kill it, since a page that is loaded again does this by itself. */
export function newSitting(): void { sitting = Math.random().toString(36).slice(2); }
