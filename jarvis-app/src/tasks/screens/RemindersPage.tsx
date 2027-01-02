import { CoreDoor } from "../../core/CorePage";
import { lineMark } from "../../shared/lineIcons";
import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import { useRef, useState, type ReactNode } from "react";
import type { LinkedItem } from "../../notes/types";
import { PAGE_TABS, type PageTab, type ReminderViewKey, type PageSection, type PageRow, whenWords, dateWord as dateWordFor, describeRepeat, repeatRuleOf, scheduleKindOf } from "../reminders";
import { actionLabelFor } from "../reminderHistory";
import { catName, catColor } from "../../shared/categories";
import PageHeader, { BarAction } from "../../shared/PageHeader";
import LifeHeader, { OptionsButton, type HeaderView } from "../../shared/LifeHeader";
import HeadMenu from "../../shared/HeadMenu";
import OptionsSheet from "../../shared/OptionsSheet";
import { rowDoor } from "../../shared/rowDoor";
import { Burst } from "../../shared/Burst";
import { Check, Clock, Trash2, Forward } from "../../shared/icons";
import { useSwipe } from "../../shared/useSwipe";
import { useRowMenu } from "../../shared/useRowMenu";
import type { RowAction } from "../../shared/RowActionSheet";
import RowCtxAction from "../../shared/RowCtxAction";
import { titleCase } from "../../shared/casing";
import { fmtTime } from "../../schedule/calendar";
import { dayTone } from "../../messages/factsLine";
import LoadFailed from "../../shared/LoadFailed";

// THE REMINDERS PAGE (the reminders rebuild push E, 2026-09-15; row anatomy
// corrected the same day after Dave's review of the interactive preview;
// corrected again, v3, 2026-09-15: one shape, one colour dot, one amber
// signal).
// The date as an eyebrow over "Reminders."; New Reminder as the page's one
// filled red beside Search; then sections of cards, straight away.
//
// THE VIEWS ARE CHIPS, NOT A SECOND TAB BAR (Dave 2026-09-15: "we can't have
// two tab bars on one page"). Life already spends the page's one segmented
// control on Tasks / Reminders / Projects / Goals, so Today / Upcoming /
// Routines / Done take a chip row. They SCROLL rather than wrap as of
// 2026-09-17 (Unified Headers, rule 2: "Use one horizontally scrollable chip
// row without wrapping"), and they are the shared header's row now, the same
// one the other four pages spend. Chips choose, which is what these do.
//
// The "On Your Radar" hero card is gone (Dave 2026-09-15: it matched no
// other component in the app). Now / Later Today carry the same info the
// hero did, as the app's standard dotted-leader section head with a count
// (Now alone keeps the accent head, ASTRA I3 style: one page, one "look
// here").
//
// A card is a door (the whole card opens the details), and it is ONE row of
// one fixed height, never a stack: a plain checkbox leads (`.cb`, the
// existing reminder control, not a task ring: v1 drew it as one and the v3
// correction named the mistake), then a fixed time gutter for today's timed
// occurrences in plain grey, then the body (the title on one line, ellipsis,
// over one facts line that never wraps), then one action in the trailing
// slot. The facts are the area in its colour via a single dot with its name
// left plain grey, then the rhythm plain. (The filled amber "Today" chip of the
// 2026-09-15 v3 row is gone, 2026-10-05: no pill in a row, and the section head
// already says Today.)
//
// No icon tile beside the checkbox: two shapes for one fact was the exact
// "two circles" problem the row rules elsewhere in the app already ban (Dave
// 2026-09-15). No options glyph either: it opened the same sheet the row
// already opens, so it was a third control in a row the ruling gives one.
// The trailing slot holds the linked verb when there is one and Snooze
// otherwise, Reopen on a done row, Resume on a paused one, Restore on a
// skipped one. Whatever the slot displaces is one tap away in the detail
// sheet, not dropped.

export interface PageChrome {
  back?: string;
  onBack?: () => void;
  /** Life's segmented control, when the page is a Life segment. */
  segments?: ReactNode;
}

// Per-view empty title, the same idea as Tasks' EMPTY_TITLE (its structural
// sibling one screen over in Life): each view says what is actually true of
// IT, instead of the one generic line every view used to share regardless of
// which was open.
const EMPTY_TITLE: Record<ReminderViewKey, string> = {
  all: "No Reminders Yet",
  today: "Nothing Due Today",
  upcoming: "Nothing Coming Up",
  routines: "No Routines Yet",
  done: "Nothing Completed Yet",
};

