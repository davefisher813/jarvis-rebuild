// A LINE IN NEEDS YOU OPENS THE VERY CARD IT IS ABOUT (Dave's order, 26 December 2026: unanswered asks "also live in Needs You without
// duplicating the record"). The page says which one and the conversation takes it, once. Held for the visit only: it is a tap on its way.
let want: string | null = null;
const ears = new Set<() => void>();
export function openAsk(id: string): void { want = id; ears.forEach((fn) => fn()); }
export function takeOpen(): string | null { const id = want; want = null; return id; }
export function hearOpen(fn: () => void): () => void { ears.add(fn); return () => { ears.delete(fn); }; }
