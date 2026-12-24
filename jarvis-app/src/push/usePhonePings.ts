// THE PHONE'S HALF OF A PING (24 December 2026; Dave: "The ping system has to be flawless though. We really, really have to focus on that.").
// Two jobs, both quiet. On open, a phone whose alerts are on makes sure it is still registered under the key the server sends with today
// (iOS drops subscriptions, and a key can change); that is never a dialog, because the permission is already his. And a tap on an alert lands
// where the alert pointed: the Room for a message, the Hub for a question, a request or trouble. Never nowhere.

import { useEffect, useRef } from "react";
import { resubscribeIfNeeded } from "../shared/webPush";
import { alertRules } from "../shared/alertRules";
import { syncQuietRule } from "./quietRule";
import { supabase } from "../auth/supabaseClient";
import type { RpcClient } from "../substrate/agentClient";

export type PingPlace = "room" | "hub";

/** Where an alert's address points, or null for anything else. Only the two places a ping is ever about. */
export function placeOf(url: string): PingPlace | null {
  try {
    const open = new URL(url, "https://app.invalid").searchParams.get("open");
    return open === "room" || open === "hub" ? open : null;
  } catch {
    return null;
  }
}

export function usePhonePings(accessToken: string | undefined, open: (where: PingPlace) => void): void {
  const go = useRef(open);
  go.current = open;
  const signedIn = !!accessToken;
  const token = useRef(accessToken);
  token.current = accessToken;

  useEffect(() => {
    if (!signedIn) return;
    void resubscribeIfNeeded({ getToken: () => token.current }).catch(() => undefined);
    // And his quiet hours, as this phone last saw them, are handed to the server again, so a change made on another device or a
    // new time zone reaches the sender without him opening Settings (10/10 item 21, 0096). Quiet: an answer of no changes nothing here.
    void syncQuietRule(supabase as unknown as RpcClient | null, alertRules());
  }, [signedIn]);

  // Opened cold from an alert: the address says where, and is then cleaned so a reload does not jump again.
  useEffect(() => {
    if (!signedIn) return;
    const where = placeOf(window.location.href);
    if (!where) return;
    const clean = new URL(window.location.href);
    clean.searchParams.delete("open");
    try { window.history.replaceState(window.history.state, "", clean.pathname + clean.search + clean.hash); } catch { /* the jump still happens */ }
    go.current(where);
  }, [signedIn]);

  // Already open: the service worker says which alert was tapped.
  useEffect(() => {
    const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
    if (!sw?.addEventListener) return;
    const heard = (e: MessageEvent) => {
      const d = e.data as { type?: unknown; url?: unknown } | null;
      if (!d || d.type !== "jarvis:open" || typeof d.url !== "string") return;
      const where = placeOf(d.url);
      if (where) go.current(where);
    };
    sw.addEventListener("message", heard);
    return () => sw.removeEventListener("message", heard);
  }, []);
}
