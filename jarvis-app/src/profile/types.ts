import type { TemplateKey } from "../categories/defaults";
import type { SenderRules } from "../messages/rules";
import type { EmailSection } from "../messages/emailSections";
import type { Envelope } from "../money/budget";

// One per-user profile record, written by onboarding and read across the app
// (greeting, avatar, which template's categories to seed, setup status).
export const ENTITY_PROFILE = "profile";

// (Audit 2026-08-10: two write-only fields removed. `people` duplicated names
// that onboarding materializes as real person entities; `priority` duplicated
// an answer that becomes a real task. Old records may still carry both in
// JSONB, harmlessly.)
export interface ProfileData {
  name: string;
  template: TemplateKey;
  briefTime?: string;
  tabs?: string[];
  // The chosen day cap (monthly report's one change, 2026-08-25): Plan My
  // Day seeds at most this many picks. His explicit word outranks the
  // evidence-derived offer; absent means no chosen cap.
  planCap?: number;
  gmail: boolean;
  connections?: Record<string, boolean>;
  // Multi-account Google (2026-08-04): the persisted account list. Tokens are
  // never stored; only who to re-auth and which features each account powers.
  googleAccounts?: { email: string; mail: boolean; cal: boolean; drive?: boolean }[];
  // UP-ATH-03 (2026-09-06): `rest` is the rest timer's buzz between sets.
  // Optional like `checkins`, and absent reads as ON: an existing profile has
  // never stored it, and defaulting a switch off would mean the feature ships
  // silent for everyone already using the app.
  notify?: {
    overdue: boolean; events: boolean; goals: boolean; checkins?: boolean; rest?: boolean;
    // THE REMINDER SETTINGS (the reminders rebuild push E, 2026-09-15).
    // Quiet hours skip follow-up asks that would land between the two clock
    // times (context prompts do not read it); a reminder's own alert still
    // rings. Default follow-up
    // gives a new reminder one ask an hour on. Private alerts make a health
    // reminder's banner say only that there is one.
    quietHours?: boolean; quietFrom?: string; quietTo?: string;
    // The kinds of alert that still ring in quiet hours (fine:54). Absent is a reminder's own alert and nothing else.
    quietAllow?: import("../shared/alertRules").AlertKind[];
    // Names and titles on a locked screen (fine:52). Absent is no.
    lockDetails?: boolean;
    defaultFollowUp?: boolean;
    privateAlerts?: boolean;
    // EMAIL ALERTS (2026-10-12, Email v1 spec 10 and L5). Read by the server at dispatch (api/_incidentWorker.ts):
    // emailAlerts off sends no connection-incident push; emailPreviews on may add the account label to it, and nothing
    // more. Absent reads as alerts on, previews off.
    emailAlerts?: boolean;
    emailPreviews?: boolean;
  };
  // Open tracking on outgoing mail (2026-08-09). Default ON preserves what
  // the app always did; the point of the field is that it is now a VISIBLE
  // choice with an off switch and a privacy-policy line, not a silent one.
  trackOpens?: boolean;
  // ADHD check-ins: per-day answers keyed by ISO date. one = the pinned ONE
  // thing (task id), mood = evening answer, skip = question ids dismissed for
  // the day (never re-asked; the feature must not nag).
  checkin?: Record<string, { one?: string; mood?: string; skip?: string[] }>;
  calendar: boolean;
  onboarded: boolean;
  /** Redo Setup asked for the whole walk, not the first run's two questions (M094). Written false once walked. */
  redoSetup?: boolean;
  // SHELL-F-15 (2026-09-05): "this account has been through the areas step."
  // Having no categories used to stand in for "first run", and it cannot tell
  // a fresh account from one where the person deliberately removed every
  // starter area: intake let them remove all six ("Remove any that don't
  // fit") and the next launch seeded all six straight back. An explicit
  // marker is the only thing that can say the difference out loud.
  areasSeeded?: boolean;
  // Money v1: payday anchoring. S5-Q33 (2026-09-04): shown for Personal and
  // Student alike -- Student has a real recurring inflow and is the
  // template this product leads with. Business alone stays excluded:
  // irregular cash flow makes "a paycheck" the wrong shape, and the
  // honest-money rule forbids faking a regular one. amount = one paycheck;
  // next = an upcoming payday date the math advances from by freq.
  payday?: { amount: number; next: string; freq: "weekly" | "biweekly" | "monthly" };
  // HMN-F-12 (2026-09-05), option A. Set Aside envelopes lived in this
  // phone's localStorage, so the iPad showed a different Yours, Chat on the
  // second device denied they existed, and a new phone or a restore lost
  // every one of them. They sit beside payday now, on the record that
  // already syncs and that the AI context already reads.
  envelopes?: Envelope[];
  // UP-PLAT-09 put textSize here and UP-PLAT-10 (2026-09-06) moved it out
  // again, to scalar_setting under the "appearance" key, so the two axes of
  // one screen live in one place instead of two. Nothing shipped with it on
  // the profile, so there is nothing to migrate: see data/SettingsService.ts.
  // AI Control (addendum items 18-22): master level + per-feature pins.
  // Absent means Draft Only (the default; also where onboarding Skip lands).
  // Stored on the profile so it syncs; mirrored into the levelStore singleton
  // and enforced server-side by the proxy, which reads THIS record.
  ai?: import("../ai/aiGate").AIControlState;
  // WHAT IT SEES (Settings B, Dave 25 December 2026). Which kinds of his things the AI may read. Absent means it may: that is what every
  // account did before the switches, and an account made after them is given Money and Health closed on its first save. Read by the proxy too.
  // One field each (aiGate.READ_FIELD says why); aiReadsAt is when he last closed one, so what was said before it is not sent back.
  aiSeesTasks?: boolean;
  aiSeesSchedule?: boolean;
  aiSeesNotes?: boolean;
  aiSeesEmail?: boolean;
  aiSeesMoney?: boolean;
  aiSeesHealth?: boolean;
  aiReadsAt?: string;
  // KEEP LEARNING (Settings B, What It Remembers). false: it keeps what it has and adds nothing. Absent is on.
  learning?: boolean;
  // THE GREAT UNFILING (2026-08-30). Law 11 fixed note creation so a new note
  // is born unfiled, but every note written before that fix still carries the
  // category the bug picked for it -- catList[0], which for Dave is Family --
  // so his library stayed one uniform colour. This flag marks the one-time
  // cleanup as done. It rides the PROFILE rather than localStorage on purpose:
  // the cleanup is a change to synced data, so the record of having run it has
  // to sync too, or a second device would happily unfile everything again
  // after he had refiled it by hand.
  notesUnfiled?: boolean;
  // S2-5 (2026-09-04): "Everything JARVIS learns about your mail is
  // device-only." VIPs, sender rules, mutes, and let-go used to live in
  // localStorage alone -- real on the phone he set them on, invisible
  // everywhere else. This is a MIRROR, not the source of truth: reads still
  // come straight off localStorage (instant, offline-safe); this only ever
  // exists so a second device has something to hydrate from. See
  // messages/mailSync.ts.
  mail?: { vips?: string[]; rules?: SenderRules; muted?: string[]; letGo?: string[] };
  // EMAIL SECTIONS (2026-09-29): the user's own saved filters over the
  // loaded mail (messages/emailSections.ts). Top level and not inside `mail`
  // on purpose: they are not learned from anything and are not mirrored to a
  // localStorage copy, so there is one place they live and one truth to sync.
  // The server merges patches field by field, so this whole list is one
  // field: a save carries the full list and the newest save wins.
  emailSections?: EmailSection[];
  // PLUMB-F-18 (2026-09-05): corrections seen once but not yet paired. A rule
  // is born from TWO identical corrections, and while these lived in
  // localStorage the pair had to happen on ONE device: correcting "practice"
  // to Elite Squad on the phone and again on the laptop taught JARVIS
  // nothing. The rules themselves have always been rows, so their evidence
  // is one now too. Keyed by scope + NUL + trigger, emptied as each pair
  // becomes a rule. See rules/LearnedRulesService.ts.
  pendingCorrections?: Record<string, { to: string; evidence: string[]; /** When the first one was made (M1). */ at?: string;
    /** The conversation it was made in (rules/saidIn.ts). Absent on one kept before 29 December 2026: that one is still paired by time. */ in?: string }>;
  // LEAVE BY (UP-CORE-07, 2026-09-05): how long it takes to get to a place,
  // keyed by the exact string the person typed for it. Typed once, offered
  // every time after. It rides the profile so it syncs, and it is
  // deliberately NOT in the Brain: no place is learned, nothing is inferred
  // from location, and the Forget row on the event sheet empties an entry.
  travel?: Record<string, number>;
  // YOUR PHOTO (Dave's pick, 2026-09-26): a JPEG data URL, centre-cropped
  // to a 256px square on the phone before it is saved (profile/avatarPhoto).
  // Drawn inside the red disc on Account and Today. "" means no photo: the
  // server merges patches field by field, so an absent key could never
  // clear one another device had set, and Remove Photo writes "".
  avatar?: string;
}

export const EMPTY_PROFILE: ProfileData = {
  name: "",
  template: "personal",
  gmail: false,
  calendar: false,
  onboarded: false,
};
