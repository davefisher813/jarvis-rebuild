import { forgetPlaces } from "../shell/lastPlace";
import { clearPreload } from "../data/preloadCache";
import { clearUnownedDrafts } from "../shared/draftStore";
import { forgetSet } from "../capture/lastSet";
import { clearAllMailCache } from "../messages/mailCache";
import { forgetAllCodes } from "../messages/notificationActions";
import { clearRecentErrors } from "../monitoring/monitor";

// S3-Q17 (2026-09-04): "Clear Local Data destroys things with no other
// copy." The row's footnote reads "This device only, no undo," which is the
// truth for a corrupt cache -- and a lie for what localStorage.clear() also
// took with it: the outbox, a LIVE in-progress gym session (not just its
// pending-sync queue), the health offline queue, the budget envelopes, the
// learned-rules corrections in progress, the offline write queue the core
// Store now keeps (S3-Q14), and dozens of other real, one-of-a-kind user
// decisions. None of those have a second copy anywhere, and none of them
// are in the backup bundle.
//
// So this is an ALLOWLIST now, not a wipe: only keys confirmed to be a
// cache (recomputable from the Store, the AI, or a fresh network fetch), a
// preload, or a dismissal/seen/ask marker (whose only effect is whether a
// UI nudge reappears) are removed. Everything else -- including a key
// nobody has written yet -- is left alone by default. That asymmetry is
// deliberate: a cache this list forgets to clear is a minor inconvenience
// next time; a queue or a decision this list wrongly clears is the exact
// bug this item exists to close.
//
// Each entry names the file that actually owns the key, so that file stays
// the one place its meaning is defined -- this list only decides whether
// Clear Local Data is allowed to touch it. When adding a new localStorage
// key elsewhere in the app: it is protected by default and needs no edit
// here unless it is genuinely a cache, a preload, or a dismissal.
const SAFE_TO_CLEAR: readonly string[] = [
  // --- Backup (settings/BackupPage.tsx) ---
  "jarvis.backup.lastExport", // cosmetic "last exported" stamp; the file itself already left the device (S3-Q16)

  // --- Sign In (auth/emailCode.ts) ---
  "jarvis.signin.sent.v1", // the address a sign-in email just went to, good for an hour

  // --- Connections (connections/useConnectionStatus.ts) ---
  "jarvis.connections.status.v1", // the last proven connection status, recomputed on the next read; codes and times only

  // --- Review / Brain (review/seal.ts, brain/nightly.ts) ---
  "jarvis.seal.done.v1", // fast-path marker; the real seal lives in the Store
  "jarvis.brain.nightly.v1", // today's proposal picks, a day cache

  // --- Search (search/SearchFlow.tsx) ---
  "jarvis.recent-searches", // recent search history, pure convenience

  // --- Shell (shell/chunkRecovery.ts) ---
  "jarvis.chunk.reloaded.v1", // technical, session-scoped stale-chunk reload guard

  // --- Schedule (schedule/overlapAck.ts, schedule/ScheduleFlow.tsx) ---
  "jarvis.overlap.kept.v1", // "UI quieting, not data" per its own comment
  "jarvis.attach.asked", // once-per-event ask marker

  // --- Weather (weather/weather.ts, weather/WeatherLine.tsx) ---
  "jarvis.location.v1", // geolocation cache
  "jarvis.weather.v1", // forecast cache
  "jarvis.weather.offer.v1", // "have we asked to use location" marker

  // --- Today (today/YourDay.tsx, today/goalPulse.ts, today/welcomeBack.ts, today/patterns.ts) ---
  "jarvis.today.ticker.v1", // cosmetic ticker-paused toggle
  "jarvis.goalnudge.dismissed.v1",
  "jarvis.lastseen.v1", // welcome-back marker
  "jarvis.pattern.dismissed",

  // --- Restore (restore/whereYouWere.ts) ---
  "jarvis.whereyouwere.v1", // a bookmark into real data that lives elsewhere
  "jarvis.whereyouwere.dismissed.v1",

  // --- Quick Capture (paste/captureLog.ts) ---
  "jarvis.captures.v1", // recent-captures display log; the real items it points at are saved elsewhere
  "jarvis.paste.dedupe.v1",

  // --- People (people/lastContact.ts) ---
  "jarvis.people.lastcontact.v1", // explicit day-cache, "never persisted server-side" by design

  // --- Feedback Style (encourage/prefs.ts) ---
  "jarvis.quiettoday.v1", // the date Quiet Today was set for; a day-long switch, not data

  // --- Tasks (bigger/related.ts, bigger/stalled.ts, tasks/momentum.ts, tasks/overwhelmed.ts, tasks/autoSweep.ts, tasks/lifecycle.ts) ---
  "jarvis.link.dismissed.v1",
  "jarvis.projstep.dismissed",
  "jarvis.firststep.dismissed",
  "jarvis.momentum.v1",
  "jarvis.overwhelmed.v1", // "hiding is a view, not a write" per its own comment
  "jarvis.sweep.last.v1",
  "jarvis.sweep.receipt.v1", // "receipt is display" per its own comment
  "jarvis.sweep.offered.v2",
  "jarvis.sweep.dismissed.v1",

  // --- Notifications (notifications/feed.ts) ---
  "jarvis.notifications.dismissed.v1",

  // --- AI (ai/pregen.ts) ---
  "jarvis.pregen.v1", // pre-generation cache, "a luxury, never an error" per its own comment

  // --- Events (connections/google/sync.ts, events/pipeline.ts) ---
  "jarvis.gcal.imported.v1", // cold-read guard; the real imported events live in the Store
  "jarvis.eventlog.imported.v1", // best-effort one-time import flag

  // --- Email (messages/*) ---
  "jarvis.mail.home.v1", // 36h snapshot, rebuilt on the next Email visit
  "jarvis.mail.home.dismissed.v1",
  "jarvis.mail.waiting.cache.v1",
  "jarvis.mail.voice.v1", // re-fetched from Gmail on demand
  "jarvis.mail.triage.v3", // re-triaged from the thread on its next open
  "jarvis.mail.triage.v4", // the unscoped triage cache, before 2026-09-29
  "jarvis.mail.triage.v5", // the account-scoped one: one re-sort per account
  "jarvis.mail.brief.v1", // re-generated from the thread on its next open
  // The thread brief and the v4 readings inside it (2026-09-29) carry SENTENCES
  // copied out of the person's mail (a quote per appointment and per ask), so
  // they belong to the last person on shared glass as much as the rows do.
  // All three are caches: a thread is read again on its next open.
  "jarvis.mail.brief.v3",
  "jarvis.mail.brief.v4",
  "jarvis.mail.briefchunk.v4",
  "jarvis.mail.tossasked.v1",
  "jarvis.mail.close.v1", // last-run marker for the weekly close offer
  "jarvis.mail.snooze.v1", // same-day, self-expiring notice state
  "jarvis.mail.notify.v1", // what each thread's latest message wants done: re-read on the next refresh
];

