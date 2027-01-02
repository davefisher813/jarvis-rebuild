import { useEffect, useRef, useState } from "react";
import type { ChatMessage, ChatService } from "./ChatService";
import { GOING, WENT, forAI, goesNow, laterOpen, type Later } from "./later";
import { newId } from "../box/keep";

/** This phone, for as long as the app is open on it. */
const ME = newId();

/**
 * THE LINES THAT ARE BEING HELD GO AGAIN BY THEMSELVES (later.ts): when he is back online, when he comes back to the app, when the AI is switched
 * on, and every so often in between. One at a time, oldest first, and never while something else is being answered or he is in the middle of saying
 * something. `run` answers the line and says whether it is still held, went through, or was answered in the very line that was holding it ("there").
 */
export function useHeld(o: { msgs: readonly ChatMessage[]; chat: ChatService; ready: boolean; ai: boolean; run: (l: Later, id: string) => Promise<"held" | "went" | "there"> }): { goNow: (id: string) => void } {
  // Opening the app counts as coming back to it.
  const [tick, setTick] = useState(0), back = useRef(0), doing = useRef(false), asked = useRef<string | null>(null), latest = useRef(o);
  latest.current = o;
  useEffect(() => {
    const go = () => { if (document.visibilityState !== "visible") return; back.current = Date.now(); setTick((n) => n + 1); };
    if (!back.current) back.current = Date.now();
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", go);
    return () => { window.removeEventListener("online", go); document.removeEventListener("visibilitychange", go); };
  }, []);
  const wasOn = useRef(o.ai);
  useEffect(() => { if (o.ai && !wasOn.current) back.current = Date.now(); wasOn.current = o.ai; }, [o.ai]);
  useEffect(() => {
    if (!o.ready || doing.current) return;
    const now = Date.now(), open = laterOpen([...o.msgs]).filter((x) => x.later.why);
    const how = { now, online: navigator.onLine !== false, ai: o.ai, me: ME, back: back.current };
    const next = open.find((x) => x.id === asked.current) ?? open.find((x) => goesNow(x.later, how));
    if (!next) {
      // The soonest of them says when to look again.
      const at = Math.min(...open.filter((x) => o.ai || !forAI(x.later)).map((x) => Math.max(x.later.next ?? 0, x.later.going && x.later.going.by !== ME ? x.later.going.at + 180_000 : 0)));
      if (!Number.isFinite(at)) return;
      const t = setTimeout(() => setTick((n) => n + 1), Math.min(Math.max(at - now, 1_000), 2_000_000_000));
      return () => clearTimeout(t);
    }
    doing.current = true;
    const his = asked.current === next.id;
    asked.current = null;
    void (async () => {
      const { chat, run } = latest.current;
      try {
        // As the server has it now: his other phone may have done it, or be doing it.
        const there = await chat.fresh(next.id), l = there === undefined ? next.later : there?.data.provenance?.later;
        if (!l || (!his && !goesNow(l, how))) return;
        // Written down before anything is done with it.
        await chat.revise(next.id, GOING, { kind: "records", later: { ...l, going: { by: ME, at: Date.now() } } });
        if (await run(l, next.id) === "went") await chat.revise(next.id, WENT, { kind: "records" });
      } catch { /* it is still held, and goes again */ } finally { doing.current = false; setTick((n) => n + 1); }
    })();
  }, [o.msgs, o.ready, o.ai, tick]);
  return { goNow: (id) => { asked.current = id; setTick((n) => n + 1); } };
}
