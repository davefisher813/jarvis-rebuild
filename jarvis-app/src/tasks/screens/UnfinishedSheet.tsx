import { useState } from "react";
import { CoreSheet } from "../../core/picks";
import { KindGlyph } from "../../shared/anatomy";
import DateChips from "../../shared/DateChips";
import { titleCase } from "../../shared/casing";
import { weekdayShortDate } from "../../shared/dateFormat";
import { addDays } from "../../schedule/calendar";
import type { SweepMoved } from "../autoSweep";

// UNFINISHED TASKS, HIS TO MOVE (M066, Dave, 22 December 2026: "Show in daily review > Choose new date"). They used to be moved onto today at
// the first open of the day and reported afterwards. Nothing moves now until he picks its day here: Today, Tomorrow, or any day. The
// list is the one he opened, so a task he has just placed stays in view with its day lit, and a second tap on that day puts the old
// date back. A toast under an open sheet cannot be seen, so the way back is on the row.
const DAYS = ["today", "tomorrow"] as const;

export default function UnfinishedSheet({ tasks, today, onMove, onPutBack, onOpen, onClose }: {
  tasks: SweepMoved[];
  today: string;
  /** Answers false when the write did not land. */
  onMove: (id: string, day: string) => Promise<boolean>;
  onPutBack: (id: string) => Promise<boolean>;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const [list] = useState(tasks);
  const [placed, setPlaced] = useState<Record<string, string>>({});
  const pick = async (id: string, day: string) => {
    const ok = day ? await onMove(id, day) : placed[id] ? await onPutBack(id) : false;
    if (ok) setPlaced((p) => ({ ...p, [id]: day }));
  };
  const left = list.filter((t) => !placed[t.id]);
  return (
    <CoreSheet title={left.length === 0 ? "Every Task Has a Day" : left.length === 1 ? "1 Unfinished Task" : `${left.length} Unfinished Tasks`} onClose={onClose} tall>
      <div className="rec-scroll">
        {list.map((t) => (
          <div className="unfin-row" key={t.id}>
            <button type="button" className="core-line unfin-name" onClick={() => onOpen(t.id)} aria-label={`Open ${titleCase(t.text)}`}>
              <KindGlyph kind="task" />
              <span className="core-line-body">
                <span className="core-line-title">{titleCase(t.text)}</span>
                <span className="core-line-facts"><span className="core-fact">{(t.prevDue === addDays(today, -1) ? "Was Due Yesterday" : `Was Due ${weekdayShortDate(t.prevDue)}`)}</span></span>
              </span>
            </button>
            <DateChips value={placed[t.id] ?? ""} onChange={(d) => void pick(t.id, d)} only={DAYS} clearable min={today}
              ariaLabel={`New day for ${titleCase(t.text)}`} dateLabel={`Pick a date for ${titleCase(t.text)}`} />
          </div>
        ))}
      </div>
      {left.length > 1 && (
        <div className="sheet-actions rec-acts">
          <button type="button" className="btn btn-secondary btn-block" onClick={() => void (async () => { for (const t of left) await pick(t.id, today); })()}>Move All to Today</button>
        </div>
      )}
    </CoreSheet>
  );
}
