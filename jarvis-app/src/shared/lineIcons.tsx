import type { ReactNode } from "react";
import {
  AppleLogo, AppWindow, ArrowCounterClockwise, ArrowsClockwise, ArrowsOut, Barbell, Bed, BellSimple, BellSlash, BookOpen, Brain, Briefcase,
  Browser, CalendarBlank, CalendarCheck, CaretCircleLeft, ChartBar, ChatCircle, ChatCircleText, CheckCircle,  ClockCounterClockwise,
  Clock, Cloud, Coins, Confetti, CurrencyDollar, Database, DeviceMobile, DownloadSimple, Drop, EnvelopeSimple, Export, Eye, FileText, Flag,
  Flask, Folder, Gauge, Gear, Globe, HandPalm, Info, Key, Layout, Lifebuoy, Lightbulb, LinkSimple, ListChecks, LockKey, MagnifyingGlass, Microphone, Monitor, Moon,
  Package, Palette, Paperclip, PaperPlaneTilt, PencilSimple, PersonSimpleRun, PlayCircle, PlusCircle, Prohibit, Question, Receipt, Robot,
  RocketLaunch, Ruler, ShieldCheck, SignOut, Signature, SpeakerHigh, Stack, Sun, Tag, Target, Television, TextAa, Timer, Trash, TrendUp, UserCircle,
  UsersThree, Vibrate, Warning, Wrench, XCircle } from "./filledIcons";
import { CoreGlyph, type CoreMark } from "../core/CorePage";

// THE SMALL ICON FOR A SETTING, A DOOR OR A CHOICE (D5 B on every line, Alfred's live check, 22 December 2026: "none of its list lines have
// icons ... Every line gets its small icon, like the Settings page above it"). A line about one of his things wears its kind
// (shared/anatomy.tsx); a line about the app wears one of these, by name. Most are the neutral ink, because a setting is no kind of thing the
// Colour Key has; the ones about a kind wear that kind's own colour, and only a line that erases is red.
const P = { weight: "regular" as const, className: "ic" };
const set = <K extends string>(m: Record<K, [ReactNode, string?]>) => m;
const ICONS = set({
  account: [<UserCircle {...P} />, "fam-shared"], add: [<PlusCircle {...P} />], ai: [<Robot {...P} />, "fam-people"], apple: [<AppleLogo {...P} />], attach: [<Paperclip {...P} />],
  back: [<CaretCircleLeft {...P} />], barbell: [<Barbell {...P} />, "fam-training"], bell: [<BellSimple {...P} />], booking: [<CalendarCheck {...P} />, "fam-time"], brain: [<Brain {...P} />, "fam-shared"],
  browser: [<Browser {...P} />], build: [<Package {...P} />], calendar: [<CalendarBlank {...P} />, "fam-time"], cancel: [<XCircle {...P} />], celebrate: [<Confetti {...P} />],
  chart: [<ChartBar {...P} />], chat: [<ChatCircle {...P} />], check: [<CheckCircle {...P} />], clock: [<Clock {...P} />], cloud: [<Cloud {...P} />], database: [<Database {...P} />],
  device: [<DeviceMobile {...P} />], download: [<DownloadSimple {...P} />], edit: [<PencilSimple {...P} />], everyone: [<UsersThree {...P} />], export: [<Export {...P} />], eye: [<Eye {...P} />],
  file: [<FileText {...P} />], flag: [<Flag {...P} />], full: [<ArrowsOut {...P} />], gauge: [<Gauge {...P} />], gear: [<Gear {...P} />], globe: [<Globe {...P} />], goal: [<Target {...P} />, "fam-shared"],
  hand: [<HandPalm {...P} />], help: [<Lifebuoy {...P} />], history: [<ClockCounterClockwise {...P} />], idea: [<Lightbulb {...P} />, "fam-work"], info: [<Info {...P} />], key: [<Key {...P} />],
  lab: [<Flask {...P} />], latest: [<RocketLaunch {...P} />], layers: [<Stack {...P} />], layout: [<Layout {...P} />], link: [<LinkSimple {...P} />], lock: [<LockKey {...P} />], mail: [<EnvelopeSimple {...P} />, "fam-people"], mic: [<Microphone {...P} />],
  money: [<CurrencyDollar {...P} />, "fam-money"], morning: [<Sun {...P} />], motion: [<PersonSimpleRun {...P} />], night: [<Moon {...P} />], off: [<Prohibit {...P} />], palette: [<Palette {...P} />, "fam-shared"],
  play: [<PlayCircle {...P} />], privacy: [<ShieldCheck {...P} />], project: [<Folder {...P} />, "fam-people"], question: [<Question {...P} />], quiet: [<BellSlash {...P} />], read: [<BookOpen {...P} />],
  receipt: [<Receipt {...P} />, "fam-money"], redo: [<ArrowCounterClockwise {...P} />], ruler: [<Ruler {...P} />], screen: [<Monitor {...P} />], search: [<MagnifyingGlass {...P} />], select: [<ListChecks {...P} />],
  send: [<PaperPlaneTilt {...P} />], signature: [<Signature {...P} />, "fam-people"], signout: [<SignOut {...P} />], sleep: [<Bed {...P} />], sound: [<SpeakerHigh {...P} />], sync: [<ArrowsClockwise {...P} />],
  tag: [<Tag {...P} />], task: [<ListChecks {...P} />, "fam-work"], text: [<TextAa {...P} />], timer: [<Timer {...P} />], tokens: [<Coins {...P} />], trash: [<Trash {...P} />, "fam-work"], trend: [<TrendUp {...P} />],
  tv: [<Television {...P} />], vibrate: [<Vibrate {...P} />], warning: [<Warning {...P} />], water: [<Drop {...P} />], window: [<AppWindow {...P} />], words: [<ChatCircleText {...P} />], work: [<Briefcase {...P} />], wrench: [<Wrench {...P} />],
});
export type LineIcon = keyof typeof ICONS;

/** The icon and its colour, for a part that draws the mark itself (CoreLine). */
export function lineMark(name: LineIcon): CoreMark { const [glyph, hue] = ICONS[name]; return { glyph, hue: hue ?? "fam-shared" }; }
/** The icon at the head of a line. */
export function LineGlyph({ name }: { name: LineIcon }) { return <CoreGlyph mark={lineMark(name)} />; }
/** The same icon in the line's own ink, for a strip whose one colour is its own (the amber connection rows name no other). */
export function StripGlyph({ name }: { name: LineIcon }) { return <span className="core-line-glyph" aria-hidden="true">{ICONS[name][0]}</span>; }
