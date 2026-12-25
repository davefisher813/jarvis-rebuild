import { usePlaceOpen } from "./whereOpen";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { bus } from "../events";
import { CoreGlyph, type CoreMark } from "../core/CorePage";
import { EdgeMark } from "../core/picks";
import { kindMark, kindOf } from "../shared/anatomy";
import { useFindEverything, type Found } from "../search/everything";
import { clearSearches, keepSearch, recentSearches } from "../search/recent";
import { lineMark } from "../shared/lineIcons";
import { filledIcon, filledSettingsIcon, Gear, MagnifyingGlass } from "../shared/filledIcons";
import { useChat, useOptionalLedger, useOptionalNotes, useProfile, useSchedule, useTasks, useCategories, useUserId } from "../data/NotesProvider";
import type { ChatThread } from "../chat/ChatService";
import { COACH_THREAD } from "../chat/coachThread";
import type { MoreRoute } from "../more/routes";
import { todayISO } from "../tasks/grouping";
import { ChevronRight } from "../shared/icons";
import { timing } from "../today/Remodel";
import { askDayPanel } from "../today/dayPanels";
import { effectiveKind } from "../categories/kinds";

// THE POP-OUT SIDEBAR (F3 AB as pictured, in the build on Dave's ruling of 22 December 2026: "Everything else, every page and list and
// setting, lives in the pop-out sidebar and opens from there. No digging."). The places on top with what is waiting in them, his separate chats, his
// life by area, what HAiGEN remembers, and every setting by name. The box at the top finds any of these lines as he types, and searches
// everything he has for the words.
//
// THE ORDER AND THE FOLDS (24 December 2026; PICK-LEDGER.md). The order is Dave's, relayed by Alfred at 11:11 PM: "And the order matters.",
// "Agents room", "Should be up top.", "It's going to be our best feature." The fold is Duet's on his "You decide". A line that is a page
// opens it in one tap, folded or not, and the mark at its end shows what is inside; a group he opened stays open on this device. Settings
// is one door, the gear by his name, and Quick Capture is the button in the top bar. The search still finds every line of all of it.

// HIS OWN SIDEBAR (fine:3, "Hide unused optional modules"; fine:7, "One editable shortcut"), on this device. A hidden line is out of the list
// and still found by the search box, so nothing can be lost behind it.
const PREFS = "jarvis.sidebar.v1";
interface SidePrefs { hidden: string[]; shortcut: string | null; open: string[] }
function readPrefs(): SidePrefs {
  try {
    const v = JSON.parse(localStorage.getItem(PREFS) ?? "{}") as Partial<SidePrefs>;
    const keys = (l: unknown) => (Array.isArray(l) ? l.filter((k): k is string => typeof k === "string") : []);
    return { hidden: keys(v.hidden), shortcut: typeof v.shortcut === "string" ? v.shortcut : null, open: keys(v.open) };
  } catch { return { hidden: [], shortcut: null, open: [] }; }
}
/** Never hidden: the conversation, what needs him, and the settings that undo a mistake. */
const FIXED = new Set(["main", "new", "needs"]);

/** What a line opens. The shell holds the doors; the sidebar only names them. */
export interface SideDoors {
  main: () => void;
  needs: () => void;
  newChat: () => void;
  chat: (id: string) => void;
  place: (key: string) => void;
  brain: (key: string) => void;
  area: (id: string) => void;
  training: (healthId: string) => void;
  coach: () => void;
  reminders: () => void;
  list: (key: "goals" | "projects") => void;
  ask: (question: string) => void;
  capture: () => void;
  setting: (route: MoreRoute) => void;
  note: (id: string) => void;
  /** A thing the search found, on its own page. */
  record: (kind: string, id: string) => void;
}

interface Line { key: string; label: string; mark?: CoreMark; edge?: string; fact?: string | undefined; open: () => void; on?: boolean;
  /** The lines folded inside this one. */
  kids?: Line[];
  /** "group" names no page of its own, so pressing it unfolds it. "same" opens the page its first line opens. */
  head?: "group" | "same";
  /** Other words the search box finds it by. */
  also?: string }
