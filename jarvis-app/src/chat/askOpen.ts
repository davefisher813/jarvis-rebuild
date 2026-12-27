// A LINE IN NEEDS YOU OPENS THE VERY CARD IT IS ABOUT (Dave's order, 26 December 2026: unanswered asks "also live in Needs You without
// duplicating the record"). The page says which one, and the conversation that holds it takes it, once. Held for the visit only: it is a tap on
// its way.
import { openChat } from "./aboutRecord";
import { oweJump } from "./chatTools";

let want: string | null = null;
const ears = new Set<() => void>();
export function openAsk(id: string): void { want = id; ears.forEach((fn) => fn()); }
/** The one he asked for, if this conversation has it. One that is in another conversation, or not read in yet, waits for the one that has it. */
export function takeOpen(has: (id: string) => boolean): string | null {
  const id = want;
  if (id === null || !has(id)) return null;
  want = null;
  return id;
}
export function hearOpen(fn: () => void): () => void { ears.add(fn); return () => { ears.delete(fn); }; }

/** From any page: the conversation it stands in, at the card, with the card open. */
export function goToAsk(id: string, thread: string | null): void { openAsk(id); oweJump(id); openChat(thread); }