/** How close a reminder is when its moment has come: inside this many minutes of the clock (the Today strip's own window). */
const DUE_NOW_MIN = 10;
const toMin = (hhmm: string): number => { const p = hhmm.split(":"); return Number(p[0] ?? 0) * 60 + Number(p[1] ?? 0); };

// THE REMINDER ROW'S GESTURES (Dave 2026-10-05, locked; ROW-ACTIONS-SPEC). The row has no capsule. Tap opens the
// reminder's sheet (every action: its primary, Snooze, Edit, Pause, Skip). Swipe left is the row's one quickest verb
// for the state it is in (Snooze for an open timed reminder, Reopen, Resume, Restore, or the linked record's own
// verb), with Delete beside it when the flow can delete. Swipe right completes an open one. Long press is the menu.
// Once its moment has come (due within ten minutes, or already late) an open timed row shows Snooze on itself as one
// quiet word: the same action as the swipe.
interface RemVerb { label: string; icon: "clock" | "check" | "forward"; run: () => void }

function RemSwipe({ title, verb, canComplete, onComplete, onDelete, extra, onOpen, className, children }: {
  title: string;
  verb: RemVerb | null;
  canComplete: boolean;
  onComplete: () => void;
  onDelete?: () => void;
  /** More lines for the long-press menu, after the verb. */
  extra: RowAction[];
  onOpen: () => void;
  className: string;
  children: ReactNode;
}) {
  const slots = (verb ? 1 : 0) + (onDelete ? 1 : 0);
  const actions: RowAction[] = [
    ...(verb ? [{ label: verb.label, onPick: verb.run }] : []),
    ...extra,
    ...(onDelete ? [{ label: "Delete", destructive: true, onPick: onDelete }] : []),
  ];
  const rowMenu = useRowMenu({ title, actions });
  const swipe = useSwipe({
    revealW: slots * 88,
    rightW: canComplete ? 88 : 0,
    ...(canComplete ? { onRightCommit: onComplete } : {}),
    onLongPress: rowMenu.onLongPress,
  });
  const { handlers, sheet } = rowMenu.bind(swipe);
  const snooze = verb?.icon === "clock";
  const VerbIcon = verb?.icon === "check" ? Check : verb?.icon === "forward" ? Forward : Clock;
  return (
    <div className="task-swipe">
      {canComplete && (
        <div className="task-done-rail" aria-hidden="true">
          <Check className="ic" />
          <span className="swipe-label">Done</span>
        </div>
      )}
      {verb && (snooze
        ? (
          <button className="task-snooze task-snooze-solo" onClick={() => swipe.closeThen(verb.run)} aria-label={verb.label + " " + title}>
            <VerbIcon className="ic" />
            <span className="swipe-label">{verb.label}</span>
          </button>
        ) : (
          <button className="task-verb" onClick={() => swipe.closeThen(verb.run)} aria-label={verb.label + " " + title}>
            <VerbIcon className="ic" />
            <span className="swipe-label">{verb.label}</span>
          </button>
        ))}
      {onDelete && (
        <button className="task-del" style={verb ? { right: 88 } : undefined} onClick={() => swipe.closeThen(onDelete)} aria-label={"Delete " + title}>
          <Trash2 className="ic" />
          <span className="swipe-label">Delete</span>
        </button>
      )}
      <div
        className={className + (swipe.dragging ? " swiping" : "")}
        style={swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : undefined}
        {...handlers}
        {...rowDoor(() => { if (swipe.open || swipe.dx) { swipe.closeThen(); return; } onOpen(); })}
      >
        {children}
      </div>
      {sheet}
    </div>
  );
}

