import type { ReactNode } from "react";
import { CoreGlyph } from "../core/CorePage";
import { kindMark, kindOf } from "../shared/anatomy";
import { lineMark } from "../shared/lineIcons";
import { shortDate } from "../shared/dateFormat";
import { addDays } from "../schedule/calendar";
import type { Found } from "./everything";
import { KIND_CHIPS, markKind, type KindChip } from "./kinds";

// WHAT THE MENU'S SEARCH DRAWS (Dave, 28 December 2026: "Everything should be EASY for users."; E4). The menu's own line, with what a hit
// carries: its name, under it the exact line that matched, and its day at the right. The kind chips narrow the list where it stands.
// Nothing here reads anything: the sidebar hands the hits down (search/everything.ts) and says what a tap opens.

/** A hit's day in a few words: Today, Yesterday, Tomorrow, or the date, with its year when that is not this one. */
export function dayWord(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  if (day === addDays(today, 1)) return "Tomorrow";
  return shortDate(day) + (day.slice(0, 4) === today.slice(0, 4) ? "" : `, ${day.slice(0, 4)}`);
}

/** The kinds, under the box, once he has typed. A kind with nothing for these words is dimmed and takes no tap, so no chip is a dead
 *  end; the one picked says so (`aria-pressed`) and a second tap on it is All again. */
export function KindChips({ picked, has, onPick }: { picked: KindChip; has: (k: KindChip) => boolean; onPick: (k: KindChip) => void }): ReactNode {
  return (
    <div className="chip-row side-chips" role="group" aria-label="Kind">
      {KIND_CHIPS.map(([k, word]) => {
        const on = picked === k, none = !on && !has(k);
        return <button type="button" key={k} className={"chip" + (on ? " active" : "") + (none ? " chip-off" : "")} aria-pressed={on} disabled={none}
          onClick={() => onPick(on ? "all" : k)}>{word}</button>;
      })}
    </div>
  );
}

/** The hits, each the menu's own line. */
export function FoundLines({ hits, today, onOpen }: { hits: readonly Found[]; today: string; onOpen: (h: Found) => void }): ReactNode {
  return hits.map((h) => (
    <button type="button" key={h.kind + h.id + (h.state ?? "")} className="side-line" onClick={() => onOpen(h)}>
      <CoreGlyph mark={h.state === "deleted" ? lineMark("trash") : kindMark(kindOf(markKind(h)))} />
      <span className="side-hit-body">
        <span className="side-words">{h.label}</span>
        {h.line && <span className="side-why">{h.line}</span>}
      </span>
      {h.day && <span className="side-fact">{dayWord(h.day, today)}</span>}
    </button>
  ));
}
