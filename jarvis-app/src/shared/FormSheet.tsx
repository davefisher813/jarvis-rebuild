import { createPortal } from "react-dom";
import { useEffect, useId, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { nudgeViewport } from "./viewport";
import SheetBar from "./SheetBar";
import HeadMenu, { type MenuOption } from "./HeadMenu";
import { pressable } from "./pressable";
import { endSave, noteSave, type SaveTry } from "./saveRetry";

// THE FORM SHEET KIT (the sheets onto the sheet bar, 2026-09-02). Every sheet
// that makes or edits a thing wears the exercise sheet's anatomy: the
// handle, Cancel and Save in the bar, groups with a caps label, rows with a
// glyph tile and the value on the right. The parts here are the parts those
// sheets share; each sheet keeps its own fields and its own words.

/** The glyph tile a grouped row leads with (shared/anatomy's .row-ico and
    the nav-tile palette), one hue per row so the eye finds a field by
    colour before it reads the word. */
export function Tile({ tone, children }: { tone: string; children: ReactNode }) {
  return <div className={"row-ico nav-tile-" + tone}>{children}</div>;
}

// SHARED-F-13 (2026-09-05), option A. The scrim is the whole area above the
// card, which on a phone is the natural place to rest a thumb, and a tap there
// was Cancel unconditionally: half-way through a new person or a new bill, one
// stray touch and every field was gone, with no confirm, no toast and no
// draft. iOS calls the guard isModalInPresentation: a modal with unsaved work
// refuses the dismiss GESTURE and keeps its explicit Cancel.
//
// The dirty check is the sheet's own fields, read from the DOM, so all 47
// sheets get it without 47 edits and the next one gets it for free: the values
// are snapshotted after the first paint and compared on the tap. The `dirty`
// prop is for the state that is NOT in a field (a chip, a switch, a picked
// colour), and it only ever ADDS a reason to hold the sheet, never removes
// one, so passing dirty={false} cannot hand back a sheet full of typing.
//
// Cancel in the bar is untouched, and so is Escape: useSheetEscape presses
// Cancel rather than the scrim for exactly this reason.
const fieldsOf = (el: HTMLElement | null): string =>
  [...(el?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea") ?? [])]
    .map((f) => f.value).join("\u0000");

/** This sheet's Save, remembered while the sheet is open so an error can offer it again (saveRetry). */
function useSaveRetry(onSave: () => unknown): () => void {
  const latest = useRef(onSave);
  latest.current = onSave;
  const mine = useRef<SaveTry | null>(null);
  useEffect(() => () => endSave(mine.current), []);
  // A DOUBLE TAP NEVER SAVES TWICE (Dave's list, 26 December 2026: "a double tap never does it twice"). A save that hands back its
  // promise holds the button until it has landed or failed; a second tap inside that time is the same save, so it does nothing.
  // A save that hands back nothing is as it was: its sheet closes itself, or guards itself.
  const going = useRef(false);
  const press = useRef(() => {
    if (going.current) return;
    mine.current = noteSave(press);
    const r = latest.current();
    if (r && typeof (r as PromiseLike<unknown>).then === "function") {
      going.current = true;
      const done = () => { going.current = false; };
      (r as PromiseLike<unknown>).then(done, done);
    }
  }).current;
  return press;
}

export function FormSheet({ title, onCancel, onDismiss, onSave, saveDisabled = false, saveLabel, children, className = "", dirty }: {
  title: string;
  onCancel: () => void;
  /** The scrim's dismiss, when it is not the same thing as Cancel (the Logging
      Standard, rule 8, 2026-10-17): a composer that keeps a per-keystroke
      draft spends it on the explicit Cancel and keeps it on a stray scrim tap,
      so the two doors out are handed in separately. Absent, the scrim is
      Cancel, as it always was. */
  onDismiss?: () => void;
  /** Hand back the save's promise and a second tap while it is going does nothing. */
  onSave: () => unknown;
  saveDisabled?: boolean;
  saveLabel?: string;
  children: ReactNode;
  className?: string;
  /** Unsaved work the fields cannot show: a picked chip, a flipped switch, a
      colour. Adds to the field check, never replaces it. */
  dirty?: boolean;
}) {
  // The band under this sheet is re-read on open (viewport.ts, 2026-09-26).
  useEffect(() => { nudgeViewport(); }, []);
  const card = useRef<HTMLDivElement>(null);
  const opened = useRef<string | null>(null);
  useLayoutEffect(() => { opened.current = fieldsOf(card.current); }, []);
  const save = useSaveRetry(onSave);
  const onScrim = () => {
    if (dirty === true) return;
    if (opened.current !== null && fieldsOf(card.current) !== opened.current) return;
    (onDismiss ?? onCancel)();
  };
  return createPortal(
    <div className="sheet-scrim" onClick={onScrim}>
      <div ref={card} className={"card xs form-sheet " + className} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <SheetBar title={title} onCancel={onCancel} onSave={save} saveDisabled={saveDisabled} saveLabel={saveLabel} />
        <div className="sheet-form">
          {children}
          <div className="xs-foot" />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** THE WHOLE ROW IS THE DOOR (Dave 2026-09-15: "I want all rows clickable").
    A form row's click handler that hands a tap on the label, the tile or the
    gap to the row's own field: a typed field takes focus (a date or time
    field also opens its picker where the browser allows), a value menu or a
    switch is pressed. A tap that landed ON a control is that control's own
    and is left alone, and so is a click that only reached the row through a
    portal (a menu's scrim), which is not a tap on the row at all. */
/** A field that holds a number: its keypad says so. */
function isNumericField(el: HTMLInputElement): boolean {
  return el.inputMode === "numeric" || el.inputMode === "decimal" || el.type === "number";
}

/** The field a row's tap goes to: the first of these inside it. */
export const FIELD_SEL = "input, textarea, select, .dd, .switch";

export function tapField(e: MouseEvent<HTMLElement>) {
  const row = e.currentTarget;
  const t = e.target as HTMLElement;
  if (!row.contains(t)) return;
  const hit = t.closest("input, textarea, select, button, a, [role], .dd");
  if (hit && hit !== row && row.contains(hit)) return;
  const ctl = row.querySelector<HTMLElement>(FIELD_SEL);
  if (!ctl) return;
  if (ctl instanceof HTMLInputElement || ctl instanceof HTMLTextAreaElement || ctl instanceof HTMLSelectElement) {
    ctl.focus();
    // A NUMBER IS REPLACED, NOT APPENDED TO (Dave 2026-10-17: "Even the cursor
    // functionality. It matters."). Tapping the row of a numeric field put the
    // caret after the value, so typing 5 into 310 gave 5310. The row's tap
    // selects it, the way the field's own focus does below.
    if (ctl instanceof HTMLInputElement && isNumericField(ctl)) ctl.select();
    if (ctl instanceof HTMLInputElement && /^(date|time|datetime-local|month)$/.test(ctl.type) && typeof ctl.showPicker === "function") {
      try { ctl.showPicker(); } catch { /* not allowed outside a user gesture here; focus is enough */ }
    }
  } else ctl.click();
}

/** A row whose whole area is its field's door: spread on the row in place of
    `onClick={tapField}`. data-forwards names the field in the DOM, the same
    attribute Row writes, so the visual audit measures the row as the target
    (2026-10-30: forty rows forwarded in code only and were measured as their
    11px chevron). */
export const fieldDoor = { onClick: tapField, "data-forwards": FIELD_SEL } as const;

/** OPTIONAL, SAID (fine:30 "Mark optional fields", Dave, 22 December 2026). The one word beside a label; a field without it is one the
    sheet needs. A group that asks for nothing at all says it once, on its own label. */
export function OptMark() { return <>{" "}<span className="opt-mark">Optional</span></>; }

/** A caps label and the card under it. */
export function Group({ label, children, className = "", optional = false }: { label?: string; children: ReactNode; className?: string; /** Nothing in the group is needed. */ optional?: boolean }) {
  return (
    <>
      {label && <div className="grp xs-grp"><div className="eyebrow">{label}{optional && <OptMark />}</div></div>}
      <div className={"pad-x " + className}><div className="card xs-group">{children}</div></div>
    </>
  );
}

/** A row: the tile, the words, whatever sits at the right. */
export function Row({ tone, glyph, lead, label, meta, children, onClick, forwardTo, chev = false, className = "" }: {
  tone?: string; glyph?: ReactNode; label?: ReactNode; meta?: ReactNode; children?: ReactNode;
  /** A checkbox or other completion control, which always leads the row (Dave 2026-10-13: complete and checkbox controls live in one
      position everywhere). Drawn before the tile and the label; `children` is the trailing slot and never holds one. */
  lead?: ReactNode;
  onClick?: () => void;
  /** SHARED-F-11 (2026-09-05). A CSS selector for the control this row owns.
      The row then passes its own taps to that control, so the label, the tile
      and the empty space between them all open the menu or flip the switch,
      which is what an iOS grouped table does and what every sheet in this app
      failed to do. It carries NO role and NO tabIndex when it forwards: the
      control it forwards to already has both, and a second focus stop that
      announces "button" over a switch makes the row worse for a screen reader,
      not better. Pointer convenience only. */
  forwardTo?: string;
  chev?: boolean; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // A tap that started INSIDE the control is the control's own; forwarding it
  // would fire the handler twice and a menu would open and shut in one tap.
  const forward = (e: MouseEvent) => {
    const ctl = box.current?.querySelector<HTMLElement>(forwardTo!);
    // A click that reached the row through a portal (the open menu's scrim)
    // is not a tap on the row; forwarding it reopened the menu it closed.
    if (!ctl || ctl.contains(e.target as Node) || !box.current?.contains(e.target as Node)) return;
    ctl.click();
  };
  // SHARED-F-22 (2026-09-05). A Row with its own onClick declared role="button"
  // and tabIndex 0 and then handled the pointer alone, so in all 11 sheets that
  // pass one, focus landed on the row and Enter and Space did nothing.
  // SwitchRow got its key handler on the day it was written and Row never did.
  // pressable() is the trio in one place, so they cannot come apart again.
  return (
    <div
      ref={box}
      className={"row xs-row " + className}
      /* THE FORWARDING IS A FACT ABOUT THE HIT AREA, SO IT BELONGS IN THE DOM
         (2026-09-21). forwardTo is a React prop and the visual auditor reads
         the RENDERED page, so it had no way to know that a 220x24 dropdown
         value is really a 48px row: it measured the control's own box, saw a
         thumb 9px below it land on .row, and called the target too small. It
         was right about the pixels and wrong about the app. The selector is
         the same string the pointer handler uses, so a tool can resolve the
         real target exactly as the row does, and the two cannot drift. */
      data-forwards={forwardTo || undefined}
      {...(onClick ? pressable(onClick) : { onClick: forwardTo ? forward : undefined })}
    >
      {lead}
      {tone && glyph && <Tile tone={tone}>{glyph}</Tile>}
      {label !== undefined && (meta
        ? <div className="row-grow"><div className="conn-name">{label}</div><div className="conn-meta">{meta}</div></div>
        : <div className="conn-name">{label}</div>)}
      {children}
      {chev && <div className="chev"></div>}
    </div>
  );
}

/** The row that IS an input: a typed value, at the right when it has a
    label beside it, filling the row when it is the row's only thing. */
export function FieldRow({ tone, glyph, label, value, onChange, placeholder, type = "text", inputMode, ariaLabel, error = false, why, optional = false, right = true, onEnter, autoComplete, enterKeyHint, autoFocus = false }: {
  tone?: string; glyph?: ReactNode; label?: string; value: string; onChange: (v: string) => void; placeholder?: string;
  type?: "text" | "date" | "time" | "url" | "email" | "tel" | "password"; inputMode?: "text" | "numeric" | "decimal"; ariaLabel: string; error?: boolean; right?: boolean;
  /** THE REASON SITS WITH ITS FIELD (fine:29 "Inline reason + how to fix"): what is wrong and what to type, under the value. */
  why?: string | null;
  /** This field may be left empty, and its label says so (fine:30). */
  optional?: boolean;
  /** What the browser may fill: "current-password" and "new-password" tell a password manager which is which. */
  autoComplete?: string;
  /** Enter in the field saves, for the sheets that are one name long, or moves on to the next field. */
  onEnter?: () => void;
  /** The label on the keyboard's Return key: "next" where Return moves on, "go" where it saves. */
  enterKeyHint?: "next" | "go" | "done";
  /** THE PRIMARY FIELD OPENS FOCUSED, KEYBOARD UP (the Logging Standard, 2026-10-17). The native autoFocus raises the
      keyboard on open; `data-autofocus` tells useLayerFocus which control the sheet means, so a layer that is noticed late
      lands here and not on Cancel. A prefilled value arrives selected, so typing replaces it. */
  autoFocus?: boolean;
}) {
  const whyId = useId();
  return (
    <div className="row xs-row" {...fieldDoor}>
      {tone && glyph && <Tile tone={tone}>{glyph}</Tile>}
      {label && <div className="conn-name">{label}{optional && <OptMark />}</div>}
      <input
        className={"xs-input" + (label && right ? " xs-field" : "") + (error || why ? " input-error" : "")}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        enterKeyHint={enterKeyHint}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={error || !!why || undefined}
        aria-describedby={why ? whyId : undefined}
        value={value}
        autoFocus={autoFocus}
        data-autofocus={autoFocus || undefined}
        // A NUMBER ARRIVES SELECTED ON EVERY FOCUS (2026-10-17, defect F): the
        // Set sheet's 310 took a typed 5 as 5310. A text field keeps the
        // primary-field rule above: selected on open, caret where tapped after.
        onFocus={(e) => {
          if (isNumericField(e.currentTarget) || (autoFocus && e.currentTarget.value && e.currentTarget.type === "text")) e.currentTarget.select();
        }}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onEnter ? (e) => { if (e.key === "Enter") onEnter(); } : undefined}
      />
      {why && <div className="input-error xs-why" id={whyId} role="alert">{why}</div>}
    </div>
  );
}

/** The row that is a paragraph: a few lines of the user's own words. */
export function TextRow({ value, onChange, placeholder, ariaLabel, rows = 3, autoFocus = false }: {
  value: string; onChange: (v: string) => void; placeholder?: string; ariaLabel: string; rows?: number;
  /** As FieldRow's: the sheet's primary field, focused with the keyboard up on open. */
  autoFocus?: boolean;
}) {
  return (
    <div className="row xs-row xs-textrow" {...fieldDoor}>
      <textarea className="xs-input xs-textarea" rows={rows} placeholder={placeholder} aria-label={ariaLabel} value={value}
        autoFocus={autoFocus} data-autofocus={autoFocus || undefined}
        onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** A strip of chips as a row of the group: the pick that wants every
    option in view at once (a day of the week, a nudge, a colour). */
export function Strip({ children, className = "", plain = false }: { children: ReactNode; className?: string; plain?: boolean }) {
  return <div className={"row xs-strip " + className}>{plain ? children : <div className="chip-row">{children}</div>}</div>;
}

/** The quiet line under a group. */
export function Note({ children }: { children: ReactNode }) {
  return <div className="input-hint xs-note">{children}</div>;
}

/** A row whose value opens the dropdown. */
export function MenuRow({ tone, glyph, label, meta, value, options, onPick, ariaLabel, off = false, word, optional = false }: {
  tone: string; glyph: ReactNode; label: string; meta?: ReactNode; value: string; options: MenuOption[];
  onPick: (v: string) => void; ariaLabel: string; off?: boolean; word?: string; optional?: boolean;
}) {
  return (
    <Row tone={tone} glyph={glyph} label={optional ? <>{label}<OptMark /></> : label} meta={meta} forwardTo=".dd">
      <HeadMenu variant="value" ariaLabel={ariaLabel} value={value} label={word} off={off} options={options} onPick={onPick} />
    </Row>
  );
}

/** A row with the switch at the right. */
export function SwitchRow({ tone, glyph, label, meta, on, onToggle, ariaLabel }: {
  tone: string; glyph: ReactNode; label: string; meta?: ReactNode; on: boolean; onToggle: () => void; ariaLabel: string;
}) {
  return (
    <Row tone={tone} glyph={glyph} label={label} meta={meta} forwardTo=".switch">
      <div className={"switch" + (on ? "" : " off")} role="switch" aria-checked={on} aria-label={ariaLabel} tabIndex={0}
        onClick={onToggle} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggle(); } }} />
    </Row>
  );
}

/** The destructive row, in the system red, centred, iOS's own way. */
export function DeleteRow({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="row xs-row xs-del" onClick={onClick}>{label}</button>;
}

/** The line under a group that says what is wrong. */
export function ErrorLine({ text }: { text: string | null | undefined }) {
  return text ? <div className="input-error xs-error" role="alert">{text}</div> : null;
}
