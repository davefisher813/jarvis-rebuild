export const ENTITY_EVENT = "event";

// A calendar event. date is the day (YYYY-MM-DD); start/end are 24h "HH:MM".
// category drives the dot color on the calendar and the pill on the timeline.
export type EventRecurrence = "none" | "daily" | "weekly" | "monthly";

export interface EventData {
  title: string;
  date: string;
  start: string;
  category: string;
  end?: string;
  location?: string;
  // LEAVE BY (UP-CORE-07, 2026-09-05). The minutes it takes to GET to this
  // place, as the person typed them, plus whatever slack they asked for. Not
  // a route and not a GPS read: see schedule/leaveBy.ts for what this
  // deliberately is not. Only meaningful alongside a location.
  travelMin?: number;
  bufferMin?: number;
  // WHAT THIS EVENT IS FOR (Dave's pass-off, 2026-09-26: on the New Event
  // sheet, "no way to attach a project"). The project an event belongs to,
  // picked on its sheet the way a task's is. Optional and additive, on the
  // event itself, like every field here: no migration.
  projectId?: string;
  // WHO IT IS WITH (2026-10-27). The contact the person chose on the event's
  // sheet, never read from the title. Optional and additive, on the event
  // itself: no migration. Not in the item_link registry yet (that is SQL), so
  // the person's card reads it straight off the event.
  personId?: string;
  // UP-CORE-10 (2026-09-05): the video link, the description and the guest
  // list an imported Google event carries. url and notes are editable here
  // (and settable on a hand-made event); attendees are Google's own list and
  // refresh with the import, since there is nothing here that writes them.
  //
  // UP-MIND-24 (2026-09-05) wanted the same list for meeting prep and wrote
  // it as bare addresses. One field, one shape: the richer one, because an
  // address is always there and a name sometimes is. Kept on the event
  // rather than in a second store, the same way `until` was: no migration
  // and no new entity type. Never written for an event the user made
  // themselves.
  url?: string;
  notes?: string;
  attendees?: { email: string; name?: string }[];
  recurrence?: EventRecurrence; // repeats from `date` forward
  // N3 (2026-08-21): the last day the series runs, inclusive. Absent means
  // forever, which is what every repeating event used to be: "fall clinics
  // through November" could not be said, so it either ran into next year or
  // had to be deleted by hand. Stored as YYYY-MM-DD on the event itself, so
  // no migration and no second entity.
  until?: string;
  // UP-CORE-11 (2026-09-05): WEEKLY ON CHOSEN DAYS, AND EVERY OTHER WEEK.
  // Bio Monday and Wednesday, practice Tuesday and Thursday, lifting every
  // other Saturday: none of those could be said, so they were entered as
  // four separate events or as one that lied. `days` is 0=Sun..6=Sat and
  // only means anything on a weekly series; absent means the anchor's own
  // weekday, which is exactly what weekly did before this and is why no
  // existing event changes. `interval` of 2 is every other week, counted
  // from the anchor's week. It counts the repeat's own unit (26 December
  // 2026): 6 on a weekly series is every 6 weeks, 2 on a daily one is every
  // other day, 12 on a monthly one is every year.
  days?: number[];
  interval?: number;
  // "The first Monday of every month" (26 December 2026): which of the
  // anchor's weekday it is, 1 to 4 or -1 for the last. A monthly series only.
  nth?: number[];
  // fine:53 (22 December 2026): this event's own reminder, in minutes before it starts; -1 is none. Absent means the usual ones.
  remindMin?: number;
  // fine:37 (22 December 2026): the zone it was made in, kept only when its clock differs from the calendar's (schedule/eventZone.ts).
  zone?: string;
  // The travel pass (27 December 2026): the zone this event's day and clock are written in, when that is not the zone his calendar is
  // written in (travel/calendarZone.ts). Absent on nearly every event: the calendar's own zone. Never read by a page: ScheduleService
  // hands every event out on the phone's clock (schedule/eventClock.ts). It is not `zone`, which is the place an event happens in.
  tz?: string;
  exdates?: string[]; // occurrence dates removed/overridden from the series
  gcalId?: string; // Google Calendar event id, when imported (dedupe key)
  // TRACK 3 (2026-09-19): the Track 3 booking a stranger made through the
  // public link, when this event came from one. The dedupe key, exactly the
  // way gcalId is, and for the same reason: an import runs again and must
  // recognise its own work rather than making a second copy. On the event
  // rather than in a second store, which is the standing rule here.
  //
  // Its presence also means "this hour was taken by somebody else", which is
  // not the same as an hour he filled in himself, and nothing here edits a
  // booking: it is the visitor's, and the app reads it.
  bookingId?: string;
  // PLUMB-F-07 (2026-09-05): WHAT GOOGLE LAST SAID, on the day this event was
  // imported or last refreshed. Not a digest despite the name: the five
  // Google-owned values themselves, JSON-encoded in the order title, date,
  // start, end, location. The import compares field by field against it, so
  // "Google moved the meeting" (row still matches the record) can be told
  // apart from "he retitled it here" (row differs), and a field he changed is
  // never clobbered. Absent on events imported before that, and on every
  // event he made himself.
  gcalHash?: string;
  // ONE ROW PER APPOINTMENT AN EMAIL SET (2026-09-29). A calendar offer made
  // from a mail is stamped with a client id derived from the account, the
  // thread and the detected appointment, so tapping Add twice, on two devices,
  // or after a reload lands as the SAME row: the core store treats a second
  // create with the same clientId as the first (jarvis-core adapters, and the
  // unique index in migration 0039 on the database). The value is written
  // once, at creation, and never edited, so the index keeps holding.
  clientId?: string;
  // The other detected appointments this row answers for: a reschedule the
  // person reviewed and applied to THIS event. The unique index only covers
  // clientId, so these are found by reading, not by the database, which is why
  // the offer also checks them before it offers Add.
  emailIds?: string[];
  sourceTaskId?: string; // task this block was generated from, via Plan my day
  // SCHED-F-04 (2026-09-05): WHICH SITTING OF THAT TASK this block is, 1-based,
  // absent when the task was placed as one block. Split It (P13, 2026-08-20)
  // says a three-hour task is not a three-hour sitting and commits two blocks;
  // the one-block-per-task sweep (hotfix 2026-08-21) then read the second as a
  // duplicate and deleted it on the next reload, with no toast and no undo.
  // The unit both rules argue about is (task, sitting), so the event says
  // which sitting it is. A JSONB field: no migration, and the sweep stays
  // honest instead of being switched off.
  sitting?: number;
  taskIds?: string[]; // attached tasks (Session 4 connections). Links live on
  // the event and die with it; non-recurring events only.
  // Provenance (addendum item 8): set on every AUTO-created event, absent on
  // hand-made ones. Lives in JSONB, no migration needed.
  source?: import("../shared/provenance").Source;
  // UP-CORE-05 (2026-09-05): the automated move, when there was one today.
  // Re-flow re-times a slipped plan block without asking; the row says so
  // for the day rather than leaving him to wonder why 2 PM says 4 PM now.
  // Cleared by the next time he moves it himself (ScheduleService.editTime).
  moved?: import("../shared/provenance").Source;
  // THE TRAINING DOOR, D4-C (Training Catalog V2, approved 2026-08-31).
  // Dave: "Right now I have a daily block for the gym. It should have the
  // option to insert the lift for the day." Marked by the athlete's own hand
  // in the event sheet -- same doctrine as gameCategoryId: the calendar
  // never GUESSES which block is the gym, whatever the title says. A door
  // event's row names the day's pinned lift and starts the session; it is
  // still an ordinary event everywhere else.
  gym?: boolean;
  // The door's receipts: occurrence date -> real minutes, stamped when a
  // session that walked in through this block finishes ("the block stamps
  // itself done with the real minutes"). A per-date record on the event, NOT
  // a general completion concept -- the schedule still has no idea of "done"
  // for anything else, and this dies with the event like taskIds does.
  trained?: Record<string, number>;
}

export interface EventItem {
  id: string;
  data: EventData;
}
