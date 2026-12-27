import { useEffect } from "react";
import { supabase } from "../auth/supabaseClient";
import { saveOwnerClock } from "../intake/ownerSide";
import { syncQuietRule } from "../push/quietRule";
import { alertRules } from "../shared/alertRules";
import { noteZone, settleCalendarZone, zoneAccount, type ZoneAccount } from "./calendarZone";
import { phoneZone } from "./zones";

// THE PHONE MOVED (the travel pass, 27 December 2026). Each time the app is opened or comes back to the front it notes where the phone is:
// a zone that is not the one he last used the app in is a change, and Needs You says so once (travel/ZoneNotice.tsx). Two things the
// server holds in his zone are handed to it again at that moment, because both used to wait for the next cold start: his quiet hours
// (push/quietRule.ts: 10 PM was still 10 PM where he had been) and the clock his assistants read his day by (intake/ownerSide.ts). It
// waits on nothing and nothing the shell draws waits on it.
export interface ZoneWatch { account: ZoneAccount | null; moved?: (zone: string) => void }

/** Starts the watch. Answers how to stop it. */
export function watchZone(owner: string, { account, moved }: ZoneWatch): () => void {
  let last = phoneZone();
  noteZone(owner, last);
  void settleCalendarZone(owner, account).catch(() => null);
  const look = () => {
    if (document.visibilityState === "hidden") return;
    const here = phoneZone();
    noteZone(owner, here);
    if (!here || here === last) return;
    last = here;
    moved?.(here);
  };
  document.addEventListener("visibilitychange", look);
  window.addEventListener("focus", look);
  return () => { document.removeEventListener("visibilitychange", look); window.removeEventListener("focus", look); };
}

/** Mounted once, by the provider that holds the account. */
export function useZoneWatch(owner: string, signedIn: boolean): void {
  useEffect(() => {
    if (!owner) return;
    const client = signedIn ? supabase : null;
    return watchZone(owner, {
      account: zoneAccount(client, owner),
      moved: (here) => {
        if (!client) return;
        void syncQuietRule(client as unknown as Parameters<typeof syncQuietRule>[0], alertRules(), here).catch(() => undefined);
        void saveOwnerClock(client as unknown as Parameters<typeof saveOwnerClock>[0], owner).catch(() => undefined);
      },
    });
  }, [owner, signedIn]);
}
