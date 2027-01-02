import { placesFor } from "../search/words";
import { usePlaceOpen } from "./whereOpen";
import type { LifeList } from "./lastPlace";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { bus } from "../events";
import { CoreGlyph, type CoreMark } from "../core/CorePage";
import { EdgeMark } from "../core/picks";
import { kindMark } from "../shared/anatomy";
import { useRecordChanges } from "../data/useRecordChanges";
import { INBOX_ONLY } from "../search/coverage";
import { SEARCH_LISTS, useFindEverything, useRecentThings, type Found, type Looked } from "../search/everything";
import { clearSearches, keepSearch, recentSearches } from "../search/recent";
import { FoundLines, KindChips } from "../search/MenuFound";
import { FIRST_SHOWN, KIND_CHIPS, ofKind, type KindChip } from "../search/kinds";
import { noteOpened } from "../search/opened";
import SkeletonRows from "../shared/SkeletonRows";
import { lineMark } from "../shared/lineIcons";
import { filledIcon, filledSettingsIcon, Gear, MagnifyingGlass } from "../shared/filledIcons";
import { useChat, useOptionalLedger, useOptionalNotes, useProfile, useSchedule, useTasks, useCategories, useUserId } from "../data/NotesProvider";
import type { ChatThread } from "../chat/ChatService";
import { COACH_THREAD } from "../chat/coachThread";
import type { MoreRoute } from "../more/routes";
import { todayISO } from "../tasks/grouping";
import { useMedia } from "./useWide";
import { ChevronRight } from "../shared/icons";
import { timing } from "../today/Remodel";
import { askDayPanel } from "../today/dayPanels";
import { effectiveKind } from "../categories/kinds";
import { useUnread } from "../chat/chatTools";

// THE POP-OUT SIDEBAR (F3 AB as pictured, in the build on Dave's ruling of 22 December 2026: "Everything else, every page and list and
// setting, lives in the pop-out sidebar and opens from there. No digging."). The places on top with what is waiting in them, his separate chats, his
// life by area, what HAiGEN remembers, and every setting by name. The box at the top finds any of these lines as he types, and searches
// everything he has for the words.
//
// THE DOORS (Dave worked the names through with Alfred on 25 December 2026, relayed in the Room between 12:02 and 12:06 AM; PICK-LEDGER.md).
// Four since 30 December 2026: AI Hub, My Day, Health & Wellness, Your Life, and the gear. The two that opened one page each went inside the door
// they belong to: Email is a line of My Day, and Finances is the line under All Areas (PICK-LEDGER.md). There is no
// door for the conversation, because talking is the app itself: "Conversation" at the top left of every page is the way back to it, and New
// Chat is the pencil. A door with several pages shows them when it is pressed and stays the way he left it on this device; a door with one
// page opens it. His separate chats and pinned notes stand under the doors when he has some. The search finds every page of all of it.

// HIS OWN SIDEBAR (fine:3, "Hide unused optional modules"; fine:7, "One editable shortcut"), on this device. A hidden line is out of the list
// and still found by the search box, so nothing can be lost behind it.
const PREFS = "jarvis.sidebar.v1";
/** Before he has folded anything, the doors that hold his own things stand open, so each list is one tap away (Dave, 28 December 2026:
 *  "Everything should be EASY for users."; it was the AI Hub alone, and his tasks, goals, notes and contacts each stood behind a fold a new
 *  person had to guess at). What he folds stays folded: this is only where a phone that has folded nothing begins. */
const OPEN_FIRST = ["hub", "myday", "yourlife", "memory"];
/** A LINE THAT IS NEW STANDS IN VIEW ONCE. All Tasks is under My Day; on a phone where he had folded My Day it would have arrived unseen.
 *  The first open after it lands unfolds its door, once, and the phone remembers it was shown. He can fold it again and it stays folded. */
const NEW_LINES: Record<string, string> = { tasks: "myday",
  // Email and Finances were doors of their own and are lines now (30 December 2026): the door each went into opens once, so neither seems gone.
  messages: "myday", money: "yourlife" };
