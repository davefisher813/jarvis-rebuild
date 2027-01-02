import CalendarReview from "./CalendarReview";
import { useRef, useState } from "react";
import { WholeDayWords, useRowChipWords } from "./rowChip";
import { AreaAbove } from "../../core/picks";
import EntityStar, { useRemember } from "../../shared/EntityStar";
import type { EventItem } from "../types";
import { useSwipe } from "../../shared/useSwipe";
import { SCHED_ACT_W } from "./schedRail";
import { useChipInView } from "../../shared/useChipInView";
import { fmtTime, fmtDistance, isAllDay } from "../calendar";
import { catColor, catName } from "../../shared/categories";
import { attachLabel } from "../attachments";
import { DUR_CHOICES, durLabel, minutesBetween, endFor } from "../durations";
import { Check as CheckGlyph, FileText } from "../../shared/icons";
import { EventWeatherLine } from "../../weather/WeatherLine";
import Provenance from "../../shared/ProvenanceLine";
import { leaveByOf } from "../leaveBy";
import { rowSource, type Source } from "../../shared/provenance";
import { toneFor, type StateWord } from "../stateWord";
import { lineCase, titleCase } from "../../shared/casing";
import RowCtxAction from "../../shared/RowCtxAction";
import PendingMark from "../../shared/PendingMark";
import type { RowAction } from "../../shared/RowActionSheet";
import { useRowMenu } from "../../shared/useRowMenu";
import { RowMenuDoor } from "../../shared/RowMenuButton";
import { minutesLabel } from "../../shared/duration";
import RetimeSheet from "./RetimeSheet";

// One event row on the Schedule day list. Same anatomy as before, plus the
// roadmap-v2 basics: swipe left reveals Push 15 / Tomorrow (recurring events
// keep tap-to-edit only: shifting a whole series from a swipe is a footgun),
// the next upcoming event carries a time-as-distance label, and past events
// dim. Tap always opens the editor.
//
// THE CHEVRON IS GONE (Dave 2026-10-05, locked: "Never use a permanent visual affordance ... the peek and the tip teach it, then
// the UI stays clean"). It was added on 2026-08-07 ("it's something you don't wanna tap on because it's a headache") because
// the swipe was invisible and, bound to touch events only, unreachable with a mouse or a keyboard. The second half still
// matters and is kept: the same actions are the long-press menu, a hold or a right click (or the context-menu key), through
// shared/RowActionSheet. The row's quick action by swipe is unchanged; a gym block's is Start (or Resume), which used to be
// a capsule inside the row.

export interface GymDoorView {
  /** Real minutes stamped for this date -- the block already earned its
   *  receipt. */
  trainedMin?: number;
  /** The pinned day's name, when the athlete's pins claim this weekday. */
  dayName?: string;
  /** Derived facts, kept apart so each wears its own ink (§AM, 2026-09-26):
   *  the count white, the estimate sky, when it was last trained the neutral
   *  date's small caps. Same shape as gym/door.ts's DoorFacts. */
  facts?: { exercises: number; estMin?: number; lastTrained?: string };
  /** Present only when starting makes sense (today). Opens the gym. */
  onStart?: () => void;
  /** A session is running behind this block (2026-09-19). The door reads
   *  Resume and lands in the session; Start stands down. */
  onResume?: () => void;
}

