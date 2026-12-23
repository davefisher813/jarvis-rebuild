import { useEffect, type RefObject } from "react";

/** A conversation at its foot stays there while it grows or the keyboard takes room; one he has scrolled up is left where he is reading. */
export function useKeepFoot(end: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const page = on ? end.current?.closest<HTMLElement>(".app-scroll") : null;
    if (!page || typeof ResizeObserver === "undefined") return;
    let foot = true, top = page.scrollTop;
    const look = () => {
      if (page.scrollHeight - page.clientHeight - page.scrollTop < 80) foot = true; else if (page.scrollTop < top) foot = false;
      top = page.scrollTop;
    };
    const room = new ResizeObserver(() => { if (foot) page.scrollTop = page.scrollHeight; });
    room.observe(page);
    if (end.current?.parentElement) room.observe(end.current.parentElement);
    page.addEventListener("scroll", look, { passive: true });
    return () => { page.removeEventListener("scroll", look); room.disconnect(); };
  }, [end, on]);
}
