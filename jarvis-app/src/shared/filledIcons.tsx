// THE FILLED GLYPH SET (Catalog V4, Dave 2026-08-18; quality pass same day:
// "make sure all red icons are improved"). Nav lists wear filled brand-red
// glyphs the way Apple Music's Library does. The shapes come from Phosphor's
// professionally drawn FILL weight, never from pouring fill into stroke
// icons (the compass-blob bug, banned by law). Outline icons stay the
// content-row state; a surface never mixes states.

import type { ReactNode } from "react";
import {
  Brain, Note, Target, EnvelopeSimple, BellSimple, Wallet, Sparkle, GearSix,
  House, ListChecks, CalendarBlank, UsersThree, GitFork, Compass, PenNib,
  Flag, Clock, UserCircle, Palette, Tag, SquaresFour, PlugsConnected, Lightbulb,
  CloudArrowUp, Info, Circle, CalendarCheck, Barbell, Funnel, Robot, CheckCircle, Wrench, Signature } from "@phosphor-icons/react";

const P = { weight: "regular" as const, className: "ic" };

export const FILLED: Record<string, ReactNode> = {
  // ---- Brain hub rows ----
  knows: <Sparkle {...P} />,
  contacts: <UsersThree {...P} />,
  decisions: <GitFork {...P} />,
  // The AI Hub (docs/jarvis-unified, slice 04): assistants, review, activity.
  aihub: <Robot {...P} />,
  philosophy: <Compass {...P} />,
  writing: <PenNib {...P} />,
  values: <Flag {...P} />,
  routine: <Clock {...P} />,
  // The monthly report row (2026-08-25).
  month: <CalendarCheck {...P} />,

  // ---- More rows (destination keys) ----
  today: <House {...P} />,
  // Life holds the areas and nothing else (life/areaWords.ts).
  life: <SquaresFour {...P} />,
  tasks: <ListChecks {...P} />,
  schedule: <CalendarBlank {...P} />,
  brain: <Brain {...P} />,
  notes: <Note {...P} />,
  bigger: <Target {...P} />,
  messages: <EnvelopeSimple {...P} />,
  notifications: <BellSimple {...P} />,
  money: <Wallet {...P} />,
  chat: <Sparkle {...P} />,
  settings: <GearSix {...P} />,
};

// ---- Settings hub rows (Dave 2026-08-18: "settings in all red too") ----
export const FILLED_SETTINGS: Record<string, ReactNode> = {
  account: <UserCircle {...P} />,
  notifsettings: <BellSimple {...P} />,
  appearance: <Palette {...P} />,
  // Feedback Style (2026-10-04): how the app says a step is done.
  feedbackstyle: <CheckCircle {...P} />,
  // Booking (2026-10-05): it had no glyph and drew as the fallback disc, a placeholder.
  booking: <CalendarCheck {...P} />,
  categories: <Tag {...P} />,
  edittabs: <SquaresFour {...P} />,
  // Connections (2026-10-05, the round 2 review: the filled link drew as a solid blue rounded square, a "gradient tile" among glyphs): a plug is
  // a connection and fills as a plug.
  connections: <PlugsConnected {...P} />,
  aicontrol: <Sparkle {...P} />,
  learned: <Lightbulb {...P} />,
  backup: <CloudArrowUp {...P} />,
  advanced: <Wrench {...P} />,
  about: <Info {...P} />,
  training: <Barbell {...P} />,
  // Email Sections (2026-09-29): the person's own filters over the Email tab.
  emailsections: <Funnel {...P} />,
  // Email Signatures (2026-10-12): one saved signature per mailbox.
  emailsignatures: <Signature {...P} />,
  // Brain Manual v1: the Settings → Brain row wears the Brain tab glyph.
  brainsettings: <Brain {...P} />,
};

// A nav destination with no drawn filled glyph yet falls back to a filled
// disc so the wash stays uniform (and the gap is obvious in review).
export const FILLED_FALLBACK: ReactNode = <Circle {...P} />;

export function filledIcon(key: string): ReactNode {
  return FILLED[key] ?? FILLED_FALLBACK;
}

export function filledSettingsIcon(route: string): ReactNode {
  return FILLED_SETTINGS[route] ?? FILLED_FALLBACK;
}

// The named line icons (lineIcons.tsx) reach the package through this door too.
export {
  AppleLogo, AppWindow, ArrowCounterClockwise, ArrowsClockwise, ArrowsOut, Barbell, Bed, BellSimple, BellSlash, BookOpen, Brain, Briefcase,
  Browser, CalendarBlank, CalendarCheck, CaretCircleLeft, ChartBar, ChatCircle, ChatCircleText, CheckCircle, CheckSquare, ClockCounterClockwise,
  Clock, Cloud, Coins, Confetti, CurrencyDollar, Database, DeviceMobile, DownloadSimple, Drop, EnvelopeSimple, Export, Eye, FileText, Flag,
  Flask, Folder, Gauge, Gear, Globe, HandPalm, Info, Key, Layout, Lifebuoy, Lightbulb, LinkSimple, ListChecks, LockKey, MagnifyingGlass, Microphone, Monitor, Moon,
  Package, Palette, Paperclip, PaperPlaneTilt, PencilSimple, PersonSimpleRun, PlayCircle, PlusCircle, Prohibit, Question, Receipt, Robot,
  RocketLaunch, Ruler, ShieldCheck, SignOut, Signature, SpeakerHigh, Stack, Sun, Tag, Target, Television, TextAa, Timer, Trash, TrendUp, UserCircle,
  UsersThree, Vibrate, Warning, Wrench, XCircle, List } from "@phosphor-icons/react";

/** The glyphs a kind of thing wears (shared/anatomy.tsx), from the same door. */
export { Bell, GitFork, Heart, Note, Sparkle, Wallet } from "@phosphor-icons/react";
