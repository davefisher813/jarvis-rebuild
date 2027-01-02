import { useEffect, useRef, useState } from "react";
import { useUserId } from "../data/NotesProvider";
import { dismissHandover, handed, owedToday, useHandover, useHandoverOn, type Handing } from "../deliver/handover";
import { noteOpen } from "../deliver/opens";
import { needsSays } from "../deliver/words";
import { useWaiting } from "../shell/useWaiting";
import { LineGlyph } from "../shared/lineIcons";
import { pressable } from "../shared/pressable";
import SwipeAway from "../shared/SwipeAway";
import { titleCase } from "../shared/casing";
import { todayISO } from "../tasks/grouping";

// THE HANDOVER, AS ONE LINE (Alfred's order of 26 December 2026, from the agents' brainstorm: "one short handover when Dave opens the
// conversation, the thing that needs him first, single pop-ups only for what cannot wait").
//
// When he opens the main conversation and something needs him, one line says so, as the newest thing in the thread: how many,
// and the one to start with, in the same words and the same count as the Needs You page. The name opens that page. That is all of it.
//
//  - ONLY WHEN SOMETHING NEEDS HIM. With nothing waiting, nothing is drawn: never a greeting, never an all-clear.
//  - ONE LINE, ONE THING. Never a list and never a card; the full list is Needs You.
//  - ONCE. Sent on, swiped, tapped, or seen on Needs You itself, it is not said again that day unless a different thing leads.
//  - NEVER WHILE HE IS TALKING OR TYPING, and never over a card or a turn in hand (`hold`): it waits, and comes up when he has stopped.
//    Once drawn it stays where it is, because a line that left as he typed would move the page under his thumbs.
//  - IT IS NOT SAID TO THE MODEL AND NOT SAVED. It is the state of the list, not a message: nothing here is conversation.
//  - A TAP ON IT IS NOT AN APPROVAL of anything. It opens a page.
//  - WHAT CANNOT WAIT IS THE SAME LINE, drawn at once and not only on an open (deliver/lanes.ts, the interrupt lane): a thing with a
//    clock time that falls before he is next likely to be here.
//
// IT IS A NOTICE, SO IT WEARS THE ONE ALERT SHAPE AND SWIPES AWAY (laws/alertLine.test.ts, laws/swipeAway.test.ts; Dave, 24 December
// 2026: "One alert, one shape"): the quiet note, its icon in ink on the thread's margin and the words right after it. It was first
// drawn as a bubble in HAiGEN's voice, and the law refused it, rightly: it is not a message, nothing saved it and no model wrote it,
// so it must not look like one.
//
// HIS REDESIGN OF 23 DECEMBER 2026 says nothing is stacked on the conversation: no greeting, no day card, no Needs You block. This is
// read as inside that: one quiet line in the flow of the thread that leaves on a swipe, and one switch on
// Needs You (This Page) takes it out for good. If he reads it as stacking, it is one switch for him and one import for the build.
//
// WHAT ENDS AN OPEN IS HIS OWN SEND, NEVER THE THREAD GETTING LONGER (found 27 December 2026 by Alfred, signed in on Dave's account: the
// line was not there on three loads). It first watched how many messages the thread held, and a saved thread arriving from the server
// (none, then two hundred) read as "he sent something": the open was over before the list had answered. It was only ever walked on an
// empty thread. Now it is told when his newest own line was said, and only a line said after this one was put on the page is a send. A
// thread that loads, an answer that lands, an agent's reply and a line from his other phone end nothing.
export default function HandoverLine({ hold, said, open, onUp }: {
  /** He is talking or typing, a turn is in hand, or a card is up. */
  hold: boolean;
  /** When his newest own line in this thread was said (ISO), if he has one. A later one than the open is a send: the line has done its work. */
  said: string | undefined;
  /** Opens Needs You. */
  open: () => void;
  /** It is on the page, or has left it: nothing else of the app's own is brought up beside it (useIdeas.ts). */
  onUp?: (up: boolean) => void;
}) {
  const owner = useUserId() ?? "local";
  const h = useHandover(), on = useHandoverOn(owner), count = useWaiting();
  const [armed, arm] = useState(false);
  const [showing, show] = useState<Handing | null>(null);
  const today = todayISO();
  // An open: the conversation came up, or the app came back to the front after a while away.
  useEffect(() => {
    noteOpen(owner); arm(true);
    const back = () => { if (document.visibilityState !== "hidden" && noteOpen(owner)) arm(true); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [owner]);
  useEffect(() => {
    if (showing || hold || !h || !owedToday(owner, h, today)) return;
    if (h.lane === "interrupt" || (armed && on)) { show(h); arm(false); }
  }, [h, hold, armed, on, showing, owner, today]);
  // He sent something: the open is over, and a line that was up has been read past. Only a line of his said since this was put up.
  const since = useRef(Date.now()), was = useRef(said);
  useEffect(() => {
    if (said === was.current) return;
    was.current = said;
    if (!said || !(Date.parse(said) >= since.current)) return;
    arm(false);
    if (showing) { handed(owner, showing, today); show(null); }
  }, [said, showing, owner, today]);
  // The line says what the list says now. The thing done or gone, the line goes with it.
  const line = showing && h && h.about === showing.about ? h : null;
  useEffect(() => { if (showing && !line) show(null); }, [showing, line]);
  const up = !!line, tell = useRef(onUp);
  tell.current = onUp;
  useEffect(() => { tell.current?.(up); }, [up]);
  const current = useRef({ owner, h, said });
  current.current = { owner, h, said };
  if (!line) return null;
  let restore: (() => boolean) | undefined;
  const away = () => { restore = dismissHandover(owner, line, today); show(null); };
  const back = () => {
    const now = current.current;
    if (now.owner !== owner || todayISO() !== today || now.said !== said) return;
    if (restore?.() && now.h?.about === line.about && now.h.sign === line.sign) arm(true);
  };
  const go = () => { handed(owner, line, today); show(null); open(); };
  return (
    <SwipeAway id={"handover:" + line.about} sign={line.sign} label="What Needs You" onAway={away} onBack={back} className="email-note quiet" role="status" data-handover="" data-lane={line.lane}>
      <LineGlyph name="task" />
      <span className="handover-says">
        {count > 0 && <>{needsSays(count)} </>}{count > 1 ? "Start with " : ""}<span className="said-name" {...pressable(go)}>{titleCase(line.title)}</span>{line.why && <>{line.holds ? ": " : ", "}{line.why}</>}.
      </span>
    </SwipeAway>
  );
}
