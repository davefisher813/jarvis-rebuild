// THE HANDOVER (Alfred's order of 26 December 2026: "one short handover when Dave opens the conversation, the thing that needs him
// first, single pop-ups only for what cannot wait"; the form is the agents' brainstorm of 22 December, Duet: "The conversation shows
// one line, '8 waiting, first due at 10', not eight cards. The full list is Needs You.").
//
// Needs You's own list runs behind the conversation and already knows what leads (today/Remodel.tsx). It leaves that one thing here,
// with its lane (deliver/lanes.ts), and the conversation draws it as one line (chat/HandoverLine.tsx). Nothing is stored in this half:
// it is what the list says right now.
//
// WHAT IS REMEMBERED, per account, on the phone: which lead he has already been handed today, so it is said once and not on every
// open ("the same one never nags twice", Alfred), and whether he turned the handover off. A different thing leading, or the same thing
// under a different clock, is news and is said. Nothing here is read by Needs You: a line taken out of the conversation is still a
// line on that page.
import { useSyncExternalStore } from "react";
import type { RowKind } from "../shared/anatomy";

export interface Handing {
  /** The thing underneath (a Need's `about`), steady between renders. */
  about: string;
  /** Its condition: a different one is news. Never the day's "2 Days Late", which changes by itself. */
  sign: string;
  kind: RowKind;
  title: string;
  /** Why now, in a few words, as Needs You says it. */
  why?: string;
  /** `why` is what it holds, by name: "What Dot Flagged: Call Mom, Pay the Ref and 1 More". */
  holds?: true;
  lane: "handover" | "interrupt";
}

let handing: Handing | null = null;
const ears = new Set<() => void>();
const same = (a: Handing | null, b: Handing | null) => a === b || (!!a && !!b && a.about === b.about && a.sign === b.sign && a.title === b.title && a.why === b.why && a.lane === b.lane && a.kind === b.kind);
export function setHandover(h: Handing | null): void { if (!same(h, handing)) { handing = h; ears.forEach((f) => f()); } }
export function useHandover(): Handing | null {
  return useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => handing, () => null);
}

const KEY = (owner: string) => "haigen.handover.v1." + owner;
// `had` was `said` until 27 December 2026. The first build could mark a lead as said without ever drawing it (it took his saved thread
// loading for him sending a line), so its marks are not read: a thing he was never shown is still owed. His switch is kept as it was.
interface Kept { off?: boolean; had?: Record<string, { sign: string; day: string; dismissedAt?: number }> }
function read(owner: string): Kept {
  try { const v = JSON.parse(localStorage.getItem(KEY(owner)) ?? "{}") as Kept; return v && typeof v === "object" ? v : {}; } catch { return {}; }
}
function write(owner: string, k: Kept): void { try { localStorage.setItem(KEY(owner), JSON.stringify(k)); } catch { /* said again next open, no worse */ } }

/** HIS SWITCH (Needs You, This Page). On until he turns it off, on this phone, for this account. Off stops the line on an open; a thing
 *  with a clock time that cannot wait is still said, once. */
export const handoverOn = (owner: string): boolean => !read(owner).off;
export function setHandoverOn(owner: string, on: boolean): void { const k = read(owner); write(owner, { ...k, off: !on }); ears.forEach((f) => f()); }
export function useHandoverOn(owner: string): boolean {
  return useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => handoverOn(owner), () => true);
}

/** Not yet said today as it stands now. */
export function owedToday(owner: string, h: Pick<Handing, "about" | "sign">, today: string): boolean {
  const was = read(owner).had?.[h.about];
  return !(was && was.sign === h.sign && was.day === today);
}
/** He has had it: he answered it, swiped it, or went on with something else. Only the last thirty are kept. */
export function handed(owner: string, h: Pick<Handing, "about" | "sign">, today: string, dismissedAt?: number): void {
  const k = read(owner), had = Object.entries({ ...(k.had ?? {}), [h.about]: { sign: h.sign, day: today, dismissedAt } }).sort((a, b) => a[1].day.localeCompare(b[1].day)).slice(-30);
  write(owner, { off: k.off, had: Object.fromEntries(had) });
}

/** Undo only this dismissal. Reading Needs You, another lead and the account switch all keep their own state. */
export function dismissHandover(owner: string, h: Handing, today: string): () => boolean {
  const old = read(owner).had?.[h.about], at = Date.now();
  handed(owner, h, today, at);
  return () => {
    const k = read(owner), mark = k.had?.[h.about];
    if (!k.had || !mark || mark.sign !== h.sign || mark.day !== today || mark.dismissedAt !== at) return false;
    if (old) k.had[h.about] = old;
    else delete k.had[h.about];
    write(owner, k);
    return true;
  };
}

/** When his newest own line in a thread was said, for the line in the conversation: only his own send ends an open, never a thread
 *  that loads or an answer that lands (chat/HandoverLine.tsx). */
export function lastSaid(msgs: readonly { data: { role: string; ts: string } }[]): string | undefined {
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i]!.data.role === "user") return msgs[i]!.data.ts;
  return undefined;
}
