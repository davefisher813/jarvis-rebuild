// THE ZONE HIS CALENDAR WAS WRITTEN IN, AND THE ZONE HE LAST USED THE APP IN (the travel pass, 27 December 2026).
//
// An event's day and time are a clock on a wall: "2026-12-29", "19:00". That is one real instant only if it is known which wall. Until
// now nothing said, so dinner at 7 PM made in New York read 7 PM in Los Angeles, three hours after the table was booked. Two things are
// kept here, per account, on the phone:
//
//   THE CALENDAR'S ZONE. The zone every clock written without one is in. It is set once, the first time the app is opened with this
//   build, to where the phone is then, and it is the same on every phone of his (the account holds it too; see `settleCalendarZone`). An
//   event made while the phone is somewhere else says its own zone (`EventData.tz`), so the calendar's zone never has to move.
//
//   THE ZONE HE LAST USED THE APP IN. When the phone is not there any more, that is a change, and he is told once, on Needs You
//   (travel/ZoneNotice.tsx). Nothing is asked of him and nothing of his is changed by it.
//
// Nothing here is written by reading: a test, or a phone that has not been through `settleCalendarZone`, has no calendar zone, and then
// every clock is the phone's own, exactly as the app was before this.
import type { SupabaseClient } from "@supabase/supabase-js";
import { knownZone, phoneZone } from "./zones";

const BASE = "jarvis.zone.calendar.v1";
const SEEN = "jarvis.zone.seen.v1";
/** The account's copy of the calendar's zone: its key in scalar_setting. */
export const SETTING_CALENDAR_ZONE = "calendar.zone";

const get = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const put = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* private mode, or full: it is asked again at the next open */ } };

/** The zone the calendar's clocks are written in, or the phone's own where none has been settled. */
export function calendarZone(owner: string): string {
  const kept = get(`${BASE}.${owner}`);
  return knownZone(kept) ? kept : phoneZone();
}
/** True once this phone holds the calendar's zone. */
export const calendarZoneSettled = (owner: string): boolean => knownZone(get(`${BASE}.${owner}`));
export function keepCalendarZone(owner: string, zone: string): void { if (knownZone(zone)) put(`${BASE}.${owner}`, zone); }

/** The account's side of it. `read`: its zone, null when it has none, undefined when it could not be asked. `claim`: this zone becomes the
 *  account's ONLY if it has none, and the answer is whatever the account holds after (undefined: it could not be asked). */
export interface ZoneAccount { read(): Promise<string | null | undefined>; claim(zone: string): Promise<string | undefined> }

/** The account, as one row of scalar_setting (the table his settings and his Trash already live in, kept to its owner by the account's
 *  own rules). The first phone to write it wins and every later phone reads what it wrote: two phones never read one calendar by two clocks. */
export function zoneAccount(client: SupabaseClient | null, owner: string): ZoneAccount | null {
  if (!client || !owner) return null;
  const read = async (): Promise<string | null | undefined> => {
    try {
      const { data, error } = await client.from("scalar_setting").select("value").eq("owner_id", owner).eq("key", SETTING_CALENDAR_ZONE).maybeSingle();
      if (error) return undefined;
      const v = (data as { value?: unknown } | null)?.value;
      return typeof v === "string" && v ? v : null;
    } catch { return undefined; }
  };
  return {
    read,
    claim: async (zone) => {
      try {
        const { error } = await client.from("scalar_setting").upsert({ owner_id: owner, key: SETTING_CALENDAR_ZONE, value: zone }, { onConflict: "owner_id,key", ignoreDuplicates: true });
        if (error) return undefined;
      } catch { return undefined; }
      return (await read()) ?? undefined;
    },
  };
}

/** Settles the calendar's zone on this phone, once. The account's own wins; an account with none takes this phone's. With no account
 *  (the demo, a build with no server) nothing is settled, and a phone that cannot reach the account settles nothing yet: guessing here
 *  could put a second phone on a different clock from the first. Until it is settled every clock reads as the phone's own, as it always did. */
export async function settleCalendarZone(owner: string, account: ZoneAccount | null): Promise<string | null> {
  if (calendarZoneSettled(owner)) return calendarZone(owner);
  const here = phoneZone();
  if (!here) return null;
  if (!account) return null;
  const theirs = await account.read();
  if (theirs === undefined) return null;
  const zone = knownZone(theirs) ? theirs : await account.claim(here);
  if (!knownZone(zone)) return null;
  keepCalendarZone(owner, zone);
  return zone;
}

/** The change he has not been told about yet: where the phone was when he last used the app, and where it is now. */
export interface ZoneChange { from: string; to: string }
interface Seen { zone: string; owed?: { from: string } }
const readSeen = (owner: string): Seen | null => {
  try { const v = JSON.parse(get(`${SEEN}.${owner}`) ?? "null") as Seen | null; return v && typeof v.zone === "string" ? v : null; } catch { return null; }
};

const ears = new Set<() => void>();
let version = 0;
const tell = () => { version++; ears.forEach((f) => f()); };
export const onZone = (f: () => void): (() => void) => { ears.add(f); return () => { ears.delete(f); }; };
export const zoneVersion = (): number => version;

/** He is using the app, here. Answers the change he is owed a word about, if there is one. The first use is no change: there is nowhere
 *  he was before. A change while one is still owed is one change, from where he last was told. */
export function noteZone(owner: string, here: string = phoneZone()): ZoneChange | null {
  if (!here) return null;
  const seen = readSeen(owner);
  if (!seen) { put(`${SEEN}.${owner}`, JSON.stringify({ zone: here } satisfies Seen)); return null; }
  if (seen.zone === here) return seen.owed && seen.owed.from !== here ? { from: seen.owed.from, to: here } : null;
  const from = seen.owed?.from ?? seen.zone;
  // Back where he was last told about before he ever saw the line: nothing changed, as far as he knows.
  const next: Seen = from === here ? { zone: here } : { zone: here, owed: { from } };
  put(`${SEEN}.${owner}`, JSON.stringify(next));
  tell();
  return next.owed ? { from, to: here } : null;
}

/** The change still owed a word, without noting anything. */
export function zoneOwed(owner: string): ZoneChange | null {
  const seen = readSeen(owner);
  return seen?.owed && seen.owed.from !== seen.zone ? { from: seen.owed.from, to: seen.zone } : null;
}

/** He has been told (he swiped the line away, or took its door). It is not said again until the phone's zone changes again. */
export function zoneTold(owner: string): void {
  const seen = readSeen(owner);
  if (!seen?.owed) return;
  put(`${SEEN}.${owner}`, JSON.stringify({ zone: seen.zone } satisfies Seen));
  tell();
}

/** Swiped away by a slip, and taken back: he is owed the word again, unless the phone has moved on since. */
export function zoneUntold(owner: string, change: ZoneChange): void {
  const seen = readSeen(owner);
  if (!seen || seen.owed || seen.zone !== change.to) return;
  put(`${SEEN}.${owner}`, JSON.stringify({ zone: seen.zone, owed: { from: change.from } } satisfies Seen));
  tell();
}
