import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import type { ChatMessage } from "./ChatService";
import { askOf, isStale, openAsks, whichOpen, CARD_MS, type Ask, type LastAnswer } from "./ask";
import type { AskActs } from "./AskLine";
import { Asks, type AskDeps } from "./asks";
import { hearBusy, isBusy } from "./busy";
import { hearOpen, takeOpen } from "./askOpen";

// THE CONVERSATION'S ASKS, ON THE SCREEN (Dave's order, 26 December 2026). asks.ts does the work and ask.ts holds the rules; this is the part
// that needs a screen: which card is open, what he tapped last, and what is kept back while he is talking or typing.

export function useAsks(deps: AskDeps, msgs: readonly ChatMessage[], o: {
  /** An option that stands for words, answered as if he had typed them. */
  turn: (words: string) => void;
  /** He answers in his own words: the one box is his, with the question above it. */
  answerIn: (m: ChatMessage, a: Ask) => void;
}): { asks: Asks; openId: string | null; held: ReadonlySet<string>; on: AskActs; now: number; said: () => void } {
  const latest = useRef({ deps, o });
  latest.current = { deps, o };
  const asks = useMemo(() => new Asks(() => latest.current.deps), []);
  const [tapped, setTapped] = useState<string | null>(null);
  const [last, setLast] = useState<LastAnswer | null>(null);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const busy = useSyncExternalStore(hearBusy, isBusy);
  const now = Date.now();

  // WHAT CAME UP WHILE HE WAS TALKING OR TYPING IS NOT DRAWN UNTIL HE STOPS. It is in Needs You at once, and it is in the conversation the
  // moment he is done. A card that was on the screen before he began stays where it is.
  const drawn = useRef(new Set<string>());
  const open = openAsks(msgs).map((m) => m.id);
  const held = useMemo(() => new Set(busy ? open.filter((id) => !drawn.current.has(id)) : []), [busy, open.join(",")]);
  useEffect(() => { if (!busy) drawn.current = new Set(open); }, [busy, open.join(",")]);

  // A line in Needs You opens the card it is about.
  useEffect(() => { const look = () => { const id = takeOpen(); if (id) setTapped(id); }; look(); return hearOpen(look); }, []);

  const shown = msgs.filter((m) => !held.has(m.id));
  const openId = whichOpen(shown, tapped, last, now);
  // A card folds by itself when its five minutes are over, and never while he is in the middle of something.
  useEffect(() => {
    const a = openId ? askOf(msgs.find((m) => m.id === openId)) : null;
    if (!a?.act) return;
    const t = setTimeout(tick, Math.max(0, a.at + CARD_MS - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [openId, msgs]);
  // Opened by him after its time: drawn again from the record as it is now.
  useEffect(() => {
    const m = tapped ? msgs.find((x) => x.id === tapped) : undefined, a = askOf(m);
    if (m && a?.state === "open" && isStale(a, Date.now())) void asks.redraw(m.id, a);
  }, [tapped, asks]);

  const answered = useCallback((a: Ask) => { setLast({ at: Date.now(), kind: a.kind }); setTapped(null); }, []);
  const on = useMemo<AskActs>(() => ({
    yes: (m, a) => { if (!asks.tap()) return; answered(a); void asks.yes(m.id, a); },
    no: (m, a) => { if (!asks.tap()) return; answered(a); void asks.no(m.id, a); },
    pick: (m, a, key) => { if (!asks.tap()) return; answered(a); void asks.pick(m.id, a, key).then((r) => { if (r) latest.current.o.turn(r.say); }); },
    words: (m, a) => { latest.current.o.answerIn(m, a); },
    edit: (m, a, key, value) => { setTapped(m.id); void asks.edit(m.id, a, key, value); },
    open: (m, a) => { asks.opened(); setTapped(m.id); if (isStale(a, Date.now())) void asks.redraw(m.id, a); },
    retry: (m, a) => { if (asks.tap()) void asks.retry(m.id, a); },
    undo: (m) => { void asks.undo(m.id); },
  }), [asks, answered]);
  const said = useCallback(() => { asks.said(); setTapped(null); }, [asks]);
  return { asks, openId, held, on, now, said };
}
