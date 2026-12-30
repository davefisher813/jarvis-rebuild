// THE PHONE'S HALF OF A PING (24 December 2026; Dave: "The ping system has to be flawless though. We really, really have to focus on that.").
// Two jobs, both quiet. On open, a phone whose alerts are on makes sure it is still registered under the key the server sends with today
// (iOS drops subscriptions, and a key can change); that is never a dialog, because the permission is already his. And a tap on an alert lands
// where the alert pointed: the Room for a message, the Hub for a question, a request or trouble. Never nowhere.
//
// AND ON THE EXACT THING (27 December 2026, line 27 of his list). The alert's address names what it is about by id (push/pingTarget.ts).
// The place is opened as before, and the thing is left owed (push/pingOwed.ts) for the page that can show it: the Room goes to that
// message, the Hub opens that question's or that request's own sheet, Needs You goes to that line. A tap reaches this hook three ways,
// in every state the app can be in, and one tap is acted on once:
//   - the app is closed: the address it is opened at carries the place and the id through the boot. Nothing here waits on the server;
//     it waits only for the sign-in the phone already holds.
//   - the app is open, in front or behind: the service worker says which alert was tapped.
//   - and either way the worker leaves a note of the tap (`takeTap`), read when the app starts and when it comes back to the front, for
//     an installed iPhone app that was opened at its start page, or a window that was asleep and heard nothing.

import { useEffect, useRef } from "react";
import { resubscribeIfNeeded } from "../shared/webPush";
import { alertRules } from "../shared/alertRules";
import { syncQuietRule } from "./quietRule";
import { supabase } from "../auth/supabaseClient";
import type { RpcClient } from "../substrate/agentClient";
import { TARGET_PARAMS, targetOf, type PingPlace, type PingThing } from "./pingTarget";
import { oweThing } from "./pingOwed";

export { placeOf, type PingPlace } from "./pingTarget";

/** The worker's note of the last alert tapped (public/sw.js, `keepTap`): the same names there and here. */
const TAP_CACHE = "jarvis-tap-v1", TAP_KEY = "/__tapped";
/** A note older than this is a tap that already landed, or one from another day. It is deleted unread. */
export const TAP_FRESH_MS = 60_000;

/** The note, once: it is deleted as it is read. Null when there is none, when it is old, or on a phone with nowhere to keep one. */
export async function takeTap(now = Date.now()): Promise<{ url: string; at: number } | null> {
  try {
    if (typeof caches === "undefined") return null;
    const box = await caches.open(TAP_CACHE);
    const hit = await box.match(TAP_KEY);
    if (!hit) return null;
    await box.delete(TAP_KEY);
    const v = (await hit.json()) as { url?: unknown; at?: unknown } | null;
    if (!v || typeof v.url !== "string" || typeof v.at !== "number") return null;
    return now - v.at >= 0 && now - v.at < TAP_FRESH_MS ? { url: v.url, at: v.at } : null;
  } catch {
    return null;
  }
}

export function usePhonePings(accessToken: string | undefined, open: (where: PingPlace, thing: PingThing | null) => void): void {
  const go = useRef(open);
  go.current = open;
  const signedIn = !!accessToken;
  const token = useRef(accessToken);
  token.current = accessToken;
  // The tap last acted on, by the time the worker stamped on it: the message and the note are the same tap told twice.
  const last = useRef<number | null>(null);
  const land = useRef((url: string, at?: number) => {
    if (at !== undefined) { if (last.current === at) return; last.current = at; }
    const t = targetOf(url);
    if (!t) return;
    // The thing is owed before the place opens, so the page that mounts for it finds it there.
    if (t.thing) oweThing(t.thing);
    go.current(t.place, t.thing);
  });

  useEffect(() => {
    if (!signedIn) return;
    void resubscribeIfNeeded({ getToken: () => token.current }).catch(() => undefined);
    // And his quiet hours, as this phone last saw them, are handed to the server again, so a change made on another device or a
    // new time zone reaches the sender without him opening Settings (10/10 item 21, 0096). Quiet: an answer of no changes nothing here.
    void syncQuietRule(supabase as unknown as RpcClient | null, alertRules());
  }, [signedIn]);

  // Opened cold from an alert: the address says where and what, and is then cleaned so a reload does not jump again. Where the address
  // says nothing, the worker's note of the tap does. And the note is looked for again each time the app comes back to the front.
  useEffect(() => {
    if (!signedIn) return;
    let on = true;
    const said = !!targetOf(window.location.href);
    if (said) {
      const url = window.location.href, clean = new URL(url);
      for (const p of TARGET_PARAMS) clean.searchParams.delete(p);
      try { window.history.replaceState(window.history.state, "", clean.pathname + clean.search + clean.hash); } catch { /* the jump still happens */ }
      land.current(url);
    }
    // Read either way, so a note of the tap the address already told is not acted on a second time later.
    void takeTap().then((tap) => { if (on && tap && !said) land.current(tap.url, tap.at); });
    const back = () => {
      if (document.visibilityState === "hidden") return;
      void takeTap().then((tap) => { if (on && tap) land.current(tap.url, tap.at); });
    };
    document.addEventListener("visibilitychange", back);
    return () => { on = false; document.removeEventListener("visibilitychange", back); };
  }, [signedIn]);

  // Already open: the service worker says which alert was tapped.
  useEffect(() => {
    const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
    if (!sw?.addEventListener) return;
    const heard = (e: MessageEvent) => {
      const d = e.data as { type?: unknown; url?: unknown; at?: unknown } | null;
      if (!d || d.type !== "jarvis:open" || typeof d.url !== "string") return;
      land.current(d.url, typeof d.at === "number" ? d.at : undefined);
    };
    sw.addEventListener("message", heard);
    return () => sw.removeEventListener("message", heard);
  }, []);
}
