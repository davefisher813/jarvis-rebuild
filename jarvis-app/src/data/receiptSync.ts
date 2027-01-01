import { useEffect } from "react";
import { supabase } from "../auth/supabaseClient";
import { applyMailMoves, existingMailMoves } from "../email/sections";
import { reviewed, storeReviews } from "../today/reviewed";
import { pendingReceipts, queueReceipts, receiptFresh, receiptWake, settledReceipts } from "./receiptQueue";
import { showToast } from "../shared/toast";

// Sync while the account is open, on return, and on a local change.
// A request in flight never consumes a change made while it was away.
export function useReceiptSync(owner: string | null | undefined) {
  useEffect(() => {
    const client = supabase;
    if (!owner || !client) return;
    let live = true, running = false, again = false;
    const account = owner;
    async function sync() {
      if (!live || !client || document.hidden) return;
      if (running) { again = true; return; }
      running = true;
      try {
        const first = "haigen.receipts.seeded." + account;
        if (!localStorage.getItem(first)) {
          const already = new Set(pendingReceipts(account).moves.map(m => m.id));
          for (const m of existingMailMoves(account)) if (!already.has(m.id)) queueReceipts(account, [], m);
          queueReceipts(account, [...reviewed(account)]);
          localStorage.setItem(first, "1");
        }
        const pending = pendingReceipts(account);
        const sent = { moves: pending.moves.slice(0, 500), reviews: pending.reviews.slice(0, 500) };
        const { data, error } = await client.rpc("catalog_sync", { p_owner: account, p_moves: sent.moves, p_reviews: sent.reviews });
        if (!live || error || !Array.isArray(data?.reviews) || !Array.isArray(data.moves)) return;
        const rest = settledReceipts(account, sent);
        storeReviews(account, [...rest.reviews.slice().reverse(), ...data.reviews]);
        const waiting = new Set(rest.moves.map(m => m.id));
        applyMailMoves(account, data.moves, waiting);
        if (data.blocked?.length) showToast({ error: true, message: "A Mail Move Changed · Check Email" });
        window.dispatchEvent(new CustomEvent(receiptFresh, { detail: account }));
        if (rest.moves.length || rest.reviews.length) again = true;
      } catch { /* retry on focus, reconnection or the next tick */ }
      finally {
        running = false;
        if (live && again) { again = false; void sync(); }
      }
    }
    const events = [receiptWake, "focus", "online"];
    for (const event of events) window.addEventListener(event, sync);
    document.addEventListener("visibilitychange", sync);
    const timer = setInterval(sync, 60000);
    void sync();
    return () => {
      live = false;
      for (const event of events) window.removeEventListener(event, sync);
      document.removeEventListener("visibilitychange", sync);
      clearInterval(timer);
    };
  }, [owner]);
}