export default function DayRow({
  e,
  conflict,
  onFixOverlap,
  attach,
  isNext,
  isPast,
  now,
  onOpen,
  onShift,
  onMoveTo,
  onSkipToday,
  onPushTomorrow,
  onDelete,
  onSetEnd,
  selecting = false,
  picked = false,
  onPick,
  weatherDateIso,
  gymDoor,
  firstMove,
  openSourceFor,
  hasNote = false,
  onNotes,
  state = null,
  plain = false,
}: {
  /** THE HOME SCHEDULE IS THE FINISHED DAY (Dave 2026-10-13): a row there is its time and its title and nothing under them. No state word, no
   *  length, no "Proposed", no "Flexible until", no category line, no counts. Those live on the Schedule page and in the detail sheet. */
  plain?: boolean;
  e: EventItem;
  conflict: boolean;
  // N5 completion (hotfix 2026-08-21): the Overlaps badge stops being inert.
  // Tapping it opens the fix sheet for this row's clash instead of the editor.
  onFixOverlap?: () => void;
  attach?: { total: number; done: number }; // attached tasks (Session 4)
  isNext: boolean;
  isPast: boolean;
  now: string | null; // "HH:MM" when viewing today, else null
  onOpen?: () => void;
  onShift?: (mins: number) => void;
  /** Put this event at a new start, optionally with a new end in the same
   *  commit (the retime sheet sets both). One call, one Undo. */
  onMoveTo?: (start: string, end?: string) => void;
  onSkipToday?: () => void;
  onPushTomorrow?: () => void;
  /** Swipe left, Delete. Confirmation and Undo belong to the caller. */
  onDelete?: () => void;
  // B3/B5 (2026-08-23): change how LONG this is, without the full editor.
  onSetEnd?: (end: string) => void;
  // UP-CORE-05 (2026-09-05): the way to open this event's source, when the
  // flow has one. Undefined leaves the provenance line a plain fact.
  openSourceFor?: (source: Source) => (() => void) | undefined;
  // UP-CORE-08 (2026-09-05): this event already has a note, and the way to
  // open or create one. Absent when the flow cannot write notes.
  hasNote?: boolean;
  onNotes?: () => void;
  // Select mode (2026-08-24, bulk delete). The row picks instead of opening,
  // and every control inside it stands down: a half-swiped row under a
  // selection is two gestures fighting, and a time picker opening from a row
  // you meant to tick is the tap-stealing bug all over again.
  selecting?: boolean;
  picked?: boolean;
  onPick?: () => void;
  // Weather Fact (2026-08-28, brought over from Today's own row so the two
  // lists share one implementation instead of two that can drift). Only
  // Today passes a date: an event with a location happening TODAY is where
  // weather matters, and a past row never shows it.
  weatherDateIso?: string;
  // THE TRAINING DOOR (D4-C): present only on events the athlete marked as
  // the gym. The row grows the day's lift, its facts, and the way in.
  gymDoor?: GymDoorView | null;
  // S6-Q36 (2026-09-04): the first move named on this event's source task
  // (attachments.ts's firstMoveOf), when it has one. Resolved by the caller,
  // same shape as attach above, so this row stays a pure renderer.
  firstMove?: string;
  // C-28 (Astra, 2026-09-12): the row's state word, derived by the caller
  // through schedule/stateWord.ts and never stored. Opt-in: Today passes it
  // now, and the Schedule tab takes it when Push C rebuilds these rows, so
  // one surface can wear the vocabulary before the other does.
  state?: StateWord | null;
}) {
  const t = fmtTime(e.data.start);
  const endT = e.data.end ? fmtTime(e.data.end) : null;
  // A whole day says so (26 December 2026). The day card on Today (`plain`) is frozen by Dave's word and keeps the clock it has always drawn.
  const wholeDay = !plain && isAllDay(e.data);
  const when = wholeDay ? <span className="ampm">All Day</span> : <>{t.time}{"\u00a0"}<span className="ampm">{t.ap}</span></>;
  const rep = e.data.recurrence && e.data.recurrence !== "none" ? e.data.recurrence : null;
  const dist = isNext && now ? fmtDistance(e.data.start, now) : null;

  // The one shared swipe controller, so every list feels the same. (The old
  // local copy's dx-ref lesson from audit 2026-08-07 lives inside useSwipe
  // now: release always judges the position the finger actually reached.)
  // REPEATING EVENTS ARE MOVABLE (Dave 2026-08-19, "locked in stuff should be
  // moveable with no issue"). They used to be excluded from this line
  // entirely, which is exactly why they felt welded to the calendar. What is
  // dangerous is moving a SERIES by accident, and the flow handles that by
  // moving one day only and saying so in the toast.
  // THE TRAINING DOOR'S VERB (Dave 2026-10-05): Start or Resume was a capsule inside the row. It is the swipe-left's first
  // button on a gym block that has not been trained, the first line of the menu, and, while this is the next block, the
  // row's one quiet word (RowCtxAction). A trained block has nothing to start.
  const gymVerb = gymDoor && gymDoor.trainedMin == null && !selecting
    ? gymDoor.onResume ? { label: "Resume", run: gymDoor.onResume } : gymDoor.onStart ? { label: "Start", run: gymDoor.onStart } : null
    : null;
  const [pending, review] = useState<{label:string; commit:()=>void} | null>(null);
  const swipeable = !selecting && !isPast && (onShift || onPushTomorrow || onSkipToday || onDelete || gymVerb);
  // THE RAIL IS AS WIDE AS THE BUTTONS IN IT, and it was not (swipe audit,
  // 2026-09-20). .sched-act is a fixed 88 and .sched-strip clips, so a hard
  // revealW that disagrees with the button count hides whatever does not fit.
  // It disagreed: four buttons is 352px of rail behind a revealW of 232, so
  // -15m has been completely unreachable by swipe since the day it was added
  // and +15m was cut in half. Dave's screenshot of 2026-09-20 shows exactly
  // that: a clipped "15m", "+1h", "Tomorrow", and no way to reach the first.
  // Counting the rendered actions means the rail can never lie again.
  const acts = [!!gymVerb || !!onShift, rep ? !!onSkipToday : !!onPushTomorrow, !!onDelete].filter(Boolean).length;
  const title = titleCase(e.data.title);
  // REMEMBER IS A LINE IN THE MENU, AND A STAR ONLY WHILE IT IS TRUE (2026-10-05, the perfect bar, as on every task row): an
  // empty outline star on every event is a control nobody asked for. The lead slot keeps its room (ruled.css), so titles stay
  // on one left edge whether or not a star is drawn.
  const remember = useRemember("event", e.id, title);
  const menuActions: RowAction[] = [
    ...(gymVerb ? [{ label: gymVerb.label + (gymDoor?.dayName ? " " + titleCase(gymDoor.dayName) : ""), onPick: gymVerb.run }] : []),
    ...(swipeable && onShift ? [{ label: "+15 Min", onPick: () => review({label:"+" + minutesLabel(15),commit:()=>onShift(15)}) }] : []),
    ...(swipeable && rep && onSkipToday ? [{ label: "Skip Today", onPick: () => review({label:"Skip today",commit:onSkipToday}) }] : []),
    ...(swipeable && !rep && onPushTomorrow ? [{ label: "Move to Tomorrow", onPick: () => review({label:"Move to tomorrow",commit:onPushTomorrow}) }] : []),
    ...(onNotes && !selecting ? [{ label: hasNote ? "Open Notes" : "Add Notes", onPick: onNotes }] : []),
    ...(remember && !selecting ? [{ label: remember.on ? "Forget" : "Remember", onPick: () => void remember.run() }] : []),
    ...(swipeable && onDelete ? [{ label: "Delete", destructive: true, onPick: onDelete }] : []),
  ];
  const rowMenu = useRowMenu({ title, actions: menuActions, enabled: !selecting, swipeEnabled: !!swipeable });
  const swipe = useSwipe({ revealW: acts * SCHED_ACT_W, enabled: !!swipeable, onLongPress: rowMenu.onLongPress });
  const { dx, open, dragging, closeThen } = swipe;
  const { handlers: rowHandlers, sheet } = rowMenu.bind(swipe);
  const [picking, setPicking] = useState(false);
  const [sizing, setSizing] = useState(false);
  const durs = useRef<HTMLDivElement>(null);
  useChipInView(durs, sizing);
  const mins = e.data.end ? minutesBetween(e.data.start, e.data.end) : null;
  // A re-flow that happened today outranks where the block came from; an
  // older move is history nobody is looking for (rowSource).
  const prov = rowSource(e.data.source, e.data.moved);
  const leaveBy = leaveByOf(e.data);
  // A ROW WITH NOTHING TO SAY SHOWS NOTHING (§AK, 2026-09-26). An event with
  // no area used to print "No category" here, a placeholder announcing an
  // absence. It prints nothing now, so the meta line starts at whatever
  // really is the first fact, and a fact draws its separator only when
  // something stands before it: a line never opens on a middot. The area's
  // dot divides it from a state word by itself, so the area takes none.
  const area = catName(e.data.category);
  const chipWords = useRowChipWords("event", e.id);
  const sepLen = !!state || !!area;
  const sepRep = sepLen || mins != null;
  const sepDist = sepRep || !!rep;
  const sepLoc = sepDist || !!dist;
  const sepLeave = sepLoc || !!e.data.location;
  const sepMove = sepLeave || !!leaveBy;
  const sepAttach = sepMove || !!firstMove;
  const sepProv = sepAttach || !!attach;
  const hasMeta = !plain && (sepProv || !!prov);
  const sep = <span className="sched-sep">&middot;</span>;

  return (
    <div className="sched-swipe-wrap">
      {/* THE STRIP IS THE ROW'S BOX, NOT THE WHOLE CARD (2026-08-24).
          .sched-actions is absolutely positioned to bottom:0 of its
          containing block. That used to be .sched-swipe-wrap, which was fine
          while the row was the only thing in it. B5 put the length editor in
          there too, so opening it grew the wrapper by 144px and the orange
          swipe rail grew with it: measured at 218px tall behind a 68px row,
          painting straight over the duration chips.
          The actions belong to the ROW, so they get a box that only ever
          contains the row. Clipping moves here with them; the wrapper keeps
          position:relative for the time popover and now no longer crops it. */}
      <div className="sched-strip">
      {swipeable && (
        // tabIndex mirrors aria-hidden (audit 2026-08-07): aria-hidden with
        // still-focusable children is an ARIA violation, and it let keyboard
        // users tab into buttons that were visually absent.
        <div className="sched-actions" aria-hidden={!open}>
          {/* FOUR BUTTONS AT 88 IS 352px OF RAIL ON A 358px ROW, which hides
              the event being acted on behind the actions acting on it. Three
              is the ceiling (264, the width Mail's rail already proved), so
              the rail carries one small nudge, one big one, and the way out:
              +15m, Tomorrow, Delete.
              -15m and +1h are what went, and neither loses a capability. The
              time itself is a button that opens a real time picker and the
              length chips, so anything precise was always one tap away and is
              still there. -15m in particular was never reachable by swipe at
              all (see the rail note above), so retiring it costs nothing that
              was working. */}
          {gymVerb
            ? <button className="sched-act" data-verb tabIndex={open ? 0 : -1} aria-label={gymVerb.label + " " + (gymDoor?.dayName ? titleCase(gymDoor.dayName) : "Training")} onClick={() => closeThen(gymVerb.run)}>{gymVerb.label}</button>
            : onShift && <button className="sched-act" tabIndex={open ? 0 : -1} onClick={() => closeThen(() => review({label:"+" + minutesLabel(15),commit:()=>onShift(15)}))}>+15m</button>}
          {rep
            ? onSkipToday && <button className="sched-act sched-act-quiet" tabIndex={open ? 0 : -1} onClick={() => closeThen(() => review({label:"Skip today",commit:onSkipToday}))}>Skip Today</button>
            : onPushTomorrow && <button className="sched-act sched-act-quiet" tabIndex={open ? 0 : -1} onClick={() => closeThen(() => review({label:"Move to tomorrow",commit:onPushTomorrow}))}>Tomorrow</button>}
          {/* Delete is last, so it is the furthest from where the finger
              starts and the last thing a long swipe reaches. */}
          {onDelete && <button className="sched-act sched-act-danger" tabIndex={open ? 0 : -1} onClick={() => closeThen(onDelete)}>Delete</button>}
        </div>
      )}
      <div
        className={"sched-row" + (conflict ? " sched-row-warn" : "") + (isPast ? " past" : "") + (dragging ? " swiping" : "")}
        style={swipeable ? { transform: `translateX(${dx}px)` } : undefined}
        role="button"
        tabIndex={0}
        onClick={() => (selecting ? onPick?.() : open ? closeThen() : onOpen?.())}
        {...rowHandlers}
      >
        {/* THE CATEGORY BAR (Dave 2026-08-19, "doesn't show which category
            things are tied to"): the dot on the third line was there but read
            as absent. This is the same fact at a glance, no reading. */}
        <span className={"sched-bar cat-bg-" + catColor(e.data.category)} />
        {/* C-50 (Astra, 2026-09-12): the Remember star leads the row. */}
        {!selecting && <EntityStar entityType="event" entityId={e.id} title={e.data.title} quiet />}
        {selecting && (
          <button
            type="button"
            className={"sel-box sched-sel" + (picked ? " on" : "")}
            role="checkbox" aria-checked={picked}
            aria-label={(picked ? "Deselect " : "Select ") + title}
            onClick={(ev) => { ev.stopPropagation(); onPick?.(); }}
          >{picked && <CheckGlyph className="ic" />}</button>
        )}
        {selecting ? (
          <div className="sched-time">{when}</div>
        ) : onMoveTo ? (
          <button
            type="button"
            className="sched-time sched-time-btn"
            aria-label={"Change time or length, currently " + (wholeDay ? "All Day" : t.time + " " + t.ap)}
            onClick={(ev) => { ev.stopPropagation(); setPicking(true); }}
          >{when}</button>
        ) : (
          <div className="sched-time">{when}</div>
        )}
        <div className="sched-body">
          {plain && <AreaAbove category={e.data.category} />}
          <div className="sched-title">
            <span className="sched-t">{title}</span>
            <span className="fact st gray">Booked</span>
            {conflict && (onFixOverlap && !selecting ? (
              <button
                type="button"
                className="sched-badge sched-badge-btn"
                aria-label="Overlaps another event, tap to fix"
                onClick={(ev) => { ev.stopPropagation(); onFixOverlap(); }}
              >Overlaps</button>
            ) : (
              <span className="sched-badge">Overlaps</span>
            ))}
            {/* UP-CORE-08 (2026-09-05): the meeting's own page, one tap from
                the row. The glyph says whether one already exists: filled
                opens it, hollow makes it, titled and linked, with the
                meeting template already in it. */}
            {/* UP-CORE-10 (2026-09-05): Join, where the link is. An imported
                meeting arrived with its video link dropped, so joining meant
                going to another app to find it. A link, not a button: it
                opens the way every other link in this app opens. */}
            {e.data.url && !selecting && (
              <a
                className="sched-join"
                href={e.data.url}
                target="_blank"
                rel="noreferrer"
                onClick={(ev) => ev.stopPropagation()}
              >Join</a>
            )}
            {/* THE GLYPH IS A FACT, NOT A PERMANENT INVITATION (round 3, 2026-10-05; Dave, locked: no permanent affordance). It
                drew on every row, hollow and identical with or without a note, and took 21px from every title beside it. It is drawn
                only when a note exists, in the note's own tone, and opens it; writing the first one is a line in the long-press
                menu (Add Notes), the same door the glyph used to be. */}
            {onNotes && hasNote && !selecting && (
              <button
                type="button"
                className="sched-notes on"
                aria-label="Open Notes"
                onClick={(ev) => { ev.stopPropagation(); onNotes(); }}
              ><FileText className="ic" /></button>
            )}
          </div>
          {/* THE DOT BREAKS (2026-08-23). Dave reported this as "Work Repeats
              daily" with nothing between the category and the recurrence, and
              adding the length button made it worse: "Work Set Length Repeats
              daily" reads as one run-on phrase. Every segment on this line is
              a separate fact and gets the separator the rest of the app uses,
              which also brings it under the dot-break casing law instead of
              slipping past it on a technicality. */}
          {plain && <WholeDayWords category={e.data.category} words={chipWords} />}
          {/* STILL ON THE PHONE (M096, fine:48; Dave, 28 December 2026: "Pending on day card rows"). There only while this event's change has
              not reached the server; a row that is saved draws nothing, on Schedule and in Today's day card alike. Drawn by the row, never by
              the frozen guide that holds it, and as a line UNDER the title: at the row's end it took the title's room (measured at 390, the
              long title was left 159 of 346; laws/wholeDayRender.test.ts). */}
          {!selecting && <PendingMark id={e.id} what={title} />}
          {hasMeta && <div className="sched-cat">
            {/* C-28: the state word leads the facts line, in the closed
                vocabulary every day surface now speaks. */}
            {state && <span className={"fact st " + toneFor(state)}>{state}</span>}
            {/* A FACT IS ONE UNIT, SEPARATOR AND ALL (2026-09-21). The line
                used to be a flat run of separators and values, which is fine
                while it fits on one line and nonsense the moment it does not:
                wrapping it broke "Health" off its dot and left a middot
                alone at the end of a line, pointing at nothing. Each fact
                carries its own separator now, so a wrap happens BETWEEN
                facts and a separator can never be the last thing on a row. */}
            {area && (
              <span className="sched-fact">
                <span className={"cat-dot cat-bg-" + catColor(e.data.category)} />
                {area}
              </span>
            )}
            {/* B3/B5 (2026-08-23): "until 10:00 AM" was the last piece of
                dead text on this row, and it names the one thing about an
                event that nothing here could change: its LENGTH. Tap the
                time to move it, tap the until to resize it. Same popover, so
                the second control costs nothing to learn.

                A row with no end has no length to state, so instead of
                rendering nothing it offers to give it one. */}
            {/* ONE GREY LINE (A Cleaner Top, Dave 2026-09-02, picked "In the
                one grey meta line"). It reads area, length, repeat, place,
                in that order, all in the same quiet ink.

                THE RED CAPSULE IS GONE. A block with no end wore "Set
                Length" as an accent capsule, which put a red verb on nearly
                every row of the day: red is a verb in this app and it was
                being spent on a field that happens to be blank. A block
                with no length now says nothing, and the way to give it one
                is the same tap that moves it (see the time popover below,
                which carries both) -- his own note on the pick: "I would
                like the same functionality as the option you recommended as
                well". The length, once set, is still the door to changing
                it, so nothing that was reachable stopped being reachable.

                The length is the SPAN, not the end time: "30m" is what you
                are deciding when you pick a duration chip, and "Until 9:00
                AM" made every row do arithmetic to answer "how long". */}
            {mins != null && (
              <span className="sched-fact">
                {sepLen && sep}
                {onSetEnd && !selecting ? (
                  <button
                    type="button"
                    className="sched-until sched-until-btn"
                    aria-label={"Change length, currently " + mins + " minutes"}
                    aria-expanded={sizing}
                    onClick={(ev) => { ev.stopPropagation(); setSizing(!sizing); }}
                  >{durLabel(mins)}</button>
                ) : (
                  /* A length that cannot be tapped is still the length, so it wears the same ink as the one that can
                     (round-1 review, 2026-10-05, decision D4: a duration is the key's estimate sky, never white in one
                     state and red in another). Not small caps: "30M" read as months. */
                  <span className="fact est">{durLabel(mins)}</span>
                )}
              </span>
            )}
            {rep && <span className="sched-fact">{sepRep && sep}<span className="sched-rep">{rep.charAt(0).toUpperCase() + rep.slice(1)}</span></span>}
            {/* The place joins the line instead of taking one of its own in
                accent red. It is still the link it was. */}
            {/* THE COUNTDOWN IS A FACT (Dave 2026-09-27, one row): "in 1h 19m"
                sat inside the title, so on one line it was the title's own
                width and cost the facts beside it their room. It is a fact
                here, after the length and before the place, and gives way
                like one. */}
            {dist && (
              <span className="sched-fact sched-fact-dist">
                {sepDist && sep}
                <span className="sched-dist">{dist}</span>
              </span>
            )}
            {e.data.location && (
              <span className="sched-fact sched-fact-loc">
                {sepLoc && sep}
                <a
                  className="sched-loc truncate"
                  href={"https://maps.apple.com/?q=" + encodeURIComponent(e.data.location)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(ev) => ev.stopPropagation()}
                >{e.data.location}</a>
              </span>
            )}
            {/* LEAVE BY (UP-CORE-07, 2026-09-05): the one number time-blind
                people cannot compute, on the row where the place already
                is. A fact, in the same grey line; absent until the travel
                minutes have been typed once. */}
            {leaveBy && (
              <span className="sched-fact">
                {sepLeave && sep}
                <span className="sched-until">Leave by {fmtTime(leaveBy).time} {fmtTime(leaveBy).ap}</span>
              </span>
            )}
            {weatherDateIso && !isPast && e.data.location && <EventWeatherLine dateIso={weatherDateIso} start={e.data.start} />}
            {/* S6-Q36: the row's own start time is already this event's cue;
                the move is the half that is not redundant here. It is free
                text with no ceiling, so it gives way the way the place
                does: an ellipsis, never a clip. */}
            {firstMove && (
              <span className="sched-fact sched-fact-loc">
                {sepMove && sep}
                <span className="sched-firstmove truncate">{firstMove}</span>
              </span>
            )}
            {/* NO THIRD LINE (Dave 2026-09-27: "I don't want 3 fucking rows...
                if we have to just trim down some of the subtext noise"). The
                attachment count and the provenance used to be block lines of
                their own under the facts, a third and a fourth line on a row
                whose ruling is two. They are the last two facts on the line
                now, in the compact form the task row already uses (contract
                4.1), so they are the first to drop when the line is full. */}
            {attach && (
              <span className="sched-fact sched-fact-attach">
                {sepAttach && sep}
                <svg className="ic clip-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
                {attachLabel(attach)}
              </span>
            )}
            {/* UP-CORE-05 (2026-09-05): where this block came from, or that
                re-flow moved it today. Auto-created events have carried a
                source since item 8 and no row ever showed it, so a block that
                appeared from a paste or jumped an hour explained nothing. */}
            {prov && (
              <span className="sched-fact sched-fact-prov">
                {sepProv && sep}
                <Provenance compact source={prov} {...(openSourceFor ? { onOpen: openSourceFor(prov) } : {})} />
              </span>
            )}
          </div>}
          {/* THE TRAINING DOOR (D4-C): "it names the day's lift, taps
              straight into the session, and when you finish, the block
              stamps itself done with the real minutes." Start is a capsule,
              not a filled red -- the schedule page already spends its one
              red on Plan My Day. */}
          {gymDoor && !selecting && !plain && (
            <div className="sched-gym" onClick={(ev) => ev.stopPropagation()}>
              {gymDoor.trainedMin != null ? (
                <div className="sched-cat sched-gym-line">
                  <span className="pill pill-good">Trained</span>
                  {/* Real minutes, a number with no state: white (F1), the
                      way a length that cannot be tapped already reads on
                      the meta line above. */}
                  <b>{minutesLabel(gymDoor.trainedMin)}</b>
                </div>
              ) : (
                <>
                  {gymDoor.dayName && <div className="sched-gym-name">{titleCase(gymDoor.dayName)}</div>}
                  {/* THREE FACTS, THREE INKS (§AM, 2026-09-26). They were one
                      string joined with typed middots, so all three sat in
                      one grey run. The count is a number with no state, so
                      white; the length is the app's estimate, so sky; when
                      the day was last trained is a neutral date, so small
                      caps. The separators are the meta line's own. */}
                  {gymDoor.facts && (
                    <div className="sched-cat">
                      <span className="sched-fact">
                        <b>{lineCase(`${gymDoor.facts.exercises} ${gymDoor.facts.exercises === 1 ? "exercise" : "exercises"}`)}</b>
                      </span>
                      {gymDoor.facts.estMin != null && (
                        <span className="sched-fact">{sep}<span className="fact est">Est {minutesLabel(gymDoor.facts.estMin)}</span></span>
                      )}
                      {gymDoor.facts.lastTrained && (
                        <span className="sched-fact">{sep}<span className="fact date">Last Trained {gymDoor.facts.lastTrained}</span></span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
        {/* THE ROW'S MOMENT (Dave 2026-10-05): the next block is a training block that has not been started, so its one
            verb surfaces as one quiet word; every other row stays clean. Same verb as the swipe. */}
        <RowCtxAction when={!!gymVerb && isNext && !isPast} label={gymVerb?.label ?? ""} ariaLabel={gymVerb ? gymVerb.label + " " + (gymDoor?.dayName ? titleCase(gymDoor.dayName) : "Training") : undefined} onAct={() => gymVerb?.run()} />
        <RowMenuDoor menu={rowMenu} what={title} />
      </div>
      </div>
      {/* TAP THE UNTIL (B5): the same move for the other half of the block.
          Chips, not a stepper, because PlanDaySheet already settled that:
          45m to 2h is one tap on a chip and five on a stepper. The list is
          the shared one, so the plan sheet, a proposed row and a real event
          all offer exactly the same lengths.

          IN PLACE, not a popover. The first build floated it the way the
          time picker floats, and the browser walk caught it half hidden
          behind the capture bar on any row low in the list. It is also just
          the wrong shape: ProposedRow already expands in place with these
          exact controls, and two ways to edit a row is how the app grew two
          schedule formats in the first place. Same .plan-controls, so the
          surfaces cannot drift. */}
      {pending && <CalendarReview label={e.data.title + " · " + pending.label} before={e.data.start} cancel={()=>review(null)} confirm={()=>{review(null);pending.commit();}} />}
      {sizing && onSetEnd && (
        <div className="draft-edit-body" onClick={(ev) => ev.stopPropagation()}>
          <div className="plan-controls">
            <div className="chip-row plan-durs" ref={durs}>
              {DUR_CHOICES.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={"chip" + (mins === d ? " chip-on" : "")} aria-pressed={mins === d}
                  aria-label={e.data.title + ": " + d + " minutes"}
                  onClick={() => { setSizing(false); const end = endFor(e.data.start,d); review({label:"End at " + end,commit:()=>onSetEnd(end)}); }}
                >{durLabel(d)}</button>
              ))}
            </div>
            <div className="plan-when">
              <button type="button" className="btn-sm" onClick={() => setSizing(false)}>Done</button>
            </div>
          </div>
        </div>
      )}
      {/* TAP THE TIME (M3): a time change should not cost the whole editor.
          AMENDED 2026-09-02 (A Cleaner Top, Dave on the meta-line pick: "I
          would like the same functionality as the option you recommended as
          well"). The time control carries both halves of the block: when it
          starts, and how long it runs. That is also what makes the red "Set
          Length" capsule removable -- a block with no length is still one
          tap from having one, at the control you would tap.

          AMENDED 2026-10-01 (schedule audit, item 4): it is a SHEET now, not
          a popover hung under the row. The popover lived inside the list's
          clip and the swipe transform, committed on the first change of the
          clock input, and could not be reached at all from some places. The
          sheet is portalled, holds a draft (start by the native input and
          the nudge chips, length by the shared chips) and commits once, on
          Move, as one move with one Undo. See RetimeSheet. */}
      {sheet}
      {picking && onMoveTo && (
        <RetimeSheet
          title={e.data.title}
          start={e.data.start}
          minutes={mins}
          onCancel={() => setPicking(false)}
          onSave={(s, m) => {
            setPicking(false);
            const lenChanged = m != null && m !== mins;
            const end = lenChanged ? endFor(s, m) : undefined;
            if (s !== e.data.start) review({label:s + (end ? " – " + end : ""),commit:()=>end ? onMoveTo(s,end) : onMoveTo(s)});
            // Length alone resizes the series, as the length chips always
            // have; a start change moves this one day and takes the length.
            else if (end) review({label:"End at " + end,commit:()=>onSetEnd ? onSetEnd(end) : onMoveTo(s,end)});
          }}
        />
      )}
    </div>
  );
}
