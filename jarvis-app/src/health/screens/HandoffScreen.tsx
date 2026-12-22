import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import type { HandoffItem } from "../handoff";
import BackPill from "../../shared/BackPill";

// THE HANDOFF (Part 7, rank #2 overall). The parent's product: rides,
// times, forms, fees, medication refill logistics, gear, the physical's
// expiry. NO BODY DATA AT ALL -- this screen only ever renders lines that
// handoff.ts already filtered down to logistics.
//
// Real cross-account routing (a genuine parent identity) is not built yet
// (see the module's own auth note); this screen renders under the
// athlete's own ownerId, as What They See already does for the Share Line.
export default function HandoffScreen({ items, onOpenSeasonFeed, onOpenLocker, onBack, backLabel = "Health" }: {
  items: HandoffItem[];
  // Optional (2026-10-04): the door is drawn only when the Season Feed can
  // read a schedule and commit it. The app mounts HealthFlow with neither
  // seam, so the door led to "The Season Feed Isn't On" for everyone.
  onOpenSeasonFeed?: () => void;
  onOpenLocker: () => void;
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
      <PageHero className="hero-under-bar" title="The Handoff" lead="Rides, forms, fees and refills, and never any body data." />

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-title">Nothing Needs You Right Now</div>
          <div className="empty-sub">A ride, a fee, a form, or a refill shows up here the moment it does</div>
        </div>
      ) : (
        <div className="pad-x"><div className="card list-card-ruled">
          {items.map((item, i) => (
            <div className="row" key={i}><KindGlyph kind="health" /><div className="row-grow"><div className="conn-name">{item.line}</div></div></div>
          ))}
        </div></div>
      )}

      <div className="pad-x sheet-actions">
        <button className="btn btn-secondary btn-block" onClick={onOpenLocker}>Open the Locker</button>
        {onOpenSeasonFeed && <button className="btn btn-secondary btn-block" onClick={onOpenSeasonFeed}>Add a Team Schedule</button>}
      </div>
      <div className="screen-foot" />
    </div>
  );
}
