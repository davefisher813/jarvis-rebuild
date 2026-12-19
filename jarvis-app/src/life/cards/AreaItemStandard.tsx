import { catIcon } from "../../categories/icons";
import type { ColorSlot } from "../../categories/types";
import { pressable } from "../../shared/pressable";
import { lineCase } from "../../shared/casing";
import type { AreaWords } from "../areaWords";

// AREAS TAB (2026-09-16). Restyled to Dave's reference the same day (his
// screenshot of the ChatGPT mock: "I love the new style for the life areas
// page"): every area is its own card, led by a flat colour tile wearing the
// category's glyph in white (the tile is flat on purpose: "eliminate the
// shading on the icons"), the name over its counts, a chevron at the right.
// The whole card is the door. A departure from J3's "no glyph tiles in
// lists", stated in the commit: Dave asked for this shape by name.
export interface AreaSummary { id: string; name: string; color: ColorSlot; icon?: string }

export default function AreaItemStandard({ area, words, onOpen, health = false }: {
  area: AreaSummary;
  /** What HAiGEN sees in the area (life/areaWords; remodel stage 2b, audit item 6). The counts of what was filed are gone. */
  words: AreaWords;
  onOpen: () => void;
  /** Health is an area like the rest (Dave 2026-10-05, "Clean rows, no pills anywhere"): its five sections (Track, Train,
   *  Reports, Meds, Privacy) were a row of capsules inside this card, and they are the doors on its own page now. It
   *  keeps its place at the head of the list and its class, and draws exactly what every area draws. */
  health?: boolean;
}) {
  // K.3: one coloured fact per line. The first toned fact keeps its colour.
  let toned = false;
  return (
    <div className={"card area-card" + (health ? " area-card-health" : "")} {...pressable(onOpen)}>
      <div className={"area-tile cat-bg-" + area.color}>{catIcon(area.icon)}</div>
      <div className="area-stack">
        <div className="area-name">{area.name}</div>
        {/* Each fact is its own span, so the dot between them is drawn by .facts and never sits in the string. The line wraps
            (the meta line, not the one-line .facts), so no fact is cut at a large text size (2026-09-26). */}
        <div className="conn-meta">
          {words.facts.map((f) => {
            const tone = f.tone && !toned ? f.tone : undefined;
            if (tone) toned = true;
            return <span className={"fact" + (tone ? " " + tone : "")} key={f.text}>{f.text}</span>;
          })}
        </div>
        {words.next && <div className="area-next">{lineCase(`next: ${words.next}`)}</div>}
        {health && <div className="area-sections">Track · Train · Reports · Meds · Privacy</div>}
      </div>
      <div className="area-chev"><div className="chev" /></div>
    </div>
  );
}
