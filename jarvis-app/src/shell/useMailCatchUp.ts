import { useEffect, useRef } from "react";
import type { RpcClient } from "../substrate/commands/errors";
import { catchUpMail } from "../email/catchUp";

/** The first page comes first: the read waits this long after the app opens or comes back. */
export const SETTLE_MS = 5_000;

/** MAIL CATCHES UP WHEN HE OPENS HAiGEN, whatever page he is on (email/catchUp.ts says what it does and never does). Asked when the app opens,
 *  when it comes back to the front, and when he leaves the Email page before its own read was done. Nothing repeats while the app just stands open. */
export function useMailCatchUp({ client, token, on, inEmail, onRead }: {
  client: RpcClient | null;
  token: string | null | undefined;
  /** Email is part of this build and he is signed in. */
  on: boolean;
  /** The Email page is open and reads for itself. */
  inEmail: boolean;
  /** Some mailbox was read: the connection status is worth asking again. */
  onRead: () => void;
}): void {
  const live = useRef({ token, onRead });
  live.current = { token, onRead };
  const signedIn = !!token;
  useEffect(() => {
    if (!on || !client || !signedIn || inEmail) return;
    let gone = false, running = false;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const front = () => document.visibilityState === "visible" && navigator.onLine !== false;
    const run = async () => {
      if (running || gone || !front()) return;
      running = true;
      const read = await catchUpMail(client, { token: () => live.current.token, carryOn: () => !gone && front() });
      running = false;
      if (read > 0 && !gone) live.current.onRead();
    };
    const soon = () => { clearTimeout(wait); if (front()) wait = setTimeout(() => void run(), SETTLE_MS); };
    soon();
    document.addEventListener("visibilitychange", soon);
    window.addEventListener("pageshow", soon);
    window.addEventListener("online", soon);
    return () => {
      gone = true;
      clearTimeout(wait);
      document.removeEventListener("visibilitychange", soon);
      window.removeEventListener("pageshow", soon);
      window.removeEventListener("online", soon);
    };
  }, [client, on, signedIn, inEmail]);
}