export function clearLocalData(storage: Pick<Storage, "removeItem"> = localStorage): void {
  for (const key of SAFE_TO_CLEAR) {
    try { storage.removeItem(key); } catch { /* ignore */ }
  }
  // The preload cache is its own family (jarvis.preload.v2.<entityType>, one
  // key per type) with an existing sweep that already knows how to find all
  // of them; reuse it instead of re-deriving the prefix here.
  clearPreload();
  // The cached inbox rows are a fetch cache (rebuilt from Gmail on the next
  // Email visit) and, on shared glass, exactly the last person's life on the
  // phone that SHELL-F-10 exists to remove. clearAllMailCache() clears
  // every owner's and every account's rows (and the unscoped keys from before
  // they were scoped). Same for the crash ring: its own
  // comment already names Clear Local Data as one of its two callers.
  clearAllMailCache(storage);
  // A one-time code lives only in memory, and the next person on this phone
  // must not be able to recall it.
  forgetAllCodes();
  clearRecentErrors();
}

// SHELL-F-10 (2026-09-05): SIGNING OUT IS A DIFFERENT QUESTION.
//
// The list above answers "what is safe to throw away when a cache has gone
// bad on my own device". Sign-out asks something else: the next person to
// sign in on this phone must not find the last one's life on it. signOut
// cleared exactly two things (the preload cache and the undo stack), so a
// family member signing in after Dave saw his last ten capture titles in
// Quick Capture, his recent searches, his VIPs and mute rules in Email, and
// his notification dismissals.
//
// These keys are identity-bearing and are NOT safe to clear on the list
// above, because for the person still signed in they are real decisions with
// no other copy on the device. On sign-out they go anyway, and they can:
// every one of them is mirrored onto the synced profile (messages/mailSync.ts
// mailSnapshot, S2-5 and EMAIL-F-19), so the person coming back gets them
// hydrated again on their next Email visit. Music is the one exception and
// is a remembered deep link, not data.
//
// Deliberately NOT here: the outbox, a live gym session, the health queue,
// the budget envelopes, the corrections in progress and the offline write
// queue. Those are unsent or unsynced WORK. Deleting them at the door would
// be the S3-Q17 bug again, with a different trigger.
const IDENTITY_KEYS: readonly string[] = [
  // --- Email (messages/vip.ts, rules.ts, mute.ts, letGo.ts, threadLink.ts) ---
  "jarvis.mail.vip.v1",
  "jarvis.mail.rules.v1",
  "jarvis.mail.muted.v1",
  "jarvis.mail.letgo.v1",
  "jarvis.mail.links.v1", // which thread belongs to which project: the last person's projects
  "jarvis.mail.autoreply.on.v1", // whether JARVIS answers mail on this person's behalf
  // --- The unified Email tab's area rules (substrate/policy/categoryTaps.ts), slice 09 ---
  "jarvis.mail.categoryTaps.v1", // the senders, accounts and message ids behind the three-tap question: the last person's mail
  "jarvis.mail.categoryRules.v1", // the sender rules Remember kept: the last person's preferences

  // --- Music (music/music.ts) ---
  "jarvis.music.v1", // the remembered playlist per context
];

