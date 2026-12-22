import { PageHero } from "../../core/CorePage";
import type { RestDayOffer } from "../twoDaysOff";
import { weekdayLongDate } from "../../shared/dateFormat";
import BackPill from "../../shared/BackPill";

// TWO DAYS OFF (Part 2). Offers to place a real rest day when the coming
// week has none. A real calendar block, never advice with nothing behind it.
export default function TwoDaysOffScreen({ offer, onPlaceRestDay, onBack, backLabel = "Health" }: {
  offer: RestDayOffer;
  onPlaceRestDay: (date: string) => void;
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
      <PageHero className="hero-under-bar" title="Two Days Off" lead="How many days off this week really held." />

      <div className="pad-x"><div className="card pad">
        <div className="p3-q">{offer.restDaysNow} Rest Day{offer.restDaysNow === 1 ? "" : "s"} This Week</div>
        <div className="bp-sub">NATA's own figure is two a week.</div>
      </div></div>

      {offer.needed && offer.suggestedDate && (
        <div className="pad-x"><div className="card pad">
          {/* 2026-10-05 (the catalog gate): "Sunday, Aug 30 Is Still Open", not the ISO string. */}
          <div className="conn-name">{weekdayLongDate(offer.suggestedDate)} Is Still Open</div>
          <button className="btn btn-primary btn-block" onClick={() => onPlaceRestDay(offer.suggestedDate!)}>Place a Rest Block There</button>
        </div></div>
      )}

      {!offer.needed && (
        <div className="empty-state">
          <div className="empty-title">Already Two Days Off</div>
          <div className="empty-sub">Nothing to place this week</div>
        </div>
      )}
      <div className="screen-foot" />
    </div>
  );
}
