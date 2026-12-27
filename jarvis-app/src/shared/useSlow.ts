import { useEffect, useState } from "react";

/**
 * True once `waiting` has stood for `ms`, so a page can stop drawing bars and say plainly that it is still waiting, with the tap that
 * tries again. It runs no work and asks nothing of anybody: the read it is timing goes on, and an answer that lands late is still drawn.
 * `again` starts the count over (his Try Again).
 *
 * 27 December 2026: the server stopped answering and the Room showed grey bars with nothing said, for as long as the slowest read took.
 */
export function useSlow(waiting: boolean, ms: number, again: unknown = 0): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!waiting) return;
    const t = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(t);
  }, [waiting, ms, again]);
  return slow;
}
