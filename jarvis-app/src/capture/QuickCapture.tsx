import { KindGlyph, kindOf } from "../shared/anatomy";
import {spokenWorkout,describeRows} from "../gym/spokenWorkout";
import { createPortal } from "react-dom";
import { useState, useRef, useEffect, useMemo, useDeferredValue, type ReactNode } from "react";
import { X } from "../shared/icons";
import { useTasks, useSchedule, useNotes, useCategories, useOptionalRules, useOptionalStrands, useOptionalDecisions, useOptionalBrainMemory, useOptionalLedger, useOptionalTracker, usePeople, useProjects, useStore, useOptionalGym } from "../data/NotesProvider";
import FilingSheet from "../ai/FilingSheet";
import { STRAND_CATEGORY_LABEL, STRAND_TYPE_LABEL, type StrandCategory } from "../brain/strands/types";
import { aliasTrigger } from "../rules/triggers";
import { isAllDay } from "../schedule/calendar";
import { useAIContext, todayISO } from "../ai/useAIContext";
import type { AIService } from "../ai/AIService";
import type { Category } from "../categories/types";
import { smartPasteSave, undoSaved, refileSaved, recategorizeSaved, recategorizeFact, type SavedEntity } from "../paste/smartPaste";
import { correctionLead, resolveCorrection, applyCorrection, type Fixed } from "../paste/correction";
import { parseSetPhrase } from "../gym/parseSet";
import { readLive, writeLive, logSet, setLoggedSets, skipExercise, isStillActive } from "../gym/liveSession";
import { newSetId, duplicateEntry } from "../gym/strip";
import { formatSet } from "../gym/measures";
import { composeLibrary, type LibraryEntry } from "../gym/library";
import { STARTER_EXERCISES, normalizeExerciseName } from "../gym/starterLibrary";
import { readSetCorrection } from "./setCorrection";
import { forgetSet, recallSet, rememberSet, repeatedSet } from "./lastSet";
import { understand } from "../chat/understand";
import { readQuestion } from "./intent";
import { neverFiled } from "../chat/readLine";
import { readPile } from "../chat/reminderPile";
import { useDictation, spokenInto } from "../shared/useDictation";
import { DICTATION_HINT } from "../shared/Dictate";
import RecordingCard from "./RecordingCard";
import SaySheet from "./SaySheet";
import { chipsFor, countCapture } from "./examples";
import { heaviestWords, readSpokenSet, reportedLift, setWords, unlikelySet, type SpokenSet } from "./spokenSet";
import { amendLogged, logWorkoutRows, logSpokenSet, removeLogged, type SetLogged } from "./logSpokenSet";
import type { SetEntry } from "../gym/types";
import { pasteSeenAge, readRecentCaptures, dropCapture, type RecentCapture } from "../paste/captureLog";
import { attemptWrite, WRITE_FAILED_MESSAGE } from "../shared/guard";
import { showToast } from "../shared/toast";
import AlertWords from "../shared/AlertWords";
import SwipeAway from "../shared/SwipeAway";
import { haptics } from "../shared/haptics";
import { weekdayLongDate, shortDateFromMs } from "../shared/dateFormat";
import { formatMoney } from "../money/types";
import { dayTone } from "../messages/factsLine";
import { DAY_PRESETS } from "../tasks/reminders";
import { daysSummary } from "../routine/types";
import { lineCase } from "../shared/casing";
import { flagOn } from "../substrate/flags";
import { capturePeople } from "../paste/captureContext";
import { heldText, savedToastText } from "../shared/saved";
import { draftStore } from "../shared/draftStore";
import { clock12 } from "../shared/clock";
import { chipArea } from "../shared/CatChipLine";
import type { CaptureContext, ClockPick, ParsedEntity } from "../paste/deterministic";
import { liveRead, type LiveRead } from "./liveRead";

// "Fact" is Quick Add's lane (Brain handoff 5.0): a standing truth about the
// user, filed into the Brain rather than onto a list. It is a chip like the
// others, so a sentence read the wrong way is one tap from right in either
// direction.
// UP-MIND-08 (2026-09-05): two more kinds a capture can BE. They are not
// refile targets (KINDS below): a decision record and a person's card are
// not things a task can be turned into by a chip, and offering it would be a
// control that promises a move nobody built.
const KIND_LABEL: Record<SavedEntity["kind"], string> = { task: "Task", event: "Event", note: "Note", fact: "Fact", decision: "Decision", person: "Person", bill: "Bill", expense: "Expense" };
// NO ENTRY IS EVER LOST (the Logging Standard, rule 8, 2026-10-17): the box is
// written here on every keystroke, read back when the sheet opens again, and
// cleared by the Capture that spent it or the Cancel that discarded it. A
// scrim tap (which may be a stray thumb) keeps it.
const CAPTURE_DRAFT = draftStore("jarvis.capture.draft.v1");
const KINDS: SavedEntity["kind"][] = ["task", "event", "note", "fact"];
const FACT_CATEGORIES = Object.keys(STRAND_CATEGORY_LABEL) as StrandCategory[];

// UP-CORE-01 (2026-09-05): WHAT IT READ, IN WORDS. A capture that quietly
// became a reminder, a repeating task or a bill has to say so on the
// receipt, or the read is invisible until it pings at nine at night. Same
// rule the resolved date has followed since Smart Paste shipped: show the
// read so a wrong one is visible the moment it happens.
const REPEAT_WORD: Record<string, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", weekdays: "Weekdays" };

function fmtClock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map((x) => parseInt(x, 10));
  const d = new Date();
  d.setHours(h ?? 9, m ?? 0);
  return clock12(d);
}

// The resolved date and the clock time, as two facts ("Thursday, Aug 20",
// "7:00 PM"): the resolved date is shown so a wrong read is visible the
// moment it happens (Smart Paste law: resolved dates on receipt). Two facts,
// not one string with a dot typed into it, so the stylesheet draws the
// separator (§AM F3).
//
// A TASK'S DATE IS A DUE DATE (§AM R8, 2026-09-26). It takes the window
// every task row wears -- behind us red, today or tomorrow amber, later a
// neutral small-caps date -- so the receipt reads the capture the way its
// row will. An event's or a note's date, and any clock time, say when and
// nothing more, so they stay neutral.
function whenParts(s: SavedEntity): { text: string; tone: ReturnType<typeof dayTone> }[] {
  const parts: { text: string; tone: ReturnType<typeof dayTone> }[] = [];
  // A bill's date is its due date, so it wears the due window a task's does.
  // A payment made today says nothing of the day: the date is only drawn when he named one.
  if (s.date && !(s.expense && s.inferred?.includes("date"))) parts.push({ text: weekdayLongDate(s.date), tone: s.kind === "task" || s.kind === "bill" ? dayTone(s.date, todayISO()) : "date" });
  if (s.start) parts.push({ text: isAllDay({ start: s.start, end: s.end }) ? "All Day" : fmtClock(s.start), tone: "date" });
  return parts;
}

// 2026-09-11: any `days` used to read "Weekdays". The reminder sheet's own
// presets name Mon-Fri and Sat-Sun; any other set is named day by day.
function reminderDays(days?: number[]): string {
  const set = [...new Set(days ?? [])];
  if (!days || set.length === 7) return "Daily";
  const preset = DAY_PRESETS.find((p) => p.days && p.days.length === set.length && p.days.every((d) => set.includes(d)));
  return preset?.label ?? daysSummary(set);
}

