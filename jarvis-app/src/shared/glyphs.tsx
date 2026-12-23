// HAND-DRAWN GLYPHS, PAIRED (Dave 2026-08-22, sending examples of outline
// icons: the Today double-chevron, the Checklist document, the note files).
//
// Not every icon in the app came from a library. Forty-three shapes were
// drawn inline as raw SVG, and those were invisible to the icons.tsx pairing
// -- they would have stayed outline in light while everything around them
// filled, which is the mixed-state a surface is never allowed to be.
//
// The OUTLINE half here is the exact markup that was already in the file,
// character for character, so dark cannot move. Only the filled twin is new.
// Controls that happen to be hand-drawn (back chevrons, plus, trash, search,
// send, drag handles) are deliberately absent: fill is for glyphs that NAME
// a thing, and a filled control is a blob.

import {
  ArrowsClockwise as ArrowsClockwiseFill,
  Barbell as BarbellFill,
  Target as TargetFill,
  Moon as MoonFill,
  Drop as DropFill,
  Smiley as SmileyFill,
  ForkKnife as ForkKnifeFill,
  BellSimple as BellSimpleFill,
  CalendarBlank as CalendarBlankFill,
  CaretDoubleRight as CaretDoubleRightFill,
  CheckCircle as CheckCircleFill,
  Clock as ClockFill,
  Cloud as CloudFill,
  CurrencyDollar as CurrencyDollarFill,
  EnvelopeSimple as EnvelopeSimpleFill,
  FileText as FileTextFill,
  Folder as FolderFill,
  FolderOpen as FolderOpenFill,
  Gift as GiftFill,
  GitFork as GitForkFill,
  Lock as LockFill,
  MapPin as MapPinFill,
  Pulse as PulseFill,
  SunHorizon as SunHorizonFill,
  UsersThree as UsersThreeFill,
  Wallet as WalletFill,
  Warning as WarningFill,
  Phone as PhoneFill,
} from "@phosphor-icons/react";

