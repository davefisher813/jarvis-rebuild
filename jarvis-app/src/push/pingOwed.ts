import { useSyncExternalStore } from "react";
import type { PingThing } from "./pingTarget";

// OWED: the thing a tapped alert named, until the page it lives on has it on the screen. The shell opens the place; the place takes the
// thing (hub/HubFlow.tsx for a message, a question and a request; today/Remodel.tsx for trouble). It is held in memory only: the address
// carried it through the boot, and nothing about a tap is worth keeping after it has landed. A thing nobody took in two minutes is let
// go, so a page opened much later never jumps by itself.
export const OWED_MS = 120_000;
export interface Owed extends PingThing { at: number }
let owed: Owed | null = null;
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());
const subscribe = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };

export function oweThing(t: PingThing, now = Date.now()): void { owed = { kind: t.kind, id: t.id, at: now }; tell(); }
/** The thing owed now, the same object until it is taken or another is owed. */
export function owedThing(now = Date.now()): Owed | null { return owed && now - owed.at < OWED_MS ? owed : null; }
/** Taken: it is on the screen, or the page has said why it is not. Only the one that was handed out is let go. */
export function takeThing(t: Owed): void { if (owed === t) { owed = null; tell(); } }
export function clearOwedThing(): void { if (owed) { owed = null; tell(); } }
/** The thing owed, for a page that can show it. Null when none is, or when the one there has gone stale. */
export function useOwedThing(): Owed | null {
  const o = useSyncExternalStore(subscribe, () => owed);
  return o && Date.now() - o.at < OWED_MS ? o : null;
}
