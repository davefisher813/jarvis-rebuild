import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import type { MedWindowDay, MedWindowMarkKind } from "../medWindow";
import { weekdayShortDate } from "../../shared/dateFormat";
import { clockOf } from "../meds";
import BackPill from "../../shared/BackPill";

const MARK_LABEL: Record<MedWindowMarkKind, string> = {
  dose: "Dose",
  food: "Food",
  session: "Session Start",
  lights_out: "Lights Out",
};

// THE MED WINDOW (Part 4). One horizontal timeline per day, four marks. No
// analysis, no correlation claim, no arrow drawn between any two marks: this
// screen renders exactly the facts medWindow.ts hands it, in the order they
// happened, and nothing that reads a relationship between them.
export default function MedWindowScreen({ days, hasFood = true, onOpenDoctorReport, onBack, backLabel = "Health" }: {
  days: MedWindowDay[];
  /** Whether any food mark exists to draw (2026-10-04). Food comes only from
   *  Ate Before, which the app does not record while it stays dormant, so the
   *  header named a fact that could never appear. False says three. */
  hasFood?: boolean;
  onOpenDoctorReport: () => void;
  onBack: () => void;
  /** The screen the back returns to: the Health area the flow was opened from. */
  backLabel?: string;
}) {
  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title="The Med Window" lead="What you logged around each dose, side by side." />

      <div className="pad-x"><div className="card pad">
        <div className="p3-q">{hasFood ? "Four Facts a Day" : "Three Facts a Day"}</div>
        {/* 2026-10-05 (the catalog gate): the list is one grey run in Title
            Case, and the promise under it is a note below the card (the
            group-footer pattern). It was one string with a middle dot baked
            in and the first half in sentence case (R6, §H2). */}
        <div className="bp-sub">{hasFood ? "Dose, Food, Session Start, Lights Out" : "Dose, Session Start, Lights Out"}</div>
      </div></div>
      <div className="pad-x"><div className="input-hint">Nothing Compared, Nothing Explained</div></div>

      {days.length === 0 ? (
        <div className="empty-state">
          <div className="empty-title">Nothing Logged Yet</div>
          <div className="empty-sub">A day with any of the {hasFood ? "four" : "three"} facts shows up here</div>
        </div>
      ) : (
        days.map((day) => (
          <div key={day.date}>
            <div className="sh2 sh2-quiet"><span className="t">{weekdayShortDate(day.date)}</span></div>
            <div className="pad-x"><div className="card list-card-ruled">
              {day.marks.map((m, i) => (
                <div className="row" key={i}>
                  <KindGlyph kind="health" />
                  <div className="row-grow">
                    <div className="conn-name">{MARK_LABEL[m.kind]}</div>
                    {/* The time is a neutral time, small caps (§AM F5), and
                        comes first so a long label is the fact that gives
                        way. The dot between them is CSS's (F3). */}
                    <div className="facts">
                      <span className="fact date">{clockOf(m.at)}</span>
                      {m.label !== MARK_LABEL[m.kind] && <span className="fact">{m.label}</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div></div>
          </div>
        ))
      )}
      <div className="pad-x"><button className="btn btn-secondary btn-block" onClick={onOpenDoctorReport}>Take This to the Doctor</button></div>
      <div className="screen-foot" />
    </div>
  );
}
