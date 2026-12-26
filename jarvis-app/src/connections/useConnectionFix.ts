import { useCallback, useEffect, useRef } from "react";
import { showToast } from "../shared/toast";
import { HAND_OFF, canHandOff, handOff } from "../shared/handOff";
import { readMailNow } from "../email/catchUp";
import { useOptionalGoogle } from "./google/GoogleSession";
import { ReconnectCancelled } from "./google/reconnect";
import type { ConnectionFix } from "./connectionStatus";

// THE FIX A CONNECTION PROBLEM CARRIES, RUN (Dave, 26 December 2026: "when you say my email's not loading, can I click a button and connect
// it or something"). One tap on the line itself, on whatever page drew it; never a trip to Connections first.
//
//   reconnect     the Gmail reconnect for that exact address, started inside the tap. With a sign-in that is still good it needs no
//                 window; Google's own window opens only when the sign-in is really gone (it is prepared while the line is on the
//                 screen, `warm`, so a strict phone lets it open). Then the mailbox is read now and the status is asked again.
//   read_now      the mailbox is read now, then the status is asked again.
//   check_again   the status is asked again.
//
// What a tap could not mend is said plainly and handed on: the failure's own toast carries Hand It to the Team (shared/handOff.ts), or
// Try Again where there is no team to hand it to. Nothing here sends mail, changes a label or touches an account's settings.
export const MAIL_UPDATED = "Mail Updated";
export const STILL_NOT_UPDATING = "Mail Still Not Updating";
export const NOT_RECONNECTED = "Couldn’t Reconnect";

export function useConnectionFix(d: { token: string | null | undefined; refresh: (force?: boolean) => Promise<void>; fallback?: (() => void) | undefined; where: string }) {
  const google = useOptionalGoogle();
  const live = useRef({ ...d, google });
  live.current = { ...d, google };

  const failed = useCallback((title: string, email: string, again: () => void) => {
    const words = `${title} · ${email}`;
    showToast({ error: true, message: words, ...(canHandOff()
      ? { actionLabel: HAND_OFF, onAction: () => void handOff(words, live.current.where) }
      : { actionLabel: "Try Again", onAction: again }) });
  }, []);

  const run = useCallback(async (email: string | null, fix: ConnectionFix): Promise<void> => {
    const { token, refresh, fallback, google: g } = live.current;
    if (fix === "check_again" || !email) { await refresh(true); return; }
    if (fix === "reconnect") {
      if (!g) { if (fallback) fallback(); else await refresh(true); return; }
      try { await g.reconnect(email); } catch (e) {
        // He closed Google's window: his choice, and nothing is said.
        if (!(e instanceof ReconnectCancelled)) failed(NOT_RECONNECTED, email, () => void run(email, fix));
        void refresh(true);
        return;
      }
    }
    const read = await readMailNow(token, email);
    await refresh(true);
    if (read) showToast({ message: `${MAIL_UPDATED} · ${email}` });
    else failed(STILL_NOT_UPDATING, email, () => void run(email, fix));
  }, [failed]);

  return { run, google };
}

/** While a line that offers Reconnect is on the screen, the tap is made ready (a silent sign-in first, Google's window only if that fails). */
export function useWarmReconnect(google: ReturnType<typeof useOptionalGoogle>, emails: readonly string[]): void {
  const key = emails.join(",");
  const warm = google?.warmReconnect;
  useEffect(() => { if (warm) for (const e of key ? key.split(",") : []) warm(e); }, [key, warm]);
}
