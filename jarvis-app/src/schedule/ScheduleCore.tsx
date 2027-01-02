import type { ReactNode } from "react";
import { lineMark } from "../shared/lineIcons";
import { weekdayLongDate, weekdayShortDate } from "../shared/dateFormat";
import LoadFailed from "../shared/LoadFailed";
import type { EventItem } from "./types";
import { eventsForDate, fmtTime, addDays, isAllDay } from "./calendar";
import { CorePage, CoreSection, CoreLine, CoreDoor } from "../core/CorePage";
import { kindMark } from "../shared/anatomy";
import { lineCase } from "../shared/casing";
import GymSwipeRow from "../gym/GymSwipeRow";

// SCHEDULE, A VIEW HAiGEN OPENS FOR HIM (Alfred's audit item 15: "A view HAiGEN opens for him. The Today strip is the door,
// changes go through the approval card, the month grid is for looking."; the remodel's finish, 2026-12-19, on Dave's walk: "the
// old day planner"). The page reads his day and his week to him: one sentence about today, today's events in time order under
// their area marks, then the next six days, each a line. A tap opens the event. The planner (Day, Week, Month, drag, Plan My Day)
// is one tap in, where his own hands edit, and his edits there save directly (settled 2026-12-19).

const clock = (hhmm: string) => { const { time, ap } = fmtTime(hhmm); return `${time} ${ap}`; };
/** "Sunday, Dec 27": a day of the week by its own name. */
const dayName = weekdayLongDate;

export function scheduleLead(events: EventItem[], nowHHMM: string): string {
  const timed = events.filter((e) => !!e.data.start).sort((a, b) => a.data.start.localeCompare(b.data.start));
  if (timed.length === 0) return "Nothing is scheduled today, so the day is open.";
  const next = timed.find((e) => e.data.start >= nowHHMM);
  const count = timed.length === 1 ? "one event" : `${timed.length} events`;
  return next ? `Today holds ${count}, and next is ${next.data.title} at ${clock(next.data.start)}.` : `Today held ${count}, and nothing else is scheduled.`;
}

/** Every one-time event dated after the six days This Week names, soonest first. A repeating event is on its days in the planner. */
export function laterEvents(events: EventItem[], today: string): EventItem[] {
  const after = addDays(today, 6);
  return events.filter((e) => (e.data.recurrence ?? "none") === "none" && /^\d{4}-\d{2}-\d{2}$/.test(e.data.date ?? "") && e.data.date > after)
    .sort((a, b) => a.data.date.localeCompare(b.data.date) || (a.data.start ?? "").localeCompare(b.data.start ?? ""));
}

