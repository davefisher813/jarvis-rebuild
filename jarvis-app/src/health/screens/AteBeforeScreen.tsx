import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import { ateBeforeCountLine, type AteBeforeMark } from "../timelines";
import { pressable } from "../../shared/pressable";
import BackPill from "../../shared/BackPill";

export interface AteBeforeCandidate {
  eventId: string;
  eventTitle: string;
  date: string;
}

// ATE BEFORE (Part 3). Attached to a calendar practice or game. One tap,
// yes or no, three seconds. No food, no amount, no quality judgment: the
// only question this screen ever asks is the one in its name.
export default function AteBeforeScreen({
  candidates, answered, marks, onMark, onBack, backLabel = "Health",
}: {
  // Today's practice/game events that can still be answered.
  candidates: AteBeforeCandidate[];
  // Which of today's candidates already have an answer, and what it was.
  answered: Record<string, boolean>;
  marks: AteBeforeMark[];
  onMark: (candidate: AteBeforeCandidate, ate: boolean) => void;
  onBack: () => void;
  /** The screen the back returns to: the Health area the flow was opened from. */
  backLabel?: string;
}) {
  const open = candidates.filter((c) => !(c.eventId in answered));

  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title="Ate Before" lead="Yes or no, and nothing about what, how much, or whether it was good." />

      {open.length === 0 ? (
        <div className="empty-state">
          <div className="empty-title">Nothing Left to Answer</div>
          <div className="empty-sub">A new practice or game on the calendar will show up here</div>
        </div>
      ) : (
        <div className="pad-x"><div className="card list-card-ruled">
          {open.map((c) => (
            // Row tap (Dave 2026-09-15, "I want all rows clickable"): the row
            // answers with its primary choice, Yes. No stays on its own button.
            <div className="row" key={c.eventId} {...pressable(() => onMark(c, true))}>
              <KindGlyph kind="event" />
              <div className="row-grow"><div className="conn-name truncate">{c.eventTitle}</div></div>
              <div className="ate-before-answer">
                <button className="btn btn-secondary" onClick={(ev) => { ev.stopPropagation(); onMark(c, false); }}>No</button>
                <button className="btn btn-primary" onClick={(ev) => { ev.stopPropagation(); onMark(c, true); }}>Yes</button>
              </div>
            </div>
          ))}
        </div></div>
      )}

      {marks.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">The Timeline</span></div>
          <div className="pad-x">
            {/* Marks on a timeline, never a fraction: catalog Part 3 bans
                rendering this as "2 of 6". */}
            <div className="eaten-timeline">
              {marks.map((m, i) => (
                <span key={i} className={"eaten-dot " + (m.ate ? "eaten-dot-yes" : "eaten-dot-no")} title={m.date} />
              ))}
            </div>
            <div className="bp-sub">{ateBeforeCountLine(marks)}</div>
          </div>
        </>
      )}

      <div className="screen-foot" />
    </div>
  );
}
