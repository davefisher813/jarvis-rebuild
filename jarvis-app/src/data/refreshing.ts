import { useEffect, useState } from "react";

// THE LIST IS BEING CHECKED (M055, Dave, 22 December 2026: "Keep prior view > Show refresh status"). The cached list has always stayed up
// while the server is asked; nothing said it was being asked. CachedAdapter counts a refresh out and back in here, by entity type, and a
// page that draws that type says "Refreshing" once it has taken 400 ms (fine:47), so a fast refresh never flickers.
const open = new Map<string, number>();
const subs = new Set<() => void>();

export function refreshStarted(type: string): () => void {
  open.set(type, (open.get(type) ?? 0) + 1);
  subs.forEach((f) => f());
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    const n = (open.get(type) ?? 1) - 1;
    if (n > 0) open.set(type, n); else open.delete(type);
    subs.forEach((f) => f());
  };
}

export const REFRESH_WORD_AFTER_MS = 400;

export function useRefreshing(types: readonly string[]): boolean {
  const [shown, setShown] = useState(false);
  const key = types.join(",");
  useEffect(() => {
    const want = key.split(",");
    let timer: ReturnType<typeof setTimeout> | null = null;
    const look = () => {
      if (want.some((t) => open.has(t))) {
        timer ??= setTimeout(() => setShown(true), REFRESH_WORD_AFTER_MS);
      } else {
        if (timer) clearTimeout(timer);
        timer = null;
        setShown(false);
      }
    };
    subs.add(look);
    look();
    return () => { subs.delete(look); if (timer) clearTimeout(timer); };
  }, [key]);
  return shown;
}