// WHAT IT READ, AS FACTS (§AM, 2026-09-26). The receipt line was one grey
// string with its dots typed in ("Reminder · 9:00 PM · Daily · Marco · From
// your paste"), so every fact on it was the same grey. Each one now wears
// what it is, and the line keeps one grey run (§AK):
//   - every WHEN is small caps (F5): the resolved date, the clock time, the
//     repeat, and a reminder's time with the word Reminder in front of it;
//     a task's date is the exception, as it is a due date and takes the
//     due window's tone (see whenParts);
//   - a bill says Bill, then its amount: the word is the read UP-CORE-01
//     asks the receipt to show (no chip under it says "bill"), and the
//     amount is a number with no state, so it steps up to white (F1);
//   - a Never/Always line is the state word Rule;
//   - the one grey run is the words: who and which project in one run, a
//     Remember line's kind when it is not plain Fact, or the kind of a
//     record that has no chip (a decision, a person's card).
//   - a bill for a person or a project is ONE fact, "Bill $50 for Marco"
//     (2026-09-26): the word Bill is already a grey run, so a separate who
//     beside it was a second grey on the line (§AK). Who joins the bill as
//     a clause of it and does not stand on its own. The words go LAST, the
//     bill with them: the short whens lead and the long free text trails,
//     so a narrow line loses the tail of a name before it loses a due date.
//   - the same for every other grey word run (2026-09-26): a decision's or
//     a person card's kind takes who as "Decision for Marco", and a
//     Remember line's kind as "Preference about Marco". Who stands alone
//     only when no other grey run is on the line, so the receipt never
//     carries two plain greys (§AK one grey per row).
// Nothing here repeats the chips under the receipt, which already name the
// kind and the area (or the Brain bucket) with the right one lit; that is
// the same word-twice rule the person card follows. "From your paste" went
// too: everything on this sheet came from the paste.
function receiptFacts(s: SavedEntity, names: { person?: string; project?: string }): ReactNode[] {
  const out: ReactNode[] = [];
  const who = [names.person, names.project].filter(Boolean).join(", ");
  // The one grey word run a record with no chip carries, who folded in.
  // A bill has no kind run: its own Bill fact below is the word.
  const kindRun = s.kind === "bill" || s.kind === "expense" ? null : !KINDS.includes(s.kind) ? KIND_LABEL[s.kind] + (who ? " for " + who : "")
    // C-49: the kind the prefix chose, when it is not plain Fact.
    : s.kind === "fact" && s.factType && s.factType !== "fact" ? STRAND_TYPE_LABEL[s.factType] + (who ? " about " + who : "")
    : null;
  if (kindRun) out.push(<span className="fact" key="kind">{kindRun}</span>);
  if (s.reminder) out.push(<span className="fact date" key="remind">Reminder {fmtClock(s.reminder.time)}</span>);
  if (s.kind === "fact") {
    // C-49: Rule when Never/Always made one.
    if (s.rule) out.push(<span className="fact st" key="rule">Rule</span>);
  } else {
    whenParts(s).forEach((w, i) => out.push(<span className={"fact " + w.tone} key={"when" + i}>{w.text}</span>));
  }
  // A reminder with no repeat runs every day: that is what an absent `days`
  // MEANS in ReminderInfo, so the receipt says it rather than leaving the
  // person to find out tomorrow morning.
  // A ONE-TIME REMINDER SAYS ITS DAY (the speech box, 2026-10-31): "Once" and the date, never "Daily".
  const once = s.reminder?.repeat?.kind === "once";
  if (once && s.reminder?.startDate) out.push(<span className="fact date" key="onday">{weekdayLongDate(s.reminder.startDate)}</span>);
  const repeat = s.recurrence === "weekly" && s.days?.length ? reminderDays(s.days) : s.recurrence ? (REPEAT_WORD[s.recurrence] ?? s.recurrence) : s.reminder ? (once ? "Once" : reminderDays(s.reminder.days)) : "";
  if (repeat) out.push(<span className="fact date" key="repeat">{repeat}</span>);
  if (s.bill) out.push(<span className="fact" key="bill">Bill <b>{formatMoney(s.bill.amount)}</b>{who ? " for " + who : ""}</span>);
  else if (s.expense) out.push(<span className="fact" key="expense">Expense <b>{formatMoney(s.expense.amountCents / 100)}</b></span>);
  else if (who && !kindRun) out.push(<span className="fact" key="who">{who}</span>);
  return out;
}

// WHAT THE LINE IS READING AS, WHILE IT IS TYPED (the research standard, rule 12, 2026-10-19). The same facts the receipt draws, by the same
// function, under the box, so a wrong read (a Thursday meant as the next one, a bill that was an expense) is seen before Return and not after.
// The receipt's kind is a chip beneath it, so here the kind is a word, unless a fact already says it (Bill, Expense, a Reminder's time, Rule, a
// Decision); a task with nothing read off it says nothing at all. Who and which project fold into that one word ("Task for Marco"), never a
// second grey beside it (§AK). The area a #tag named is the app's own dot-and-name fact.
function liveFacts(r: LiveRead): ReactNode[] {
  if (r.items) return [<span className="fact" key="items">{r.items} Items</span>];
  const s = r.entity;
  const says = !!(s.bill || s.expense || s.reminder || s.rule || !KINDS.includes(s.kind) || (s.kind === "fact" && s.factType && s.factType !== "fact"));
  const who = [r.names.person, r.names.project].filter(Boolean).join(", ");
  const area = chipArea(r.area);
  const read = says ? receiptFacts(s, r.names) : receiptFacts(s, {});
  if (!says && s.kind === "task" && read.length === 0 && !who && !area) return [];
  const out = says ? read : [<span className="fact" key="kind">{KIND_LABEL[s.kind]}{who ? " for " + who : ""}</span>, ...read];
  if (area) out.push(<span className="fact cat" key="area"><span className={"cd cat-bg-" + area.slot} />{area.name}</span>);
  return out;
}

// A receipt row after its Undo (2026-10-01, live audit: Undo removed the item
// and the sheet carried on as if nothing had happened). The row stays where it
// was and says "Removed" with a Redo, so the tap has a visible answer and a
// wrong Undo is one tap from right.
type Saved = SavedEntity & { removed?: boolean };

const STARTER_NAMES = STARTER_EXERCISES.map((e) => e.name);
const KIND_WORD: Record<"task" | "event" | "note", string> = { task: "Task", event: "Event", note: "Note" };
const aOrAn = (w: string): string => (/^[AEIOU]/.test(w) ? "an " : "a ") + w;

function fmtRecent(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  if (sameDay) return clock12(d);
  const yd = new Date(today.getTime() - 86400000);
  if (d.toDateString() === yd.toDateString()) return "Yesterday";
  return shortDateFromMs(ts);
}

// The shared dock sends the full line to Chat. A deliberate, fully
// specified workout log retains its dedicated Log Set confirmation.
function toConversation(text: string, set: SpokenSet | null) {
  // A delete, nonsense, a request it cannot do, the clock and the schedule are talked about, never filed (22 December 2026).
  if (readQuestion(text) || (!set && (neverFiled(text) || !!readPile(text, todayISO())))) return true;
  if (!flagOn("chat_tools_v1")) return false;
  return !set || understand(text).handoff || (!reportedLift(text, set) && !/^log (?:a |one )?set[.,: ]/i.test(text));
}