interface SidePrefs { hidden: string[]; shortcut: string | null; doors: string[]; /** The new lines this phone has already been shown. */ met?: string[] }
function readPrefs(): SidePrefs {
  try {
    const v = JSON.parse(localStorage.getItem(PREFS) ?? "{}") as Partial<SidePrefs>;
    const keys = (l: unknown) => (Array.isArray(l) ? l.filter((k): k is string => typeof k === "string") : []);
    const met = keys(v.met), fresh = Object.keys(NEW_LINES).filter((k) => !met.includes(k));
    const doors = Array.isArray(v.doors) ? [...new Set([...keys(v.doors), ...fresh.map((k) => NEW_LINES[k]!)])] : OPEN_FIRST;
    const prefs = { hidden: keys(v.hidden), shortcut: typeof v.shortcut === "string" ? v.shortcut : null, doors, met: [...met, ...fresh] };
    // Kept at once, and only on a phone that had folds of its own: one that has folded nothing keeps reading the first-run doors.
    if (fresh.length && Array.isArray(v.doors)) localStorage.setItem(PREFS, JSON.stringify(prefs));
    return prefs;
  } catch { return { hidden: [], shortcut: null, doors: OPEN_FIRST }; }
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
  /** A whole list as a page. `at` opens All Tasks at one of its groups (the Waiting On line). */
  list: (key: LifeList, at?: "waiting") => void;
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
  /** It names no page of its own, so pressing it unfolds it. */
  head?: boolean;
  /** Other words the search box finds it by. */
  also?: string }
interface Section { title?: string; places?: boolean; lines: Line[];
  /** What the search drew itself (search/MenuFound.tsx): it stands under the head, above the section's lines. */
  body?: ReactNode }
/** Every line that opens something, folded or not, each once. */
const flat = (lines: Line[]): Line[] => lines.flatMap((l) => (l.kids ? [...(l.head ? [] : [l]), ...flat(l.kids)] : [l]));

const place = (key: string, hue: string): CoreMark => ({ hue, glyph: filledIcon(key) });
const setting = (route: MoreRoute): CoreMark => ({ hue: "fam-shared", glyph: filledSettingsIcon(route) });

// SETTINGS IS A CLOSED LIST OF FIVE (Dave's W18 ruling, adopted 26 December 2026; more/SettingsPage.tsx): the first five here, by their new names.
// Every page that left Settings (settings/homes.ts) is still found here by its name, and `also` holds the words he may reach for instead.
export const SETTINGS: { label: string; route: MoreRoute; mark?: CoreMark; also?: string }[] = [
  { label: "You", route: "account", also: "account name password sign out" }, { label: "Your Subscription", route: "subscription", mark: lineMark("receipt"), also: "plan billing price allowance spending limit" },
  { label: "Where Your Information Comes From", route: "connections", also: "connections google gmail accounts" }, { label: "Your Data", route: "yourdata", mark: lineMark("database"), also: "take export download delete account" },
  { label: "Voice and Speaking", route: "voice", mark: lineMark("mic"), also: "mic microphone speech dictation read aloud" },
  { label: "Profile", route: "profile", mark: lineMark("account") }, { label: "When It Interrupts You", route: "notifsettings", also: "notifications quiet hours alerts" },
  { label: "Appearance", route: "appearance", also: "theme dark light colors text size" }, { label: "Feedback Style", route: "feedbackstyle" }, { label: "Training Settings", route: "training" },
  { label: "Email Signatures", route: "emailsignatures" }, { label: "Booking", route: "booking" },
  { label: "AI Control", route: "aicontrol", also: "ai level calls today" }, { label: "What HAiGEN May Do", route: "maydo", mark: lineMark("hand"), also: "ai permissions" }, { label: "What It Sees", route: "sees", mark: lineMark("eye"), also: "privacy" }, { label: "What It Remembers", route: "learned", also: "what haigen learned noticed correct" }, { label: "Brain Settings", route: "brainsettings" },
  { label: "Design Picks", route: "designpicks", mark: lineMark("palette") }, { label: "Learning Lab", route: "learninglab", mark: lineMark("lab") },
  { label: "System", route: "system", mark: lineMark("wrench"), also: "backup advanced import restore" }, { label: "Trash", route: "trash", mark: lineMark("trash"), also: "deleted" }, { label: "Setup Questions", route: "setupsteps", mark: lineMark("edit") },
  { label: "Tour of HAiGEN", route: "tour", mark: lineMark("full") }, { label: "About", route: "about", also: "terms privacy support" },
];