// THE GOAL MARK, ONE SHAPE IN BOTH THEMES (Dave's pass-off, 2026-09-26:
// "the goals icon should have its middle circle filled with colour"). A ring
// with a solid centre disc: two hollow rings read as a wheel, a filled centre
// reads as a target hit. It is drawn once and worn in dark AND light, which
// is a named exception to L5 (light wears the filled glyph, dark the
// outline): the filled Phosphor target it used to swap in for light is a
// different shape (rings and a dart), and a goal has to look like the same
// thing on both sides of the switch. Recorded in STYLING_CATALOG_V3.md L5.
export function TargetGlyph({ className = "ic" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function FolderOpenGlyph({ className = "ic" }: { className?: string }) {
  return (
    <FolderOpenFill className={className + " ic-fill"} weight="regular" />
  );
}

export function CalendarGlyph({ className = "ic" }: { className?: string }) {
  return (
    <CalendarBlankFill className={className + " ic-fill"} weight="regular" />
  );
}

export function FolderGlyph({ className = "ic" }: { className?: string }) {
  return (
    <FolderFill className={className + " ic-fill"} weight="regular" />
  );
}

export function BarbellGlyph({ className = "ic" }: { className?: string }) {
  return (
    <BarbellFill className={className + " ic-fill"} weight="regular" />
  );
}

export function EnvelopeGlyph({ className = "ic" }: { className?: string }) {
  return (
    <EnvelopeSimpleFill className={className + " ic-fill"} weight="regular" />
  );
}

export function WalletGlyph({ className = "ic" }: { className?: string }) {
  return (
    <WalletFill className={className + " ic-fill"} weight="regular" />
  );
}

export function RepeatGlyph({ className = "ic" }: { className?: string }) {
  return (
    <ArrowsClockwiseFill className={className + " ic-fill"} weight="regular" />
  );
}

export function DollarGlyph({ className = "ic" }: { className?: string }) {
  return (
    <CurrencyDollarFill className={className + " ic-fill"} weight="regular" />
  );
}

export function BellGlyph({ className = "ic" }: { className?: string }) {
  return (
    <BellSimpleFill className={className + " ic-fill"} weight="regular" />
  );
}

export function PeopleGlyph({ className = "ic" }: { className?: string }) {
  return (
    <UsersThreeFill className={className + " ic-fill"} weight="regular" />
  );
}

export function ForkGlyph({ className = "ic" }: { className?: string }) {
  return (
    <GitForkFill className={className + " ic-fill"} weight="regular" />
  );
}

export function PinGlyph({ className = "ic" }: { className?: string }) {
  return (
    <MapPinFill className={className + " ic-fill"} weight="regular" />
  );
}

export function LockGlyph({ className = "ic" }: { className?: string }) {
  return (
    <LockFill className={className + " ic-fill"} weight="regular" />
  );
}

export function WarningGlyph({ className = "ic" }: { className?: string }) {
  return (
    <WarningFill className={className + " ic-fill"} weight="regular" />
  );
}

export function ClockGlyph({ className = "ic" }: { className?: string }) {
  return (
    <ClockFill className={className + " ic-fill"} weight="regular" />
  );
}

export function SweepGlyph({ className = "ic" }: { className?: string }) {
  return (
    <CaretDoubleRightFill className={className + " ic-fill"} weight="regular" />
  );
}

export function DocGlyph({ className = "ic" }: { className?: string }) {
  return (
    <FileTextFill className={className + " ic-fill"} weight="regular" />
  );
}

export function CheckCircleGlyph({ className = "ic" }: { className?: string }) {
  return (
    <CheckCircleFill className={className + " ic-fill"} weight="regular" />
  );
}

export function GiftGlyph({ className = "ic" }: { className?: string }) {
  return (
    <GiftFill className={className + " ic-fill"} weight="regular" />
  );
}

export function SunriseGlyph({ className = "ic" }: { className?: string }) {
  return (
    <SunHorizonFill className={className + " ic-fill"} weight="regular" />
  );
}

export function BullseyeGlyph({ className = "ic" }: { className?: string }) {
  return (
    <TargetFill className={className + " ic-fill"} weight="regular" />
  );
}

export function CloudGlyph({ className = "ic" }: { className?: string }) {
  return (
    <CloudFill className={className + " ic-fill"} weight="regular" />
  );
}

// D10-B, health metrics strip. The outline half is MetricsCard.tsx's own
// original markup, moved here character for character (icon ratchet, LAW:
// hand-drawn icon SVGs do not multiply) rather than redrawn.
export function PulseGlyph({ className = "ic" }: { className?: string }) {
  return (
    <PulseFill className={className + " ic-fill"} weight="regular" />
  );
}

// THE GOAL MARK (Dave 2026-09-01, "Goals can't render like typical subtext").
// The target the Goals page already wears, at kicker size, in goal green,
// before a goal's name on a task row. Shape says "goal" before the words
// do; a category on the same line wears nothing and reads plainer for it.
export function GoalMark() {
  // The same filled centre as TargetGlyph (2026-09-26), at the inline size.
  return (
    <svg className="r-gm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

// THE PROJECT PIE (Goals and Projects, Dave 2026-09-02: "The progress pie,
// three lines"). Things 3's project mark: a ring in the category colour that
// fills like a pie as the project's tasks close. The glyph IS the progress,
// so the row needs no bar and no folder. currentColor paints it; the row's
// cat-fg-* class picks the colour. 0% is an empty ring, 100% a full disc,
// and a project with no tasks yet (pct null) is the empty ring too, which is
// the truth of it.
export function ProjectPie({ pct, className = "pp" }: { pct: number | null; className?: string }) {
  const p = Math.max(0, Math.min(100, pct ?? 0));
  const r = 8;
  let wedge: string | null = null;
  if (p >= 100) wedge = "full";
  else if (p > 0) {
    const a = (p / 100) * 2 * Math.PI;
    const x = 12 + r * Math.sin(a);
    const y = 12 - r * Math.cos(a);
    wedge = `M12 12 L12 ${12 - r} A${r} ${r} 0 ${p > 50 ? 1 : 0} 1 ${x.toFixed(3)} ${y.toFixed(3)} Z`;
  }
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth={2} opacity={0.38} />
      {wedge === "full" ? <circle cx="12" cy="12" r={r} fill="currentColor" /> : wedge ? <path d={wedge} fill="currentColor" /> : null}
    </svg>
  );
}

// THE PARENT LINE'S GLYPH AND THE EVENT MARK ARE GONE (Dave 2026-10-09, the
// unified chip): a task row's area is a small chip in its own colour with the
// project, goal or event right next to it, and a note row's is the same chip
// beside its first line. One piece draws both, shared/CatChipLine.

export function PhoneGlyph({ className = "ic" }: { className?: string }) {
  return (
    <PhoneFill className={className + " ic-fill"} weight="regular" />
  );
}

// THE HEALTH TILES' GLYPHS (2026-09-14, the reference's moon, utensils,
// droplets and smile): what kind of thing a Quick Log tile logs.
export function MoonGlyph({ className = "ic" }: { className?: string }) {
  return (
    <MoonFill className={className + " ic-fill"} weight="regular" />
  );
}

export function DropGlyph({ className = "ic" }: { className?: string }) {
  return (
    <DropFill className={className + " ic-fill"} weight="regular" />
  );
}

export function SmileGlyph({ className = "ic" }: { className?: string }) {
  return (
    <SmileyFill className={className + " ic-fill"} weight="regular" />
  );
}

export function MealGlyph({ className = "ic" }: { className?: string }) {
  return (
    <ForkKnifeFill className={className + " ic-fill"} weight="regular" />
  );
}

// THE BRAIN'S OWN PHOSPHOR GLYPHS, ROUTED HERE (research standard, one icon family, 2026-10-18). Three screens drew
// Phosphor straight from the package, so the library had four doors; these are the same components with the same weights,
// now behind the one shared module. consistencyRatchet.test.ts keeps every other file out of the package.
export { ShieldCheck, Compass, PenNib, Flag, Clock as ClockIcon, ArrowsClockwise, Target as TargetIcon, Hourglass, Barbell as BarbellIcon, EnvelopeSimple, UsersThree, UserMinus, Eye } from "@phosphor-icons/react";
