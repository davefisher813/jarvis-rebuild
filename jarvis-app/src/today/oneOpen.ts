import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

// FULL DAY OPENS ONE SECTION AT A TIME (26 December 2026). Dave: "How can we do a better job with subheaders, sectioning off, heirachy,
// constrasting, color coding ect?", and of the team's drawn answers in the Room: "finish brainstorming then apply all of them". The sweep of
// 51 pages named Full Day the worst: nine sections, one after another, 3,300 points of scroll. The team's pick for this page alone was the
// third drawn direction, Open One at a Time: the page is a short list of its sections, each with what it holds and one sentence, and the
// first stands open.
//
// It folds the page as it is, and rebuilds none of it. Every row under a head is the row it was: its check, its swipe, its sheet (his lock
// of 5 October 2026), the frozen guide inside Your Day, and the order of the day he set on 19 August. A section is a head (.sh2) and whatever
// follows it up to the next head, wherever the page nests them, so a part that draws its own head (Reminders, Your Day) folds like the rest
// and needs to know nothing. A shut section is out of view, not out of the page: nothing is unmounted, so a part that must mount to know
// whether it is empty still does.

const HEAD = ".sh2";
const isHead = (el: Element) => el.matches(HEAD) && !el.closest(".card, .sheet-scrim");
const headIn = (el: Element): Element | null => Array.from(el.querySelectorAll(HEAD)).find(isHead) ?? null;
export const headsOf = (root: Element): Element[] => Array.from(root.querySelectorAll(HEAD)).filter(isHead);
export const nameOf = (head: Element): string => (head.querySelector(".t")?.textContent ?? "").trim();

/** What stands under a head: everything after it in the page's own order, up to the next head, however deep that head is nested. */
export function bodyOf(head: Element, root: Element): Element[] {
  const out: Element[] = [];
  const upTo = (box: Element, stop: Element): void => {
    for (const k of Array.from(box.children)) {
      if (k === stop) return;
      if (k.contains(stop)) { upTo(k, stop); return; }
      out.push(k);
    }
  };
  for (let at: Element | null = head; at && at !== root; at = at.parentElement) {
    for (let s = at.nextElementSibling; s; s = s.nextElementSibling) {
      if (isHead(s)) return out;
      const inner = headIn(s);
      if (inner) { upTo(s, inner); return out; }
      // The page's own last line (its "Add a Task") belongs to the page, not to the last section: folded with it, the one next step on an
      // empty day was out of view (found by the walk at 430, 28 December 2026; a test without a stylesheet could not see it).
      if (!s.matches(".screen-foot, [data-page-foot]")) out.push(s);
    }
  }
  return out;
}

/** Marks the page: one head open, the rest shut, and what is under a shut head out of view. `open` undefined is a page nobody has
 *  touched (the first section stands open); null is all of them shut by his own tap. Returns the names, in the page's order. */
export function applyFold(root: Element, open: string | null | undefined): string[] {
  const heads = headsOf(root), names = heads.map(nameOf);
  // A page with one section has nothing to choose between: it stays as it was.
  const folding = heads.length > 1;
  const want = open === undefined ? names[0] : open;
  root.querySelectorAll("[data-folded]").forEach((el) => el.removeAttribute("data-folded"));
  heads.forEach((h, i) => {
    const name = h.querySelector(".t");
    if (!folding) { h.removeAttribute("data-fold"); h.removeAttribute("data-forwards"); name?.removeAttribute("role"); name?.removeAttribute("tabindex"); name?.removeAttribute("aria-expanded"); name?.removeAttribute("data-say"); return; }
    const on = names[i] === want;
    h.setAttribute("data-fold", on ? "open" : "shut");
    // The head's whole line takes the tap for its name, and says so in the DOM (CLAUDE.md, 30 October 2026: a row that forwards its tap
    // must say so, or an audit measures the 29 point name and not the 44 point line; tools/route-states.mjs reads this).
    h.setAttribute("data-forwards", ".t");
    // The name is the control a keyboard and a screen reader find; a tap anywhere on the head's line does the same.
    if (name) {
      name.setAttribute("role", "button"); name.setAttribute("tabindex", "0"); name.setAttribute("aria-expanded", on ? "true" : "false");
      // Shut, its one sentence stands under its name (drawn by the stylesheet from this, so the page's own nodes are never added to).
      const say = h.getAttribute("data-say");
      if (!on && say) name.setAttribute("data-say", say); else name.removeAttribute("data-say");
    }
    if (!on) for (const b of bodyOf(h, root)) b.setAttribute("data-folded", "");
  });
  return names;
}

/** Folds the page under `root`. Off (`on` false) leaves the page exactly as it was. */
export function useOneOpen(root: RefObject<HTMLElement | null>, on = true): void {
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !on) return;
    applyFold(el, open);
    // The page redraws under us (mail arrives, a task is ticked, a part finds it is empty): mark it again. Only children are watched, and
    // marking writes attributes alone, so this never answers itself.
    if (typeof MutationObserver === "undefined") return;
    const mo = new MutationObserver(() => applyFold(el, open));
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [root, on, open]);
  useEffect(() => {
    const el = root.current;
    if (!el || !on) return;
    const headAt = (t: EventTarget | null): Element | null => {
      const at = t instanceof Element ? t : null;
      const head = at?.closest(HEAD + "[data-fold]") ?? null;
      // A door on the head (See All, Add, Clear All) is its own tap, never the fold's.
      if (!head || !el.contains(head) || (at && at.closest("button, a, input, select, textarea") && head.contains(at.closest("button, a, input, select, textarea")))) return null;
      return head;
    };
    const turn = (head: Element) => setOpen(head.getAttribute("data-fold") === "open" ? null : nameOf(head));
    const click = (e: MouseEvent) => { const h = headAt(e.target); if (h) turn(h); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const t = e.target instanceof Element ? e.target : null;
      if (!t?.matches(HEAD + "[data-fold] .t")) return;
      e.preventDefault();
      const h = t.closest(HEAD); if (h) turn(h);
    };
    el.addEventListener("click", click);
    el.addEventListener("keydown", key);
    return () => { el.removeEventListener("click", click); el.removeEventListener("keydown", key); };
  }, [root, on]);
}

/** What a shut section says of itself: the number at the right of its head and the one sentence under its name. Spread onto the head.
 *  A count of none is not drawn: a zero at the right of a head says nothing its sentence does not. */
export function foldSays(say?: string | null | false, mark?: string | number | null | false, tone?: "late" | "due" | "good"): Record<string, string> {
  return { ...(say ? { "data-say": say } : {}), ...(mark ? { "data-mark": String(mark) } : {}), ...(tone ? { "data-tone": tone } : {}) };
}
