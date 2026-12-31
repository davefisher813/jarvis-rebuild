import { useSyncExternalStore } from "react";
import { useUserId } from "../data/NotesProvider";
import AlertWords from "../shared/AlertWords";
import { LineGlyph } from "../shared/lineIcons";
import SwipeAway from "../shared/SwipeAway";
import { onZone, zoneOwed, zoneTold, zoneUntold, zoneVersion } from "./calendarZone";
import { zoneName } from "./zones";

// HIS PHONE IS ON ANOTHER CLOCK, SAID ONCE (the travel pass, line 33 of his 34, 27 December 2026). When the phone's time zone is not the
// one he last used the app in, every timed event is shown on the clock the phone is on now, and one line on Needs You says so:
//
//   Your Phone Is on Pacific Time · Times Are Shown There
//
//  - ONE LINE, IN THE ONE ALERT SHAPE (Dave, 24 December 2026: "One alert, one shape"): the quiet note, its icon on the margin, the words
//    after it, its one action on its own edge. Never a card, never a question, and never in the conversation: nothing is asked of him.
//  - ONCE PER CHANGE. Swiped away, or its door taken, it is not said again until the phone's zone changes again (travel/calendarZone.ts
//    keeps that, per account; the notice store's one day is not what decides it).
//  - ITS ACTION OPENS FULL DAY, where the times it is talking about are.
//  - IT CHANGES NOTHING. No record of his is written by the line, by its swipe or by its door.
export const zoneSays = (zone: string, at: Date = new Date()): string => `Your Phone Is on ${zoneName(zone, at)} · Times Are Shown There`;
export const ZONE_DOOR = "Open Full Day";

export default function ZoneNotice({ onFullDay }: { onFullDay: () => void }) {
  const owner = useUserId() ?? "local";
  useSyncExternalStore(onZone, zoneVersion, zoneVersion);
  const change = zoneOwed(owner);
  if (!change) return null;
  const told = () => zoneTold(owner);
  return (
    <SwipeAway id="zone" sign={change.to} label="Your Phone's Time Zone" onAway={told} onBack={() => zoneUntold(owner, change)} className="email-note quiet" role="status" data-zone={change.to}>
      <LineGlyph name="clock" />
      <AlertWords text={zoneSays(change.to)} />
      <button type="button" className="quiet-action" onClick={() => { told(); onFullDay(); }}>{ZONE_DOOR}</button>
    </SwipeAway>
  );
}
