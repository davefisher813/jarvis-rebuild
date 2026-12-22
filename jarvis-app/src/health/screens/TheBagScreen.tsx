import { LineGlyph } from "../../shared/lineIcons";
import { PageHero } from "../../core/CorePage";
import { BAG_ITEMS, allChecked } from "../bag";
import type { BagItemState } from "../types";
import { pressable } from "../../shared/pressable";
import BackPill from "../../shared/BackPill";

// THE BAG, WATER WITH YOU IS A ROW INSIDE IT (Part 3). A pre-departure
// checklist bound to one calendar event. One tap per item or one tap for
// all. Water With You is object-level: is the bottle in the bag, never a
// volume or an ounces target.
export default function TheBagScreen({
  eventTitle, items, onToggle, onCheckAll, onBack, backLabel = "Health",
}: {
  eventTitle: string;
  items: BagItemState[];
  onToggle: (key: string) => void;
  onCheckAll: () => void;
  onBack: () => void;
  /** The screen the back returns to: the Health area the flow was opened from. */
  backLabel?: string;
}) {
  const done = allChecked(items);
  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title="The Bag" lead="Everything to pack, checked off one at a time or all at once." />

      <div className="pad-x"><div className="card pad">
        <div className="p3-q truncate">{eventTitle}</div>
        <div className="bp-sub">One tap per item, or one tap for all.</div>
      </div></div>

      <div className="pad-x"><div className="card list-card-ruled">
        {BAG_ITEMS.map((def) => {
          const state = items.find((i) => i.key === def.key);
          const checked = state?.checked ?? false;
          return (
            <div className="row" {...pressable(() => onToggle(def.key))} key={def.key}>
              <div className={"cb" + (checked ? " on" : "")} aria-hidden="true" />
              <LineGlyph name="build" />
              <div className="row-grow"><div className="conn-name">{def.label}</div></div>
            </div>
          );
        })}
      </div></div>

      <div className="pad-x">
        <button className="btn btn-primary btn-block" disabled={done} onClick={onCheckAll}>Check Everything</button>
      </div>
      <div className="screen-foot" />
    </div>
  );
}
