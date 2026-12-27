import { useEffect, useSyncExternalStore } from "react";

// WHERE HE IS, SAID BY THE PAGE THAT IS OPEN (24 December 2026; Alfred's walk of the wide layout: Training opened and the menu kept
// Brain lit). Training, Contacts, an area and the rest are pages inside the Brain tab, and the menu beside the page only knew the tab,
// so every one of them lit "Brain". The page that is open names itself here and the menu lights its own line. The deepest page wins:
// Training stands inside the Health area. One tiny store, the shape gym/sessionChrome.ts already has.
const open = new Map<object, { key: string; depth: number }>();
const listeners = new Set<() => void>();
const tell = () => { for (const l of listeners) l(); };
const now = (): string | null => {
  let best: { key: string; depth: number } | null = null;
  for (const o of open.values()) if (!best || o.depth > best.depth) best = o;
  return best?.key ?? null;
};

/** Names the menu line this page is, while it is open. Null names none. */
export function useNamesPlace(key: string | null, depth: number): void {
  useEffect(() => {
    if (!key) return;
    const me = {};
    open.set(me, { key, depth });
    tell();
    return () => { open.delete(me); tell(); };
  }, [key, depth]);
}
/** Every page that names itself now, the outermost first: Training stands inside its area, and a return to it needs both (shell/lastPlace.ts). */
export function placesOpen(): string[] {
  return [...open.values()].sort((a, b) => a.depth - b.depth).map((o) => o.key);
}
/** The line of the menu the open page belongs to, or null when the tab itself says it. */
export function usePlaceOpen(): string | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, now, () => null);
}
