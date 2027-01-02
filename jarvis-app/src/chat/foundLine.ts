// GOING TO A LINE, AND MARKING IT FOR A MOMENT. The one way the app shows "this is the one": the page is moved until the line is in its
// middle and the line wears `chat-row-found` (styles/shell.css) for under two seconds. First built for the conversation's own search
// (chat/ConversationTools.tsx, 26 December 2026); the Room and Needs You use the same one for the thing a tapped alert named (27 December
// 2026, push/pingOwed.ts). A new place that needs it calls this; it does not draw a second highlight.

/** How long the mark stays. */
export const FOUND_MS = 1800;

/** The line that carries this value in this attribute. Where the browser cannot escape a value for a selector, the lines are looked through. */
export const lineBy = (attr: string, value: string) => (): HTMLElement | null => {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return document.querySelector<HTMLElement>(`[${attr}="${CSS.escape(value)}"]`);
  for (const el of document.querySelectorAll<HTMLElement>(`[${attr}]`)) if (el.getAttribute(attr) === value) return el;
  return null;
};
/** The line of one message, in the conversation or the Room: both draw `data-mid` on the row that holds the bubble. */
export const messageLine = (id: string) => lineBy("data-mid", id);

/** Moves the page to the line `find` returns and marks it. A line that is not drawn yet (folded days opening, a page arriving) is waited
 *  for, a frame at a time, for about two seconds; `wait` asks for the first look on the next frame. */
export function showFound(find: () => HTMLElement | null, wait = false, left?: () => void): void {
  let tries = 0, again = true;
  const go = () => {
    const el = find();
    if (!el) { if (++tries < 120) requestAnimationFrame(go); return; }
    // Only the page is moved. scrollIntoView also moves every clipped box above the line, and the conversation slid out of its own frame.
    const page = el.closest<HTMLElement>(".app-scroll");
    if (page) {
      const r = el.getBoundingClientRect(), p = page.getBoundingClientRect();
      // A page that keeps itself at its foot is told he has left it, before the move (ChatFlow's leftFoot).
      left?.();
      page.scrollTop += r.top - p.top - Math.max(0, (p.height - r.height) / 2);
      // A card gone to from Needs You opens as he lands on it, and is taller than the line it was: the whole of it is brought into sight, once.
      // Gone from that page by then, there is nothing to look at again.
      if (again) { again = false; setTimeout(() => { const now = page.isConnected ? find() : null; if (now && Math.abs(now.getBoundingClientRect().height - r.height) > 4) go(); }, 250); }
      // The conversation keeps itself at its foot while he is there (ChatFlow's atFoot), and it learns he has left from a scroll event. The
      // browser sends that a frame late: the unfolding days resized the thread first, and the page was pulled back to the foot under the
      // jump, some of the time. Said now, in the same breath as the move.
      page.dispatchEvent(new Event("scroll"));
    }
    else el.scrollIntoView?.({ block: "center" });
    el.classList.add("chat-row-found");
    setTimeout(() => el.classList.remove("chat-row-found"), FOUND_MS);
  };
  if (wait) requestAnimationFrame(go); else go();
}