interface Section { title?: string; places?: boolean; lines: Line[] }
/** Every line that opens something, folded or not, each once. */
const flat = (lines: Line[]): Line[] => lines.flatMap((l) => (l.kids ? [...(l.head ? [] : [l]), ...l.kids] : [l]));

const place = (key: string, hue: string): CoreMark => ({ hue, glyph: filledIcon(key) });
const setting = (route: MoreRoute): CoreMark => ({ hue: "fam-shared", glyph: filledSettingsIcon(route) });

const SETTINGS: { label: string; route: MoreRoute; mark?: CoreMark }[] = [
  { label: "Account", route: "account" }, { label: "Profile", route: "profile", mark: lineMark("account") }, { label: "Notifications", route: "notifsettings" },
  { label: "Appearance", route: "appearance" }, { label: "Feedback Style", route: "feedbackstyle" }, { label: "Training Settings", route: "training" },
  { label: "Connections", route: "connections" }, { label: "Email Signatures", route: "emailsignatures" }, { label: "Booking", route: "booking" },
  { label: "AI Control", route: "aicontrol" }, { label: "What HAiGEN Learned", route: "learned" }, { label: "Brain Settings", route: "brainsettings" },
  { label: "Design Picks", route: "designpicks", mark: lineMark("palette") }, { label: "Learning Lab", route: "learninglab", mark: lineMark("lab") },
  { label: "System and Backup", route: "system", mark: lineMark("wrench") }, { label: "Trash", route: "trash", mark: lineMark("trash") }, { label: "Setup Questions", route: "setupsteps", mark: lineMark("edit") },
  { label: "Tour of HAiGEN", route: "tour", mark: lineMark("full") }, { label: "About", route: "about" },
];

