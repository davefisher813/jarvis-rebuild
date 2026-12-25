import { useEffect, useState } from "react";

/** Wide enough for the sidebar to stand beside the page (fine:20, "Split at 768 px"), and tall enough: a phone on its side keeps the phone's layout. */
const QUERY = "(min-width: 768px) and (min-height: 500px)";
const list = (q: string) => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(q) : null);

export const useWide = (): boolean => useMedia(QUERY);

export function useMedia(query: string): boolean {
  const [wide, setWide] = useState(() => list(query)?.matches ?? false);
  useEffect(() => {
    const m = list(query);
    if (!m?.addEventListener) return;
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return wide;
}