export default function ScheduleCore({ today, dateLong, events, nowHHMM, onOpenEvent, onOpenPlanner, onNew, onRemove, onDesignPicks, onBooking, loadFailed, onRetryLoad, foot }: {
  /** The page's last line: its own Recently Deleted, when there is something in it. */
  foot?: ReactNode;
  /** The first read failed and nothing is held: the page says so with Retry, where it said the day was open. */
  loadFailed?: boolean;
  onRetryLoad?: () => void;
  today: string;
  dateLong: string;
  events: EventItem[];
  nowHHMM: string;
  onOpenEvent: (id: string, date: string) => void;
  /** The planner, opened on a day in Day, or on the month. */
  onOpenPlanner: (date: string, mode: "day" | "month") => void;
  onNew: () => void;
  /** Swipe left on one of today's events (the standard audit). The caller asks first, and offers the Undo. */
  onRemove?: (id: string, date: string) => void;
  /** Design Picks, two taps from the menu (Alfred for Dave, 22 December 2026: "somewhere Dave can reach in one or two taps"). */
  onDesignPicks?: () => void;
  /** When other people can book time with him: the Booking page, which stood in Settings until 26 December 2026. */
  onBooking?: () => void;
}) {
  const day = eventsForDate(events, today).slice().sort((a, b) => (a.data.start ?? "").localeCompare(b.data.start ?? ""));
  const week = Array.from({ length: 6 }, (_, i) => addDays(today, i + 1));
  const later = laterEvents(events, today);
  const failed = !!loadFailed && events.length === 0;
  return (
    <CorePage kicker={dateLong} title="Schedule" lead={failed ? "Your schedule could not be read just now." : scheduleLead(day, nowHHMM)}
      tools={<><CoreDoor mark={lineMark("booking")} onClick={() => onOpenPlanner(today, "day")}>Open the Planner</CoreDoor><CoreDoor mark={lineMark("add")} onClick={onNew}>Add Event</CoreDoor><CoreDoor mark={lineMark("calendar")} onClick={() => onOpenPlanner(today, "month")}>See the Month</CoreDoor>{onBooking && <CoreDoor mark={lineMark("everyone")} onClick={onBooking}>Booking</CoreDoor>}{onDesignPicks && <CoreDoor mark={lineMark("palette")} onClick={onDesignPicks}>Design Picks</CoreDoor>}</>}>
      {failed && <LoadFailed what="Your Schedule" onRetry={() => onRetryLoad?.()} />}
      {day.length > 0 && (
        <CoreSection title="Today">
          {day.map((e) => (
            <GymSwipeRow key={e.id} name={e.data.title} deleteLabel={(e.data.recurrence ?? "none") === "none" ? "Delete" : "Skip"} {...(onRemove ? { onDelete: () => onRemove(e.id, today) } : {})}
              menu={[{ label: "Open", onPick: () => onOpenEvent(e.id, today) }, ...(onRemove ? [{ label: (e.data.recurrence ?? "none") === "none" ? "Delete" : "Skip This Day", destructive: true, onPick: () => onRemove(e.id, today) }] : [])]}>
            <CoreLine mark={kindMark("event")} lead={e.data.start && !isAllDay(e.data) ? clock(e.data.start) : "All Day"} title={e.data.title} area={e.data.category ?? null}
              facts={[e.data.location]} onOpen={() => onOpenEvent(e.id, today)} /></GymSwipeRow>
          ))}
        </CoreSection>
      )}
      <CoreSection title="This Week">
        {week.map((d, i) => {
          const on = eventsForDate(events, d).filter((e) => !!e.data.start).sort((a, b) => a.data.start.localeCompare(b.data.start));
          const first = on[0];
          return (
            // THE DAY IS THE LINE'S NAME (the hierarchy sweep, 26 December 2026: "Today and This Week are the same row; the week's days do not
            // read as days"). Today's lines lead with a time and name an event; a day of the week is named for the day, and how full it is
            // is the fact under it.
            <CoreLine key={d} mark={kindMark("event")} title={i === 0 ? "Tomorrow" : dayName(d)}
              facts={[on.length === 0 ? "Open Day" : on.length === 1 ? "One Event" : lineCase(`${on.length} events`), ...(first ? [`${first.data.title} ${isAllDay(first.data) ? "All Day" : clock(first.data.start)}`] : [])]}
              onOpen={() => onOpenPlanner(d, "day")} />
          );
        })}
      </CoreSection>
      {/* EVERYTHING AFTER THE WEEK IS LISTED TOO (28 December 2026, "Everything should be EASY for users."). An event eight days out was on
          no line of this page: it could be found only by opening the planner and paging to its month. Each one-time event past the week
          is a line here with its day, soonest first, and opens the same sheet. With none, the head is not drawn. */}
      {later.length > 0 && (
        <CoreSection title="Later">
          {/* A LATER EVENT SWIPES AS TODAY'S DO (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense."):
              left is Delete, the caller's own delete, which asks once by name and offers Undo, as on the event's own sheet. Every one here is
              a one-time event, so there is never a day to skip; and an event has no done, so the line does not move right. */}
          {later.map((e) => (
            <GymSwipeRow key={e.id} name={e.data.title} {...(onRemove ? { onDelete: () => onRemove(e.id, e.data.date) } : {})}
              menu={[{ label: "Open", onPick: () => onOpenEvent(e.id, e.data.date) }, ...(onRemove ? [{ label: "Delete", destructive: true, onPick: () => onRemove(e.id, e.data.date) }] : [])]}>
            <CoreLine mark={kindMark("event")} title={e.data.title} area={e.data.category ?? null}
              facts={[weekdayShortDate(e.data.date), e.data.start && !isAllDay(e.data) ? clock(e.data.start) : "All Day", e.data.location]} onOpen={() => onOpenEvent(e.id, e.data.date)} /></GymSwipeRow>
          ))}
        </CoreSection>
      )}
      {!failed && foot}
    </CorePage>
  );
}
