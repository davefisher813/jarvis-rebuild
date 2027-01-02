// THE BAR A PAGE'S BACK STANDS IN, COMING AND GOING (31 December 2026). A live workout and an open note take the shell's bar away. A page that
// opened as the bar was coming back looked for it once, too early, and drew its own back under the bar's: two backs, one over the other, on
// Training after a pause. The bar says when it arrives and when it goes, and every back on the page looks again.
const looking = new Set<(bar: Element | null) => void>();
/** The bar's own ref: itself as it arrives, null as it goes (it is still in the page at that moment, so nobody may go and look for it). */
export const barChanged = (bar: Element | null): void => { for (const look of looking) look(bar); };
export const onBarChange = (look: (bar: Element | null) => void): (() => void) => { looking.add(look); return () => { looking.delete(look); }; };
