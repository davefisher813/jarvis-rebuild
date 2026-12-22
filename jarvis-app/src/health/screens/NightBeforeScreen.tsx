import { PageHero } from "../../core/CorePage";
import type { NightBeforeOffer } from "../nightBefore";
import { clock12 } from "../../shared/clock";
import BackPill from "../../shared/BackPill";

// 2026-10-05: 12-hour with AM or PM whatever the phone's region says.
const fmt = (at: number) => clock12(at);

// THE NIGHT BEFORE (Part 1, top 5). Reads tomorrow's first fixed commitment
// and offers a real bedtime the evening before. Never states a shortfall:
// this screen renders exactly one offer, never a number of hours lost.
export default function NightBeforeScreen({ offer, onAddWindDown, onBack, backLabel = "Health" }: {
  offer: NightBeforeOffer | null;
  onAddWindDown: () => void;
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
      <PageHero className="hero-under-bar" title="The Night Before" lead="Tomorrow's first commitment, and when to wind down for it." />

      {offer ? (
        <>
          <div className="pad-x"><div className="card pad">
            <div className="p3-q">Wind Down At {fmt(offer.windDownAt)}</div>
            <div className="bp-sub">{offer.commitmentTitle} at {fmt(offer.commitmentAt)} tomorrow.</div>
          </div></div>
          <div className="pad-x"><button className="btn btn-primary btn-block" onClick={onAddWindDown}>Add Wind Down</button></div>
        </>
      ) : (
        <div className="empty-state">
          <div className="empty-title">Nothing Fixed Tomorrow Yet</div>
          <div className="empty-sub">Once tomorrow has a real start time, a wind-down offer shows up here</div>
        </div>
      )}
      <div className="screen-foot" />
    </div>
  );
}
