import { useRef, useState } from "react";
import { fmtTime, minToHHMM } from "../calendar";
import RetimeSheet from "./RetimeSheet";
import { useSwipe } from "../../shared/useSwipe";
import { SCHED_ACT_W } from "./schedRail";
import { useChipInView } from "../../shared/useChipInView";
import { DUR_CHOICES, durLabel } from "../durations";
import { LockGlyph } from "../../shared/glyphs";
import { modeOf, freeOf } from "../../routine/types";
import type { ReactNode } from "react";

// THE PROTECTED-TIME ROW, EDITABLE THE SAME WAY AN EVENT IS (2026-08-28).
//
// Dave: "When I click on them it brings me to the protected times module.
// It should allow me to edit ALL schedule items THE FUCKING SAME." He was
// right - a protected block was the one row on Schedule and Today that
// could not be touched in place. Every adjustment, even moving it fifteen
// minutes, meant leaving the screen for Your Routine, finding the same
// block again, and coming back.
//
// Same three moves DayRow gives an event - swipe to shift, tap the time to
// retime, tap "Until" to resize - now live here too, writing straight to
// the routine record instead of an event. Skip Today and Push Tomorrow do
// NOT appear: a protected block is a weekly RULE (Mon/Wed/Fri, say), not a
// single dated thing, and there is no per-occurrence override in the data
// model to skip or push just one day of it. Tapping the row still opens
// the full Routine editor, for the edits that stay there: renaming it,
// changing which days it runs, its kind, Flexible, deleting it.
//
// One component, both surfaces, on purpose: SchedulePage and YourDay each
// had their own hand-built locked-row markup before this, and the mode-
// aware kicker text ("Focus time - 2 tasks", "Can blend - ears free") only
// existed on Schedule's copy. Today gets it for free now instead of a
// second one having to be built and, eventually, drift.

import { toneFor, type StateWord } from "../stateWord";
import { lineCase, titleCase } from "../../shared/casing";
import type { RowAction } from "../../shared/RowActionSheet";
import { useRowMenu } from "../../shared/useRowMenu";
import { RowMenuDoor } from "../../shared/RowMenuButton";
import { AreaAbove } from "../../core/picks";
import { PendingEntryMark } from "../../shared/PendingMark";
import { ENTITY_ROUTINE } from "../../routine/types";

export interface LockedRowRange {
  s: number;
  e: number;
  label: string;
  id?: string;
  kind?: string;
  mode?: string;
  soft?: boolean;
  free?: string[];
  // This day carries an exception for the block (JUST THIS DAY, 2026-10-01):
  // the row says so, and offers Back to Normal when given the handler.
  justToday?: boolean;
}

