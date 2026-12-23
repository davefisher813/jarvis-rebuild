import { useEffect, useState } from "react";

/** Wide enough for the sidebar to stand beside the page (fine:20, "Split at 768 px"), and tall enough: a phone on its side keeps the phone's layout. The rail at 1024 (fine:19) is the stylesheet's. */
const QUERY = "(min-width: 768px) and (min-height: 500px)";
const list = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(QUERY) : null);

export function useWide(): boolean {
  const [wide, setWide] = useState(() => list()?.matches ?? false);
  useEffect(() => {
    const m = list();
    if (!m?.addEventListener) return;
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}
