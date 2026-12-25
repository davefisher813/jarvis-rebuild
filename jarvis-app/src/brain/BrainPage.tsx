import { useState, type ReactNode } from "react";
import BrainTop, { type TopMemo } from "./BrainTop";
import type { CategoryKind } from "../categories/types";
import { filledIcon } from "../shared/filledIcons";
import { CoreSection, CoreLine } from "../core/CorePage";
import { pressable } from "../shared/pressable";
import { flagOn } from "../substrate/flags";

// Inline icons so the build matches the approved preview exactly (no icon-name drift).
const svg = (children: ReactNode) => (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const Chev = () => (
  <div className="chev" />
);

interface BrainRow { key: string; name: string; icon: ReactNode; color: string; status?: string }
// CATALOG V4 (Dave 2026-08-18, "the brain has way too many sections"): the
// three labeled sections collapsed into ONE flat headerless nav list, glyphs
// filled (Apple Music Library form). ONE people row survives from
// 2026-08-03 (Inner Circle / Adversarial stay cut).
//
// FOUR TONES, EACH WITH A MEANING (the round 2 review, 2026-10-05: "eight hues for eight destinations is a rainbow with
// no meaning", and Insights wore Event's sky). Purple is the Brain's own memory (what JARVIS knows, the insights and
// decisions it keeps, the documents that teach it), teal is the people (the same teal a person wears everywhere), sky is
// the day's shape (Your Routine is the schedule's own: its protected blocks are what the Schedule tab draws, so it wears
// the schedule's tone) and indigo is the AI Hub, a place that is set up. NO ROW IS A FLAT GREY GLYPH (the ship-blocker
// review, 2026-10-05: "Your Routine is the only grey glyph in Explore"): a type or a place icon wears its tone through
// .cat-fg-*, with the light twin from the glyph set. Colour says whose it is, not which row it is.
const NAV_ROWS: BrainRow[] = [
  // Brain Layer 2 (item 04): the genome made visible. One row, keeping the
  // hub's one-flat-list law; the strands live on their own page behind it.
  { key: "knows", name: "What HAiGEN Knows", icon: filledIcon("knows"), color: "cat-fg-fam-shared" },
  // Insights (2026-08-25, the Life View): this month still open, the sealed
  // shelf, and the life layer. The key stays "month" so old deep links and
  // the report's arrival path keep working. One row, same flat-list law.
  // NOTES (remodel stage 4, audit item 18: "Notes are memory ... Nothing is deleted; it moves"). The Brain's own memory, so its purple.
  { key: "notes", name: "Notes", icon: filledIcon("notes"), color: "cat-fg-fam-work" },
  { key: "month", name: "Insights", icon: filledIcon("month"), color: "cat-fg-fam-shared" },
  { key: "contacts", name: "Contacts", icon: filledIcon("contacts"), color: "cat-fg-fam-people" },
  { key: "decisions", name: "Decisions", icon: filledIcon("decisions"), color: "cat-fg-fam-work" },
  // THE AI HUB (docs/jarvis-unified, slice 04): assistants, the review of
  // what they suggested, and the receipts. Under Brain, as the spec asks (no
  // seventh tab), and only when the substrate flag is on, so a build whose
  // database has not got migrations 0044 to 0047 shows nothing new.
  ...(flagOn("substrate_v1") ? [{ key: "aihub", name: "Assistants", icon: filledIcon("aihub"), color: "cat-fg-fam-people" } as BrainRow] : []),
  { key: "philosophy", name: "Life Philosophy", icon: filledIcon("philosophy"), color: "cat-fg-fam-shared" },
  { key: "writing", name: "How You Write", icon: filledIcon("writing"), color: "cat-fg-fam-shared" },
  { key: "values", name: "Values", icon: filledIcon("values"), color: "cat-fg-fam-shared" },
  { key: "routine", name: "Your Routine", icon: filledIcon("routine"), color: "cat-fg-fam-time" },
];
// The Setup section (Onboarding, Backup) was removed 2026-08-03: both rows
// were Settings wearing a Brain costume, and both dead-ended in "coming soon"
// screens. Backup lives in Settings, where it always did; a row that leads
// nowhere teaches users that rows might not go anywhere.

export interface BrainCategory { id: string; name: string; color: string; icon?: string; kind?: CategoryKind }

export default function BrainPage({
  onOpen,
  onOpenFact,
  onOpenWatching,
  categories = [],
  memo,
}: {
  onOpen: (key: string, name: string) => void;
  // C-38: a strand tapped in the top bands opens its sheet on What JARVIS
  // Knows; a WATCHING detector opens that page under its Watching filter.
  onOpenFact?: (id: string) => void;
  onOpenWatching?: (key: string) => void;
  // LIFE_AREAS_TAB_HANDOFF (2026-09-16): "Your Areas" moved to Life, as the
  // Areas tab, so a category's name and what's filed under it live in one
  // place instead of the name here and the work there. Categories still
  // reach this page -- BrainTop's values detector reads their names -- but
  // Brain no longer lists them as a destination.
  categories?: BrainCategory[];
  /** What the top bands last knew, so the hub comes back with Needs You and Explore already drawn (BrainFlow keeps it). */
  memo?: TopMemo;
}) {
  // C-38: how many live bands sit above the nav list. With none, the page is
  // the flat nav list it has been since V4 and Explore has nothing to be
  // apart from; with one or two, Explore is the quiet head over the eight.
  const [bands, setBands] = useState(memo?.bands ?? 0);
  // Catalog V3.1 library form (approved 2026-08-18, the Apple Music look):
  // ICON LAW (Dave 2026-08-22): in a list, an icon is FILLED, and color says
  // whose it is. Brand red is for what can be tapped (Dave 2026-10-05, the
  // review: "all eight icons are solid brand red, which dilutes the real
  // action colour"), and a glyph that only names a place is not a tap target,
  // so it wears one of the tones above through .cat-fg-* (light takes the
  // 3:1 glyph twin). Outline glyphs are the inside-a-card state and no longer
  // appear in nav lists.


  // THE HUB IS ONE CARD NOW (Brain onto the rulings, 2026-09-02, minus Your
  // Areas per LIFE_AREAS_TAB_HANDOFF 2026-09-16). The rows keep the library
  // anatomy and the filled brand glyph (ICON LAW 2026-08-22); only the
  // ground changed.
  return (
    <div className="screen ruled brain-ruled">
      {/* THE BRAIN OPENS AS THE STACK DOES (the remodel's finish; audit item 23: "HAiGEN's memory, open to inspect"). */}
      <section className="core-hero">
        <div className="core-micro">HAiGEN's Memory</div>
        <h1 className="core-title">Brain</h1>
        <p className="core-lead">What HAiGEN knows about you, open to inspect and correct.</p>
      </section>
      <BrainTop
        onOpenFact={(id) => (onOpenFact ? onOpenFact(id) : onOpen("knows", "What HAiGEN Knows"))}
        onOpenWatching={(key) => (onOpenWatching ? onOpenWatching(key) : onOpen("knows", "What HAiGEN Knows"))}
        onBands={setBands}
        memo={memo}
        areas={categories.map((c) => c.name)}
      />
      {/* The remodel's finish (Dave's walk, Dec 19): the old icon table is plain lines under one quiet head, as the stack draws. */}
      <CoreSection title={bands > 0 ? "Explore" : "Inside"}>
        {NAV_ROWS.map((r) => <CoreLine key={r.key} mark={{ hue: r.color.slice("cat-fg-".length), glyph: r.icon }} title={r.name} facts={[r.status]} onOpen={() => onOpen(r.key, r.name)} />)}
      </CoreSection>
      <div className="screen-foot" />
    </div>
  );
}