export default function QuickCapture({ ai, onClose, onOpen, onAsk, screen = "today", listen = false, thread = null }: {
  ai: AIService; onClose: () => void; onOpen?: (kind: RecentCapture["kind"], id: string) => void;
  /** The screen the box was opened from: its kind of thing leads the suggestions (a hint order, never a filing rule). */
  screen?: string;
  /** Opened already recording (the dock's mic, or the one-step link). */
  listen?: boolean;
  /** The separate chat the box was opened over, when it was: a correction made here was made in that conversation (M1, rules/saidIn.ts). */
  thread?: string | null;
  // A QUESTION IS ANSWERED, NEVER FILED (the speech box, 2026-10-31): the box hands it to Chat. Absent (a surface with no
  // Chat), a question goes on to the lanes as it did.
  onAsk?: (question: string) => void;
}) {
  const tasks = useTasks();
  const schedule = useSchedule();
  const notes = useNotes();
  const categoriesSvc = useCategories();
  const gather = useAIContext();
  // Optional: QuickCapture renders in surfaces that may sit outside the rules
  // provider, and a missing store must mean "learn nothing", not a crash.
  const rules = useOptionalRules();
  // Same seam for the genome: no strand store means the fact lane is closed
  // and a self-fact lands as a task, exactly as it did before Quick Add.
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  // Dictation writes into the same draft the keyboard does (spokenInto): the
  // phrase being said replaces itself until it settles, typing clears the base.
  const spokenBase = useRef<string | null>(null);
  // THE SPEECH BOX'S EARS (2026-10-31): one recording for the sheet, shared by the Speak capsule and the recording card. The words
  // land ONCE in the editable draft; nothing here saves (Logging Standard rule 10).
  // True while the draft holds words that came from the microphone. A spoken line can arrive twice (a retried clip); a typed one cannot.
  const heard = useRef(false);
  const dict = useDictation({ live: true, onText: (words, final) => { heard.current = true; setText((cur) => spokenInto(spokenBase, cur, words, final)); setDupAge(null); } });
  const listened = useRef(false);
  useEffect(() => {
    if (!listen || listened.current) return;
    listened.current = true;
    if (dict.supported) dict.start();
    else setError("Voice Isn't Available Here · Use the Keyboard Mic");

  }, [listen]);
  const [sayOpen, setSayOpen] = useState(false);
  const strands = useOptionalStrands();
  // UP-CORE-01 reads Contacts and Projects to match names against; UP-MIND-08
  // WRITES to Contacts when a line states a fact about somebody. One reader
  // of the store either way, passed to the pipeline as `peopleSvc`.
  const peopleSvc = usePeople();
  const projectsSvc = useProjects();
  const decisions = useOptionalDecisions();
  // Where a bill goes. Money's ledger, never a task (ledger hard rule 1).
  const ledger = useOptionalLedger();
  // Where a payment already made goes (the tracker), beside the bill lane.
  const tracker = useOptionalTracker();
  // Brain Manual v1 (2026-09-27): the filing doors. Optional like the
  // decisions seam above -- without a brain service they simply don't render.
  const brain = useOptionalBrainMemory();
  // WHERE A SPOKEN SET GOES (2026-10-31): his library and the starters, read once when the box opens, so "Deadlift 405 for 5"
  // names a lift he has. No gym service means the lane is closed and the line is read as it always was.
  const gym = useOptionalGym();
  const [lifts, setLifts] = useState<{ library: LibraryEntry[]; names: string[]; best: Map<string, number> }>({ library: [], names: STARTER_NAMES, best: new Map() });
  useEffect(() => {
    if (!gym) return;
    let on = true;
    void (async () => {
      const [progs, works] = await Promise.all([gym.listPrograms().catch(() => []), gym.listWorkouts().catch(() => [])]);
      if (!on) return;
      const library = composeLibrary(progs, works);
      // His heaviest set on each lift, in pounds: what an unlikely number is measured against (capture/spokenSet.unlikelySet).
      const best = new Map<string, number>();
      for (const w of works) for (const ex of w.data.exercises) for (const e of ex.sets) {
        if (e.w === undefined || e.warmup) continue;
        const lb = ex.unit === "kg" ? e.w * 2.2046 : e.w, k = normalizeExerciseName(ex.name);
        if (lb > (best.get(k) ?? 0)) best.set(k, lb);
      }
      setLifts({ library, names: [...library.map((e) => e.name), ...STARTER_NAMES], best });
    })();
    return () => { on = false; };
  }, [gym]);
  const [filingMode, setFilingMode] = useState<"decision" | "remember" | null>(null);
  // THE TRUST CHECKPOINT (Phase 0 D4, 2026-10-10), behind trust_v1. This door
  // reaches no adapter of its own, so it asks the Store through the one seam
  // that exists (useStore; null outside a provider means not pending, the
  // hook's own contract). While the Store is pending the receipt's eyebrow
  // says Filed and the Done toast says Will Sync, through shared/saved.ts,
  // never a copy of the words here. Flag off: Saved, as today.
  const store = useStore();
  const pending = () => flagOn("trust_v1") && (store?.pending() ?? false);

  const [text, setTextState] = useState(() => CAPTURE_DRAFT.read());
  // Every write to the box, typed or spoken, is the draft (rule 8).
  const setText = (v: string | ((cur: string) => string)) =>
    setTextState((cur) => { const next = typeof v === "function" ? v(cur) : v; CAPTURE_DRAFT.write(next); return next; });
  const [phase, setPhase] = useState<"input" | "saving" | "saved">("input");
  const [saved, setSaved] = useState<Saved[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [recents, setRecents] = useState<RecentCapture[]>([]);
  const [error, setError] = useState("");
  const [dupAge, setDupAge] = useState<number | null>(null);
  type Kind3 = "task" | "event" | "note";
  const [asking, setAsking] = useState<{ question: string; choices: readonly string[]; answer: (pick: number | null) => void } | null>(null);
  const askKind = (_line: string, choices: readonly [Kind3, Kind3]) => new Promise<Kind3 | null>((done) => { haptics.selection(); setAsking({ question: "Is This " + aOrAn(KIND_WORD[choices[0]]) + " or " + aOrAn(KIND_WORD[choices[1]]) + "?", choices: choices.map((k) => KIND_WORD[k]), answer: (i) => done(i === null ? null : choices[i]!) }); });
  // AM or PM, asked in his own number, with the day it would land on where he did not name one.
  const askClock = (e: ParsedEntity, picks: readonly [ClockPick, ClockPick]) => new Promise<ClockPick | null>((done) => {
    haptics.selection();
    setAsking({ question: e.title + ", Morning or Evening?", answer: (i) => done(i === null ? null : picks[i]!),
      choices: picks.map((p) => [clock12(p.start), ...(p.date ? [p.date === todayISO() ? "Today" : "Tomorrow"] : [])].join(", ")) });
  });
  // THE LIVE READ'S LISTS (rule 12): the people, projects and areas the line is read against while it is typed, read once when the sheet opens.
  // The save re-reads them fresh, so a failure here costs the live line its names and the save nothing.
  const [liveCtx, setLiveCtx] = useState<CaptureContext>({});
  useEffect(() => {
    let on = true;
    void (async () => {
      const [cl, pl, prl] = await Promise.all([categoriesSvc.list().catch(() => []), peopleSvc.list().catch(() => []), projectsSvc.list().catch(() => [])]);
      if (!on) return;
      setLiveCtx({
        people: capturePeople(pl),
        projects: prl.map((p) => ({ id: p.id, title: p.data.title })),
        categories: cl.map((c) => ({ id: c.id, name: c.data.name })),
        ...(flagOn("memory_v1") ? { followUp: true } : {}),
      });
    })();
    return () => { on = false; };
  }, [categoriesSvc, peopleSvc, projectsSvc]);
  // Deferred, so typing never waits on the read.
  const typed = useDeferredValue(text);
  const live = useMemo(
    () => liveRead(typed, todayISO(), liveCtx, { strands: !!strands, decisions: !!decisions, ledger: !!ledger, tracker: !!tracker }),
    [typed, liveCtx, strands, decisions, ledger, tracker],
  );
  // What the line is FOR, read as it is typed or spoken: a question or a set never reaches the lanes (capture/intent.ts).
  const intent = useMemo((): { kind: "question" } | { kind: "set"; set: SpokenSet } | { kind: "fix"; words: string } | null => {
    const t = typed.trim();
    if (!t) return null;
    // A correction of the set he just logged is shown as that before anything else reads the line (10/10 item 23).
    const lastSet = gym ? recallSet(Date.now(), "capture") : null;
    const fix = lastSet ? readSetCorrection(t, lastSet.set) : null;
    if (lastSet && fix) {
      const next = fix.kind === "patch" ? { ...lastSet.set, ...(fix.w !== undefined ? { w: fix.w } : {}), ...(fix.r !== undefined ? { r: fix.r } : {}) } : lastSet.set;
      return { kind: "fix", words: fix.kind === "undo" ? "Take Back " + setWords(lastSet.set, lastSet.logged.name) : fix.kind === "ask" ? setWords(lastSet.set, lastSet.logged.name) + ", " + fix.n + "?" : setWords(next, lastSet.logged.name) };
    }
    const set = gym ? readSpokenSet(t, lifts.names) : null;
    if (onAsk && toConversation(t, set)) return { kind: "question" };
    return set ? { kind: "set", set } : null;
  }, [typed, onAsk, gym, lifts.names]);
  const workout = useMemo(()=>{
    if(!gym||!/[;,]|\b(and|then|plus)\b|\.\s/i.test(text))return null;
    const names=new Map(STARTER_NAMES.map(name=>[name.toLowerCase(),{name}]));
    for(const lift of lifts.library)names.set(lift.name.toLowerCase(),lift);
    const rows=spokenWorkout(text,[...names.values()]);
    return rows&&rows.length>1?rows:null;
  },[gym,lifts.library,text]);
  const liveLine = phase !== "input" ? []
    : workout ? [<span className="workout-readback" key="workout">{describeRows(workout)}</span>]
    : intent?.kind === "question" ? [<span className="fact" key="q">{readQuestion(typed) ? "Question for HAiGEN" : "Talk to HAiGEN"}</span>]
    : intent?.kind === "set" ? [<span className="fact" key="set">Set <b>{setWords(intent.set, intent.set.name)}</b></span>]
    : intent?.kind === "fix" ? [<span className="fact" key="fix">Last Set <b>{intent.words}</b></span>]
    : live ? liveFacts(live) : [];
  // UP-CORE-01 (2026-09-05): the bounded lists the capture matches people and
  // projects against, and the receipt names them from. Read once with the
  // categories; a failure leaves both lanes closed rather than blocking the
  // save.
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);

  // rules is passed IN, not reached for inside smartPaste: the pipeline stays
  // a pure function of its deps, and a surface that has no rules store simply
  // does not learn rather than crashing or reaching for a global.
  // UP-MIND-08 (2026-09-05): the Decisions log joins the same optional seam
  // every other store here rides, and the contact store rides in beside it as
  // peopleSvc. Absent means the lane is closed and the line lands exactly as
  // it did before.
  const deps = (categories: Category[], who: { people?: { id: string; name: string }[]; projects?: { id: string; title: string }[] } = { people, projects }) =>
    ({ ai, gather, tasks, schedule, notes, categories, today: todayISO(), ...who, ...(rules ? { rules } : {}), ...(strands ? { strands } : {}),
      ...(decisions ? { decisions } : {}), ...(ledger ? { ledger } : {}), ...(tracker ? { tracker } : {}), peopleSvc });

  // UP-ATH-18 (2026-09-06, option A): THE SET GOES TO THE SESSION, NOT TO A
  // LIST. While a session is live the bar is standing right next to the
  // athlete, and "225 for 5" typed into it used to become a task called "225
  // For 5". Deterministic and first, before any AI call: gym/parseSet.ts
  // reads the shapes people type against the exercise they are actually on,
  // and answers null for everything else, so a note that happens to start
  // with a number is still a note. The whole branch is skipped when nothing
  // is live, which is most of the time.
  /** The weight and reps a line would log against the lift on screen, read without logging anything. Null outside a workout. */
  const sessionSet = (t: string): SpokenSet | null => {
    const live = readLive();
    if (!live || !isStillActive(live, todayISO())) return null;
    const entry = live.exercises[live.idx];
    if (!entry || entry.skipped) return null;
    const hit = parseSetPhrase(t, { kind: entry.kind, ...(entry.unit ? { unit: entry.unit } : {}), ...(entry.timeUnit ? { timeUnit: entry.timeUnit } : {}) });
    if (!hit || hit.kind !== "set" || (hit.entry.w === undefined && hit.entry.r === undefined)) return null;
    return { name: entry.name, known: true, sets: 1, unit: entry.unit === "kg" ? "kg" : "lb", ...(hit.entry.w !== undefined ? { w: hit.entry.w } : {}), ...(hit.entry.r !== undefined ? { r: hit.entry.r } : {}) };
  };
  const logToSession = (t: string): boolean => {
    const live = readLive();
    if (!live || !isStillActive(live, todayISO())) return false;
    const entry = live.exercises[live.idx];
    if (!entry || entry.skipped) return false;
    const hit = parseSetPhrase(t, { kind: entry.kind, ...(entry.unit ? { unit: entry.unit } : {}), ...(entry.timeUnit ? { timeUnit: entry.timeUnit } : {}) });
    if (!hit) return false;
    const before = entry.sets;
    if (hit.kind === "skip") {
      writeLive(skipExercise(live, live.idx));
      showToast({
        message: `${entry.name} skipped`,
        actionLabel: "Undo",
        onAction: () => { const cur = readLive(); if (cur) writeLive({ ...cur, exercises: cur.exercises.map((e, i) => (i === live.idx ? { ...e, skipped: false } : e)) }); },
      });
      onClose();
      return true;
    }
    // "same" repeats the last WORKING set: a warm-up is not what "same"
    // means, and with nothing logged yet there is nothing to repeat.
    let set: SetEntry;
    if (hit.kind === "same") {
      const last = [...before].reverse().find((x) => !x.warmup);
      if (!last) return false;
      set = duplicateEntry(last);
    } else if (hit.kind === "done") {
      set = { id: newSetId(), done: true };
    } else {
      // A rep count on its own inherits the weight from the last set, which
      // is what "8 reps" means standing at a loaded bar. With nothing to
      // inherit from, the entry is exactly what was typed.
      const last = [...before].reverse().find((x) => !x.warmup);
      const filled = hit.entry.w === undefined && last?.w !== undefined ? { ...hit.entry, w: last.w } : hit.entry;
      set = { id: newSetId(), ...filled };
    }
    // Typed by hand, so reported (Logging Standard addendum 1, 2026-10-17).
    writeLive(logSet(live, live.idx, { ...set, state: "reported" }));
    // Held so "Actually six" corrects this set where it sits (10/10 item 23). Weight and reps only: a timed or a done set has no number to correct.
    if (set.w !== undefined || set.r !== undefined) {
      rememberSet({
        text: t, at: Date.now(), where: "capture",
        set: { name: entry.name, known: true, sets: 1, unit: entry.unit === "kg" ? "kg" : "lb", ...(set.w !== undefined ? { w: set.w } : {}), ...(set.r !== undefined ? { r: set.r } : {}), ...(set.warmup ? { kind: "warmup" as const } : {}) },
        logged: { where: "session", name: entry.name, undo: async () => { const cur = readLive(); if (cur) writeLive(setLoggedSets(cur, live.idx, before)); }, at: { idx: live.idx, ids: [set.id] } },
      });
    }
    showToast({
      message: lineCase(`Logged ${formatSet(entry, set)}`),
      actionLabel: "Undo",
      onAction: () => { const cur = readLive(); if (cur) writeLive(setLoggedSets(cur, live.idx, before)); },
    });
    onClose();
    return true;
  };

  const unfixable = useRef<string | null>(null);
  // The gym service as it is NOW, for an Undo tapped after the provider has rebuilt its services.
  const gymNow = useRef(gym);
  gymNow.current = gym;
  const bestFor = (name: string): { w: number } | null => { const w = lifts.best.get(normalizeExerciseName(name)); return w ? { w } : null; };
  /** "Log 2700 lb × 5?" with his heaviest beside it when there is one. True only on his yes. */
  const sure = (set: SpokenSet, name: string) => new Promise<boolean>((answer) => {
    haptics.selection();
    const best = bestFor(name);
    setAsking({ question: `Log ${setWords(set, name)}?` + (best ? " " + heaviestWords(best.w) : ""), choices: ["Log It"], answer: (i) => answer(i === 0) });
  });
  const capture = async (force = false) => {
    const t = text.trim();
    if (!t || phase === "saving") return;
    setError("");
    // Re-read at the tap. Do not file a partial transcript or a prefix.
    if(workout&&gym){
      setPhase("saving");
      const saved:{undo:(()=>Promise<void>)|null}={undo:null};
      const wrote=await attemptWrite(async()=>{saved.undo=await logWorkoutRows(workout,gym,lifts.library,todayISO())});
      setPhase("input");
      const undo=saved.undo;
      if(!wrote)return;
      if(!undo){setError("No sets logged · Check exercise names and units");return}
      haptics.confirm();
      countCapture();
      CAPTURE_DRAFT.clear();
      setTextState("");
      onClose();
      showToast({message:"Logged "+workout.reduce((n,row)=>n+row.sets,0)+" Sets",actionLabel:"Undo",onAction:()=>{void attemptWrite(undo)}});
      return;
    }
    // "ACTUALLY SIX" (10/10 item 23): right after a set, a line that opens like a correction fixes THAT set where it sits. It is never a
    // second set, never a task, and never goes to the conversation. Its Undo puts the set back as he first said it.
    const lastSet = gym ? recallSet(Date.now(), "capture") : null;
    const fix = lastSet ? readSetCorrection(t, lastSet.set) : null;
    if (lastSet && fix) {
      const done = () => { haptics.confirm(); CAPTURE_DRAFT.clear(); setTextState(""); onClose(); };
      if (fix.kind === "undo") {
        setPhase("saving");
        const gone: { ok: boolean } = { ok: false };
        const wrote = await attemptWrite(async () => { gone.ok = await removeLogged(lastSet.logged, gym); });
        setPhase("input");
        if (!wrote) return;
        if (!gone.ok) { forgetSet(); setError("That Set Is Gone · Nothing Changed"); return; }
        forgetSet(); done();
        showToast({ message: `Took Back ${setWords(lastSet.set, lastSet.logged.name)}` });
        return;
      }
      let patch: { w?: number; r?: number };
      if (fix.kind === "ask") {
        const unit = lastSet.set.unit;
        const pick = await new Promise<number | null>((answer) => { haptics.selection(); setAsking({ question: `${fix.n} Reps or ${fix.n} ${unit}?`, choices: [`${fix.n} Reps`, `${fix.n} ${unit}`], answer }); });
        if (pick === null) return;
        patch = pick === 0 ? { r: fix.n } : { w: fix.n };
      } else patch = { ...(fix.w !== undefined ? { w: fix.w } : {}), ...(fix.r !== undefined ? { r: fix.r } : {}) };
      const next: SpokenSet = { ...lastSet.set, ...patch };
      const odd = unlikelySet(next, bestFor(lastSet.logged.name));
      if (odd && !(await sure(next, lastSet.logged.name))) return;
      setPhase("saving");
      const got: { back: (() => Promise<void>) | null } = { back: null };
      const wrote = await attemptWrite(async () => { got.back = await amendLogged(lastSet.logged, patch, () => gymNow.current); });
      setPhase("input");
      if (!wrote) return;
      const back = got.back;
      if (!back) { setError("That Set Is Gone · Nothing Changed"); return; }
      rememberSet({ ...lastSet, set: next, at: Date.now() });
      done();
      showToast({
        message: `Changed to ${setWords(next, lastSet.logged.name)}`,
        actionLabel: "Undo",
        onAction: () => { void attemptWrite(back).then((ok) => { if (ok) rememberSet({ ...lastSet, at: Date.now() }); }); },
      });
      return;
    }
    const spokenSet = gym ? readSpokenSet(t, lifts.names) : null;
    if (onAsk && toConversation(t, spokenSet)) {
      CAPTURE_DRAFT.clear();
      setTextState("");
      countCapture();
      onAsk(t);
      return;
    }
    // In a workout, a bare "225 for 5" is the lift on screen. The same two guards stand in front of it: the same words twice are one
    // set, and an unlikely number is asked about.
    const onScreen = sessionSet(t);
    if (onScreen) {
      if (heard.current && repeatedSet(t)) {
        CAPTURE_DRAFT.clear(); setTextState(""); onClose();
        showToast({ message: "Already Logged · Say It Again in a Moment for Another Set" });
        return;
      }
      if (unlikelySet(onScreen, bestFor(onScreen.name)) && !(await sure(onScreen, onScreen.name))) return;
    }
    // The words are spent once the set is logged. They were left in the box, so the next open showed them again and one more tap
    // logged the set a second time.
    if (logToSession(t)) { CAPTURE_DRAFT.clear(); setTextState(""); return; }
    if (spokenSet) {
      // THE SAME SPOKEN WORDS ARRIVING TWICE ARE ONE SET (a retried clip): nothing is logged and it says so. Typed twice is two sets:
      // he is filling in sets he did earlier, and the box closes on each, so a second tap cannot do it.
      if (heard.current && repeatedSet(t)) {
        CAPTURE_DRAFT.clear(); setTextState(""); onClose();
        showToast({ message: "Already Logged · Say It Again in a Moment for Another Set" });
        return;
      }
      // AN UNLIKELY NUMBER IS ASKED ABOUT, NEVER SAVED IN SILENCE.
      if (unlikelySet(spokenSet, bestFor(spokenSet.name)) && !(await sure(spokenSet, spokenSet.name))) return;
      setPhase("saving");
      const got: { done: SetLogged | null } = { done: null };
      const wrote = await attemptWrite(async () => { got.done = await logSpokenSet(spokenSet, { gym, library: lifts.library, today: todayISO() }); });
      setPhase("input");
      const done = got.done;
      if (!wrote) return;
      if (!done) { setError("Couldn't Log That Set · Open Training to Log It"); return; }
      haptics.confirm();
      countCapture();
      rememberSet({ text: t, set: spokenSet, logged: done, at: Date.now(), where: "capture" });
      CAPTURE_DRAFT.clear();
      setTextState("");
      onClose();
      showToast({
        // The set in the gym's own spelling ("405 lb × 5", as the set chip draws it), so the words are not re-cased.
        message: `Logged ${setWords(spokenSet, done.name)}${done.where === "quick" ? " to Quick Log" : ""}`,
        actionLabel: "Undo",
        onAction: () => { forgetSet(); void done.undo(); },
      });
      return;
    }
    // A CORRECTION EDITS THE RECEIPT ABOVE IT (Dave, 2026-10-27: "no, Josh Rudd" was saved as a second task). Right after a capture, a line
    // that rejects or restates the filing fixes that item and is never captured. If it cannot be read as a fix, it says so and saves
    // nothing; the same words sent a second time are a capture.
    const lastReceipt = saved.length > 0 ? saved[saved.length - 1] : undefined;
    const lead = lastReceipt && !lastReceipt.removed && unfixable.current !== t ? correctionLead(t) : null;
    if (lastReceipt && lead) {
      setPhase("saving");
      const pl = await peopleSvc.list().catch(() => []);
      const c = resolveCorrection(lead, pl.map((p) => ({ id: p.id, name: p.data.name, ...(p.data.aliases?.length ? { aliases: p.data.aliases } : {}) })));
      const got: { fixed: Fixed | null } = { fixed: null };
      const wrote = await attemptWrite(async () => { got.fixed = await applyCorrection(c, lastReceipt, { tasks, schedule }); });
      const f = got.fixed;
      setPhase("saved");
      if (!wrote) return;
      if (!f) { unfixable.current = t; setError("I couldn't tell what to fix · Send it again to save it"); return; }
      haptics.confirm();
      setPeople(capturePeople(pl));
      CAPTURE_DRAFT.clear();
      setTextState("");
      const chosen = f.entity.personId;
      const entity = { ...f.entity, ...(chosen ? { personChoices: [...new Set([...(lastReceipt.personChoices ?? []), chosen])] } : {}) };
      setSaved(saved.map((x) => (x.id === lastReceipt.id ? entity : x)));
      return;
    }
    unfixable.current = null;
    // Exact-text 7-day dedupe: a fact and a choice, never a silent block.
    if (!force) {
      const age = pasteSeenAge(t);
      if (age !== null) { setDupAge(age); return; }
    }
    setDupAge(null);
    setPhase("saving");
    const categories = await categoriesSvc.list().catch(() => []);
    setCats(categories);
    // UP-CORE-01: who and which project, read fresh with the categories so a
    // contact added a minute ago is matchable now.
    // Phase 0 D11: aliases ride along behind memory_v1, so "Mom" matches Linda.
    const ps = capturePeople(await peopleSvc.list().catch(() => []));
    const prs = (await projectsSvc.list().catch(() => [])).map((p) => ({ id: p.id, title: p.data.title }));
    setPeople(ps);
    setProjects(prs);
    // 2026-09-11: filled as each entity lands, so a save that fails on the
    // second line still shows the receipt and Undo for the first.
    const out: SavedEntity[] = [];
    // A full genome refuses a fact, and that refusal has a reason worth
    // stating: "Nothing to save in that" would be false, since the sentence
    // was read perfectly and there was simply nowhere to put it.
    let refused = false;
    // A line that read as a bill and was not filed: already in Money, what it
    // lacked, or that Money is unavailable. Said out loud, never a task.
    let billNote = "";
    const ok = await attemptWrite(() =>
      smartPasteSave(t, { ...deps(categories, { people: ps, projects: prs }), askKind, askClock, onFactRefused: () => { refused = true; }, onBillNote: (m) => { billNote = m; } }, out));
    if (out.length === 0) {
      // The middle dot, not a full stop: the short-copy law forbids a
      // sentence boundary in rendered copy, and this is the exact string
      // TodaySuggestions already says for the identical refusal.
      if (ok) setError(refused ? "The Brain Is Full · Prune It in What HAiGEN Knows" : billNote || "Nothing to save in that.");
      setPhase("input");
      return;
    }
    if (billNote) showToast({ message: billNote });
    haptics.confirm();
    countCapture();
    // ENTER SAVES, THE COMPOSER STAYS OPEN (rule 4): the receipt joins the
    // ones already on the sheet, the box empties and keeps the keyboard, and
    // the draft it held is spent.
    CAPTURE_DRAFT.clear();
    setTextState("");
    const all = [...saved, ...out];
    setSaved(all);
    setRecents(readRecentCaptures().filter((r) => !all.some((s) => s.id === r.id)));
    setPhase("saved");
  };

  const onUndo = async (s: SavedEntity) => {
    const ok = await attemptWrite(() => undoSaved(s, deps(cats)));
    if (!ok) return;
    dropCapture(s.id);
    setSaved(saved.map((x) => (x.id === s.id ? { ...x, removed: true } : x)));
  };

  // REDO re-reads the very line the capture came from, so what comes back is
  // what a fresh capture of it would be. The new receipt takes the old one's
  // place.
  const onRedo = async (s: Saved) => {
    const out: SavedEntity[] = [];
    const ok = await attemptWrite(() => smartPasteSave(s.raw ?? s.title, deps(cats), out));
    if (!ok || out.length === 0) return;
    haptics.confirm();
    setSaved((cur) => cur.flatMap((x) => (x.id === s.id ? out : [x])));
    setRecents((cur) => cur.filter((r) => !out.some((o) => o.id === r.id)));
  };

  // A Recent Captures row is only the log's receipt; clearing it leaves the
  // task, event or note it points at exactly where it is.
  const onForget = (id: string) => {
    dropCapture(id);
    setRecents((cur) => cur.filter((r) => r.id !== id));
  };

  // SHELL-F-02 (2026-09-05): a null from refileSaved is a REFUSAL by the
  // target lane (the Brain at its cap), and the original is untouched. It
  // used to be swallowed here, on top of the pipeline having already
  // deleted the original, so the chip did nothing and the task was gone.
  // Now the same honest line onFactCat says for the same refusal.
  const onKind = async (s: SavedEntity, kind: SavedEntity["kind"]) => {
    if (kind === s.kind) return;
    let next: SavedEntity | null = null;
    const ok = await attemptWrite(async () => { next = await refileSaved(s, kind, deps(cats)); });
    if (!ok) return;
    if (!next) {
      showToast({ error: kind !== "fact", message: kind === "fact" ? "The Brain Is Full · Prune It in What HAiGEN Knows" : WRITE_FAILED_MESSAGE });
      return;
    }
    dropCapture(s.id);
    setSaved(saved.map((x) => (x.id === s.id ? next! : x)));
  };

  // A CORRECTION, RECORDED (2026-08-24). Smart Paste read the text and chose
  // a category; changing it here is the user saying that choice was wrong.
  // That is the exact signal the learned-rules engine was built for and had
  // never been given: recordCorrection had zero callers, so no rule was ever
  // created and What JARVIS Learned could only ever be empty.
  //
  // RECORDING ONLY, by Dave's decision. Nothing calls resolve(), so no
  // capture is ever categorised by a rule. The page fills with what JARVIS
  // noticed so the rules can be judged before they are allowed to act.
  //
  // Three guards, all of them refusals:
  //   - only when the category actually CHANGED, so re-tapping the current
  //     chip is not evidence of anything
  //   - only when the text carries a proper noun (see rules/triggers.ts); a
  //     capture with no name in it teaches nothing
  //   - after the write succeeds, never before, because a correction that
  //     failed to save is not a correction
  const [kept, setKept] = useState<{ for: string; ruleId: string; words: string } | null>(null);
  const forgetKept = () => {
    const k = kept;
    if (!k || !rules) return;
    setKept(null);
    void rules.delete(k.ruleId).catch(() => { /* it is still listed under What It Remembers, where it can be taken away */ });
  };
  const onCat = async (s: SavedEntity, categoryId: string) => {
    const was = s.category;
    const ok = await attemptWrite(() => recategorizeSaved(s, categoryId, deps(cats)));
    if (!ok) return;
    setSaved(saved.map((x) => (x.id === s.id ? { ...x, category: categoryId } : x)));
    if (was === categoryId) return;
    // s.raw, not s.title: title has been through titleCase, which capitalises
    // every meaningful word, so the proper-noun heuristic run over it returns
    // the whole title. The apply side in smartPaste keys on raw too, and the
    // two must agree or no correction ever matches its own lookup.
    const trigger = s.raw ? aliasTrigger(s.raw) : null;
    if (!trigger || !rules) return;
    const to = cats.find((c) => c.id === categoryId)?.data.name ?? categoryId;
    // Never throws into the tap: learning is a side effect of the correction,
    // and a storage failure must not make the recategorise look like it lost.
    //
    // `to` here is a display name, used only in the evidence string. The
    // rule's stored `to` stays the real categoryId: smartPaste.ts's
    // categoryFromRule matches it against live category ids and writes it
    // straight onto a new capture's category field, so it has to stay a real
    // id. What JARVIS Learned resolves ids to names for display instead (B4,
    // 2026-09-04) rather than storing a name here and breaking that apply.
    //
    // A LABEL HE FIXES STICKS (W8, 1 January 2027: "corrections stick ... remembered as his standing rule, shown and editable, never silently
    // generalised beyond its scope"). The area he moves a capture to is the rule for that name from this first time, and he is told so on the
    // spot, with Undo and with where it lives. It answers only a capture that names the same thing; nothing else is touched by it.
    void rules.recordCorrection("alias", "capture.category", trigger, categoryId, `"${s.title}" moved to ${to}`, Date.now(), { thread, sticks: true })
      // Said on the receipt itself, under the line he just changed: this is a sheet, and a toast raised under an open sheet is painted behind it.
      .then((rule) => { if (rule) setKept({ for: s.id, ruleId: rule.id, words: `Remembered \u00b7 ${trigger} Goes to ${to}` }); })
      .catch(() => { /* the next identical correction re-observes it */ });
  };

  // S4-Q22 (2026-09-04): a fact's bucket is a guess the same way a task's
  // category is, but nothing on this receipt could change one -- the chip
  // row hid app categories for a fact (a strand does not use that
  // taxonomy) and offered no strand-category chips in their place. This is
  // that missing control. The cap is a real, expected outcome here (twelve
  // per bucket), not a write failure, so it gets its own honest line rather
  // than the generic "couldn't save" toast.
  // UP-CORE-01 (2026-09-05): TWO MARCOS. When more than one real contact
  // answers to the line, nothing is filed and the receipt asks, which is the
  // Uncertainty Protocol in one row of chips: JARVIS says what it is unsure
  // about and the person decides in one tap. Only a task carries a person,
  // so this never appears on an event or a note.
  // 2026-10-27: nobody is filed from a name in the words. An exact name is
  // offered as a chip; a tap attaches that person, a tap on the lit chip takes
  // them off again (Dave: "no way to take him off").
  const onPerson = async (s: SavedEntity, personId: string) => {
    if (s.kind !== "task") return;
    const next = personId === s.personId ? null : personId;
    const ok = await attemptWrite(() => tasks.setPerson(s.id, next));
    if (!ok) return;
    setSaved(saved.map((x) => {
      if (x.id !== s.id) return x;
      const { personId: _gone, ...rest } = x;
      return next ? { ...rest, personId: next } : rest;
    }));
  };

  const onFactCat = async (s: SavedEntity, category: StrandCategory) => {
    if (category === s.factCategory) return;
    let moved = false;
    const ok = await attemptWrite(async () => { moved = await recategorizeFact(s, category, deps(cats)); });
    if (!ok) return;
    if (!moved) { showToast({ message: "The Brain Is Full · Prune It in What HAiGEN Knows" }); return; }
    setSaved(saved.map((x) => (x.id === s.id ? { ...x, factCategory: category } : x)));
  };

  return createPortal(
    // SHELL-F-24 (2026-09-05): the scrim and Cancel used to close the sheet
    // mid-write. The save is a promise this sheet cannot abort, so the task
    // or event was created anyway, with no receipt, no toast and no undo: the
    // one capture in the app that could land invisibly. Neither exit is
    // offered while a save is in flight, exactly as the Capture button is
    // already disabled there. The wait is one write long.
    <div className="sheet-scrim" onClick={() => { if (phase !== "saving") onClose(); }}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">{saved.length === 0 || saved.every((x) => x.removed) ? "Quick Capture" : savedToastText("Saved", heldText(), pending())}</div></div>

        {/* THE BOX STAYS (the Logging Standard, rule 4, 2026-10-17). It used to give way to the receipt, so a second
            capture was Capture Another, then the box, then Capture: three taps between two thoughts. The box is on the
            sheet the whole time, focused and empty after each save, with the receipts under it, so Return, Return,
            Return captures three lines in a row. Return captures; Shift+Return is a new line. */}
        <div className="pad-x sheet-form">
            {(dict.status === "listening" || dict.status === "transcribing") && (
              <RecordingCard stream={dict.stream} startedAt={dict.startedAt} writing={dict.status === "transcribing"} onStop={() => dict.stop()} />
            )}
            <textarea
              ref={boxRef}
              className="input input-multiline"
              aria-label="Paste or Type"
              placeholder="Dinner with Marco Thursday 7:00 PM"
              value={text}
              enterKeyHint="send"
              onChange={(e) => { spokenBase.current = null; setText(e.target.value); setDupAge(null); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void capture(); } }}
              autoFocus
            />
            {/* ONE ROW OF THE FIELD'S OWN AIDS, DIRECTLY UNDER IT (Dave 2026-10-05, the review: Speak sat 6px under the field at
                x=41 while the field began at x=21, and Log the Decision and Remember This stood stacked under Cancel, 9px from
                the sheet's foot, hierarchy upside down: primary, cancel, then more options). Speak, and the two ways to file
                what he typed, are all the same kind of thing (a way to get the words in or to say where they go), so they are
                one wrapping row of the quiet capsule on the field's own column, and the sheet reads field, aids, Capture,
                Cancel.
                UP-MIND-26 (2026-09-05): the capture failure is at the moment of encoding, and every phone already has
                dictation on its keyboard. Speak points at it. Brain Manual v1 (2026-09-27): the filing doors open the one
                filing sheet (3 fields max) on top; the capture flow is untouched. */}
            <div className="msg-quiet-acts">
              <button
                type="button"
                className="quiet-action"
                aria-pressed={dict.supported ? dict.status === "listening" : undefined}
                onPointerDown={() => { if (dict.status === "idle" || dict.status === "error") dict.ready(); }}
                onClick={() => {
                  haptics.selection();
                  boxRef.current?.focus();
                  if (!dict.supported) { showToast({ message: DICTATION_HINT }); return; }
                  if (dict.status === "transcribing") return;
                  if (dict.status === "listening") dict.stop(); else dict.start();
                }}
              >{dict.status === "transcribing" ? "Writing It Down" : dict.status === "listening" ? "Listening" : "Speak"}</button>
              <button type="button" className="quiet-action" onClick={() => setSayOpen(true)}>What Can I Say?</button>
              {brain && <button className="quiet-action" onClick={() => setFilingMode("decision")}>Log the Decision</button>}
              {brain && <button className="quiet-action" onClick={() => setFilingMode("remember")}>Remember This</button>}
            </div>
            {/* UNDER THE AIDS, NOT ABOVE THEM: a row that appears and disappears as the line is typed must not move the Speak button
                under the thumb. Nothing read, nothing drawn. */}
            {liveLine.length > 0 && <div className="conn-meta live-read">{liveLine}</div>}
            {/* EVERY VOICE FAILURE HAS A WAY ON (the research, flow step 7): what happened, then Try Again (the kept clip goes again,
                or a new recording starts) and Type Instead. Never a dead end, never the sentence lost to a blinked network. */}
            {dict.status === "error" && dict.error && (
              <div className="rec-fail" role="alert">
                <div className="input-error">{dict.error}</div>
                <div className="msg-quiet-acts">
                  <button type="button" className="quiet-action" onClick={() => (dict.canRetry ? dict.retry() : dict.start())}>Try Again</button>
                  <button type="button" className="quiet-action" onClick={() => boxRef.current?.focus()}>Type Instead</button>
                </div>
              </div>
            )}
            {/* TRY SAYING (the research, section 3, item 3): three examples for this screen while the box is empty. A tap puts the
                words in the box to say or change; it saves nothing. */}
            {!text.trim() && saved.length === 0 && dict.status !== "listening" && dict.status !== "transcribing" && (
              <div className="say-try" role="group" aria-label="Try Saying">
                <div className="eyebrow">Try Saying</div>
                {chipsFor(screen).map((ex) => (
                  <button key={ex} type="button" className="say-try-row" onClick={() => { setText(ex); boxRef.current?.focus(); }}>{ex}</button>
                ))}
              </div>
            )}
            {error && <div className="input-error">{error}</div>}
            {dupAge !== null && (
              <div className="input-note">You captured this exact text {Math.max(1, Math.round(dupAge / 86400000))} {dupAge < 86400000 * 1.5 ? "day" : "days"} ago.</div>
            )}
        {saved.length > 0 && (
          <>
            <div className="capture-saved-list">
              {saved.map((s) => {
                if (s.removed) {
                  return (
                    <div key={s.id} className="capture-saved">
                      {/* The whole row is the door (Redo), as on every row with a control. */}
                      <div className="row" role="button" tabIndex={0} onClick={() => void onRedo(s)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void onRedo(s); } }}>
                        <KindGlyph kind={kindOf(s.kind)} />
                        <div className="row-stack">
                          <div className="conn-name">{s.title}</div>
                          <div className="facts"><span className="fact">Removed</span></div>
                        </div>
                        <button className="btn-sm" onClick={(e) => { e.stopPropagation(); void onRedo(s); }}>Redo</button>
                      </div>
                    </div>
                  );
                }
                // Two Marcos: the choice chips below name the person, lit
                // once one is picked, so the line does not say it again.
                const asking = s.kind === "task" && (s.personChoices?.length ?? 0) > 0;
                const facts = receiptFacts(s, {
                  person: asking ? undefined : people.find((p) => p.id === s.personId)?.name,
                  project: projects.find((p) => p.id === s.projectId)?.title,
                });
                return (
                  <div key={s.id} className="capture-saved">
                    {/* C-49: a fact's receipt opens the strand to correct it. */}
                    <div className="row" role={s.kind === "fact" && onOpen ? "button" : undefined} tabIndex={s.kind === "fact" && onOpen ? 0 : undefined}
                      onClick={s.kind === "fact" && onOpen ? () => { onOpen("fact", s.id); onClose(); } : undefined}>
                      <KindGlyph kind={kindOf(s.kind)} />
                      <div className="row-stack">
                        <div className="conn-name">{s.title}</div>
                        {/* A read with nothing past what the chips below say
                            shows no line at all. The receipt's job is to
                            show EVERY fact it read (the resolved date and
                            time above all), so its facts sit in the
                            wrapping, unclamped .conn-meta (components.css:
                            a meta line built of facts has no clamp), not
                            the one-line
                            .facts whose last fact gives way (2026-09-26, as
                            gym/UploadFlow's review row). The stylesheet
                            still draws the dots between them. */}
                        {facts.length > 0 && <div className="conn-meta">{facts}</div>}
                      </div>
                      <button className="btn-sm" onClick={() => void onUndo(s)}>Undo</button>
                    </div>
                    {/* SHELL-F-16 (2026-09-05): a wrapping row, because the
                        category chips below used to be cats.slice(0, 4) for
                        row width. Every template seeds six areas, so a capture
                        filed under the fifth or sixth showed no active chip
                        and could not be moved there from the receipt at all,
                        which also meant the learned-rules loop could never be
                        taught those areas. Same wrap the gym sheets use. */}
                    <div className="chip-row chip-wrap-row">
                      {/* SHELL-F-02: no Brain, no Fact chip. Offering a lane
                          that cannot take the record is a chip that can only
                          refuse. */}
                      {/* A bill lives in Money: no task, event, note or area
                          chip can move it out, so the one chip says where it
                          is, lit and inert (hard rule 1). */}
                      {s.kind === "bill" || s.kind === "expense" ? (
                        <div className="chip active" role="radio" aria-checked="true">In Money</div>
                      ) : KINDS.filter((k) => k !== "fact" || strands).map((k) => (
                        <div key={k} className={"chip" + (s.kind === k ? " active" : "")} role="radio" aria-checked={s.kind === k} tabIndex={0} onClick={() => void onKind(s, k)}>{KIND_LABEL[k]}</div>
                      ))}
                      {/* A strand does not use the app's category taxonomy, so
                          a fact's row gets its own six buckets here instead
                          (S4-Q22): the category is a guess same as any other
                          capture, and selfFact.ts has always said the receipt
                          lets it be changed. */}
                      {s.kind === "bill" || s.kind === "expense" ? null : s.kind === "fact"
                        ? FACT_CATEGORIES.map((c) => (
                            <div key={c} className={"chip" + (s.factCategory === c ? " active" : "")} role="radio" aria-checked={s.factCategory === c} tabIndex={0} onClick={() => void onFactCat(s, c)}>
                              {STRAND_CATEGORY_LABEL[c]}
                            </div>
                          ))
                        : cats.map((c) => (
                            <div key={c.id} className={"chip" + (s.category === c.id ? " active" : "")} role="radio" aria-checked={s.category === c.id} tabIndex={0} onClick={() => void onCat(s, c.id)}>
                              <span className={"cat-dot cat-bg-" + c.data.color} />
                              {c.data.name}
                            </div>
                          ))}
                    </div>
                    {/* UP-CORE-01: who, when the line named more than one real
                        contact. Nobody was filed; these chips are the ask. */}
                    {asking && (
                      <div className="chip-row chip-wrap-row">
                        {s.personChoices!.map((id) => {
                          const p = people.find((x) => x.id === id);
                          return p ? (
                            <div key={id} className={"chip" + (s.personId === id ? " active" : "")} role="checkbox" aria-checked={s.personId === id} tabIndex={0} onClick={() => void onPerson(s, id)}>
                              {p.name}
                            </div>
                          ) : null;
                        })}
                      </div>
                    )}
                    {/* W8: the fix he just made is his rule from now, said here with its way back. */}
                    {kept?.for === s.id && (
                      <SwipeAway id={"kept-rule:" + s.id} sign={kept.words} label="What It Remembered" onAway={() => setKept(null)} className="email-note quiet" role="status" data-kept-rule="">
                        <AlertWords text={kept.words} />
                        <button className="quiet-action" onClick={forgetKept}>Undo</button>
                      </SwipeAway>
                    )}
                  </div>
                );
              })}
            </div>

            {recents.length > 0 && (
              <>
                <div className="grp"><div className="eyebrow">Recent Captures</div></div>
                <div className="capture-recents">
                  {recents.map((r) => (
                    <div
                      key={r.id}
                      className="row"
                      role={onOpen ? "button" : undefined}
                      tabIndex={onOpen ? 0 : undefined}
                      // S6-Q35: "Recent Captures rows do nothing." A row is
                      // the receipt for something that already exists
                      // somewhere real (a task, an event, a note, a fact in
                      // the Brain) -- tapping it opens THAT, the same thing
                      // every other "recent" strip in the app already does.
                      // No onOpen (a caller that has not wired navigation
                      // yet) leaves the row exactly as inert as it was.
                      onClick={onOpen ? () => { onOpen(r.kind, r.id); onClose(); } : undefined}
                    >
                      <KindGlyph kind={kindOf(r.kind)} />
                      <div className="row-stack">
                        <div className="conn-name truncate">{r.title}</div>
                        {/* The kind is the row's one grey. When it was
                            captured is a neutral time, so it is small caps
                            (§AM F5), and the stylesheet draws the dot
                            between the two (F3). */}
                        <div className="facts"><span className="fact">{KIND_LABEL[r.kind]}</span><span className="fact date">{fmtRecent(r.ts)}</span></div>
                      </div>
                      {onOpen && <div className="chev" />}
                      <button type="button" className="conn-remove" aria-label={"Remove " + r.title + " from Recent Captures"}
                        onClick={(e) => { e.stopPropagation(); onForget(r.id); }}>
                        <X className="ic" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

          </>
        )}

            {/* ONE PRIMARY, FOR WHAT THE BOX HOLDS. Words in the box: Capture (or Save Anyway over a repeat). An empty box
                over receipts: Done, which closes and says what landed. Before anything is saved, Cancel is the way out and
                it spends the draft; the scrim keeps it. */}
            {asking ? (
              // ASK, DON'T GUESS (the speech box, 2026-10-31): two big buttons, one per reading, and nothing is saved until one is
              // tapped. The direct cure for an event filed as a note.
              <div className="sheet-actions ask-kind" role="group" aria-label="Which Is It">
                <div className="ask-kind-q">{asking.question}</div>
                {asking.choices.map((k, i) => (
                  <button key={k} type="button" className="btn btn-secondary btn-block" onClick={() => { const a = asking; setAsking(null); a.answer(i); }}>{k}</button>
                ))}
                <button type="button" className="btn btn-tertiary btn-block" onClick={() => { const a = asking; setAsking(null); a.answer(null); }}>Cancel</button>
              </div>
            ) : dict.status === "listening" ? null : (
            // While it records, Done Talking is the sheet's one filled red; Capture comes back with the words.
            <div className="sheet-actions">
              {text.trim() || dupAge !== null || saved.length === 0 ? (
                dupAge === null ? (
                  <button className="btn btn-primary btn-block" onClick={() => void capture()} disabled={!text.trim() || phase === "saving"}>
                    {phase === "saving" ? "Saving…" : workout ? "Log Sets" : intent?.kind === "question" ? "Ask HAiGEN" : intent?.kind === "set" ? "Log Set" : intent?.kind === "fix" ? "Fix Set" : "Capture"}
                  </button>
                ) : (
                  // B12: the sibling Capture button already disables while
                  // saving; this branch could still double-fire.
                  <button className="btn btn-primary btn-block" disabled={phase === "saving"} onClick={() => void capture(true)}>{phase === "saving" ? "Saving…" : "Save Anyway"}</button>
                )
              ) : (
                <button className="btn btn-primary btn-block" onClick={() => {
                  const kept = saved.filter((x) => !x.removed).length;
                  setSaved([]); onClose();
                  if (kept > 0) showToast({ message: savedToastText(kept === 1 ? "Saved" : `Saved ${kept} items`, heldText(undefined, kept), pending()) });
                }}>Done</button>
              )}
              {saved.length === 0 && (
                <button className="btn btn-secondary btn-block" onClick={() => { CAPTURE_DRAFT.clear(); setTextState(""); onClose(); }} disabled={phase === "saving"}>Cancel</button>
              )}
            </div>
            )}
          </div>
      </div>
      {sayOpen && <SaySheet onClose={() => setSayOpen(false)} onPick={(ex) => { setSayOpen(false); setText(ex); boxRef.current?.focus(); }} />}
      {filingMode && (
        <FilingSheet
          mode={filingMode}
          initialText=""
          source="plus-menu"
          onClose={() => setFilingMode(null)}
        />
      )}
    </div>,
    document.body,
  );
}
