import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import type { AgeRuleFact } from "../ageRule";
import BackPill from "../../shared/BackPill";

// THE AGE RULE (Part 2, built carefully). Once per season: hours a week vs
// age, months in-season, days off, each citing NATA on the row. An offer,
// never a verdict -- this screen states numbers and never says "too much".
export default function AgeRuleScreen({ facts, onProtectAGap, onBack, backLabel = "Health" }: {
  facts: AgeRuleFact[];
  onProtectAGap: () => void;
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
      <PageHero className="hero-under-bar" title="The Age Rule" lead="A fact once a season, never a verdict." />

      <div className="pad-x"><div className="card list-card-ruled">
        {facts.map((f, i) => (
          <div className="row" key={i}>
            <KindGlyph kind="health" />
            <div className="row-grow">
              <div className="conn-name">{f.label}</div>
              <div className="bp-sub">Source: {f.source}</div>
            </div>
            {/* The athlete's own number has no state, so it is white (§AM):
                the source under the name is the row's one grey (§AK). */}
            <div className="row-value"><span className="fact"><b>{f.value}</b></span></div>
          </div>
        ))}
      </div></div>

      <div className="pad-x"><button className="btn btn-secondary btn-block" onClick={onProtectAGap}>Protect a Gap on the Calendar</button></div>
      <div className="screen-foot" />
    </div>
  );
}
