import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { foldSays } from "./oneOpen";
import { daySays } from "./daySays";
import { LATE_CHOICES } from "../schedule/durations";
import type { EventItem } from "../schedule/types";
import { fmtTime, minToHHMM } from "../schedule/calendar";
import { catColor } from "../shared/categories";
import { isPast } from "./todayData";
import ProposedRow, { HeldProposalRow } from "../schedule/screens/ProposedRow";
import DayRow from "../schedule/screens/DayRow";
import type { AttachInfo } from "../schedule/attachments";
import { holdersIn, holderFor, holderKey, spanOf, type HoldRange } from "../schedule/nesting";
import { stateForEvent, stateForBlock } from "../schedule/stateWord";
import HeldTasks from "../schedule/screens/HeldTasks";
import LockedRow from "../schedule/screens/LockedRow";
import SkippedBlocks, { type SkippedBlock } from "../schedule/screens/SkippedBlocks";
import type { PlanBlock } from "../schedule/planDay";
import HeadMore from "../shared/HeadMore";
import RowActionSheet, { type RowAction } from "../shared/RowActionSheet";

// A standing proposal for this day, plus the handlers that edit it. Absent
// when nothing is drafted, which is most of the time.
export interface ProposedDay {
  blocks: PlanBlock[];
  openId: string | null;
  onToggle: (taskId: string) => void;
  onDuration: (taskId: string, minutes: number) => void;
  onDrop: (taskId: string) => void;
  /** TICK IT OFF FROM THE DAY (Dave, 2026-09-15: "if there's a task being
   *  highlighted, you can't even clear it if you've completed it").
   *
   *  A proposed task had a duration picker and a Move to Anytime and no way
   *  to say it was DONE -- on either of its two renderings. A planned task
   *  you finished could not be finished from the page that planned it. */
  onComplete?: (taskId: string) => void;
  /** Open the task itself. The nested rendering below needs this because
   *  its old tap was dead: it called onToggle, which sets openId, which only
   *  ProposedRow reads -- and a task nested inside a block never renders
   *  one. The tap set state nothing displayed. */
  onOpen?: (taskId: string) => void;
  // C-32 (Astra, 2026-09-12): accept ONE proposed block, from the row it
  // nests in. Optional so a caller with only the whole-day Accept keeps
  // rendering exactly as it did.
  onAccept?: (taskId: string) => void;
}
import { CalendarGlyph } from "../shared/glyphs";
import { readTvGuideScroll } from "./tvGuideOption";

// One confident blend offer per block, keyed by event id. Built by the flow;
// this screen only draws it.
export type BlendMap = Record<string, { text: string; why: string; onAdd: () => void }>;

const WINDOW = 252; // ticker viewport height (px), matches .sched-ticker
// Pausing the day ticker survives leaving Today and coming back.
// Exported so the tests set the same string the app reads. A test that
// hardcodes its own copy of a storage key passes forever after the key is
// renamed, and tests the wrong thing quietly.
export const TICKER_KEY = "jarvis.today.ticker.v1";

// ONE SHAPE (2026-08-24). This used to be a local `{ s, e, label }`, which
// silently discarded the `kind` and `mode` fields that say whether a block
// HOLDS work. The data always arrived (protectedRangesFor supplies it); the
// type threw it away, which is why nesting could not even be asked about on
// this screen. Re-exported under the old name so callers are unchanged.
export type LockedRange = HoldRange;

// The event row used to be its own local component here, a plain tap-only
// strip with no swipe, no time-tap, no length-tap, no overlap fix, and no
// attached-task count - everything Schedule's row could do that this one
// could not (Dave, 2026-08-28: "make sure it all translates to the home
// page... max editing/adjusting ability for all scheduling features on all
// pages"). It is DayRow now, the same component Schedule uses, so an edit
// added there is never a second thing to remember to add here. The weather
// line moved INTO DayRow behind an opt-in prop for exactly that reason,
// rather than staying a fork only this screen had.

const todayISODate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// A protected block from Your Routine, real on the day view. This used to be
// a local component here - a plain tap-only strip with no swipe, no
// time-tap, no length-tap (Dave, 2026-08-28: "It should allow me to edit ALL
// schedule items THE FUCKING SAME"). It is the shared LockedRow now, the same
// component Schedule uses, for the identical reason DayRow became shared in
// the wave before this one: an edit added there is never a second thing to
// remember to add here. Today also picks up the mode-aware kicker text
// ("Focus time", "Can blend · ears free") that only Schedule had.