export default function LockedRow({
  l, past, onOpen, onShift, onRetime, onResize, onDelete, heldCount, onFillBlock, onBackToNormal, children, state = null, plain = false,
}: {
  l: LockedRowRange;
  past: boolean;
  // C-28 (Astra, 2026-09-12): derived by the caller through
  // schedule/stateWord.ts, never stored. Opt-in, like DayRow's.
  state?: StateWord | null;
  onOpen?: () => void;
  onShift?: (mins: number) => void;
  /** The time tap's Move: a new start, with a new end when the sheet's length changed too, as ONE write with one Undo. */
  onRetime?: (startMin: number, endMin?: number) => void;
  onResize?: (endMin: number) => void;
  /** Swipe left, Delete. The block is a routine record; the caller owns Undo. */
  onDelete?: () => void;
  // "Focus time - N tasks" only makes sense once something is counted; the
  // caller (who already builds the held-tasks list for `children`) counts.
  heldCount?: number;
  onFillBlock?: () => void;
  /** Clears this day's exception; offered only on a row that has one. */
  onBackToNormal?: () => void;
  children?: ReactNode;
  /** THE HOME SCHEDULE IS THE FINISHED DAY (Dave 2026-10-13): time and title only. No state word, no "Flexible until", no category line. */
  plain?: boolean;
}) {
  const m = modeOf(l);
  const holds = m === "holds";
  const backToNormal = onBackToNormal;
  const t = fmtTime(minToHHMM(l.s));
  const end = fmtTime(minToHHMM(l.e));
  // THE COUNT SAID ONCE (2026-09-22, Dave: "too much grey subtext... it's
  // wrapping"). "Focus time · 4 tasks" and, right under it, the held list's
  // own "4 tasks" toggle said the identical fact twice on a row that was
  // already fighting for width at 1.4x scale -- "Until 7:00 PM" lost the
  // fight and wrapped alone, stranding a bare "." at the end of the line
  // above it. The held section is the one place that owns the number now,
  // whether it shows as a count (four or more, collapsed) or as the tasks
  // themselves (three or fewer, always open); the kicker says only what
  // kind of time this is.
  //
  // ONE RUN, NO BAKED DOT (§AM F3, 2026-09-26). "Focus time · Tasks land
  // here" and "Can blend · ears free" carried a middle dot inside the string,
  // on the meta line where separators are drawn by .sched-sep. The blend
  // becomes one phrase; "Tasks land here" went, since it described the
  // mechanism rather than the time (the block's own "+ Put a Task" says it
  // where it can be acted on).
  //
  // THE KICKER STANDS DOWN BESIDE A STATE WORD (2026-09-26). The word says
  // what kind of time this is, so "PROTECTED Protected" and "FOCUS Focus
  // time" said it twice, and a soft block's "Protected" beside FLEXIBLE
  // contradicted it. Beside a word the kicker says only what the word
  // cannot: which senses a blend leaves free. With no word, it names the
  // kind itself.
  const blend = lineCase("Can blend, " + freeOf(l).join(" and ") + " free");
  const kicker = state ? (m === "blends" ? blend : "")
    : holds ? "Focus Time"
    : m === "blends" ? blend
    : l.soft ? "Flexible"
    : "Protected";

  const swipeable = !past && (!!onShift || !!onDelete);
  // Counted, not hard-coded: 232 was three 88px buttons' worth of reveal for a
  // 264px rail, so -15m was painted 32px outside the reveal and could not be
  // tapped. Same bug as DayRow's, same fix. See schedRail.ts.
  const acts = [!!onShift, !!onShift, !!onDelete].filter(Boolean).length;
  // THE LONG PRESS IS THE MENU (Dave 2026-10-05, locked; the chevron grip that used to announce the swipe is gone: a permanent
  // visual affordance). The same actions as the rail, plus the one the block is for.
  const label = titleCase(l.label);
  const menuActions: RowAction[] = [
    ...(holds && onFillBlock ? [{ label: "Put a Task in This Block", onPick: onFillBlock }] : []),
    ...(swipeable && onShift ? [{ label: "\u221215 Min", onPick: () => onShift(-15) }, { label: "+15 Min", onPick: () => onShift(15) }] : []),
    ...(swipeable && onDelete ? [{ label: "Delete", destructive: true, onPick: onDelete }] : []),
  ];
  const rowMenu = useRowMenu({ title: label, actions: menuActions, swipeEnabled: swipeable });
  const swipe = useSwipe({ revealW: acts * SCHED_ACT_W, enabled: swipeable, onLongPress: rowMenu.onLongPress });
  const { dx, open, dragging, closeThen } = swipe;
  const { handlers: rowHandlers, sheet } = rowMenu.bind(swipe);
  const [picking, setPicking] = useState(false);
  const [sizing, setSizing] = useState(false);
  const durs = useRef<HTMLDivElement>(null);
  useChipInView(durs, sizing);
  const mins = l.e - l.s;

  return (
    <div className="sched-swipe-wrap">
      <div className="sched-strip">
        {swipeable && (
          <div className="sched-actions" aria-hidden={!open}>
            {/* Three at 88 is 264, the rail's ceiling (schedRail.ts). A block
                has no Tomorrow, so it keeps both nudges and takes Delete as
                its third. +1h is what went: the time is a button that opens a
                real picker and the length chips, so the big jump is one tap
                away and always was. */}
            {onShift && <button className="sched-act" tabIndex={open ? 0 : -1} onClick={() => closeThen(() => onShift(-15))}>&minus;15m</button>}
            {onShift && <button className="sched-act" tabIndex={open ? 0 : -1} onClick={() => closeThen(() => onShift(15))}>+15m</button>}
            {onDelete && <button className="sched-act sched-act-danger" tabIndex={open ? 0 : -1} onClick={() => closeThen(onDelete)}>Delete</button>}
          </div>
        )}
        <div
          className={"sched-row sched-locked" + (holds ? " sched-holds" : "") + (past ? " past" : "") + (dragging ? " swiping" : "")}
          style={swipeable ? { transform: `translateX(${dx}px)` } : undefined}
          role="button"
          tabIndex={0}
          onClick={() => (open ? closeThen() : onOpen?.())}
          {...rowHandlers}
        >
          {onRetime ? (
            <button
              type="button"
              className="sched-time sched-time-btn"
              aria-label={"Change time or length, currently " + t.time + " " + t.ap}
              onClick={(ev) => { ev.stopPropagation(); setPicking(true); }}
            >{t.time}{"\u00a0"}<span className="ampm">{t.ap}</span></button>
          ) : (
            <div className="sched-time">{t.time}{"\u00a0"}<span className="ampm">{t.ap}</span></div>
          )}
          <div className="sched-body">
            {plain && <AreaAbove />}
            <div className="sched-title sched-lock-title">
              <span className="fact st gray">Booked</span>
              {!holds && <LockGlyph className="ic lock-ic" />}
              <span className="sched-t">{label}</span>
            </div>
            {/* STILL ON THE PHONE (M096, fine:48; Dave, 28 December 2026). A block is an entry inside the routine record, so it wears the mark only
                while a held save of that record changes THIS block (data/heldEntries.ts). A line under the title: at the row's end it took the
                room of every task held in the block. */}
            {l.id && <PendingEntryMark entityType={ENTITY_ROUTINE} field="protectedBlocks" id={l.id} what={label} />}
            {!plain && <div className="sched-cat">
              {/* C-28 (Astra, 2026-09-12): the state word, ahead of the
                  kicker that describes the same block in a sentence. */}
              {state && <span className={"fact st " + toneFor(state)}>{state}</span>}
              {kicker}
              {/* THE SEPARATOR TRAVELS WITH WHAT IT INTRODUCES (2026-09-22),
                  the same .sched-fact wrap DayRow already uses for its own
                  facts: a lone "." stranded at the end of a wrapped line,
                  with "Until 7:00 PM" orphaned onto the next one, is what a
                  bare sibling span does under flex-wrap. One unit, so the
                  line wraps before the dot or not at all. */}
              <span className="sched-fact">
                {(state || kicker) && <span className="sched-sep">&middot;</span>}
                {onResize ? (
                  <button
                    type="button"
                    className="sched-until sched-until-btn"
                    aria-label={"Change length, currently " + mins + " minutes"}
                    aria-expanded={sizing}
                    onClick={(ev) => { ev.stopPropagation(); setSizing(!sizing); }}
                  >Until {end.time} {end.ap}</button>
                ) : (
                  <span className="sched-until">Until {end.time} {end.ap}</span>
                )}
              </span>
            </div>}
            {/* THE DAY'S OWN EXCEPTION, SAID ON THE ROW (2026-10-01). A block
                moved or resized for one day reads exactly like its rule
                until it says otherwise, and the rule is what every other day
                shows. Its own line, because the meta line above already
                spends its width on the state word and "Until", and a fact
                added there is clipped at 390px (the facts line is one line,
                whole facts only, by Dave's pick of 2026-09-27). */}
            {!plain && l.justToday && (
              <div className="sched-exc">
                <span className="sched-until">Just Today</span>
                {onOpen && backToNormal && (
                  <>
                    <span className="sched-sep">&middot;</span>
                    <button type="button" className="block-add block-add-inline" onClick={(ev) => { ev.stopPropagation(); backToNormal(); }}>Back to Normal</button>
                  </>
                )}
              </div>
            )}
            {children}
            {/* THE HALF THAT WAS UNREACHABLE: blending only ever attached to
                real calendar events, so the one block built to receive tasks
                had no way to receive one. */}
            {!plain && holds && onFillBlock && (
              <button type="button" className="block-add" onClick={(ev) => { ev.stopPropagation(); onFillBlock(); }}>+ Put a Task in This Block</button>
            )}
          </div>
          <RowMenuDoor menu={rowMenu} what={label} />
        </div>
      </div>
      {sheet}
      {sizing && onResize && (
        <div className="draft-edit-body" onClick={(ev) => ev.stopPropagation()}>
          <div className="plan-controls">
            <div className="chip-row plan-durs" ref={durs}>
              {DUR_CHOICES.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={"chip" + (mins === d ? " chip-on" : "")} aria-pressed={mins === d}
                  aria-label={l.label + ": " + d + " minutes"}
                  onClick={() => { setSizing(false); onResize(l.s + d); }}
                >{durLabel(d)}</button>
              ))}
            </div>
            <div className="plan-when">
              <button type="button" className="btn-sm" onClick={() => setSizing(false)}>Done</button>
            </div>
          </div>
        </div>
      )}
      {/* TAP THE TIME IS A SHEET, NOT A POPOVER (2026-10-17). The popover
          that hung under this row held an <input type="time"> whose first
          change WAS the write: Chrome fires change per segment and the iOS
          wheel fires while it scrolls, so a thumb resting on the wheel wrote
          the routine, and Escape (which taps the scrim) only closed a panel
          that had already written. DayRow fixed the identical bug on
          2026-10-01 with RetimeSheet: portalled, holds a draft, and writes
          once on Move; Cancel and Escape write nothing. A start change takes
          the length with it in ONE call, so the flow commits one write with
          one Undo; a length change alone resizes, as the length chips do. */}
      {picking && onRetime && (
        <RetimeSheet
          title={label}
          start={minToHHMM(l.s)}
          minutes={mins}
          onCancel={() => setPicking(false)}
          onSave={(s, m) => {
            setPicking(false);
            const p = s.split(":");
            const startMin = Number(p[0] ?? 0) * 60 + Number(p[1] ?? 0);
            const lenChanged = m != null && m !== mins;
            if (startMin !== l.s) onRetime(startMin, lenChanged ? startMin + m : undefined);
            else if (lenChanged) (onResize ?? ((e: number) => onRetime(l.s, e)))(l.s + m);
          }}
        />
      )}
    </div>
  );
}
