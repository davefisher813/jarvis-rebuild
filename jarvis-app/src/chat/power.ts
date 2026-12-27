// HOW MUCH THE APP DOES WITHOUT ASKING IS THE USER'S SETTING (Dave, 24 December 2026, through Alfred: "That in my opinion is settings,
// like the amount of power the user allows the app and the AI agents to have, that's what it should boil down to. I don't want to
// fucking decide that for people."). 10/10 item 08: the one rule `savesRightAway` held for every account is a tier each person sets,
// in his own three words: Never, Ask Me, You're Free.
//
// What is governed here is only what HIS OWN typed or spoken words do to his calendar: adding an event, and moving one. Everything his
// approval ruling of 18 December puts behind a card stays behind it whatever this says: a cancel, pasted words, a guessed reading,
// anything an assistant proposes, a delete, a send, anything that spends. This file can only make the app ask MORE, or as much as it
// already did; it grants nothing new.
//
// The value follows the account (the `scalar_setting` table, through SettingsService) and is mirrored on the phone under a key that
// carries the account's id, so another person signed in on the same phone never reads it.
import { useCallback, useEffect, useState } from "react";
import { useOptionalSession } from "../auth/AuthProvider";
import { useSettings, useUserId } from "../data/NotesProvider";
import { readMirror, writeMirror } from "../data/SettingsService";

export type Tier = "free" | "ask" | "never";
export type PowerAction = "eventAdd" | "eventMove";
export interface Power { eventAdd: Tier; eventMove: Tier }

export const POWER_ACTIONS: readonly PowerAction[] = ["eventAdd", "eventMove"];
export const POWER_WORDS: Record<PowerAction, string> = { eventAdd: "Add an Event You Typed", eventMove: "Move an Event You Typed" };
/** WHOSE IDEA IT WAS decides what may be done without a tap, so every page that lists it says it in the same words. His own words, typed or spoken, are
 *  done at once with a receipt and an Undo (Dave, 26 December 2026: "his own words save tasks, notes, reminders, paid expenses and Waiting items at
 *  once"); only his calendar has a tier of its own. */
export const WHOSE = { his: "Your own words", its: "What HAiGEN thinks of by itself" } as const;
export const HIS_OWN_FREE = "Tasks, Reminders, Notes, Facts, Decisions, What You Spent and What You’re Waiting On";
/** What the thread says when the tier is Never. Cause, then where to change it. */
export const POWER_NEVER: Record<PowerAction, string> = {
  eventAdd: "Adding Events From Chat Is Set to Never · Change It in AI Permissions",
  eventMove: "Moving Events From Chat Is Set to Never · Change It in AI Permissions",
};

/** A line that was turned down by one of them, so the screen can put the way to it beside the words. */
export const saysNever = (text: string): boolean => Object.values(POWER_NEVER).includes(text);

const ASK: Power = { eventAdd: "ask", eventMove: "ask" };
const FREE: Power = { eventAdd: "free", eventMove: "free" };

/** The day the one rule ended. An account older than this had been living under "Save Events Right Away" (Dave, 22 December 2026) as
 *  the app's only behaviour, so it keeps what the app already did for it until its owner changes it. That is how his own level stands
 *  without his id being written anywhere. Every account made from this day on starts at Ask Me. */
export const RULING_AT = Date.parse("2026-12-24T00:00:00Z");

/** Where an account starts before its owner has chosen anything. No account, or an unreadable date, is Ask Me. */
export function startingPower(createdAt: string | null | undefined): Power {
  const made = createdAt ? Date.parse(createdAt) : NaN;
  return Number.isFinite(made) && made < RULING_AT ? { ...FREE } : { ...ASK };
}

const isTier = (v: unknown): v is Tier => v === "free" || v === "ask" || v === "never";
/** What is stored, read strictly: a field that is not one of his three words is Ask Me, never free. */
export function resolvePower(stored: unknown, createdAt: string | null | undefined): Power {
  if (!stored || typeof stored !== "object") return startingPower(createdAt);
  const s = stored as Partial<Record<PowerAction, unknown>>;
  return { eventAdd: isTier(s.eventAdd) ? s.eventAdd : "ask", eventMove: isTier(s.eventMove) ? s.eventMove : "ask" };
}

/** The account's key. The id is in it so the phone's mirror is that account's alone. */
export const powerKey = (userId: string): string => `power.v1:${userId}`;

const CHANGED = "haigen:power";

/** His tiers, for a screen that draws them and for the conversation that obeys them. `now()` reads the phone's copy at the moment of the
 *  act, so a change made on the settings page a second ago governs the very next line. */
export function usePower(): { power: Power; now: () => Power; set: (action: PowerAction, tier: Tier) => void } {
  const userId = useUserId();
  const createdAt = useOptionalSession()?.user?.created_at;
  const settings = useSettings();
  const key = powerKey(userId ?? "none");
  const now = useCallback((): Power => resolvePower(readMirror<unknown>(key)?.value, createdAt), [key, createdAt]);
  const [, bump] = useState(0);
  useEffect(() => {
    const again = () => bump((n) => n + 1);
    window.addEventListener(CHANGED, again);
    window.addEventListener("storage", again);
    let on = true;
    // The account's copy, once per open. An account that has none yet is given where it starts, in so many words, so the choice is a
    // stored fact of that account from then on and not a rule recomputed here.
    if (settings?.synced && userId) void settings.pull<unknown>(key).then((v) => {
      if (!on) return;
      if (v === undefined) void settings.set(key, startingPower(createdAt));
      again();
    }, () => {});
    return () => { on = false; window.removeEventListener(CHANGED, again); window.removeEventListener("storage", again); };
  }, [settings, userId, key, createdAt]);
  const set = useCallback((action: PowerAction, tier: Tier) => {
    const next = { ...now(), [action]: tier };
    // The phone's copy first, so the very next line he types obeys it; the account's copy follows.
    writeMirror(key, { value: next, updatedAt: 0 });
    window.dispatchEvent(new Event(CHANGED));
    if (settings) void settings.set(key, next).then(() => window.dispatchEvent(new Event(CHANGED)), () => {});
  }, [settings, key, now]);
  return { power: now(), now, set };
}

/** The three words, as the sheet lists them. */
export const TIER_WORDS: Record<Tier, string> = { free: "You’re Free", ask: "Ask Me", never: "Never" };
/** What each tier does to one action, said under its word. */
export const TIER_MEANS: Record<Tier, string> = { free: "No Card", ask: "Card First", never: "Off" };
/** What the tier reaches, said above the three words. Short on purpose: a sheet line that runs long is cut on his phone. */
export const POWER_SCOPE = ["Only Your Own Typed Words", "A Paste or a Cancel Asks"] as const;