/** His areas in his saved order, with Work leading them ("Your Life, Work first", the settled order of 25 December 2026). Nothing is written: the order he saved is as it was. */
export const workFirst = <T extends { name: string }>(areas: T[]): T[] => {
  const work = (a: T) => a.name.trim().toLowerCase() === "work";
  return [...areas.filter(work), ...areas.filter((a) => !work(a))];
};

/** Room enough for the doors to be a rail and the open one a pane beside it (fine:19, "Navigation rail and two panes at 1024 px"). */
const RAIL = "(min-width: 1024px) and (min-height: 500px)";

export default function Sidebar({ doors, waiting, thread, here, docked = false, arrange = 0, onClose }: {
  /** Settings asked to arrange it: any new number opens it that way. */
  arrange?: number;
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
  // A chat he marked to come back to says so on its line until he opens it (chat/chatTools.ts). A word on the line, nothing reordered.
  const unread = useUnread(useUserId() ?? null);
  const [areas, setAreas] = useState<{ id: string; name: string; kind: string }[]>([]);
  const [pins, setPins] = useState<{ id: string; title: string }[]>([]);
  const [who, setWho] = useState("");
  const [facts, setFacts] = useState<{ due?: string; events?: string; bills?: string }>({});
  const [prefs, setPrefs] = useState(readPrefs);
  const [arranging, setArranging] = useState(arrange > 0);
  useEffect(() => { if (arrange > 0) setArranging(true); }, [arrange]);
  const rail = useMedia(RAIL) && docked;
  const [pane, setPane] = useState<string | null>(null);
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
  const unfold = (key: string) => save({ ...prefs, doors: prefs.doors.includes(key) ? prefs.doors.filter((k) => k !== key) : [...prefs.doors, key] });
  const fold = (key: string, label: string, mark: CoreMark, kids: Line[], fact?: string): Line => ({ key, label, mark, kids, fact, head: true, open: () => unfold(key) });
  // Money is said once: the place is Finances, and the area called Money is under All Areas and in the search.
  const areaLine = (a: { id: string; name: string }): Line => ({ key: "area-" + a.id, label: a.name, edge: a.id, open: go(() => doors.area(a.id)) });
  const sections: Section[] = [
    { places: true, lines: [
      fold("hub", "AI Hub", kindMark("insight"), [
        { key: "room", label: "The Room", also: "agents", mark: lineMark("everyone"), open: go(() => doors.brain("room")) },
        { key: "aihub", label: "Assistants", also: "agents ai", mark: kindMark("assistant"), open: go(() => doors.brain("aihub")) },
        { key: "brain", label: "Brain", also: "ai", mark: place("brain", "fam-shared"), on: at("brain"), open: go(() => doors.place("brain")) },
      ]),
      // What needs him is counted on the door, so he sees it with nothing open.
      fold("myday", "My Day", lineMark("morning"), [
        { key: "needs", label: "Needs You", mark: kindMark("decision"), fact: waiting ? String(waiting) : undefined, on: at("needs"), open: go(doors.needs) },
        { key: "today", label: "Full Day and Tasks", also: "today", mark: place("tasks", "fam-work"), fact: facts.due, on: at("today"), open: go(() => doors.place("today")) },
        // EVERY TASK, ONE LIST (Dave, 28 December 2026: "And where is the full task list"). Named for what a person looks for, under the
        // door that holds his day. The line above it is the day; this is all of them.
        { key: "tasks", label: "All Tasks", also: "task list to-do todos everything", mark: kindMark("task"), open: go(() => doors.list("tasks")) },
        { key: "schedule", label: "Schedule", also: "calendar", mark: place("schedule", "fam-time"), fact: facts.events, on: at("schedule"), open: go(() => doors.place("schedule")) },
        { key: "reminders", label: "Reminders", mark: lineMark("bell"), open: go(doors.reminders) },
        // It asked the conversation and no page held the list (28 December 2026: a list he can find, add to and change). It is All Tasks,
        // opened at its Waiting group, where the things somebody owes him stand with the tasks that cannot move yet.
        { key: "waiting", label: "Waiting On", mark: lineMark("clock"), open: go(() => doors.list("tasks", "waiting")) },
        // Email is read with what needs him and what he waits on (the team's call of 26 December 2026; Dave: "Get it all done.").
        { key: "messages", label: "Email", also: "communications mail inbox messages", mark: place("messages", "fam-people"), on: at("messages"), open: go(() => doors.place("messages")) },
      ], waiting ? String(waiting) : undefined),
      ...(health ? [fold("wellness", "Health & Wellness", lineMark("motion"), [
        // THE DOOR OPENS ON HIS HEALTH (E14, the easy-for-users list of 28 December 2026: "Its first line is the Health area page"). The door
        // named for his health held his training and the coach and nothing else; the page with his health on it was under Your Life.
        // It is that page, by its own name, and it stays under Your Life with the other areas as well.
        { key: "wellness-" + health.id, label: health.name, edge: health.id, open: go(() => doors.area(health.id)) },
        { key: "training", label: "Training", also: "gym workout", mark: kindMark("gym"), open: go(() => doors.training(health.id)) },
        { key: "coach", label: "AI Coach Chat", also: "ask", mark: lineMark("words"), on: thread === COACH_THREAD, open: go(doors.coach) },
      ])] : []),
      fold("yourlife", "Your Life", lineMark("globe"), [
        { key: "life", label: "All Areas", mark: place("life", "fam-shared"), on: at("life"), open: go(() => doors.place("life")) },
        { key: "money", label: "Finances", also: "money bills", mark: place("money", "fam-money"), fact: facts.bills, on: at("money"), open: go(() => doors.place("money")) },
        ...workFirst(areas.filter((a) => a.kind !== "money")).map(areaLine),
        { key: "goals", label: "Goals", mark: kindMark("goal"), open: go(() => doors.list("goals")) },
        { key: "projects", label: "Projects", mark: kindMark("project"), open: go(() => doors.list("projects")) },
        fold("memory", "Memory", lineMark("read"), [
          { key: "notes", label: "Notes", mark: kindMark("note"), on: at("notes"), open: go(() => doors.place("notes")) },
          { key: "contacts", label: "Contacts", also: "people", mark: kindMark("person"), open: go(() => doors.brain("contacts")) },
          { key: "decisions", label: "Decisions", mark: kindMark("decision"), open: go(() => doors.brain("decisions")) },
          fold("about", "About You", lineMark("account"), [
            { key: "routine", label: "Your Routine", mark: place("routine", "fam-time"), open: go(() => doors.brain("routine")) },
            { key: "philosophy", label: "Life Philosophy", mark: place("philosophy", "fam-shared"), open: go(() => doors.brain("philosophy")) },
            { key: "writing", label: "How You Write", mark: place("writing", "fam-shared"), open: go(() => doors.brain("writing")) },
            { key: "values", label: "Values", mark: place("values", "fam-shared"), open: go(() => doors.brain("values")) },
          ]),
          { key: "knows", label: "What HAiGEN Knows", mark: kindMark("insight"), open: go(() => doors.brain("knows")), kids: [
            { key: "month", label: "Insights", mark: place("month", "fam-shared"), open: go(() => doors.brain("month")), also: "monthly review monthly report month weekly review" },
          ] },
        ]),
      // The bills that are due are said on the closed door, as what needs him is on My Day's.
      ], facts.bills),
      // HIS RULE FOR THE ORDER (Dave, 25 December 2026, 8:47 PM, through Alfred: "Doors with a dropdown go up top as a group ... Doors with no dropdown go
      // to the bottom"): every door unfolds now. One that opens a single page would stand under these.
    ] },
    { title: "Your Chats", lines: threads.map((t) => ({ key: "chat-" + t.id, label: t.title, mark: lineMark("words"), fact: unread.includes(t.id) ? "Unread" : undefined, on: thread === t.id, open: go(() => doors.chat(t.id)) })) },
    { title: "Pinned", lines: pins.map((p) => ({ key: "pin-" + p.id, label: p.title, mark: kindMark("note"), open: go(() => doors.note(p.id)) })) },
  ];
  /** Not on the list, and still found by the search: the conversation, every setting by name, the buttons in the top bar, and the Money area. */
  const unlisted: Line[] = [
    { key: "main", label: "Main Conversation", also: "chat home", mark: lineMark("chat"), open: go(doors.main) },
    { key: "new", label: "New Chat", mark: lineMark("edit"), open: go(doors.newChat) },
    { key: "capture", label: "Quick Capture", mark: lineMark("add"), open: go(doors.capture) },
    ...areas.filter((a) => a.kind === "money").map((a) => ({ ...areaLine(a), fact: "Area" })),
    { key: "arrange", label: "Arrange Needs You", mark: lineMark("full"), open: go(() => { doors.needs(); askDayPanel("arrange"); }) },
    { key: "permissions", label: "AI Permissions", mark: kindMark("assistant"), open: go(() => { doors.needs(); askDayPanel("tools"); }) },
    { key: "sidebar", label: "Arrange the Sidebar", mark: lineMark("layout"), open: () => { setQ(""); setArranging(true); } },
    ...SETTINGS.map((s) => ({ key: "set-" + s.route, label: s.label, ...(s.also ? { also: s.also } : {}), mark: s.mark ?? setting(s.route), open: go(() => doors.setting(s.route)) })),
  ];
  const movable = sections.flatMap((s) => (s.title !== "Your Chats" && s.title !== "Pinned" ? flat(s.lines) : [])).filter((l) => !FIXED.has(l.key));
  const quick = movable.find((l) => l.key === prefs.shortcut);
  const words = q.trim().toLowerCase();
  // WHAT HE HAS, AS HE TYPES (the standard audit; widened 28 December 2026, "Everything should be EASY for users."): his own things under the
  // places, ALL of them here in the menu, narrowed by kind where they stand. A time or a state in the words is read as one ("invoice last
  // week", "done", "deleted": search/find.ts). It stopped at eight and See All sent the words into the conversation; a list is never handed
  // off now. What could not be read is said on a line with Try Again, never drawn as nothing.
  const find = useFindEverything(), lately = useRecentThings();
  const [things, setThings] = useState<{ of: string; looked: Looked | null }>({ of: "", looked: null });
  const [kind, setKind] = useState<KindChip>("all");
  const [whole, setWhole] = useState(false);
  // Try Again reads every list now, once: the next letter typed reuses that read like any other.
  const [asked, setAsked] = useState(0), readNow = useRef(false);
  const [fresh, setFresh] = useState<{ added: Found[]; opened: Found[] } | null>(null);
  // The cache can span keystrokes, never an edit, a resume or a newly private area.
  useRecordChanges(SEARCH_LISTS, () => {
    readNow.current = true;
    setAsked((a) => a + 1);
  });
  useEffect(() => { setWhole(false); }, [words]);
  useEffect(() => {
    if (words.length < 2) { setThings({ of: "", looked: null }); setKind("all"); return; }
    let on = true;
    const draw = (looked: Looked) => { if (on) setThings({ of: words, looked }); };
    const t = setTimeout(() => {
      const now = readNow.current;
      readNow.current = false;
      void find(words, now, draw).then(draw, () => draw({ hits: [], notes: ["Couldn’t Read Your Things"], onMiss: [] }));
    }, 120);
    return () => { on = false; clearTimeout(t); };
  }, [words, find, asked]);
  // Lines whose name has a word starting so, then lines known by such a word, then the letters anywhere: "ai" leads with AI, not Email.
  const every = words ? [...sections.flatMap((s) => flat(s.lines)), ...unlisted] : [];
  const found = placesFor(every, words);
  // Kept only when the search led somewhere he opened or asked, never as he types.
  const owner = useUserId() ?? "";
  const [recent, setRecent] = useState<string[] | null>(null);
  useEffect(() => {
    if (recent === null || words) return;
    let live = true;
    void lately().then((rows) => { if (live) setFresh(rows); }, () => { if (live) setFresh(null); });
    return () => { live = false; };
  }, [recent, words, lately, asked]);
  const led = (f: () => void) => () => { keepSearch(owner, q); f(); };
  // Return lists every hit where it stands and puts the keyboard away. It never leaves the menu for the conversation.
  const search = () => { if (q.trim()) { keepSearch(owner, q); setWhole(true); (document.activeElement as HTMLElement | null)?.blur?.(); } };
  /** A hit opens its own record, and is remembered as opened (search/opened.ts). What is in the Trash opens the Trash, where it is put back. */
  const openHit = (h: Found) => led(go(() => { if (h.state === "deleted") doors.record("trash", h.id); else { noteOpened(owner, h.kind, h.id); doors.record(h.kind, h.id); } }))();
  const today = todayISO();
  const looked = things.of === words ? things.looked : null;
  const lead = looked?.read?.n ?? 0, fit = (looked?.hits ?? []).filter((h) => ofKind(h, kind));
  const first = (looked?.hits ?? []).slice(0, lead).filter((h) => ofKind(h, kind)), shown = whole ? fit : fit.slice(0, FIRST_SHOWN);
  const hitLines = (hits: Found[]) => <FoundLines hits={hits} today={today} onOpen={openHit} />;
  /** The lines he has not hidden. A page he hid does not take the ones inside it along: they stand in its place. */
  const keep = (lines: Line[]): Line[] => lines.flatMap((l): Line[] => {
    const seen = !prefs.hidden.includes(l.key);
    if (!l.kids) return seen ? [l] : [];
    const kids = keep(l.kids);
    return !l.head && !seen ? kids : kids.length ? [{ ...l, kids }] : l.head ? [] : [{ ...l, kids: undefined }];
  });
  const drawn: Section[] = words
    ? [...(looked && (looked.hits.length || kind !== "all") ? [{ lines: [], body: <KindChips picked={kind} has={(k) => looked.hits.some((h) => ofKind(h, k))} onPick={(k) => { setKind(k); setWhole(false); }} /> }] : []),
      // A kind picked is only that kind: the pages named so stand under All.
      ...(found.length && kind === "all" ? [{ lines: found.slice(0, 5) }] : []),
      ...(words.length >= 2 && !looked ? [{ lines: [], body: <SkeletonRows rows={3} /> }] : []),
      // What a time or a state in the words found, under what was read; then what holds the same words as plain words.
      ...(first.length ? [{ title: looked!.read!.label, lines: [], body: hitLines(shown.slice(0, first.length)) }] : []),
      ...(shown.length > first.length ? [{ title: first.length ? "Also in Your Things" : looked?.ask ? `Which ${looked.ask.replace(/^./, (c) => c.toUpperCase())}?` : "Your Things", lines: [], body: hitLines(shown.slice(first.length)) }] : []),
      // The rest are listed here, in the menu: a list is never handed to the conversation.
      ...(fit.length > shown.length ? [{ lines: [{ key: "see-all", label: `See All ${fit.length}`, mark: lineMark("search"), open: () => setWhole(true) }] }] : []),
      ...(looked && !fit.length && (kind !== "all" || !found.length) ? [{ title: kind === "all" ? "No Match in Your Things" : `No ${KIND_CHIPS.find(([k]) => k === kind)![1]} Match`, lines: [] }] : []),
      // A failed read can be retried. A disconnected mailbox leads to Email, where it can be connected.
      ...(looked && (looked.notes.length || (!looked.hits.length && looked.onMiss.length)) ? [{ lines: [
        ...looked.notes.map((n) => n === INBOX_ONLY
          ? { key: "saved-inbox", label: n, mark: lineMark("mail"), fact: "Open Email", open: led(go(() => doors.place("messages"))) }
          : ({ key: "note-" + n, label: n, mark: lineMark("warning"), fact: "Try Again", open: () => { readNow.current = true; setThings({ of: "", looked: null }); setAsked((a) => a + 1); } })),
        ...(looked.hits.length ? [] : looked.onMiss.map((n) => ({ key: "miss-" + n, label: n, mark: lineMark("mail"), fact: "Open Email", open: led(go(() => doors.place("messages"))) }))),
      ] }] : []),
      { lines: [{ key: "search", label: `Ask HAiGEN About “${q.trim()}”`, mark: lineMark("chat"), open: led(go(() => doors.ask(`What do you know about ${q.trim()}?`))) }] }]
    : [...(recent?.length ? [{ title: "Recent Searches", lines: [...recent.map((w) => ({ key: "recent-" + w, label: w, mark: lineMark("clock"), open: () => setQ(w) })),
      { key: "recent-clear", label: "Clear These", mark: lineMark("cancel"), open: () => { clearSearches(); setRecent([]); } }] }] : []),
      // WHAT IS RECENT, BEFORE A LETTER IS TYPED (E4): only once he reaches for the box, each head only when it has something. Never a line
      // of the menu's own: recents live in the search (the brainstorm's dropped list).
      ...(recent !== null && fresh?.added.length ? [{ title: "Just Added", lines: [], body: hitLines(fresh.added) }] : []),
      ...(recent !== null && fresh?.opened.length ? [{ title: "Just Opened", lines: [], body: hitLines(fresh.opened) }] : []),
      ...sections.map((s) => {
      const shown = keep(s.lines);
      return { ...s, lines: s.places && quick ? [...shown, { ...quick, kids: undefined, key: "quick", on: false, fact: "Shortcut" }] : shown };
    }).filter((s) => s.lines.length > 0)];

  /** The page he is on is this line, or one folded inside it. */
  const lit = (l: Line): boolean => (!l.head && (!!l.on || at(l.key))) || !!l.kids?.some(lit);
  const button = (l: Line, depth: number, on: boolean, more: { open?: boolean; press?: () => void } = {}) => (
    <button type="button" key={l.key} className={"side-line" + (on ? " side-on" : "")} {...(depth ? { style: { paddingLeft: `calc(var(--s-3) + ${depth} * var(--s-4))` } } : {})}
      {...(on ? { "aria-current": "page" as const } : {})} {...(more.open !== undefined ? { "aria-expanded": more.open } : {})} onClick={more.press ?? (on ? again(l.open) : l.open)}>
      {l.mark ? <CoreGlyph mark={l.mark} /> : <span className="side-edge"><EdgeMark category={l.edge} /></span>}
      <span className="side-words">{l.label}</span>
      {l.fact && !(l.head && more.open) && <span className="side-fact">{l.fact}</span>}
      {more.open !== undefined && !rail && chev(more.open)}
      {more.open !== undefined && rail && depth > 0 && chev(more.open)}
    </button>
  );
  // THE PAGE HE IS ON, TAPPED AGAIN, GOES TO ITS TOP (the standard list, Duet, 23 December 2026, item 4). Never the conversation (`here` is not given
  // there): its top is its oldest message, and nobody who taps HAiGEN wants last month.
  const again = (f: () => void) => () => { f(); if (here !== undefined) requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo({ top: 0 })); };
  const chev = (open: boolean) => <ChevronRight className={"side-chev" + (open ? " side-chev-open" : "")} aria-hidden="true" />;
  const line = (l: Line, depth = 0): ReactNode => {
    if (!l.kids || words) return button(l, depth, lit({ ...l, kids: undefined }));
    const open = prefs.doors.includes(l.key);
    // Folded, a door also says he is somewhere inside it; unfolded, that line says so itself.
    const on = open ? lit({ ...l, kids: undefined }) : lit(l);
    return <div key={l.key} role="group" aria-label={l.label}>
      {l.head ? button(l, depth, on, { open }) : <div className="side-row">{button(l, depth, on)}<button type="button" className="side-fold" aria-expanded={open} aria-label={`${open ? "Fold" : "Unfold"} ${l.label}`} onClick={() => unfold(l.key)}>{chev(open)}</button></div>}
      {open && l.kids.map((k) => line(k, depth + 1))}
    </div>;
  };
  // On a wide screen the doors are the rail, and the one he pressed, or the one he is inside, is the pane beside it.
  const doorsDrawn = !words && !arranging ? drawn.find((s) => s.places)?.lines ?? [] : [];
  const inPane = rail ? doorsDrawn.find((l) => l.head && l.key === pane) ?? doorsDrawn.find((l) => l.head && lit(l)) ?? doorsDrawn.find((l) => l.head) : undefined;
  const railed = (l: Line) => (l.head ? button(l, 0, lit(l), { open: inPane?.key === l.key, press: () => setPane(l.key) }) : button(l, 0, lit(l)));

  const inside = <>
        <form className="side-search" role="search" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <MagnifyingGlass className="ic" />
          <input aria-label="Search Everything" placeholder="Search Everything" enterKeyHint="search" value={q} onFocus={() => setRecent(recentSearches(owner))} onChange={(e) => setQ(e.target.value)} />
        </form>
        <div className="side-scroll">
          {arranging && <section className="side-sect" aria-label="Arrange the Sidebar">
            <button type="button" className="side-line" onClick={() => setArranging(false)}><CoreGlyph mark={lineMark("check")} /><span className="side-words">Done Arranging</span></button>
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
          {inPane && <section className="side-sect" aria-label={inPane.label}><div className="side-head">{inPane.label}</div>{inPane.kids!.map((k) => line(k))}</section>}
          {!arranging && drawn.map((s, i) => <section key={s.title ?? i} className={"side-sect" + (s.places ? " side-places" : "")} {...(s.title || s.places ? { "aria-label": s.title ?? "Your Doors" } : {})}>
            {s.title && <div className="side-head">{s.title}</div>}
            {s.body}
            {s.places && rail ? s.lines.map(railed) : s.lines.map((l) => line(l))}
          </section>)}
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