export default function Sidebar({ doors, waiting, thread, here, docked = false, onClose }: {
  /** On a wide screen it stands beside the page (fine:19, fine:20) instead of over it. */
  docked?: boolean;
  doors: SideDoors;
  waiting: number;
  /** The chat that is open, when the conversation is what is on screen; undefined on a place. */
  thread?: string | null;
  /** The place that is open. */
  here?: string;
  onClose: () => void;
}) {
  const chat = useChat(), tasks = useTasks(), schedule = useSchedule(), cats = useCategories(), profile = useProfile();
  const notes = useOptionalNotes(), ledger = useOptionalLedger();
  const [q, setQ] = useState("");
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [areas, setAreas] = useState<{ id: string; name: string; kind: string }[]>([]);
  const [pins, setPins] = useState<{ id: string; title: string }[]>([]);
  const [who, setWho] = useState("");
  const [facts, setFacts] = useState<{ due?: string; events?: string; bills?: string }>({});
  const [prefs, setPrefs] = useState(readPrefs);
  const [arranging, setArranging] = useState(false);
  const [stamp, setStamp] = useState(0);
  const save = (next: SidePrefs) => { setPrefs(next); try { localStorage.setItem(PREFS, JSON.stringify(next)); } catch { /* it holds for this visit */ } };
  const panel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let on = true;
    const put = <T,>(p: Promise<T> | undefined, f: (v: T) => void) => { void p?.then((v) => { if (on) f(v); }, () => { /* the line is still a door without its fact */ }); };
    put(chat.threads(), setThreads);
    put(cats.list(), (l) => setAreas(l.map((c) => ({ id: c.id, name: c.data.name, kind: effectiveKind(c.data) }))));
    put(profile.get(), (p) => setWho(p?.name?.trim() ?? ""));
    put(notes?.listNotes(), (l) => setPins(l.filter((n) => n.data.pinned).slice(0, 3).map((n) => ({ id: n.id, title: String(n.data.title || "Pinned Note") }))));
    const today = todayISO();
    put(schedule.eventsOn(today), (l) => setFacts((f) => ({ ...f, events: l.length ? `${l.length} Today` : undefined })));
    put(tasks.listTasks(), (l) => {
      const due = l.filter((t) => !t.data.done && !!t.data.due && t.data.due <= today).length;
      setFacts((f) => ({ ...f, due: due ? `${due} Due` : undefined }));
      put(ledger?.listBills(), (b) => setFacts((f) => ({ ...f, bills: timing(b, l, today)?.title.replace(" Due", "") })));
    });
    return () => { on = false; };
  }, [chat, tasks, schedule, cats, profile, notes, ledger, stamp, thread]);

  // Standing beside the page it stays true while he works: a change anywhere reads it again, once things settle.
  useEffect(() => {
    if (!docked) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const off = bus.subscribe(() => { clearTimeout(t); t = setTimeout(() => setStamp((n) => n + 1), 800); });
    return () => { clearTimeout(t); off(); };
  }, [docked]);

  // Focus goes in and comes back to the menu button; Escape and the page beside it both close.
  useEffect(() => {
    if (docked) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "Tab" || !panel.current) return;
      const all = panel.current.querySelectorAll<HTMLElement>("button, input");
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); before?.focus?.(); };
  }, [onClose, docked]);

  const go = (f: () => void) => () => { onClose(); f(); };
  const health = areas.find((a) => a.kind === "health");
  // The page inside a tab (Training, Contacts, an area) says which line it is; with none open the tab does.
  const openPlace = usePlaceOpen();
  const at = (key: string) => here !== undefined && (openPlace ?? here) === key;
  const unfold = (key: string) => save({ ...prefs, open: prefs.open.includes(key) ? prefs.open.filter((k) => k !== key) : [...prefs.open, key] });
  // Money is said once (his order, 24 December 2026): the place is the line, and the area by that name is under All Areas and in the search.
  const areaLine = (a: { id: string; name: string }): Line => ({ key: "area-" + a.id, label: a.name, edge: a.id, open: go(() => doors.area(a.id)) });
  const sections: Section[] = [
    { places: true, lines: [
      { key: "agents", label: "Agents", head: "same", mark: lineMark("everyone"), open: go(() => doors.brain("room")), kids: [
        { key: "room", label: "The Room", also: "agents", mark: lineMark("everyone"), open: go(() => doors.brain("room")) },
        { key: "aihub", label: "Assistants", also: "agents ai", mark: kindMark("assistant"), open: go(() => doors.brain("aihub")) },
      ] },
      { key: "needs", label: "Needs You", mark: kindMark("decision"), fact: waiting ? String(waiting) : undefined, on: at("needs"), open: go(doors.needs) },
      { key: "today", label: "Full Day", also: "tasks today", mark: place("tasks", "fam-work"), fact: facts.due, on: at("today"), open: go(() => doors.place("today")), kids: [
        { key: "reminders", label: "Reminders", mark: lineMark("bell"), open: go(doors.reminders) },
        { key: "schedule", label: "Schedule", also: "calendar", mark: place("schedule", "fam-time"), fact: facts.events, on: at("schedule"), open: go(() => doors.place("schedule")) },
      ] },
      { key: "messages", label: "Email", also: "mail", mark: place("messages", "fam-people"), on: at("messages"), open: go(() => doors.place("messages")) },
      { key: "money", label: "Money", mark: place("money", "fam-money"), fact: facts.bills, on: at("money"), open: go(() => doors.place("money")) },
      ...(health ? [{ key: "training", label: "Training", also: "gym workout", mark: kindMark("gym"), open: go(() => doors.training(health.id)) }] : []),
      { key: "main", label: "Chat", also: "main conversation", mark: lineMark("chat"), on: thread === null, open: go(doors.main), kids: [
        { key: "new", label: "New Chat", mark: lineMark("edit"), open: go(doors.newChat) },
        ...(health ? [{ key: "coach", label: "AI Coach Chat", also: "ask coach", mark: lineMark("words"), on: thread === COACH_THREAD, open: go(doors.coach) }] : []),
        { key: "brain", label: "Brain", mark: place("brain", "fam-shared"), on: at("brain"), open: go(() => doors.place("brain")) },
      ] },
    ] },
    { title: "Your Chats", lines: threads.map((t) => ({ key: "chat-" + t.id, label: t.title, mark: lineMark("words"), on: thread === t.id, open: go(() => doors.chat(t.id)) })) },
    { title: "Pinned", lines: pins.map((p) => ({ key: "pin-" + p.id, label: p.title, mark: kindMark("note"), open: go(() => doors.note(p.id)) })) },
    { title: "Your Life", lines: [
      { key: "life", label: "All Areas", mark: place("life", "fam-shared"), on: at("life"), open: go(() => doors.place("life")) },
      ...areas.filter((a) => a.kind !== "money").map(areaLine),
    ] },
    { lines: [
      { key: "goals", label: "Goals", mark: kindMark("goal"), open: go(() => doors.list("goals")) },
      { key: "projects", label: "Projects", mark: kindMark("project"), open: go(() => doors.list("projects")) },
      { key: "waiting", label: "Waiting On", mark: lineMark("clock"), open: go(() => doors.ask("What am I waiting on?")) },
    ] },
    { title: "What HAiGEN Remembers", lines: [
      { key: "memory", label: "Memory", head: "group", mark: kindMark("note"), open: () => unfold("memory"), kids: [
        { key: "notes", label: "Notes", mark: kindMark("note"), on: at("notes"), open: go(() => doors.place("notes")) },
        { key: "contacts", label: "Contacts", also: "people", mark: kindMark("person"), open: go(() => doors.brain("contacts")) },
        { key: "decisions", label: "Decisions", mark: kindMark("decision"), open: go(() => doors.brain("decisions")) },
      ] },
      { key: "about", label: "About You", head: "group", mark: lineMark("account"), open: () => unfold("about"), kids: [
        { key: "routine", label: "Your Routine", mark: place("routine", "fam-time"), open: go(() => doors.brain("routine")) },
        { key: "philosophy", label: "Life Philosophy", mark: place("philosophy", "fam-shared"), open: go(() => doors.brain("philosophy")) },
        { key: "writing", label: "How You Write", mark: place("writing", "fam-shared"), open: go(() => doors.brain("writing")) },
        { key: "values", label: "Values", mark: place("values", "fam-shared"), open: go(() => doors.brain("values")) },
      ] },
      { key: "knows", label: "What HAiGEN Knows", mark: kindMark("insight"), open: go(() => doors.brain("knows")), kids: [
        { key: "month", label: "Insights", mark: place("month", "fam-shared"), open: go(() => doors.brain("month")) },
      ] },
    ] },
  ];
  /** Not on the list, and still found by the search: every setting by name, the button in the top bar, and the Money area. */
  const unlisted: Line[] = [
    { key: "capture", label: "Quick Capture", mark: lineMark("add"), open: go(doors.capture) },
    ...areas.filter((a) => a.kind === "money").map((a) => ({ ...areaLine(a), fact: "Area" })),
    { key: "arrange", label: "Arrange Needs You", mark: lineMark("full"), open: go(() => { doors.needs(); askDayPanel("arrange"); }) },
    { key: "permissions", label: "AI Permissions", mark: kindMark("assistant"), open: go(() => { doors.needs(); askDayPanel("tools"); }) },
    ...SETTINGS.map((s) => ({ key: "set-" + s.route, label: s.label, mark: s.mark ?? setting(s.route), open: go(() => doors.setting(s.route)) })),
  ];
  const movable = sections.flatMap((s) => (s.title !== "Your Chats" && s.title !== "Pinned" ? flat(s.lines) : [])).filter((l) => !FIXED.has(l.key));
  const quick = movable.find((l) => l.key === prefs.shortcut);
  const words = q.trim().toLowerCase();
  // WHAT HE HAS, AS HE TYPES (the standard audit): his own things under the places, eight at most, and the full answer one tap away.
  const find = useFindEverything();
  const [things, setThings] = useState<{ of: string; hits: Found[] }>({ of: "", hits: [] });
  useEffect(() => {
    if (words.length < 2) { setThings({ of: "", hits: [] }); return; }
    let on = true;
    const t = setTimeout(() => { void find(words).then((hits) => { if (on) setThings({ of: words, hits }); }); }, 120);
    return () => { on = false; clearTimeout(t); };
  }, [words, find]);
  // Lines whose name has a word starting so, then lines known by such a word, then the letters anywhere: "ai" leads with AI, not Email.
  const every = words ? [...sections.flatMap((s) => flat(s.lines)), ...unlisted] : [];
  const starts = (text: string | undefined) => !!text && (" " + text.toLowerCase()).includes(" " + words);
  const rank = (l: Line) => (starts(l.label) ? 0 : starts(l.also) ? 1 : l.label.toLowerCase().includes(words) ? 2 : 3);
  const found = every.filter((l) => rank(l) < 3).sort((x, y) => rank(x) - rank(y));
  // Kept only when the search led somewhere he opened or asked, never as he types.
  const owner = useUserId() ?? "";
  const [recent, setRecent] = useState<string[] | null>(null);
  const led = (f: () => void) => () => { keepSearch(owner, q); f(); };
  const search = () => { if (q.trim()) led(go(() => doors.ask("Search for " + q.trim())))(); };
  const drawn: Section[] = words
    ? [...(found.length ? [{ lines: found.slice(0, 5) }] : []),
      ...(things.hits.length ? [{ title: "Your Things", lines: things.hits.slice(0, 8).map((h) => ({ key: h.kind + h.id, label: h.label, mark: kindMark(kindOf(h.kind)), open: led(go(() => doors.record(h.kind, h.id))) })) }] : []),
      ...(things.of === words && !things.hits.length && !found.length ? [{ title: "No Match in Your Things", lines: [] }] : []),
      { lines: [{ key: "search", label: things.hits.length > 8 ? `See All ${things.hits.length}` : `Ask HAiGEN About “${q.trim()}”`, mark: lineMark(things.hits.length > 8 ? "search" : "chat"), open: things.hits.length > 8 ? search : led(go(() => doors.ask(`What do you know about ${q.trim()}?`))) }] }]
    : [...(recent?.length ? [{ title: "Recent Searches", lines: [...recent.map((w) => ({ key: "recent-" + w, label: w, mark: lineMark("clock"), open: () => setQ(w) })),
      { key: "recent-clear", label: "Clear These", mark: lineMark("cancel"), open: () => { clearSearches(); setRecent([]); } }] }] : []), ...sections.map((s) => {
      const seen = (l: Line) => !prefs.hidden.includes(l.key);
      const shown = s.lines.flatMap((l) => {
        if (!l.kids) return seen(l) ? [l] : [];
        const kids = l.kids.filter(seen);
        // A line he hid does not take the ones inside it along: they stand in its place.
        return !l.head && !seen(l) ? kids : kids.length ? [{ ...l, kids }] : l.head ? [] : [{ ...l, kids: undefined }];
      });
      return { ...s, lines: s.places && quick ? [...shown, { ...quick, kids: undefined, key: "quick", on: false, fact: "Shortcut" }] : shown };
    }).filter((s) => s.lines.length > 0)];

  const lit = (l: Line) => !!l.on || at(l.key);
  const line = (l: Line, inGroup = false): ReactNode => {
    const folds = !!l.kids && !words, open = folds && prefs.open.includes(l.key);
    // Folded, a line also says he is somewhere inside it; unfolded, that line says so itself.
    const on = (l.head ? false : lit(l)) || (folds && !open && l.kids!.some(lit));
    const chev = <ChevronRight className={"side-chev" + (open ? " side-chev-open" : "")} aria-hidden="true" />;
    const button = (
      <button type="button" key={l.key} className={"side-line" + (on ? " side-on" : "") + (inGroup ? " side-in" : "")} {...(on ? { "aria-current": "page" as const } : {})} {...(folds && l.head === "group" ? { "aria-expanded": open } : {})} onClick={l.open}>
        {l.mark ? <CoreGlyph mark={l.mark} /> : <span className="side-edge"><EdgeMark category={l.edge} /></span>}
        <span className="side-words">{l.label}</span>
        {l.fact && <span className="side-fact">{l.fact}</span>}
        {folds && l.head === "group" && chev}
      </button>
    );
    if (!folds) return button;
    return <div key={l.key} role="group" aria-label={l.label}>
      {l.head === "group" ? button : <div className="side-row">{button}<button type="button" className="side-fold" aria-expanded={open} aria-label={`${open ? "Fold" : "Unfold"} ${l.label}`} onClick={() => unfold(l.key)}>{chev}</button></div>}
      {open && l.kids!.map((k) => line(k, true))}
    </div>;
  };

  const inside = <>
        <form className="side-search" role="search" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <MagnifyingGlass className="ic" />
          <input aria-label="Search Everything" placeholder="Search Everything" enterKeyHint="search" value={q} onFocus={() => setRecent(recentSearches(owner))} onChange={(e) => setQ(e.target.value)} />
        </form>
        <div className="side-scroll">
          {arranging && <section className="side-sect" aria-label="Arrange the Sidebar">
            <div className="side-head">Show, Hide or Pick One Shortcut</div>
            {movable.map((l) => {
              const off = prefs.hidden.includes(l.key), star = prefs.shortcut === l.key;
              return <div key={l.key} className="side-line side-arrange">
                {l.mark ? <CoreGlyph mark={l.mark} /> : <span className="side-edge"><EdgeMark category={l.edge} /></span>}
                <span className="side-words">{l.label}</span>
                <button type="button" className="side-pick" aria-pressed={star} aria-label={`${l.label} as the Shortcut`} onClick={() => save({ ...prefs, shortcut: star ? null : l.key })}>Shortcut</button>
                <button type="button" className="side-pick" aria-pressed={!off} aria-label={`${l.label} in the Sidebar`} onClick={() => save({ ...prefs, hidden: off ? prefs.hidden.filter((k) => k !== l.key) : [...prefs.hidden, l.key] })}>{off ? "Hidden" : "Shown"}</button>
              </div>;
            })}
          </section>}
          {!arranging && drawn.map((s, i) => <section key={s.title ?? i} className={"side-sect" + (s.places ? " side-places" : "")} {...(s.title || s.places ? { "aria-label": s.title ?? "Your Places" } : {})}>
            {s.title && <div className="side-head">{s.title}</div>}
            {s.lines.map((l) => line(l))}
          </section>)}
          {!words && <button type="button" className="side-line side-quiet" onClick={() => setArranging(!arranging)}><CoreGlyph mark={lineMark(arranging ? "check" : "edit")} /><span className="side-words">{arranging ? "Done Arranging" : "Arrange the Sidebar"}</span></button>}
        </div>
        <div className="side-foot">
          <button type="button" className="side-line" onClick={go(() => doors.setting("account"))}><span className="side-face" aria-hidden="true">{(who || "You").slice(0, 1).toUpperCase()}</span><span className="side-words">{who || "You"}</span></button>
          <button type="button" className="shell-btn" aria-label="Settings" onClick={go(() => doors.setting("settings"))}><Gear className="ic" /></button>
        </div>
  </>;
  if (docked) return <aside className="side side-docked" aria-label="Everything in HAiGEN">{inside}</aside>;
  return createPortal(
    <div className="side-scrim" onClick={onClose}>
      <div className="side" role="dialog" aria-modal="true" aria-label="Everything in HAiGEN" tabIndex={-1} ref={panel} onClick={(e) => e.stopPropagation()}>{inside}</div>
    </div>,
    document.body,
  );
}
