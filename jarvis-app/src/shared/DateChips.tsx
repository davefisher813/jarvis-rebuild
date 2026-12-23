import { useRef, type ReactNode } from "react";
import { DATE_CHIPS, DATE_CHIP_WORD, chipDay, type DateChipKey } from "./dayChips";
import { shortDate } from "./dateFormat";
import { OptMark, Tile } from "./FormSheet";
import { pressable } from "./pressable";
import { todayISO } from "../tasks/grouping";

// DATE CHIPS (M034, Dave, 22 December 2026: where a pick and the current app disagree, the pick wins). Every likely day is one tap in
// plain sight, and the last chip is the phone's own calendar: the native input lies over it, so the tap that names the chip opens the
// picker. The chip then says the day it holds. A second tap on the lit day takes the date off again where the field may be empty, and
// No Date says the same thing in words.

export default function DateChips({ value, onChange, ariaLabel, dateLabel, only = DATE_CHIPS, clearable = false, min }: {
  /** YYYY-MM-DD, or empty for no date. */
  value: string;
  onChange: (iso: string) => void;
  ariaLabel: string;
  /** The calendar input's own name; the field's name when absent. */
  dateLabel?: string;
  only?: readonly DateChipKey[];
  /** The field may be empty. */
  clearable?: boolean;
  min?: string;
}) {
  const today = todayISO();
  const input = useRef<HTMLInputElement>(null);
  // Two chips can mean one day (Tomorrow is the weekend on a Friday): the first that matches is the one lit.
  const lit = value ? only.find((k) => chipDay(k, today) === value) : undefined;
  const picked = !!value && !lit;
  return (
    <div className="chip-row chip-wrap-row date-chips" role="group" aria-label={ariaLabel}>
      {only.map((k) => (
        <div key={k} className={"chip" + (lit === k ? " active" : "")} aria-pressed={lit === k}
          {...pressable(() => onChange(clearable && lit === k ? "" : chipDay(k, today)))}>{DATE_CHIP_WORD[k]}</div>
      ))}
      <span className={"chip date-chip-pick" + (picked ? " active" : "")}>
        <span aria-hidden="true">{picked ? shortDate(value) : "Pick a Date"}</span>
        <input ref={input} type="date" className="date-chip-in" aria-label={dateLabel ?? ariaLabel} value={value} {...(min ? { min } : {})}
          onChange={(e) => onChange(e.target.value)}
          onClick={() => { try { input.current?.showPicker?.(); } catch { /* the native tap opens it */ } }} />
      </span>
      {clearable && value && <div className="chip" {...pressable(() => onChange(""))}>No Date</div>}
    </div>
  );
}

/** The form row: the field's name above, the chips under it. */
export function DateChipsRow({ tone, glyph, label, optional = false, note, className = "", ...chips }: {
  tone: string; glyph: ReactNode; label: string; optional?: boolean;
  /** What the date means right now, beside the name in its own colour (Late, Due Today). */
  note?: ReactNode; className?: string;
  value: string; onChange: (iso: string) => void; ariaLabel: string; dateLabel?: string; clearable?: boolean; min?: string;
}) {
  return (
    // row-tap: the chips are the row's controls; the name beside the tile has nothing else to open
    <div className={"row xs-row xs-daterow" + (className ? " " + className : "")}>
      <Tile tone={tone}>{glyph}</Tile>
      <div className="conn-name">{label}{optional && <OptMark />}</div>
      {note}
      <DateChips {...chips} />
    </div>
  );
}