export default function RemindersPage({
  chrome, sections, tab, onTab, query, onQuery, searchOpen, onSearchToggle, today, now,
  onNew, onSettings, onOpen, onTick, onSnooze, onOpenLinked, onResume, onRestore, onDelete, loadFailed, onRetryLoad, elsewhere, foot,
}: {
  /** The list's last line (E1): its own Recently Deleted, when there is something in it. */
  foot?: ReactNode;
  /** The first read failed and nothing is on screen: the page says so, with Retry (shared/LoadFailed), where it drew an empty list. */
  loadFailed?: boolean;
  onRetryLoad?: () => void;
  chrome: PageChrome;
  sections: PageSection[];
  tab: ReminderViewKey;
  onTab: (t: ReminderViewKey) => void;
  query: string;
  onQuery: (q: string) => void;
  searchOpen: boolean;
  onSearchToggle: () => void;
  today: string;
  /** The clock as HH:MM. A reminder inside ten minutes of it, or already late, has its moment: Snooze shows on its row. Absent, no row claims one. */
  now?: string;
  onNew: () => void;
  onSettings: () => void;
  onOpen: (id: string) => void;
  onTick: (id: string, done: boolean) => void;
  onSnooze: (id: string) => void;
  onOpenLinked?: (link: LinkedItem) => void;
  onResume: (id: string) => void;
  onRestore: (id: string, date: string) => void;
  /** How many reminders each view holds, so an empty one can point at the others. */
  elsewhere?: Record<PageTab, number>;
  /** Swipe-left Delete and the long-press menu's. The flow confirms and offers Undo. */
  onDelete?: (id: string) => void;
}) {
  const [optsOpen, setOptsOpen] = useState(false);
  /** THE AREA CUT (Dave 2026-09-17: "Put it back and make it fit. That needs
   *  to be on all pages"). Every reminder row already carries its area and
   *  already prints its name; this is the same cut the other four pages have
   *  always had, composed with whichever view is chosen rather than being a
   *  view of its own. */
  const [area, setArea] = useState<string | null>(null);
  const [burstId, setBurstId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const celebrate = (id: string) => {
    setBurstId(null);
    if (timer.current) clearTimeout(timer.current);
    requestAnimationFrame(() => { setBurstId(id); timer.current = setTimeout(() => setBurstId(null), 600); });
  };
  const dateWord = new Date(`${today}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });

  const ring = (it: PageRow) => (
    <><div
      className={"cb" + (it.done ? " on" : "") + (burstId === it.id ? " just-checked" : "")}
      role="button" tabIndex={0}
      aria-label={it.done ? "Undo " + it.text : "Mark " + it.text + " done"}
      onClick={() => { if (!it.done) celebrate(it.id); onTick(it.id, !it.done); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!it.done) celebrate(it.id); onTick(it.id, !it.done); } }}
    >
      {it.done && <Check className="ic" />}
      <Burst show={burstId === it.id} />
    </div><KindGlyph kind="reminder" /></>
  );

  const card = (it: PageRow, sectionLabel: string) => {
    const r = it.reminder;
    const link = r.linkedItem;
    const area = it.category ? catName(it.category) : "";
    const timed = scheduleKindOf(r) === "timed" && !r.paused;
    const rule = repeatRuleOf(r);
    // A fixed left time gutter for every open, timed occurrence (Dave
    // 2026-09-16: "Transfer funds for bills," a future date with a category
    // and a rhythm, crammed "Sep 19 · 12:00 PM" into the same facts line
    // those two were fighting over and the category lost its name entirely
    // -- three facts plus a Snooze pill simply do not fit phone width. The
    // clock now always lives in its own column, whatever the date; the
    // facts line says the DATE alone (dateWord, no time -- the gutter
    // already has that) for a future occurrence, and nothing for today's
    // (implied by which section, Ready Now or Later Today, it sits in, same
    // as before). Unscheduled, paused and contextual rows -- none of which
    // carry a bare clock reading on their own -- still run the full
    // whenWords() phrase through the facts line.
    const hasGutter = it.state === "open" && timed && !!it.time;
    // THE SECTION ALREADY SAYS TODAY (Dave 2026-10-05, the perfect bar: an amber "Today" chip sat on every row under
    // "Later Today", repeating the head, the view and the clock beside it). On Now and Later Today the day is implied and
    // the row draws nothing for it; on any other section (a search over every day) a row due today names the day as the
    // plain amber date fact, never a chip.
    const dueToday = hasGutter && it.date === today;
    const dayImplied = dueToday && (sectionLabel === "Missed" || sectionLabel === "Now" || sectionLabel === "Later Today");
    const when = whenWords(r, it.date, it.time, today, area);
    // An open occurrence's date wears the reminder window, the one helper
    // every screen shares (§AM, R8): a day behind us is late (red), today or
    // tomorrow is due (amber), and anything later is a neutral date in small
    // caps (§AM F5), never the row's grey again. A row with no date at all
    // (unscheduled, on an action) keeps a plain fact: its phrase is not a date.
    const tone = it.state !== "open" || !it.date ? "" : dayTone(it.date, today);
    // A done or skipped occurrence is a day and a clock that have passed:
    // neutral, so small caps too (§AM F5, 2026-09-26). They were one plain
    // "Today · 7:00 AM" phrase, which on a repeating reminder sat beside the
    // rhythm in the same grey twice; now the date and the clock are a fact
    // each, with the line drawing the separator between them (F3). A skipped
    // row leads with SKIPPED as a state word rather than baking "Skipped"
    // into the phrase, so the rhythm is the row's one grey.
    const pastClock = (it.state === "done" || it.state === "skipped") && !!it.date && !!it.time ? fmtTime(it.time!) : null;
    // THE ROW'S ONE VERB, WHATEVER THE STATE (Dave 2026-10-05: no capsule on a row). It is the swipe-left and the first
    // line of the long-press menu: an open timed reminder answers Snooze (or, with nothing to push, the linked record's
    // own verb), a done one Reopen, a paused one Resume, a skipped one Restore. The detail sheet holds every one of them
    // and the primary besides.
    const verb: RemVerb | null =
      it.state === "open"
        // One whose day has gone by has no clock left to push: its ring ticks it, and a tap opens it to move it.
        ? timed && !it.goneBy ? { label: "Snooze", icon: "clock", run: () => onSnooze(it.id) }
          : link && onOpenLinked ? { label: actionLabelFor(link), icon: "forward", run: () => onOpenLinked(link) } : null
        : it.state === "done" ? { label: "Reopen", icon: "check", run: () => onTick(it.id, false) }
        : it.state === "paused" ? { label: "Resume", icon: "forward", run: () => onResume(it.id) }
        : it.state === "skipped" && it.skippedDate ? { label: "Restore", icon: "forward", run: () => onRestore(it.id, it.skippedDate!) }
        : null;
    // ITS MOMENT HAS COME: an open timed reminder inside ten minutes of the clock, or one whose day is behind us. It
    // quietly shows Snooze on the row itself, the same action as the swipe. A future one stays clean.
    const momentCame = it.state === "open" && timed && !!now && !!it.date && !!it.time
      && (it.date < today || (it.date === today && toMin(it.time) - toMin(now) <= DUE_NOW_MIN));
    const title = titleCase(it.text);
    const extra: RowAction[] = [
      ...(it.state === "open" ? [{ label: "Done", onPick: () => { celebrate(it.id); onTick(it.id, true); } }] : []),
      ...(it.state === "open" && link && onOpenLinked && timed ? [{ label: actionLabelFor(link), onPick: () => onOpenLinked(link) }] : []),
      { label: "Details", onPick: () => onOpen(it.id) },
    ];
    return (
      <RemSwipe key={it.id + (it.skippedDate ?? "")} title={title} verb={verb}
        canComplete={it.state === "open"} onComplete={() => { celebrate(it.id); onTick(it.id, true); }}
        onDelete={onDelete ? () => onDelete(it.id) : undefined} extra={extra}
        onOpen={() => onOpen(it.id)} className={"rem-card" + (it.state === "done" ? " done" : "")}>
        <div className="rem-card-top">
          {it.state === "open" ? ring(it) : <span className="rem-card-cb-space" aria-hidden="true" />}
          {hasGutter && <div className="rem-time-gutter">{fmtTime(it.time!).time}{"\u00a0"}<span className="ampm">{fmtTime(it.time!).ap}</span></div>}
          <div className="rem-card-body">
            <div className="rem-card-title">{title}</div>
            <div className="facts">
              {/* A gutter row's clock already lives in its own column, so
                  this fact says only the DATE (nothing at all for today's,
                  implied by the section it sits in). A done or skipped row
                  says its date and its clock as two small-caps facts, a
                  skipped one after its state word. Every other row --
                  unscheduled, paused, contextual -- has no clock to split
                  out, and keeps the full whenWords() phrase it always has. */}
              {it.state === "skipped" && <span className="fact st gray">Skipped</span>}
              {hasGutter
                ? (!dayImplied && <span className={"fact " + tone}>{dateWordFor(it.date!, today)}</span>)
                : pastClock
                  ? <><span className="fact date">{dateWordFor(it.date!, today)}</span><span className="fact date">{pastClock.time} {pastClock.ap}</span></>
                  : <span className={"fact " + tone}>{when}</span>}
              {/* The area name takes its own element so IT is what gives way
                  when the line runs out of room. Its colour is already on the
                  dot beside it, so a clipped name still says which area this
                  is; a clipped urgency chip would not say anything. */}
              {area && <span className="fact cat"><span className={"cd cat-bg-" + catColor(it.category)} /><span className="cat-t">{area}</span></span>}
              {/* The rhythm is the first thing to go when the row already
                  carries a clock: on this view it was the fact that
                  overflowed, and "Every Day" is what the detail sheet and
                  the Routines view are for. Rows without a gutter (no bare
                  clock reading to begin with) keep it, where it is the
                  line's most useful word. */}
              {timed && rule.kind !== "once" && !hasGutter && <span className="fact">{describeRepeat(rule)}</span>}
            </div>
          </div>
          {/* THE WAY BACK IS ON THE ROW (28 December 2026). A done, paused or skipped reminder's one verb (Reopen, Resume, Restore) was behind
              a swipe or a hold and nowhere else on this page. A row that is no longer open shows it, as a due one shows Snooze. */}
          <RowCtxAction when={(momentCame || it.state !== "open") && !!verb} label={verb?.label ?? ""} ariaLabel={verb ? verb.label + " " + title : undefined} onAct={() => verb?.run()} />
        </div>
      </RemSwipe>
    );
  };

  // ONE HEADER, FIVE PAGES (Dave 2026-09-17, Unified Headers handoff). What
  // this replaces is the handoff's own named example: "Replace the large red
  // New Reminder button and separate Search button with a visible search
  // field and a compact, labeled Add control." A full-width red primary on
  // every visit, a Search button that revealed a field, and a chip row that
  // WRAPPED. The views, their meanings and their order are untouched --
  // Today, Upcoming, Routines and Done are exactly the PAGE_TABS they were.
  // Done came off the chip row on 2026-09-17 ("Get rid of done") and is back
  // on 2026-09-18, because the views are a menu now: a menu shows one answer
  // and hands the list to a panel, so the view you open least costs the line
  // nothing at all.
  const views: HeaderView[] = PAGE_TABS.map((t) => ({ key: t.key, label: t.label }));
  // The four saved views stay where they were. The full list is also a
  // named destination outside the menu, including after an empty search.
  if (tab === "all") views.unshift({ key: "all", label: "All Reminders" });
  const showAll = () => { setArea(null); onQuery(""); onTab("all"); };
  const areaIds = [...new Set(sections.flatMap((s) => s.rows.map((r) => r.category)).filter((c): c is string => !!c))];
  // The area composes with the view: it cuts the rows the view already chose,
  // and a section left with none of them is not drawn at all.
  const shownSections = area
    ? sections.map((sec) => ({ ...sec, rows: sec.rows.filter((r) => r.category === area) })).filter((sec) => sec.rows.length > 0)
    : sections;
  const header = (
    <LifeHeader
      query={query}
      onQuery={onQuery}
      placeholder="Search Reminders"
      addLabel="New Reminder"
      onAdd={onNew}
      views={views}
      view={tab}
      onView={(k) => onTab(k as ReminderViewKey)}
      // 2026-10-04: a search is one list over EVERY reminder, whatever view
      // is open (pageSections, "a search is one section over titles and
      // areas, whatever the view"), and it already includes the done ones.
      // The line named the open view ("Today Reminders") and offered "Search
      // Done Too", a button that only switched the view and changed no row.
      // It says what was searched, and the Area cut, which does narrow it,
      // with the one widening there really is: back to every area.
      scope={query.trim() ? {
        count: shownSections.reduce((n, sec) => n + sec.rows.length, 0),
        where: area ? `All Reminders in ${catName(area) || "This Area"}` : "All Reminders",
        ...(area ? { onAll: () => setArea(null), allLabel: "Search All Areas" } : {}),
      } : undefined}
      drops={areaIds.length > 0 ? (
        <HeadMenu
          ariaLabel="Area"
          value={area ?? "all"}
          label={area ? undefined : "Area"}
          options={[{ value: "all", label: "All Areas" }, ...areaIds.map((id) => ({ value: id, label: catName(id) || "Area", dot: catColor(id) }))]}
          onPick={(v) => setArea(v === "all" ? null : v)}
        />
      ) : undefined}
    >
      {chrome.segments}
    </LifeHeader>
  );
  const opts = <OptionsButton onClick={() => setOptsOpen(true)} label="Reminders Options" />;
  // The title is plain words (§AM, 2026-09-26). Its full stop wore the brand
  // red, the colour that says "tap me", on punctuation nothing can tap.
  return (
    <div className="screen ruled rem-page">
      {chrome.segments
        ? <PageHeader title="Life" lead="What HAiGEN will nudge you about." headActions={opts}>{header}</PageHeader>
        : <PageHeader title="Reminders" back={chrome.back} onBack={chrome.onBack} headActions={opts}
            hero={<PageHero kicker={dateWord} title="Reminders" lead="What HAiGEN will nudge you about, and when." />}>{header}</PageHeader>}

      {!loadFailed && (tab !== "all" || !!area || !!query) && (
        <div className="core-tools core-tools-under"><CoreDoor mark={lineMark("bell")} onClick={showAll}>All Reminders</CoreDoor></div>
      )}
      {shownSections.length === 0 && loadFailed && <LoadFailed what="Your Reminders" onRetry={() => onRetryLoad?.()} />}
      {shownSections.length === 0 && !loadFailed && (
        // NO BOX ROUND A BUTTON (Dave 2026-10-05, rule 12): the empty state keeps its own words, and its one action is the
        // screen's filled primary, never a grey card holding only "Add a Reminder".
        <div className="empty-state">
          <div className="empty-title">{query ? "No Matches" : EMPTY_TITLE[tab]}</div>
          {query && <div className="empty-sub">Nothing Matches That</div>}
          <button className="btn btn-primary" onClick={onNew}>Add a Reminder</button>
          {/* AN EMPTY VIEW SAYS WHERE THE REST ARE (28 December 2026). The page opens on Today, and "Nothing Due Today" over a week of
              reminders read as no reminders at all. Each other view that holds some is one tap from here, with how many. */}
          {!query && PAGE_TABS.filter((t) => t.key !== tab && (elsewhere?.[t.key] ?? 0) > 0).map((t) => (
            <button key={t.key} type="button" className="btn btn-tertiary" onClick={() => onTab(t.key)}>See {elsewhere![t.key]} {t.key === "routines" ? "in Routines" : t.label}</button>
          ))}
        </div>
      )}
      {shownSections.map((s) => (
        <div key={s.label}>
          <div className={"sh2" + (s.label === "Now" ? "" : " sh2-quiet")}>
            {s.label === "Now" && <span className="rem-now-dot" aria-hidden="true" />}
            <span className="t">{s.label}</span><span className="n">{s.rows.length}</span>
          </div>
          {/* ONE CARD PER SECTION, ROWS INSIDE IT (Dave 2026-09-15, holding
              Life's four segments side by side: "every other section is
              normal and then look at reminders"). Tasks, Projects and Goals
              each group a section's rows into one .list-card-ruled with a
              divider between them; Reminders was the only lens giving every
              row a card of its own, which is what made it read as bigger and
              looser than the three beside it. */}
          <div className="pad-x">
            <div className="card list-card-ruled">
              {s.rows.map((it) => card(it, s.label))}
            </div>
          </div>
        </div>
      ))}
      {/* EVERY LIST ENDS THE SAME WAY (E1, the easy-for-users list of 28 December 2026): Done, then Recently Deleted, each only when it holds
          something. Done is this page's own view; the line is one more way to it, at the foot where every other list keeps its finished things. */}
      {!loadFailed && !query && tab !== "done" && shownSections.length > 0 && (elsewhere?.done ?? 0) > 0 && (
        <div className="core-tools core-tools-under"><CoreDoor mark={lineMark("check")} onClick={() => onTab("done")}>{elsewhere!.done} Done</CoreDoor></div>
      )}
      {!loadFailed && !query && foot}
      <div className="screen-foot" />
      {/* Reminder Settings was a gear in the bar; it is a row in the one
          options sheet all five pages share (handoff rule 7). */}
      {optsOpen && (
        <OptionsSheet title="Reminders Options" rows={[
          { key: "settings", icon: "bell", label: "Reminder Settings", onClick: () => { setOptsOpen(false); onSettings(); } },
        ]} onClose={() => setOptsOpen(false)} />
      )}
    </div>
  );
}