// One full pass of the day: events + protected blocks in time order, with the
// Now line inserted at the right spot and time-as-distance on the next event.
function DaySet({
  events, locked = [], now, nowLabel, onOpenEvent, onEditRoutine, onOpenBlock, blendMap = {}, proposed, fromMin, expandHeld = false,
  conflicts, attachMap, firstMoveMap, onShift, onMoveTo, onSetEnd, onSkipToday, onPushTomorrow,
  onShiftBlock, onRetimeBlock, onResizeBlock, onDeleteEvent, onDeleteBlock, gymDoorFor, stateWords = false,
}: {
  // C-28 (Astra, 2026-09-12): draw the state word on every row of this set.
  // Today asks for it; the Schedule tab takes it in Push C, which is why it
  // is a flag and not simply always on.
  stateWords?: boolean;
  events: EventItem[]; locked?: LockedRange[]; now: string; nowLabel: string; onOpenEvent?: (id: string) => void;
  onEditRoutine?: (blockId?: string) => void;
  // The actual tap target on a locked row (2026-08-28): opens BlockSheet
  // instead of leaving for Your Routine. Falls back to onEditRoutine when
  // absent (older callers).
  onOpenBlock?: (blockId: string) => void;
  blendMap?: BlendMap; proposed?: ProposedDay; fromMin?: number; expandHeld?: boolean;
  // Same quick adjustments Schedule's row offers (2026-08-28): shift, retime,
  // resize, skip today, push tomorrow. Undefined on any of these just means
  // that action is not offered, same as DayRow already handles for Schedule.
  conflicts?: Set<string>;
  attachMap?: Record<string, AttachInfo>;
  // S6-Q36: same per-event shape as attachMap.
  firstMoveMap?: Record<string, string>;
  onShift?: (id: string, mins: number) => void;
  onMoveTo?: (id: string, start: string, end?: string) => void;
  onSetEnd?: (id: string, end: string) => void;
  onSkipToday?: (id: string) => void;
  onPushTomorrow?: (id: string) => void;
  // Same three moves, for a protected block instead of an event.
  onShiftBlock?: (id: string, mins: number) => void;
  onRetimeBlock?: (id: string, startMin: number, endMin?: number) => void;
  onResizeBlock?: (id: string, endMin: number) => void;
  // SWIPE LEFT, DELETE (Dave 2026-09-20). This page is a pure renderer, so
  // the confirmation, the write and the Undo toast all belong to the flow;
  // the row only reports which one the finger landed on.
  onDeleteEvent?: (id: string) => void;
  onDeleteBlock?: (id: string) => void;
  // UP-ATH-02 (2026-09-06): the Training Door, the same one Schedule renders
  // off the same DayRow. Absent means no door, which is what every caller
  // that is not the real Today wants.
  gymDoorFor?: (e: EventItem) => import("../schedule/screens/DayRow").GymDoorView | null;
}) {
  const toMin = (hhmm: string) => { const p = hhmm.split(":"); return Number(p[0] ?? 0) * 60 + Number(p[1] ?? 0); };
  const nowMin = toMin(now);
  // The distance label ("in 40 minutes") counts down to a COMMITMENT. A
  // proposal is not one yet, so it never wears it.
  const nextId = events.filter((e) => toMin(e.data.start) >= nowMin).sort((a, b) => toMin(a.data.start) - toMin(b.data.start))[0]?.id;
  type Entry =
    | { kind: "event"; ev: EventItem; s: number }
    | { kind: "locked"; l: LockedRange; s: number }
    | { kind: "proposed"; b: PlanBlock; s: number };
  // NESTING (2026-08-24, Dave on a screenshot: "the tasks should be inside
  // deep work. That's another bug"). A focus block PULLS TASKS IN by design,
  // so a task the planner deliberately placed into Deep Work rendering as an
  // unrelated row at the same minute reads as a clash instead of a plan.
  //
  // The Schedule tab already nested committed events. It did NOT nest
  // proposals, and this screen nested neither. One helper, both kinds, both
  // surfaces.
  const holders = holdersIn(locked);
  const heldProp = new Map<string, PlanBlock[]>();
  const nested = new Set<string>();
  // COMMITTED EVENTS DO NOT NEST (NESTABLE.event, 2026-09-21). They used to,
  // and Dave's 3pm job interview spent the day inside "Deep Work 3:00 PM -
  // 7:00 PM" behind a collapsed "5 tasks". See the ruling in nesting.ts.
  for (const b of proposed?.blocks ?? []) {
    const h = holderFor(holders, ...spanOf(b.start, b.end));
    if (!h) continue;
    const k = holderKey(h);
    heldProp.set(k, [...(heldProp.get(k) ?? []), b]);
    nested.add("p:" + b.taskId);
  }

  const entries: Entry[] = [
    // Every event, always. Nothing filters this list (NESTABLE.event).
    ...events.map((ev): Entry => ({ kind: "event", ev, s: toMin(ev.data.start) })),
    ...locked.map((l): Entry => ({ kind: "locked", l, s: l.s })),
    // Proposals join the SAME sort, not a separate list below the day. That
    // is the whole point: one schedule, in time order.
    ...(proposed?.blocks ?? []).filter((b) => !nested.has("p:" + b.taskId))
      .map((b): Entry => ({ kind: "proposed", b, s: toMin(b.start) })),
  ].sort((a, b) => a.s - b.s);
  // Insert the Now line by minutes, simple and correct with locked rows mixed in.
  const out: JSX.Element[] = [];
  // MERGE B (2026-08-24). With Now promoted to this section's head, the list
  // below it is "the rest of today", so anything that has already STARTED is
  // either finished or is the thing the head is describing. Either way it is
  // not the rest of the day, and drawing it again is the duplication the
  // merge exists to remove.
  //
  // No coordination with the head is needed for that: "has started" is
  // s < now, which is exactly what the head can be showing.
  const shown = fromMin === undefined ? entries : entries.filter((en) => en.s >= fromMin);
  let nowPlaced = fromMin !== undefined; // the head IS the now line
  shown.forEach((en, i) => {
    if (!nowPlaced && en.s >= nowMin) { out.push(<NowLine key="now" label={nowLabel} />); nowPlaced = true; }
    if (en.kind === "event") {
      // A BLOCK WITH A SESSION RUNNING BEHIND IT IS NOT PAST (Dave
      // 2026-09-19: the workout "should show in the schedule automatically
      // once I start"). isPast greys any block that has begun, which is right
      // for a meeting and wrong for the one block he is inside of: the door
      // says Resume, so the row stays lit while it does.
      const door = gymDoorFor?.(en.ev) ?? null;
      out.push(
        <DayRow
          plain
          key={en.ev.id}
          e={en.ev}
          conflict={conflicts?.has(en.ev.id) ?? false}
          attach={attachMap?.[en.ev.id]}
          firstMove={firstMoveMap?.[en.ev.id]}
          isNext={en.ev.id === nextId}
          isPast={isPast(en.ev, now) && !door?.onResume}
          now={now}
          {...(stateWords ? { state: stateForEvent(en.ev.data, { today: todayISODate(), nowMin }) } : {})}
          onOpen={onOpenEvent ? () => onOpenEvent(en.ev.id) : undefined}
          onShift={onShift ? (m) => onShift(en.ev.id, m) : undefined}
          onMoveTo={onMoveTo ? (t, end) => onMoveTo(en.ev.id, t, end) : undefined}
          onSetEnd={onSetEnd ? (end) => onSetEnd(en.ev.id, end) : undefined}
          onSkipToday={onSkipToday ? () => onSkipToday(en.ev.id) : undefined}
          onPushTomorrow={onPushTomorrow ? () => onPushTomorrow(en.ev.id) : undefined}
          onDelete={onDeleteEvent ? () => onDeleteEvent(en.ev.id) : undefined}
          gymDoor={door}
          weatherDateIso={todayISODate()}
        />,
      );
      // BLENDING ON TODAY (2026-08-21). Same offer, same anatomy, same one
      // tap as the Schedule tab. It belongs here MORE than there: Today is
      // the page he is on when the drive is forty minutes away.
      const b = blendMap[en.ev.id];
      if (b && !isPast(en.ev, now)) {
        out.push(
          <div className="blend-tuck blend-tuck-today" key={"blend-" + en.ev.id} role="button" tabIndex={0}
            onClick={(e) => { e.stopPropagation(); b.onAdd(); }}>
            <span className="blend-plus" aria-hidden>+</span>
            <div className="row-grow">
              <div className="blend-text truncate">{b.text}</div>
              <div className="blend-why">{b.why}</div>
            </div>
          </div>,
        );
      }
    } else if (en.kind === "proposed") {
      // Keys are prefixed because event ids and task ids share this list.
      out.push(
        <ProposedRow
          plain
          key={"prop-" + en.b.taskId}
          block={en.b}
          open={proposed!.openId === en.b.taskId}
          onToggle={() => proposed!.onToggle(en.b.taskId)}
          onDuration={(m) => proposed!.onDuration(en.b.taskId, m)}
          onDrop={() => proposed!.onDrop(en.b.taskId)}
          {...(proposed!.onComplete ? { onComplete: () => proposed!.onComplete!(en.b.taskId) } : {})}
          {...(proposed!.onAccept ? { onAccept: () => proposed!.onAccept!(en.b.taskId) } : {})}
          {...(proposed!.onOpen ? { onOpen: () => proposed!.onOpen!(en.b.taskId) } : {})}
        />,
      );
    } else {
      const k = holderKey(en.l);
      const props = heldProp.get(k) ?? [];
      const blockId = en.l.id;
      out.push(
        <LockedRow
          plain
          key={"lock-" + i}
          // THE GUIDE SHOWS THE RESOLVED TIME AND NOTHING ELSE (coordinator,
          // 2026-10-01, on Dave's 2026-09-27 freeze): a day's exception is
          // already in l.s / l.e, and its "Just Today" note and Back to
          // Normal belong to the Schedule tab and the sheet, never to the
          // rows this day card contains.
          l={{ ...en.l, justToday: false }}
          past={en.l.e <= nowMin}
          {...(stateWords ? { state: stateForBlock(en.l) } : {})}
          onOpen={blockId && onOpenBlock ? () => onOpenBlock(blockId) : onEditRoutine ? () => onEditRoutine(blockId) : undefined}
          heldCount={props.length}
          onShift={onShiftBlock && blockId ? (m) => onShiftBlock(blockId, m) : undefined}
          onRetime={onRetimeBlock && blockId ? (s, e) => onRetimeBlock(blockId, s, e) : undefined}
          onResize={onResizeBlock && blockId ? (e) => onResizeBlock(blockId, e) : undefined}
          onDelete={onDeleteBlock && blockId ? () => onDeleteBlock(blockId) : undefined}
        >
          {props.length > 0 && (
            <HeldTasks count={props.length} label="Task" alwaysOpen={expandHeld}>
              <>
              {/* A TASK HELD IN A BLOCK IS STILL A TASK (2026-09-15).
                  It had no completion control, and its one tap was dead --
                  onToggle sets openId, and openId is read only by
                  ProposedRow, which this row is not. Now the ring ticks it
                  off and the words open it, which are the same two gestures
                  every other task row in the app answers to. */}
              {props.map((b) => (
                <HeldProposalRow
                  plain
                  key={"p" + b.taskId}
                  block={b}
                  onOpen={() => proposed?.onOpen?.(b.taskId)}
                  {...(proposed?.onComplete ? { onComplete: () => proposed.onComplete!(b.taskId) } : {})}
                  {...(proposed?.onAccept ? { onAccept: () => proposed.onAccept!(b.taskId) } : {})}
                  onDrop={() => proposed?.onDrop(b.taskId)}
                />
              ))}
              </>
            </HeldTasks>
          )}
        </LockedRow>,
      );
    }
  });
  if (!nowPlaced) out.push(<NowLine key="now" label={nowLabel} />);
  // Merged mode with nothing ahead: say so rather than render an empty strip
  // under a band that promised "the rest of today".
  if (fromMin !== undefined && shown.length === 0) {
    return <div className="pad-x day-clear">Nothing Else Scheduled</div>;
  }
  return <>{out}</>;
}

