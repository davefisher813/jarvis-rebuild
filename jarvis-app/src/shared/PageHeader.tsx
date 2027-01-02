import { useEffect, useRef, useState, type ReactNode } from "react";
import BackPill from "./BackPill";
import { PageHero } from "../core/CorePage";

// The sticky bar always paints the page colour, including before the first scroll (Dave, 23 December 2026).
// The large title and search scroll below it. The condensed title accounts for the safe area above the row.
const BAR_H = 45; // 44px row + hairline

function safeTopPx(): number {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") return 0;
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--safe-top");
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

// THE APP DOES NOT SCROLL THE DOCUMENT (SHARED-F-01, 2026-09-05). .app-shell
// is 100dvh and .app-scroll inside it is the thing with overflow-y: auto, so
// window.scrollY is 0 forever and a scroll event on an element does not bubble
// to window. Verified by running it: scroll .app-scroll to 120, dispatch, and
// the window listener fires zero times. Which means the `scrolled` signal
// below, and the whole 2026-08-29 fix for the band Dave photographed, has
// never once been true inside the app.
//
// So find the box that actually scrolls: the nearest scrolling ancestor of the
// probe, which is .app-scroll on a page and the sheet's own scroller inside a
// sheet. window stays the fallback for anywhere the document really is the
// scroller (jsdom, the preview harness), so nothing that worked stops working.
function scrollerOf(el: Element | null): HTMLElement | null {
  if (typeof document === "undefined") return null;
  for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
    try {
      const oy = getComputedStyle(n).overflowY;
      if (oy === "auto" || oy === "scroll") return n;
    } catch { /* jsdom without a stylesheet: fall through to the class */ }
  }
  return document.querySelector<HTMLElement>(".app-scroll");
}

// A scroll adds the hairline immediately. Condensing waits for the large title to leave the screen.
export function useCondensed(): [(el: HTMLDivElement | null) => void, boolean, boolean] {
  const [on, setOn] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const ioRef = useRef<IntersectionObserver | null>(null);
  // Kept so the scroll effect can start from the probe and walk up to whatever
  // is actually scrolling underneath it (SHARED-F-01).
  const probeRef = useRef<HTMLDivElement | null>(null);
  const attach = (el: HTMLDivElement | null) => {
    ioRef.current?.disconnect();
    probeRef.current = el;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => { const e = entries[0]; if (e) setOn(!e.isIntersecting); },
      // The probe sits just under the large title; the title crosses beneath
      // the bar's REAL bottom edge, notch included.
      { rootMargin: `-${BAR_H + safeTopPx()}px 0px 0px 0px` },
    );
    io.observe(el);
    ioRef.current = io;
  };
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Refs are attached before effects run, so the probe is already in the
    // tree and the walk lands on the real scroller rather than on window.
    const box = scrollerOf(probeRef.current);
    const read = () => setScrolled(box ? box.scrollTop > 0 : window.scrollY > 0);
    read();
    const target: Window | HTMLElement = box ?? window;
    target.addEventListener("scroll", read, { passive: true });
    return () => target.removeEventListener("scroll", read);
  }, []);
  useEffect(() => () => ioRef.current?.disconnect(), []);
  return [attach, on, scrolled];
}

// THE PAGE HEAD (D3 A, signed by Dave in the app, 22 December 2026: "Large Name and a Sentence: A page opens with its name large and one
// sentence about what matters there"). A page either says its sentence or draws its own hero; the type refuses one that does neither.
type Opening = { lead: ReactNode; hero?: undefined } | { lead?: undefined; hero: ReactNode };

export default function PageHeader({ title, back, onBack, actions, headActions, hero, lead, children }: Opening & {
  title: string;
  back?: string;
  onBack?: () => void;
  // Bar-resident controls (circular accent buttons, filters). Never floating.
  actions?: ReactNode;
  // Rendered under the large title: search, chips.
  children?: ReactNode;
  /** BESIDE THE LARGE TITLE (2026-09-17, the Unified Headers mockups). The
   *  five Life pages put their one options control here rather than in the
   *  bar: at rest the bar is empty, and a control floating alone up there
   *  belongs to nothing on the screen. `actions` is still the bar's own slot
   *  and every other page keeps using it. */
  headActions?: ReactNode;
}) {
  const [probe, on, scrolled] = useCondensed();
  return (
    <>
      <div className={"pagebar" + (on ? " on" : "") + (scrolled ? " solid" : "")}>
        <div className="pagebar-row">
          {back && onBack ? <BackPill label={back} onClick={onBack} /> : <span />}
          <div className="pagebar-title">{title}</div>
          <div className="pagebar-acts">{actions}</div>
        </div>
      </div>
      <div className="pagehead">
        {hero === undefined
          ? <PageHero title={title} lead={lead} acts={headActions} />
          // A page's own hero (a person, a decision, Email's date) keeps its options control beside it.
          : headActions
            ? <div className="pagehead-row"><div className="pagehead-titlebox">{hero}</div><div className="pagehead-acts">{headActions}</div></div>
            : hero}
        <div ref={probe} />
        {children}
      </div>
    </>
  );
}

// Circular bar action (the pencil, the plus): 32pt, accent glyph on press-3.
export function BarAction({ label, onClick, children }: { label: string; onClick?: () => void; children: ReactNode }) {
  return (
    <button className="barbtn" aria-label={label} onClick={onClick}>{children}</button>
  );
}

// The word version of BarAction (2026-08-24, bulk select). Select, Done and
// Cancel are verbs with no honest glyph: a checklist icon for "Select" is a
// guess the user has to decode, and Done as a tick is the same tick that
// means "complete this task" three rows below. Words, in the bar, the way
// every list on this platform does it.
//
// Its own component rather than a bare <button className="barbtn"> at each
// call site, so the two cannot drift and so the hit area lives in one place.
export function BarText({ label, onClick, strong }: { label: string; onClick?: () => void; strong?: boolean }) {
  return (
    <button className={"bar-text" + (strong ? " strong" : "")} onClick={onClick}>{label}</button>
  );
}
