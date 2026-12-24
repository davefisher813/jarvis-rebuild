// TWO ACCOUNTS, ONE PHONE (10/10 item 29, Astra: "Use two accounts and two clients. Attempt cross-access through every channel. Zero
// leaks."). Some of what the app keeps on the phone is unsent or unsynced WORK under a key with no account in it: mail waiting in the
// outbox, health logs and finished workouts that have not gone up, a workout in progress, today's drafted plan, a mail draft. Sign-out
// keeps them on purpose (settings/clearLocalData.ts: deleting unsent work at the door is the S3-Q17 bug). But the next account to sign
// in read them as its own: its session would have SENT the last person's held mail from its own mailbox and SAVED their workouts and
// health logs into its own history.
//
// So the phone remembers whose they are. When a DIFFERENT account arrives, everything on the list below is set aside under the name
// of the account that left it, and whatever was set aside for the arriving account is put back. Nothing is deleted: the person who
// comes back finds their outbox, their workout and their draft as they left them, and nobody else ever reads them.
//
// A key belongs on this list when it holds a person's content or work, has no account in its name, and is not cleared at sign-out.
// A new store should carry the account in its own key instead (as box/keep.ts, the core write queue and data/trash.ts do); this list
// is for the ones that were built before that was the rule. The audit that made it: docs/catalog/ACCOUNT-ISOLATION.md.

const STAMP = "haigen.phone.owner.v1";
const ASIDE = "haigen.aside.v1::";

/** Whole keys. */
export const UNOWNED_KEYS: readonly string[] = [
  // Would be SENT or SAVED under the next account.
  "jarvis.mail.outbox.v1", "jarvis.today.outbox.v1", "jarvis.health.pending.v1", "jarvis.gym.pending.v1", "jarvis.gym.live.v1",
  "jarvis.dayloop.v1", "jarvis.eventlog.queue.v1", "jarvis.plan.pending.v1", "jarvis.corrections.v1", "jarvis.money.envelopes.v1",
  // Would be SEEN by the next account: words, names, mail.
  "jarvis.mail.composeDraft.v1", "jarvis.chat.compose.v1", "jarvis.mail.chase.v1", "jarvis.mail.sweep.v1", "jarvis.mail.recents.v1",
  "jarvis.mail.unsub.v2", "jarvis.mail.tossed.v1", "jarvis.mail.sweep.session.v1", "jarvis.gym.settings.v1", "jarvis.today.fifteen.v1",
  // Would steer the next account, or be pushed into its profile.
  "jarvis.events", "jarvis.timesense.v1", "jarvis.booking.settings.v1", "jarvis.mail.desk.v1", "haigen.connect.pending.v1", "jarvis.reconnect.pending.v1",
];
/** Families: a key per day, per setting. */
const SETTING_MIRROR = "jarvis.setting.v1"; // data/SettingsService.ts, one key per setting under it
export const UNOWNED_FAMILIES: readonly string[] = ["jarvis.suggestions.", SETTING_MIRROR + "."];

const theirs = (key: string) => UNOWNED_KEYS.includes(key) || UNOWNED_FAMILIES.some((f) => key.startsWith(f));
let inThisTab: string | null = null;

function keysOf(s: Storage): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k) out.push(k); }
  return out;
}

/**
 * The account now signed in on this phone. Idempotent, and safe to call in a render. Returns "reload" when another account was
 * running in this same tab a moment ago: what that account left in the app's memory (a pump's list, the last set, a card) is only
 * gone for certain after a reload, so the caller reloads once and draws nothing until it has.
 */
export function arrive(owner: string, s: Storage | null = storage()): "ok" | "reload" {
  const again = inThisTab !== null && inThisTab !== owner;
  inThisTab = owner;
  if (!s) return again ? "reload" : "ok";
  try {
    const was = s.getItem(STAMP);
    if (was && was !== owner) {
      for (const key of keysOf(s).filter(theirs)) {
        const v = s.getItem(key);
        if (v !== null) s.setItem(`${ASIDE}${was}::${key}`, v);
        s.removeItem(key);
      }
    }
    if (was !== owner) {
      const mine = `${ASIDE}${owner}::`;
      for (const k of keysOf(s).filter((k) => k.startsWith(mine))) {
        const key = k.slice(mine.length), v = s.getItem(k);
        if (v !== null && s.getItem(key) === null) s.setItem(key, v);
        s.removeItem(k);
      }
      s.setItem(STAMP, owner);
    }
  } catch { /* storage refused: nothing was read as another's either, because nothing could be read */ }
  return again ? "reload" : "ok";
}

function storage(): Storage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

/** Tests only: a tab that has seen nobody. */
export function forgetTab(): void { inThisTab = null; }