// UP-PLAT-10 (2026-09-06), a decision worth writing down rather than acting
// on: the appearance keys (jarvis.appearance and the SettingsService mirror
// under its own versioned prefix, data/SettingsService.ts) are now MIRRORS of
// the account's own copy
// in scalar_setting, which is the condition the upgrade named for moving them
// onto the list above. They stay off it anyway. A mirror is only a mirror
// when there is an account behind it, and this function cannot tell: the
// demo and local builds have no server, and there Clear Local Data would be
// throwing away the person's chosen theme and text size with no second copy.
// That is exactly the asymmetry this file's own comment is built on, and
// clearing them buys nothing: the boot in shell/AppShell.tsx pulls the
// account's copy and overwrites the mirror with it anyway.

// Everything clearLocalData clears, plus the keys that name the person who
// was signed in. Used by signOut and by deleteAccount.
export function clearSignedOutData(storage: Pick<Storage, "removeItem"> = localStorage): void {
  clearLocalData(storage);
  // What was typed and never saved, under no account's name, and the set a correction would reach (10/10 item 29).
  clearUnownedDrafts();
  forgetSet();
  // And where anyone was standing (shell/lastPlace.ts): after a sign-out the next open is a fresh one, on the conversation.
  forgetPlaces();
  for (const key of IDENTITY_KEYS) {
    try { storage.removeItem(key); } catch { /* ignore */ }
  }
}
