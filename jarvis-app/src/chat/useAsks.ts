import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { ChatMessage } from "./ChatService";
import { askOf, isStale, openAsks, whichOpen, CARD_MS, type Ask, type AskOption, type LastAnswer } from "./ask";
import type { AskActs } from "./AskLine";
import { Asks, type AskDeps } from "./asks";
import { hearOpen, takeOpen } from "./askOpen";
import type { SuggestKind } from "../suggest/behaviour";
import type { SaidToCard } from "./saidToCard";
import { showToast } from "../shared/toast";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";

/** Nothing is being kept back: one set for always, so a screen that holds nothing is never drawn again for it. */
const NONE: ReadonlySet<string> = new Set();
/** A tap on a card that could not be carried through is said, and stays said until he closes it. The card is where it was. */
const saysSo = (p: Promise<unknown>) => { void p.catch(() => showToast({ error: true, message: WRITE_FAILED_MESSAGE })); };

// THE CONVERSATION'S ASKS, ON THE SCREEN (Dave's order, 26 December 2026). asks.ts does the work and ask.ts holds the rules; this is the part
// that needs a screen: which card is open, what he tapped last, and what is kept back while he is talking or typing.

export function useAsks(deps: AskDeps, msgs: readonly ChatMessage[], o: {
  /** An option that stands for words, answered as if he had typed them. `key`: which one he picked. */
  turn: (words: string, key: string, m: ChatMessage) => void;
  /** One he gave to his agents. */
  hand: (job: string, m: ChatMessage) => void;
  /** His answer to one of them. */
  tell: (a: Ask, o: AskOption, m: ChatMessage) => void;
  /** He answers in his own words: the one box is his, with the question above it. */
  answerIn: (m: ChatMessage, a: Ask) => void;
  /** In the tap itself, before anything is written: the phone opens another app only from a tap (a text he said yes to). */
  tapped: (a: Ask) => void;
  /** Its finished line is tapped to open what it made again: the text, the draft. */
  show: (a: Ask) => void;
  /** A setting of his stands in the way of it: open where that is set. */
  allow: () => void;
  /** A kind of suggestion he stopped, or took back. */
  kind: (kind: SuggestKind, stop: boolean) => void;
  /** He is talking or typing in the box (box/capturing.ts). */
  busy: boolean;
}): { asks: Asks; openId: string | null; held: ReadonlySet<string>; on: AskActs; now: number; said: () => void; /** The card that was open when he began the line he is on. `his`: he opened it himself. */ up: () => { id: string; his: boolean } | null;
  /** What that line says to it, done as the tap would do it (saidToCard.ts). */ saidTo: (m: ChatMessage, a: Ask, how: SaidToCard) => Promise<void> } {
  const latest = useRef({ deps, o });
  latest.current = { deps, o };
  const asks = useMemo(() => new Asks(() => latest.current.deps), []);
  const [tap, setTap] = useState<{ id: string; at: number } | null>(null);
  const tapped = tap?.id ?? null, setTapped = useCallback((id: string | null) => setTap(id ? { id, at: Date.now() } : null), []);
  const [last, setLast] = useState<LastAnswer | null>(null);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const now = Date.now();

  // WHILE HE IS TALKING OR TYPING NOTHING COMES UP AND NOTHING ASKS. What was raised meanwhile is not drawn at all until he stops (it is in
  // Needs You at once). A card that was open before he began folds to its one row, so he keeps his place and nothing is put in front of him;
  // it opens again when he stops. A row he taps himself is his own doing, and opens.
  const { busy } = o, drawn = useRef(new Set<string>()), from = useRef(0), was = useRef(false);
  if (busy !== was.current) { was.current = busy; from.current = now; }
  const open = openAsks(msgs).map((m) => m.id), back = busy ? open.filter((id) => !drawn.current.has(id)).join(",") : "";
  const held = useMemo(() => (back ? new Set(back.split(",")) : NONE), [back]);
  // One that came up meanwhile has not been in front of him yet, so it still opens by itself when he stops, whatever he said in between.
  const unseen = useRef(new Set<string>());
  useEffect(() => { for (const id of held) unseen.current.add(id); }, [held]);
  useEffect(() => { if (!busy) drawn.current = new Set(open); });

  // A line in Needs You opens the card it is about, once this conversation has it in hand.
  useEffect(() => { const look = () => { const id = takeOpen((x) => msgs.some((m) => m.id === x)); if (id) setTapped(id); }; look(); return hearOpen(look); }, [setTapped, msgs]);

  const shown = msgs.filter((m) => !held.has(m.id));
  const openId = busy ? (tap && tap.at > from.current ? tap.id : null) : whichOpen(shown, tapped, last, now, unseen.current);
  // What was in front of him when he began the line he is on. A "no" in it can be about that card and about no other.
  const before = useRef<{ id: string; his: boolean } | null>(null);
  useEffect(() => { if (!busy || openId) before.current = openId ? { id: openId, his: openId === tapped } : null; });
  const up = useCallback(() => before.current, []);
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
    if (m && a?.state === "open" && isStale(a, Date.now())) saysSo(asks.redraw(m.id, a));
  }, [tapped, asks]);

  const answered = useCallback((a: Ask) => { setLast({ at: Date.now(), kind: a.kind }); setTapped(null); }, [setTapped]);
  /** One of a choice's options: a change is made or goes up on its own card, and what else it stands for is said, handed off or carried back. */
  const picked = useCallback(async (m: ChatMessage, a: Ask, key: string) => {
    const r = await asks.pick(m.id, a, key), to = latest.current.o;
    if (!r) return;
    if ("say" in r) to.turn(r.say, key, m); else if ("job" in r) to.hand(r.job, m); else to.tell(r.answered, r.option, m);
  }, [asks]);
  /** Why a suggestion is not wanted, and, where it is the whole kind, that it is not to be brought up again. */
  const because = useCallback(async (m: ChatMessage, a: Ask, why: "fine" | "stop" | "later") => {
    if (a.idea && (why === "stop" || a.idea.why === "stop")) latest.current.o.kind(a.idea.kind, why === "stop");
    await asks.wave(m.id, a, why);
  }, [asks]);
  const on = useMemo<AskActs>(() => ({
    yes: (m, a) => {
      if (!asks.tap()) return;
      // Past its five minutes it is not acted on: the tap draws it again where it stands, open, and the next tap is on what is true now.
      if (isStale(a, Date.now())) { setTapped(m.id); saysSo(asks.redraw(m.id, a)); return; }
      latest.current.o.tapped(a); answered(a); saysSo(asks.yes(m.id, a));
    },
    show: (_m, a) => { if (asks.tap()) latest.current.o.show(a); },
    no: (m, a) => { if (!asks.tap()) return; answered(a); saysSo(asks.no(m.id, a)); },
    pick: (m, a, key) => { if (!asks.tap()) return; answered(a); saysSo(picked(m, a, key)); },
    words: (m, a) => { latest.current.o.answerIn(m, a); },
    edit: (m, a, key, value) => { setTapped(m.id); saysSo(asks.edit(m.id, a, key, value)); },
    open: (m) => { asks.opened(); setTapped(m.id); },
    // Drawn again, it is the card he has just tapped, so it stands open.
    retry: (m, a) => { if (!asks.tap()) return; setTapped(m.id); saysSo(asks.retry(m.id, a)); },
    undo: (m) => { saysSo(asks.undo(m.id)); },
    flip: (m, a) => { if (asks.tap()) saysSo(asks.flip(m.id, a)); },
    allow: () => { latest.current.o.allow(); },
    because: (m, a, why) => { if (asks.tap()) saysSo(because(m, a, why)); },
    undoAll: (ids) => { saysSo((async () => { for (const id of [...ids].reverse()) await asks.undo(id); })()); },
  }), [asks, answered, setTapped, picked, because]);
  // Said and not tapped, there is no thumb over the next one of the same plan: it opens, as the next question does.
  const saidTo = useCallback(async (m: ChatMessage, a: Ask, how: SaidToCard): Promise<void> => {
    const { asks: all, tapped: tell } = { asks, tapped: latest.current.o.tapped };
    setTapped(null);
    if ("which" in how || "wait" in how) { setTapped(m.id); return; }
    if ("no" in how) await all.no(m.id, a);
    else if ("why" in how) await because(m, a, how.why);
    else if ("pick" in how) await picked(m, a, how.pick);
    else if (a.kind === "suggestion") await picked(m, a, a.options![0]!.key);
    else if (isStale(a, Date.now())) { setTapped(m.id); await all.redraw(m.id, a); }
    else { tell(a); await all.yes(m.id, a); }
    const next = a.plan ? openAsks(await latest.current.deps.list()).filter((x) => askOf(x)!.plan?.id === a.plan!.id)[0] : undefined;
    if (next) setTapped(next.id);
  }, [asks, because, picked, setTapped]);
  const said = useCallback(() => {
    asks.said(); setTapped(null);
    // What he has had in front of him folds when he goes on to something else.
    for (const id of unseen.current) if (drawn.current.has(id)) unseen.current.delete(id);
  }, [asks, setTapped]);
  return { asks, openId, held, on, now, said, up, saidTo };
}