function NowLine({ label }: { label: string }) {
  return (
    <div className="now-line">
      <span className="now-label">Now {label}</span>
      {/* C-28: LIVE belongs to the rule itself and to nothing else on the
          day; it is the one red in the state vocabulary. */}
      <span className="fact st red">Live</span>
      <span className="now-rule" />
    </div>
  );
}

const CalIcon = () => (
  <CalendarGlyph />
);

export default function YourDay({
  events,
  locked = [],
  skippedBlocks = [],
  onBackToNormal,
  now,
  nowLabel,
  onSeeAll,
  onNewEvent,
  primary,
  onPlanDay,
  onPlanTomorrow,
  tomorrowShown = false,
  onRunningLate,
  onClearPlan,
  onFocus,
  onOpenEvent,
  onEditRoutine,
  onOpenBlock,
  title = "Your Day",
  emptyText = "Nothing Scheduled Today", // Title Case on every line (2026-10-05)
  blendMap = {},
  proposed,
  footer,
  nowHead,
  conflicts,
  attachMap,
  firstMoveMap,
  onShift,
  onMoveTo,
  onSetEnd,
  onSkipToday,
  onPushTomorrow,
  onShiftBlock,
  onRetimeBlock,
  onResizeBlock,
  onDeleteEvent,
  onDeleteBlock,
  gymDoorFor,
}: {
  events: EventItem[];
  locked?: LockedRange[];
  /** The blocks today skips (Just This Day), drawn as quiet lines under the header. */
  skippedBlocks?: SkippedBlock[];
  onBackToNormal?: (blockId: string) => void;
  now: string;
  nowLabel: string;
  onSeeAll: () => void;
  /** NEW EVENT FROM TODAY (schedule audit 2026-10-01, item 8). The page you
   *  start the day on could edit an event and could not add one. The pill
   *  rides the section head beside Schedule and opens the same New Event
   *  sheet the Schedule tab's "+" does. Absent, the head is what it was. */
  onNewEvent?: () => void;
  /** ACCEPT SITS BESIDE PLAN MY DAY (Dave 2026-09-11: "Accept the day and plan
   *  my day should be next to each other where plan my day currently is").
   *  The draft's commit button, handed in so it shares this row rather than
   *  floating under the anytime fold two sections below it. Absent when no
   *  draft is standing, and the row is one button wide again. */
  primary?: React.ReactNode;
  onPlanDay?: () => void;
  onPlanTomorrow?: () => void;
  // WAVE 4 (2026-08-29): true when the page is already rendering a Tomorrow
  // section with its own Plan It pill. This component cannot see that, so it
  // is told. Defaults false, which is the old behaviour.
  tomorrowShown?: boolean;
  onRunningLate?: (mins: number) => void;
  /** CLEAR THIS PLAN (Dave 2026-10-05, locked). The standing draft's decline, which hung as a loose grey line under the
   *  day. It is a day-level action, so it sits behind the head's overflow, last and in the destructive ink. Absent when
   *  no draft is standing. */
  onClearPlan?: () => void;
  onFocus?: () => void;
  onOpenEvent?: (id: string) => void;
  onEditRoutine?: (blockId?: string) => void;
  onOpenBlock?: (blockId: string) => void;
  title?: string;
  emptyText?: string;
  blendMap?: BlendMap;
  // A standing proposal for this day, rendered inline among the real rows.
  proposed?: ProposedDay;
  // Same quick adjustments Schedule's day list offers, at last also here
  // (2026-08-28): shift by -15m/+15m/+1h, tap the time to retime, tap the
  // length to resize, skip today, push tomorrow, and a badge on anything
  // that overlaps. Every one is optional; TodayFlow wires whichever ones it
  // has handlers for, same as ScheduleFlow already does for its own list.
  conflicts?: Set<string>;
  attachMap?: Record<string, AttachInfo>;
  // S6-Q36: same per-event shape as attachMap.
  firstMoveMap?: Record<string, string>;
  onShift?: (id: string, mins: number) => void;
  onMoveTo?: (id: string, start: string, end?: string) => void;
  onSetEnd?: (id: string, end: string) => void;
  onSkipToday?: (id: string) => void;
  onPushTomorrow?: (id: string) => void;
  // Same three moves, for a protected block instead of an event (Dave,
  // 2026-08-28: "edit ALL schedule items THE FUCKING SAME"). No skip/push: a
  // block is a weekly rule, not a single dated thing.
  onShiftBlock?: (id: string, mins: number) => void;
  onRetimeBlock?: (id: string, startMin: number, endMin?: number) => void;
  onResizeBlock?: (id: string, endMin: number) => void;
  /** Swipe left on a schedule row, Delete. DaySet's pass-through. */
  onDeleteEvent?: (id: string) => void;
  onDeleteBlock?: (id: string) => void;
  // UP-ATH-02 (2026-09-06): forwarded straight to DaySet, see there.
  gymDoorFor?: (e: EventItem) => import("../schedule/screens/DayRow").GymDoorView | null;
  // Accept / Not Today, owned by the flow and drawn under the day.
  footer?: React.ReactNode;
  // MERGE B (2026-08-24, Dave: "can't now and your day be combined somehow?").
  // The Now card, rendered as this section's head instead of as its own
  // section above. Passed rather than rebuilt because TodayFlow owns what
  // "now" means; this screen owns where it sits. Absent in the evening, which
  // is exactly when the full-day view is the right one again.
  nowHead?: React.ReactNode;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const firstPass = useRef(true);
  // The expanded day's own height, so a day shorter than the window can be
  // repeated until the loop has something to loop (see `copies` below).
  const [dayH, setDayH] = useState(0);
  // PAUSING IS A PREFERENCE, NOT A CHORE (Dave, 2026-08-21: "make the
  // scrolling schedule still an option. If you want to make pausing it
  // easier or something that's fine").
  //
  // The ticker stays. What was hard was stopping it: pause was component
  // state, so every return to Today started it moving again and he had to
  // find the same small button and press it again. Pausing it once now means
  // it is paused, the way turning something off means it is off.
  //
  // The other half is in CSS: touching or hovering the ticker stops it for
  // as long as you are on it. Reaching for a button to read a line you are
  // already looking at is the wrong shape for the problem.
  // AMENDED 2026-09-22 (Dave, on his phone, looking at the plain list: "PUT
  // BACK MY FUCKING TV GUIDE SCHEDULE ON THE TODAY PAGE THIS VERSION SUCKS").
  // Persisting the pause is what took it away. A tap anywhere on the moving
  // card paused it -- deliberately, so a finger reaching for a sliding row
  // does not open its neighbour -- and that tap wrote "off" to storage, so
  // ONE stray touch turned the TV guide off on every visit after it, for
  // good. He never asked for it gone; the page decided for him.
  // So a pause lasts for the visit and no longer. Coming back to Today brings
  // the guide back moving. The old saved "off" is cleared on load, so a phone
  // already stuck in the plain list comes back without anyone finding a
  // button.
  // PLAIN LINES, NOT A MOVING CARD (Dave, 23 December 2026, 12:41 AM: "Your Day is plain lines in time order, no white card, no auto-scroll, nothing
  // moving on its own."). The frozen guide below is kept whole behind its own switch (Settings, Appearance, TV Guide Scroll) and is reached only
  // when he turns it on; read here, above the region, so the region is byte for byte what Dave approved.
  const guide = readTvGuideScroll();
  const [paused, setPaused] = useState(() => !readTvGuideScroll());
  useEffect(() => {
    try { localStorage.removeItem(TICKER_KEY); } catch { /* private mode */ }
  }, []);
  // BROWSER-F-16 (2026-09-05): held while a finger is down. The CSS did this
  // with :active/:hover, which is a hover state on a phone: unreliable to
  // enter, and it never fired at all for the audit's synthetic taps, which
  // is why ten rows timed out as unstable targets. A row must stop the
  // instant it is touched, so the tap lands on what was under the finger and
  // not on its neighbour, and the row that gets tapped is the row that was
  // read. Release resumes; the Pause control still turns it off for good.
  const [held, setHeld] = useState(false);
  // For this visit only. See the note on `paused` above for why.
  const setPausedSticky = (next: boolean) => { setPaused(next); };

  // THE TWIN IS A MEASUREMENT, NOT A SECOND DAY.
  //
  // Deciding whether the day scrolls means measuring the day the TICKER would
  // show, which is every held task expanded, and the compressed day on screen
  // is not that. So a hidden twin renders the expanded version and gets
  // measured. First cut left the twin mounted permanently, and a permanent
  // twin is a permanent second copy of every row in the document: six
  // existing tests broke on "found multiple elements", which was the DOM
  // telling the truth about a real cost, not a test problem.
  //
  // So it mounts for one frame. `measuring` puts it in the tree, the layout
  // effect reads it before paint and takes it back out. Nothing sees it: not
  // the user, not the accessibility tree, not a text search.
  const [measuring, setMeasuring] = useState(true);
  // WHAT THE DAY IS, AS A STRING, because `locked = []` above is a fresh array
  // on every render and so is `blendMap = {}`. Depending on those references
  // used to be harmless: the effect only ever set `overflow` to the value it
  // already held, and React drops a state write that changes nothing. Now the
  // effect mounts the twin, the twin unmounts itself, and that IS a change, so
  // an unstable dependency became a render loop that hung the test run rather
  // than failing it. Compare the content, not the containers.
  const daySig = events.map((e) => e.id + "@" + e.data.start + ":" + e.data.title).join("|")
    + "//" + locked.map((l) => l.s + "-" + l.e + ":" + l.label).join("|")
    + "//" + (proposed?.blocks ?? []).map((b) => b.taskId + "@" + b.start).join("|");
  useEffect(() => {
    // Skipped on mount, where the layout effect below already measures. Without
    // this, mount measures, unmounts the twin, then this effect remounts it and
    // measures again to reach the same answer.
    if (firstPass.current) { firstPass.current = false; return; }
    setMeasuring(true);
  }, [daySig, now]);
  useLayoutEffect(() => {
    if (!measuring) return;
    const el = measureRef.current;
    // Null while the ticker is running, which renders no twin because the
    // ticker's own content IS the expanded day.
    if (el) setDayH(el.scrollHeight);
    setMeasuring(false);
  }, [measuring]);

  // HIDDEN FROM THE TEXT LAYER, NOT FROM THE EYE (Dave 2026-10-17: "Whatever
  // you think is best", delegating the choice; Alfred's ruling under it: hide
  // the loop copies from the text layer). The loop needs two windows of rows
  // to be seamless, so the DOM holds the day at least twice; a screen reader,
  // and the accessibility text a verifier reads, must meet it once. After
  // every render the rows of every copy after the first carry aria-hidden.
  // An attribute, nothing more: no row is restyled, nothing moves, and the
  // frozen loop below is unchanged but for the ref and the count it hands
  // this effect.
  const trackRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const kids = Array.from(track.children);
    const loopCopies = Number(track.dataset.copies) || 1;
    const perCopy = Math.floor(kids.length / loopCopies);
    kids.forEach((el, i) => {
      if (i >= perCopy) el.setAttribute("aria-hidden", "true");
      else if (el.getAttribute("aria-hidden") === "true") el.removeAttribute("aria-hidden");
    });
  });

  // Running Late on Today (2026-08-09): the plan lives here, so recovering
  // from a slipped morning cannot require a tab switch. Armed chip row, same
  // vocabulary as the Schedule tab's. Offered only while something ahead can
  // still move.
  const [lateOpen, setLateOpen] = useState(false);
  const hasFuture = !!onRunningLate && events.some((e) => (!e.data.recurrence || e.data.recurrence === "none") && e.data.start >= now);

  // PLAN MY DAY AND PLAN TOMORROW ARE ON THE HEAD (Dave 2026-10-05, locked: "Section-level actions move into section
  // headers, never inside cards or rows"; Alfred R3 and R6: a red Plan My Day and a dark Plan Tomorrow sat inside the
  // Tonight card in two styles). They are the same capsule New Event and Schedule are, see `header` below. What is
  // left under the day is the draft's one decision, which is the screen's one filled primary.
  //
  // B15 (2026-08-23): ONE FILL PER SCREEN, and the fill belongs to whichever action advances the WHOLE screen. With a
  // draft standing that is Accept the Day, which commits every hour of the day at once (`primary`). It stays under the
  // card (D2, 2026-10-05): it is the proposal's own question, in its own words, and not a section action.
  //
  // RUNNING LATE AND CLEAR THIS PLAN ARE THE HEAD'S OVERFLOW (D1 and D2, 2026-10-05). Running Late was a full-width grey
  // pill under Accept the Day and Clear This Plan a loose grey line under that: five unrelated controls stacked under
  // one card. Both are day-level actions, so they sit behind the head's one overflow button, the same sheet every row
  // menu opens. Running Late asks how late in a second sheet of its own.
  const planButton = primary ? <div className="plan-cta-row">{primary}</div> : null;

  // THE HEAD HOLDS ITS ACTIONS IN THE ORDER YOU USE THEM (D1): plan the day, add to it, go to it, then the actions that
  // act on the day as a whole. The first is a capsule; the rest wait behind the one More button, so the head is always one
  // line and never wraps a capsule onto a row of its own. Plan Tomorrow is here only when the page
  // has no Tomorrow head of its own to carry it (tomorrowShown), so it is one capsule in one place.
  const headActions: RowAction[] = [
    ...(onPlanDay ? [{ label: "Plan My Day", onPick: onPlanDay }] : []),
    ...(onPlanTomorrow && !tomorrowShown ? [{ label: "Plan Tomorrow", onPick: onPlanTomorrow }] : []),
    ...(onNewEvent ? [{ label: "New Event", onPick: onNewEvent }] : []),
    { label: "Schedule", onPick: onSeeAll },
    ...(hasFuture ? [{ label: "Running Late", onPick: () => setLateOpen(true) }] : []),
    ...(onClearPlan ? [{ label: "Clear This Plan", onPick: onClearPlan, destructive: true }] : []),
  ];
  // ONE CAPSULE HERE, NOT TWO (measured at 390: the title, the frozen pause, two capsules and the More button run 354px
  // into a 350px head, and a head that does not fit wraps its cluster onto a second right-aligned row, which D1 forbids).
  // The pause is the guide's own and stays; the capsule that remains is the first action in the order you use them.
  const headCapsules = headActions.slice(0, 1);
  const headMore = headActions.slice(1);

  const header = (
    <>
    {/* NOW IS A NEUTRAL HEAD (Dave 2026-10-05, D4: brand red only on things you can tap). It was the page's one accent
        head (I3, 2026-08-24, "the only section about this minute"), and it is not tappable. */}
    <div className="sh2 sh2-quiet" {...foldSays(...daySays.day(events, now, title === "Tonight"))}>
      <span className="t">{nowHead ? "Now" : title}</span>
      <span className="sec-left">
        {guide && (events.length > 0 || (proposed?.blocks.length ?? 0) > 0) && (
          <button
            className={"ticker-toggle" + (paused ? " paused" : "")}
            aria-label={paused ? "Resume auto-scroll" : "Pause auto-scroll"}
            onClick={() => setPausedSticky(!paused)}
          >
            <svg className="icon-pause" viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
            <svg className="icon-play" viewBox="0 0 24 24"><polygon points="7,5 19,12 7,19" /></svg>
          </button>
        )}
        {headCapsules.map((a) => (
          <button key={a.label} className="see-all pill-action" onClick={a.onPick}>{a.label}</button>
        ))}
        <HeadMore actions={headMore} label="Day Actions" />
      </span>
    </div>
    <SkippedBlocks blocks={skippedBlocks} onBackToNormal={onBackToNormal} />
    {lateOpen && onRunningLate && (
      <RowActionSheet
        title="Running Late"
        actions={LATE_CHOICES.map((m) => ({ label: m === 60 ? "1 Hour" : m + " Min", onPick: () => onRunningLate(m) }))}
        onCancel={() => setLateOpen(false)}
      />
    )}
    </>
  );

  // A day with five proposals and no meetings is not an empty day. The
  // emptiness test counts what is on screen, not just what is committed.
  // ...and neither is a day of protected blocks (2026-10-30, the sweep's one
  // deferred finding; Dave, asked whether to fix it: "Whatever is best"). A day
  // holding only Deep Work and Gym said "Nothing Scheduled Today" and drew none
  // of it; it now reaches the guide, which draws them like any other day. The
  // frozen region is untouched: this decides only whether it is reached.
  const proposedCount = proposed?.blocks.length ?? 0;
  if (events.length === 0 && proposedCount === 0 && locked.length === 0) {
    // Actionable empty state: an icon, one warm line, and the obvious next
    // tap, instead of a grey sentence (RDB, Dave 2026-07-29).
    return (
      <div>
        {header}
        <div className="pad-x"><div className="card">
          <div className="empty-state empty-compact">
            <div className="empty-icon"><CalIcon /></div>
            <div className="empty-title">{emptyText}</div>
            {/* The line that used to sit here, "Want me to build your day
                around what matters?", asked whether you wanted the thing the
                button below it does. Same helper-text pattern removed from the
                Tasks empty state and the First Step card. */}
            {/* PLAN MY DAY AND PLAN TOMORROW ARE ON THE HEAD NOW (Dave 2026-10-05), so the card holds only its own words. */}
          </div>
        </div></div>
      </div>
    );
  }

  // YOU CANNOT EDIT A MOVING TARGET (blend, 2026-08-22). The ticker renders
  // the day TWICE inside a scrolling track, so an editable proposal would
  // exist in two copies, keyed the same, sliding past the thumb.
  //
  // The original answer was to hold the whole day still while any proposal
  // stood. Correct, and it cost Dave the feature outright (2026-08-25: "the
  // home page one is supposed to be one that rotates the display with a
  // pause button"). He plans most mornings, so proposals are the normal
  // state and the ticker was effectively never on.
  //
  // PAUSED IS THE EDITABLE VIEW. Moving and editing are now two modes rather
  // than a conflict: while it scrolls it is ambient and read-only, and the
  // moment it is paused it renders the real single list with every control
  // live. So a proposal is safe in the loop, because you cannot reach it
  // there, and reaching it is one tap away.
  //
  // That tap is anywhere on the ticker, not just the pause button: touching
  // something that is sliding under your thumb should stop it, and the tap
  // that stopped it must not also activate whatever it landed on.
  const nowMinutes = (() => { const p = now.split(":"); return Number(p[0] ?? 0) * 60 + Number(p[1] ?? 0); })();

  if (!guide) return (
    <div>
      {header}
      {nowHead}
      <div className="pad-x day-lines">
        <DaySet events={events} locked={locked} now={now} nowLabel={nowLabel} onOpenEvent={onOpenEvent} onEditRoutine={onEditRoutine} onOpenBlock={onOpenBlock} blendMap={blendMap} proposed={proposed} fromMin={nowHead ? nowMinutes : undefined} conflicts={conflicts} attachMap={attachMap} firstMoveMap={firstMoveMap} onShift={onShift} onMoveTo={onMoveTo} onSetEnd={onSetEnd} onSkipToday={onSkipToday} onPushTomorrow={onPushTomorrow} onShiftBlock={onShiftBlock} onRetimeBlock={onRetimeBlock} onResizeBlock={onResizeBlock} onDeleteEvent={onDeleteEvent} onDeleteBlock={onDeleteBlock} gymDoorFor={gymDoorFor} stateWords />
      </div>
      {planButton}
      {footer}
    </div>
  );

  // === TV GUIDE, FROZEN (Dave 2026-09-27) ===
  // "For no reason are we ever getting rid of that. It should never be
  // edited. It should never be touched. It was the one thing I was happy
  // with the whole time." Nothing between this marker and END TV GUIDE
  // changes without his say-so; src/laws/tvGuide.test.ts holds a hash of
  // it and fails the build on any edit.
  //
  // THE TV GUIDE MOVES AT ALL TIMES (Dave 2026-09-27, on his phone at 8:51
  // PM with three rows left and the card standing still: "the tv guide
  // scroller is gone again"). The 2026-09-22 ruling ("render at all times")
  // was read as "the card always renders, and moves only when the day is
  // longer than the window", so a short remaining day stood still, which is
  // exactly the version he photographed. The loop is a -50% translate
  // across the track, so a day shorter than the window is REPEATED until
  // the track is at least two windows tall (an even number of copies, so
  // the half-way point is a seam between two whole days); then it loops
  // like any long day. Pause is the one way to hold it, for the visit only.
  const moving = !paused;
  const copies = Math.max(2, 2 * Math.ceil(WINDOW / Math.max(1, dayH || WINDOW)));

  // Overflowing: duplicate the day and let the CSS loop scroll it.
  //
  // The ticker deliberately shows the WHOLE day, past included, even when Now
  // is the head. It is a loop: it comes back around to the morning either way,
  // and a loop with a hole cut in it reads as a rendering fault rather than as
  // a decision. The head still owns Now; this is the ambient version below it.
  return (
    <div>
      {header}
      {nowHead}
      {nowHead && <div className="day-band">{moving ? "The whole day" : "The rest of today"}</div>}
      <div className="pad-x">
        <div
          className={"card sched-ticker" + (held ? " holding" : "") + (moving ? "" : " ticker-still")}
          // ONLY THE MOVING CARD STEALS THE TAP. Swallowing the first click
          // is right when rows are sliding under the thumb and wrong when
          // nothing is moving: on a still card it would eat the tap that
          // opens an event and pause a loop that is not running.
          {...(moving ? {
            onTouchStart: () => setHeld(true),
            onTouchEnd: () => setHeld(false),
            onTouchCancel: () => setHeld(false),
            onClickCapture: (e: React.MouseEvent) => { e.stopPropagation(); setPausedSticky(true); },
          } : {})}
        >
          {moving ? (
            <>
              {/* THE TWIN IS A MEASUREMENT, NOT A SECOND DAY (see above): it
                  mounts for one frame, hidden, so the expanded day's height
                  is known and the loop can be given enough copies. */}
              {measuring && (
                <div className="ticker-track day-measure" ref={measureRef} aria-hidden="true">
                  <DaySet events={events} locked={locked} now={now} nowLabel={nowLabel} blendMap={blendMap} proposed={proposed} expandHeld stateWords />
                </div>
              )}
              {/* UNFROZEN FOR ONE ATTRIBUTE (Dave 2026-10-17, "Whatever you think
                  is best"; Alfred's ruling: hide the loop copies from the text
                  layer). The ref and the count let the effect above mark every
                  copy after the first aria-hidden. The loop, the copies and
                  every pixel are as they were. */}
              <div className="ticker-track" ref={trackRef} data-copies={copies}>
                {Array.from({ length: copies }, (_, i) => (
                  <DaySet key={i} events={events} locked={locked} now={now} nowLabel={nowLabel} blendMap={blendMap} proposed={proposed} expandHeld stateWords />
                ))}
              </div>
            </>
          ) : (
            /* PAUSED IS STILL THE CARD. It used to drop to the plain stacked
               list, which is the version he photographed and hated. Held here
               instead, compressed (the view you act in keeps its "N tasks"
               fold), every control live, the same card it was a second ago. */
            <div className="ticker-track">
              <DaySet events={events} locked={locked} now={now} nowLabel={nowLabel} onOpenEvent={onOpenEvent} onEditRoutine={onEditRoutine} onOpenBlock={onOpenBlock} blendMap={blendMap} proposed={proposed} fromMin={nowHead ? nowMinutes : undefined} conflicts={conflicts} attachMap={attachMap} firstMoveMap={firstMoveMap} onShift={onShift} onMoveTo={onMoveTo} onSetEnd={onSetEnd} onSkipToday={onSkipToday} onPushTomorrow={onPushTomorrow} onShiftBlock={onShiftBlock} onRetimeBlock={onRetimeBlock} onResizeBlock={onResizeBlock} onDeleteEvent={onDeleteEvent} onDeleteBlock={onDeleteBlock} gymDoorFor={gymDoorFor} stateWords />
            </div>
          )}
        </div>
        {/* Says what the tap does, because a list that stops when you touch
            it is only obvious after it has happened once. Nothing is moving
            in the still card, so there is nothing to say about touching it. */}
        {moving && <div className="ticker-hint">Tap to hold it still</div>}
      </div>
      {/* Same move as the paused view (Option B, 2026-08-26): actions trail
          the day instead of splitting Now from it. */}
      {planButton}
      {/* B6-4 (2026-09-04): this branch rendered planButton but not footer,
          so on a busy day (long enough to overflow) with a draft standing
          and the ticker still running, Accept the Day and Not Today were
          simply absent, not just scrolled past. The paused branch above
          already renders both; a day does not stop having a draft to
          accept just because it is also long enough to scroll. */}
      {footer}
    </div>
  );
  // === END TV GUIDE ===
}
