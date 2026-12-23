// TWO SHEETS OF THE DAY THAT OPEN FROM THE SIDEBAR (the clean-up of 22 December 2026). "Arrange This Page" and "See permissions" stood in the
// conversation under every day; they are settings, and "every page and list and setting lives in the pop-out sidebar". The day still draws
// them, because the order and the grant are its own; the sidebar asks for one here and the day opens it, now or when it is next drawn.
export type DayPanel = "tools" | "arrange" | "all";
let asked: DayPanel | null = null;
const ears = new Set<() => void>();
export function askDayPanel(p: DayPanel): void { asked = p; ears.forEach((f) => f()); }
/** The one asked for, once. */
export function takeDayPanel(): DayPanel | null { const p = asked; asked = null; return p; }
export function onDayPanel(f: () => void): () => void { ears.add(f); return () => { ears.delete(f); }; }
