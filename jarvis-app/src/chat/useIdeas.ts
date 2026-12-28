// THE MOMENT FOR A SUGGESTION (Dave's order, 26 December 2026: "one at a time, at a sensible moment"). ideas.ts says what is worth putting to him and whether
// he has already answered it; this only watches for the moment: the conversation is in front of him, nobody is talking or typing, nothing of his is being
// answered, no card is waiting, and a little while has gone by since the last thing was said. Off for a while, or in his quiet hours, nothing comes up.
// What one of his assistants flagged (raised.ts) waits for the same moment, on the same kind of card, and what his own records say is over leaves their list
// whether or not it is the moment for one.
//
// It never opens over anything and it never takes the keyboard: what it puts up is one line of the conversation, folded away the moment he says something.
import { useEffect, useRef } from "react";
import type { ChatMessage } from "./ChatService";
import type { Desk } from "./desk";
import type { Asks } from "./asks";
import type { SuggestKind } from "../suggest/behaviour";
import type { WaitingItem } from "../substrate/waiting/types";
import type { Prompt } from "../email/followUp";
import { askOf } from "./ask";
import type { Flagged } from "./flagged";
import { findIdeas, IGNORED_MS, ideaDue, mayOffer, over } from "./ideas";
import { readRaised, stillRaised } from "./raised";
import { todayISO } from "../schedule/calendar";
import { alertRules } from "../shared/alertRules";
import { inQuietHours } from "../tasks/reminders";
import { nowHHMM } from "../tasks/rightNow";

/** In milliseconds. talk: after the last thing said here. arrival: after he comes back to a conversation that had gone quiet, for `gone` or longer. again: how
 *  often the moment is looked for while the conversation stays in front of him. One object, so a test can shorten it. */
export const IDEA_WAITS = { talk: 45_000, arrival: 6_000, gone: 30 * 60_000, again: 5 * 60_000 };
const dayOf = (ms: number) => todayISO(new Date(ms));

export function useIdeas(o: {
  /** The conversation the app opens on, read, with somebody's records behind it. */
  on: boolean;
  /** Nobody is talking or typing, and nothing of his is being answered. */
  idle: boolean;
  msgs: readonly ChatMessage[];
  /** The same lines as they are on the record this moment. */
  list: () => Promise<readonly ChatMessage[]>;
  asks: Asks;
  desk: () => Desk;
  watch: (list: readonly WaitingItem[]) => Promise<Record<string, Prompt>>;
  stopped: () => readonly SuggestKind[];
  /** What his assistants have put in front of him. None on a phone with nobody signed in. */
  flagged?: Flagged | null;
}): void {
  const now = useRef(o);
  now.current = o;
  const last = o.msgs.at(-1), lastAt = last ? Date.parse(last.data.ts) : 0, open = o.msgs.some((m) => { const a = askOf(m); return a?.state === "open" || a?.state === "running"; });
  const { on, idle } = o;
  useEffect(() => {
    if (!on || !idle) return;
    let live = true, t: ReturnType<typeof setTimeout> | undefined;
    const look = async (): Promise<void> => {
      const { msgs, list, asks, desk, watch, stopped, flagged } = now.current, at = Date.now(), quiet = alertRules().quiet;
      if (document.visibilityState === "hidden" || (quiet && inQuietHours(nowHHMM(new Date(at)), quiet.from, quiet.to))) return;
      const up = msgs.find((m) => { const a = askOf(m); return a?.kind === "suggestion" && a.state === "open"; }), shown = askOf(up);
      if (up && shown?.idea) {
        // The one that is up says what is true now. One he has walked past for a day is taken for a "not now".
        if (at - shown.at > IGNORED_MS) { await asks.wave(up.id, shown, "ignored"); return; }
        if (shown.idea.kind === "raised") {
          const rows = flagged && await flagged.read(), it = rows ? await stillRaised(rows, shown, { desk: desk(), watch, work: flagged!.work }) : "unread";
          if (live && it !== "unread") await asks.refresh(up.id, shown, it);
          return;
        }
        const d = desk(), it = (await findIdeas(d, watch)).find((i) => i.key === shown.idea!.key) ?? null;
        if (live && (it || (await over(d, shown.idea, shown.about)))) await asks.refresh(up.id, shown, it);
        return;
      }
      const busy = (all: readonly ChatMessage[]) => all.some((m) => { const a = askOf(m); return a?.state === "open" || a?.state === "running"; });
      if (busy(msgs)) return;
      // What he answered is read after what they flagged, never before: a thing he has just taken back is on that list again, and its card must say so too.
      const d = desk(), rows = flagged ? await flagged.read() : null, said = rows?.length ? await list() : msgs;
      if (busy(said)) return;
      const theirs = rows?.length ? await readRaised(rows, said, { desk: d, watch, work: flagged!.work }, dayOf) : null;
      if (live && theirs?.over.length) flagged!.settle(theirs.over);
      // The one that bites first, whoever saw it. Where they are level, somebody looked at his day for him, and theirs goes first.
      const all = [...(ideaDue(said, at, dayOf, "team") ? theirs?.ideas ?? [] : []), ...(ideaDue(said, at, dayOf) ? await findIdeas(d, watch) : [])].sort((a, b) => a.rank - b.rank);
      const pick = all.find((i) => mayOffer(i, said, stopped(), dayOf(at), dayOf));
      if (live && pick && now.current.idle) await asks.suggest(pick);
    };
    const go = (wait: number) => { t = setTimeout(() => { void look().catch(() => {}).finally(() => { if (live) go(IDEA_WAITS.again); }); }, wait); };
    const since = Date.now() - lastAt;
    go(since > IDEA_WAITS.gone ? IDEA_WAITS.arrival : Math.max(IDEA_WAITS.arrival, IDEA_WAITS.talk - since));
    return () => { live = false; clearTimeout(t); };
  }, [on, idle, lastAt, open]);
}
