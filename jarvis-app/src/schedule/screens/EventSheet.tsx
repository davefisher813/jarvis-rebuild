import WebAlertNote from "../../shared/WebAlertNote";
import { KindGlyph } from "../../shared/anatomy";
import CalendarReview from "./CalendarReview";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useState } from "react";
import { nudgeViewport } from "../../shared/viewport";
import type { ColorSlot } from "../../categories/types";
import { suggestFor, loadBlendMemory, blockKind, type Fit } from "../blend";
import type { SheetCategory, SheetProject } from "../../tasks/screens/TaskSheet";
import { sortPicks } from "../../shared/pickerSort";
import { listInAreas, keepIfTied, homeArea, projectAreas, useWhenAreasChange } from "../../shared/areaLinks";
import { notePick, recentPicks } from "../../shared/recentPicks";
import { titleCase } from "../../shared/casing";
import RowCtxAction from "../../shared/RowCtxAction";
import type { EventRecurrence } from "../types";
import { addMinutes, fmtTime, minToHHMM, addDays, minutesBetween } from "../calendar";
import type { TitleSuggestion } from "../memory";
import { DUR_CHOICES, durLabel } from "../durations";
import { catColor } from "../../shared/categories";
import { ordinal, untilError } from "../repeats";
import { nthWords, stepWords, weekdayOf } from "../../shared/rhythm";
import SheetBar from "../../shared/SheetBar";
import { NO_REMINDER, REMIND_OPTIONS, remindWord } from "../eventRemind";
import { BUFFER_CHOICES, TRAVEL_CHOICES, leaveByOf, travelFor, type TravelMemory } from "../leaveBy";
import Provenance from "../../shared/ProvenanceLine";
import type { Source } from "../../shared/provenance";
import HeadMenu from "../../shared/HeadMenu";
import { zoneOptions } from "../zonePick";
import { onPressKey } from "../../shared/pressable";
import { Tile, fieldDoor } from "../../shared/FormSheet";
import { Calendar, Clock, Tag, Hourglass, Shuffle, Timer, Link2, FileText, User, Plus, FolderKanban, Brain, ArrowUp } from "../../shared/icons";
import { CalendarGlyph, ClockGlyph, RepeatGlyph, PinGlyph, BarbellGlyph, BellGlyph } from "../../shared/glyphs";
import { spanLabel } from "../../shared/duration";
import { draftStore } from "../../shared/draftStore";
import { useDeleteEventAsk, deleteGoes } from "../DeleteEventSheet";

export type { SheetCategory };

// "13:45" -> 825. This file had three inline copies of it.
const toMin = (hhmm: string): number => {
  const p = hhmm.split(":");
  return Number(p[0] ?? 0) * 60 + Number(p[1] ?? 0);
};

// Move chips (Dave 2026-08-07: "moving stuff around... feels like work. I want
// it to be something people want to tap"). Adjusting WHEN something happens
// should not mean opening a time picker and dialling. These shift start and
// end together, so length stays the job of the duration chips below and one
// control never quietly does two things.
// One strip of four equal segments, Title Case, with the real minus sign (2026-10-05 review: "-30m" in lowercase
// units wrapped 3 + 2 beside a Tomorrow chip that moves the DAY, a different kind of move).
const NUDGES: [number, string][] = [[-30, "\u221230 Min"], [-15, "\u221215 Min"], [15, "+15 Min"], [30, "+30 Min"]];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// UP-CORE-11: the weekday chips. One letter each is the phone convention and
// the only thing that fits seven across; the aria-label carries the real name.
const DOW_LABELS = ["S", "M", "T", "W", "T", "F", "S"];
const DOW_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dateWord = (iso: string) => { const d = new Date(iso + "T00:00:00"); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };
const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "Mon, Oct 5": the date as a value, never the browser's 10/05/2026. */
const dayWord = (iso: string) => { const d = new Date(iso + "T00:00:00"); return `${DAYS_SHORT[d.getDay()]}, ${dateWord(iso)}`; };
const todayIso = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; };
/** "11:00 AM" from "11:00". */
const clockWord = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };

// A DATE OR A TIME AS A VALUE THAT OPENS THE PICKER (2026-10-05 review: the raw
// native "10/05/2026" with its black calendar glyph, and the clock glyphs, sat
// mid-row at three different x positions). The value is drawn by us, right
// aligned with every other value in the card; the real input rides over it,
// transparent, so a tap still opens the system picker and the field is still
// the thing a screen reader and a test reach.
function PickValue({ kind, value, onChange, ariaLabel, invalid = false }: {
  kind: "date" | "time"; value: string; onChange: (v: string) => void; ariaLabel: string; invalid?: boolean;
}) {
  const text = !value ? (kind === "date" ? "Pick a Date" : "Set a Time") : kind === "date" ? dayWord(value) : clockWord(value);
  return (
    <span className={"xs-pick" + (invalid ? " xs-pick-bad" : "") + (value ? "" : " xs-pick-off")}>
      <span className="xs-pick-v" aria-hidden="true">{text}</span>
      <input type={kind} className="xs-pick-in" aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}
/** What a change to a repeating event reaches (fine:79). */
export type EventScope = "this" | "future" | "series";
export const SCOPE_WORD: Record<EventScope, string> = { this: "This Event", future: "This and Future", series: "All Events" };
export interface EventDraft {
  // fine:53: minutes before it starts, -1 for none, null for the usual reminders.
  remindMin?: number | null;
  title: string;
  date: string;
  start: string;
  end: string;
  category: string;
  location: string;
  recurrence: EventRecurrence;
  // fine:37: the zone the event happens in, "" for his own clock. The time on the sheet is always his own clock's.
  zone?: string;
  // N3: the last day the series runs, inclusive. "" means forever, which is
  // what every repeat used to be.
  until?: string;
  taskIds?: string[]; // attached tasks (Session 4 connections)
  // UP-CORE-11: the weekdays a weekly series runs on (0=Sun..6=Sat), and
  // every-other-week. Absent days means the event's own weekday.
  days?: number[];
  interval?: number;
  /** The first Monday of the month (26 December 2026). */
  nth?: number[];
  // UP-CORE-10: Google's guest list, shown but never written here.
  attendees?: { email: string; name?: string }[];
  // LEAVE BY (UP-CORE-07, 2026-09-05): minutes to get there, and the slack
  // on top. Null means not set, which is most events.
  travelMin?: number | null;
  bufferMin?: number | null;
  // UP-CORE-10 (2026-09-05): the meeting link and the description. Editable
  // for a hand-made event too, not only an imported one.
  url?: string;
  notes?: string;
  // The Forget row: stop remembering this place's travel time. Set only by
  // that row, so an ordinary save never erases the memory.
  forgetTravel?: boolean;
  // WHAT THIS EVENT IS FOR (Dave's pass-off, 2026-09-26: "no way to attach
  // a project"). The project, by id, as a task's sheet files it. "" clears,
  // like every other id on this draft. No goal row here: a project carries
  // its own goal, and the event sheet had no goal row to fix.
  projectId?: string;
  // WHO IT IS WITH (Dave, 2026-10-27: the Edit Event screen "has no Person
  // field at all", so a wrong person could not be taken off). The contact, by
  // id, as a task's sheet files it. "" clears.
  personId?: string;
  // THE TRAINING DOOR (D4-C): this block opens the gym. By the athlete's own
  // hand only -- the sheet never guesses from the title.
  gym?: boolean;
}

// A task the sheet can attach or show attached: open tasks plus any already
// attached (which may be done). Provided by the caller.
export interface AttachableTask {
  id: string;
  text: string;
  category: string;
  done: boolean;
}

// Bottom sheet to create or edit an event. Save calls existing ScheduleService
// methods; presentational + local form state only.
// A DRAFT THAT SURVIVES THE APP (the Logging Standard, rule 8, 2026-10-17): a
// new event's title is written on every keystroke and spent by the save that
// used it or by an explicit Cancel; the scrim keeps it (shared/draftStore.ts).
const EVENT_DRAFT = draftStore("jarvis.event.draft.v1");

export default function EventSheet({
  mode,
  initial,
  categories,
  checkConflict,
  conflictLine,
  suggestSlot,
  onSave,
  onDelete,
  onDuplicate,
  onLogDecision,
  onMoveToAnytime,
  onCancel,
  suggestTitles,
  suggestLocations,
  attachTasks,
  onToggleTask,
  onBlend,
  source,
  openSourceFor,
  travelMemory,
  knownPeople = [],
  onOpenPerson,
  onAddPerson,
  projects = [],
  people = [],
  noScope = false,
}: {
  mode: "new" | "edit";
  initial?: Partial<EventDraft>;
  categories: SheetCategory[];
  checkConflict?: (date: string, start: string, end: string) => boolean;
  // The line naming WHAT the time lands on ("Overlaps Breakfast 9:30 to 10:00
  // AM"), events and routine blocks both. Wins over the bare fact above.
  conflictLine?: (date: string, start: string, end: string) => string | null;
  suggestSlot?: (date: string) => string;
  // Resolves false when the host asked about a time conflict and the person
  // backed out: the sheet un-latches and stays open for another try.
  onSave: (draft: EventDraft, scope?: EventScope) => void | boolean | Promise<void | boolean>;
  onDelete?: (scope?: EventScope) => void;
  // E2: copy this event as a new one-off on the same day.
  onDuplicate?: () => void;
  // Brain Manual v1 "Log the Decision": files a decision linked to this
  // event. Optional -- the flow owns the sheet and the write.
  onLogDecision?: () => void;
  onMoveToAnytime?: () => void;
  onCancel: () => void;
  // Memory layer (Session 3): past events offered whole while typing a title,
  // and locations typed before. Derived by the caller; presentational here.
  suggestTitles?: (typed: string) => TitleSuggestion[];
  suggestLocations?: (title: string) => string[];
  // Connections (Session 4): tasks this event can hold. Checking an attached
  // task completes it everywhere; the caller owns persistence.
  attachTasks?: AttachableTask[];
  onToggleTask?: (id: string) => void;
  // Every blend he actually makes is a vote that this category belongs in
  // this kind of block. The caller persists the vote.
  onBlend?: (kind: ReturnType<typeof blockKind>, categoryId: string) => void;
  // UP-CORE-05 (2026-09-05): where this event came from, when the app made
  // it. A fact line only, never editable (editing coverage map, refusals),
  // and a button when the flow has a route to the source.
  source?: Source;
  openSourceFor?: (source: Source) => (() => void) | undefined;
  // UP-CORE-07: the travel times already typed, keyed by place. Used to
  // prefill this sheet the second time a place is used, and to know whether
  // there is anything to forget.
  travelMemory?: TravelMemory;
  // UP-CORE-10: the contacts, for matching a guest by email; the door to
  // that person's card; and the one-tap add for a guest who is not in
  // Contacts yet. All optional: without them the guest list is a fact.
  knownPeople?: { id: string; name: string; email?: string }[];
  onOpenPerson?: (personId: string) => void;
  onAddPerson?: (a: { email: string; name?: string }) => void;
  // THE PROJECT PICKER (Dave's pass-off, 2026-09-26). The same shape the
  // task sheet takes; without it the row does not render, so a caller that
  // cannot save it never shows a control that would lie.
  projects?: SheetProject[];
  // THE PERSON PICKER (2026-10-27): the task sheet's, on the event. The areas
  // each contact belongs to ride along so the Area narrows the list. Without
  // it the row does not render.
  people?: { id: string; name: string; areas?: string[] }[];
  // Hides Apply To (2026-10-04). A staged import row is not a stored series:
  // there is no other occurrence to apply a choice to, so the row asked a
  // question the save never read.
  noScope?: boolean;
}) {
  // The band under this sheet is re-read on open (viewport.ts, 2026-09-26).
  useEffect(() => { nudgeViewport(); }, []);
  const [taskIds, setTaskIds] = useState<string[]>(initial?.taskIds ?? []);
  // A new sheet reopens on the draft the last one was killed with; a title the
  // caller hands in wins only when there is no draft (the typing is his).
  const [title, setTitleState] = useState(() => (mode === "new" ? EVENT_DRAFT.read() : "") || initial?.title || "");
  const setTitle = (v: string) => { setTitleState(v); if (mode === "new") EVENT_DRAFT.write(v); };
  const [date, setDate] = useState(initial?.date ?? "");
  const [start, setStart] = useState(initial?.start ?? "09:00");
  const [end, setEnd] = useState(initial?.end ?? addMinutes(initial?.start ?? "09:00", 60));
  const [category, setCategory] = useState(initial?.category ?? categories[0]?.id ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [projectId, setProjectId] = useState(initial?.projectId ?? "");
  const [personId, setPersonId] = useState(initial?.personId ?? "");
  // A project already knows its area, so picking one answers the Area row
  // (the task sheet's rule: only a blank is filled). The area on an event is
  // never blank (it defaults to the first), so until somebody chooses one it
  // is not an Area in force: the Project menu lists everything, and a pick
  // brings its own Area in. A record being edited, or a new event opened
  // into an area, has chosen (Dave 2026-10-22, shared/areaLinks).
  const [areaSet, setAreaSet] = useState(mode === "edit" || initial?.category !== undefined);
  const changeArea = (id: string) => { setCategory(id); setAreaSet(true); };
  const pickProject = (id: string) => {
    setProjectId(id);
    const p = projects.find((x) => x.id === id);
    if (p?.category && !areaSet) changeArea(p.category);
  };
  // The reverse rule for a person (shared/areaLinks): a pick brings its own area in only while none is chosen. None is always allowed.
  const pickPerson = (id: string) => {
    setPersonId(id);
    const home = id ? homeArea(people.find((x) => x.id === id)?.areas, categories.map((c) => c.id)) : undefined;
    if (home && !areaSet) changeArea(home);
  };
  // The Area in force, for the linked menus; and rule 3, a change of it sends a project that no longer fits back to None (never on open).
  const chosenAreas = areaSet && category ? [category] : [];
  useWhenAreasChange(chosenAreas, (chosen) => {
    const next = keepIfTied(projectId, projects, (p) => projectAreas(p.category), chosen);
    if (next !== projectId) setProjectId(next);
    const nextPerson = keepIfTied(personId, people, (p) => p.areas, chosen);
    if (nextPerson !== personId) setPersonId(nextPerson);
  });
  const areaNameOf = (id: string | undefined) => (id ? categories.find((c) => c.id === id)?.name ?? "" : "");
  const areaDotOf = (id: string | undefined) => (id ? categories.find((c) => c.id === id)?.color : undefined);
  // His titles are SHOWN in Title Case (Dave's pass-off, 2026-09-26). Each
  // option wears its area's dot (the lead, 2026-09-26: the Projects menu
  // shows each project's area dot and keeps area-then-name order with
  // search), so the order reads as grouping.
  const projectOptions = sortPicks(listInAreas(projects, (p) => projectAreas(p.category), chosenAreas, projectId).map((p) => ({ id: p.id, title: p.title, area: areaNameOf(p.category), dot: areaDotOf(p.category) })), projectId, recentPicks("project"))
    .map((p) => ({ value: p.id, label: titleCase(p.title), ...(p.dot ? { dot: p.dot as string } : {}) }));
  const projectWord = titleCase(projects.find((p) => p.id === projectId)?.title ?? "None");
  const personsHere = listInAreas(people, (p) => p.areas, chosenAreas, personId);
  const personWord = people.find((p) => p.id === personId)?.name ?? "None";
  const [recurrence, setRecurrence] = useState<EventRecurrence>(initial?.recurrence ?? "none");
  const [gym, setGym] = useState(!!initial?.gym);
  // UP-CORE-07 (2026-09-05): how long it takes to get there. Typed once per
  // place and offered every time after (travelMemory), never guessed.
  const [travelMin, setTravelMin] = useState<number | null>(initial?.travelMin ?? null);
  const [bufferMin, setBufferMin] = useState<number | null>(initial?.bufferMin ?? null);
  const [forgetTravel, setForgetTravel] = useState(false);
  const [travelCustom, setTravelCustom] = useState(false);
  // UP-CORE-10: the video link and the agenda.
  // UP-CORE-11 (2026-09-05): the weekdays a weekly series runs on, and
  // whether it runs every week or every other.
  const [days, setDays] = useState<number[]>(initial?.days ?? []);
  const [interval, setInterval] = useState<number>(Math.max(1, initial?.interval ?? 1));
  const [nth, setNth] = useState<number[]>(initial?.nth ?? []);
  // Every 6 weeks turned monthly is every month: what was counted belonged to the repeat it was said about.
  const pickRepeat = (v: EventRecurrence) => { setRecurrence(v); const back = v === initial?.recurrence; setInterval(back ? Math.max(1, initial?.interval ?? 1) : 1); setNth(back ? initial?.nth ?? [] : []); };
  const [url, setUrl] = useState(initial?.url ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [remindMin, setRemindMin] = useState<number | null>(initial?.remindMin ?? null);
  const [zone, setZone] = useState(initial?.zone ?? "");
  const zones = useMemo(() => zoneOptions(initial?.zone ?? ""), [initial?.zone]);
  const [until, setUntil] = useState(initial?.until ?? "");
  const untilBad = recurrence !== "none" ? untilError(date, until) : null;
  const [scope, setScope] = useState<EventScope>("series");
  const { askDelete, deleteSheet } = useDeleteEventAsk();
  const [err, setErr] = useState(false);
  // B12's fix (MoneyFlow's Account/Payday sheets), generalized: Save creates
  // an event, so two taps created two. The first valid tap latches.
  const [saving, setSaving] = useState(false);

  // Keep end sensible: when start moves past end, push end to start + 1h.
  const onStart = (v: string) => {
    setStart(v);
    if (!end || end <= v) setEnd(addMinutes(v, 60));
    if (err) setErr(false);
  };

  const endInvalid = !!end && end <= start;
  const conflictText = conflictLine?.(date, start, end) ?? null;
  const conflict = conflictText !== null || (checkConflict?.(date, start, end) ?? false);

  const recurringEdit = mode === "edit" && recurrence !== "none" && !noScope;

  const guestTap = (a: { email: string; name?: string }, knownId: string | undefined) => {
    if (knownId && onOpenPerson) onOpenPerson(knownId);
    else if (!knownId && onAddPerson) onAddPerson(a);
  };

  const [review, setReview] = useState(false);
  const save = (confirmed = false) => {
    // SCHED-F-11 (2026-09-05): untilBad was display only. "Ends before it
    // starts" showed in red and Save closed the sheet anyway, with the
    // service quietly dropping the end date, so the series stayed endless
    // and nothing said so. The error the sheet is already showing now stops
    // the save, like every other one here does.
    if (!title.trim() || !date || !start || endInvalid || untilBad) {
      setErr(true);
      return;
    }
    if (saving) return;
    if (!confirmed || !review) { setReview(true); return; }
    setSaving(true);
    const draft = {
      title: title.trim(), date, start, end, category, location: location.trim(),
      recurrence, until: recurrence === "none" ? "" : until,
      taskIds: recurrence === "none" ? taskIds : [], gym,
      // No place, no travel: minutes to nowhere is a number with nothing
      // behind it, and the service refuses it anyway. Absent rather than
      // null when unset, so a draft for an event with no travel time is the
      // same object it has always been.
      // Weekday sets and the cadence belong to a weekly series alone.
      ...(recurrence === "weekly" && days.length ? { days } : {}),
      ...(recurrence !== "none" && interval > 1 ? { interval } : {}),
      ...(recurrence === "monthly" && nth.length ? { nth } : {}),
      ...(url.trim() ? { url: url.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(place && travelMin !== null ? { travelMin } : {}),
      ...(place && travelMin !== null && bufferMin !== null ? { bufferMin } : {}),
      ...(remindMin !== null ? { remindMin } : {}),
      // Only when it was set or is being taken off: an event that never had one is written exactly as before.
      ...(zone || initial?.zone ? { zone } : {}),
      ...(forgetTravel ? { forgetTravel: true } : {}),
      // The link rides only where its row rendered (sheetFields law: a
      // hidden row must not write its empty default over a real value).
      ...(projects.length > 0 ? { projectId } : {}),
      ...(people.length > 0 ? { personId } : {}),
    };
    if (projects.length > 0 && projectId) notePick("project", projectId);
    const done = recurringEdit ? onSave(draft, scope) : onSave(draft);
    void Promise.resolve(done).then((v) => {
      if (v === false) { setSaving(false); setReview(false); return; }
      if (mode === "new") EVENT_DRAFT.clear();
    });
  };
  // Cancel is the explicit discard, so it spends the draft; the scrim keeps it.
  const cancel = () => { if (mode === "new") EVENT_DRAFT.clear(); onCancel(); };

  // Attachments: only non-recurring events hold tasks (links live on the event
  // and die with it; a whole series sharing one link list is a footgun).
  const canAttach = recurrence === "none" && !!attachTasks;
  const byId = new Map((attachTasks ?? []).map((t) => [t.id, t] as const));
  const attached = canAttach ? taskIds.map((id) => byId.get(id)).filter((t): t is AttachableTask => !!t) : [];
  // BLENDING (2026-08-21). This used to be the first four undone tasks in
  // whatever order the list happened to be in, which is the same as random.
  // Now it is ranked by how well the task fits THIS block, each with the one
  // reason it is being offered, and a task that must not go here (answering
  // email while driving) is not offered at all.
  const blendMem = canAttach ? loadBlendMemory() : {};
  const offers: Fit[] = canAttach
    ? suggestFor({ title, location, category, taskIds }, attachTasks ?? [], blendMem, 4)
    : [];
  // The reason is said per row only when the rows differ: "Same Area" under every one of four rows is the
  // section head's own claim, said four times (2026-10-05 review).
  const sameWhy = offers.length > 1 && offers.every((o) => o.why === offers[0]!.why);
  // Anything left over, so a deliberate attach is never blocked by the
  // ranking having an opinion.
  //
  // RANDOM TASKS IN AN EVENT MODAL (Dave 2026-09-09, photographing a New Event
  // in Family offering "Add api $" and "Find a better way to integrate
  // decisions"). This took the first four open tasks in the app, in whatever
  // order the list arrived in, with no relationship to the event being made.
  // `offers` above is the ranked half and earns its rows: every one carries the
  // reason it is being offered. This half carried none, so four rows of noise
  // sat under four rows of reasoning and looked like the same list.
  //
  // Scoped to the event's own AREA, which is the one relationship a
  // half-written event reliably has: a Family event offers Family tasks, and
  // an event with no area yet offers nothing rather than guessing. That is the
  // difference between a shortcut and a slot machine.
  const rest = canAttach && category
    ? (attachTasks ?? [])
      .filter((t) => !t.done && t.category === category && !taskIds.includes(t.id) && !offers.some((o) => o.task.id === t.id))
      .slice(0, 4)
    : [];

  const slot = (c: SheetCategory): ColorSlot => c.color;
  const reps: [EventRecurrence, string][] = [["none", "None"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"]];
  // Nothing picked shows the event's own weekday lit, because that is the
  // day it will run on: the chips state the truth rather than looking empty.
  const anchorDay = date ? new Date(date + "T00:00:00").getDay() : new Date().getDay();
  const pickedDays = days.length ? days : [anchorDay];

  // Memory: only offer on a new event, and stop once a suggestion was applied
  // or the title exactly matches (nothing left to fill).
  const [memUsed, setMemUsed] = useState(false);
  const titleSugs = mode === "new" && !memUsed && suggestTitles ? suggestTitles(title) : [];
  const locSugs = !location && suggestLocations ? suggestLocations(title) : [];
  // UP-CORE-07: the place as it will be stored, what was typed for it last
  // time, and the number this all exists to produce.
  const place = location.trim();
  const remembered = travelFor(travelMemory, place);
  const leaveBy = leaveByOf({ start, travelMin: travelMin ?? undefined, bufferMin: bufferMin ?? undefined });
  const applySug = (s: TitleSuggestion) => {
    setMemUsed(true);
    setTitle(s.title);
    setStart(s.start);
    setEnd(addMinutes(s.start, s.durationMin));
    if (s.location) setLocation(s.location);
    if (categories.some((c) => c.id === s.category)) changeArea(s.category);
    if (err) setErr(false);
  };
  // A suggestion's two facts, drawn apart (§AM F2/F3): the start is a
  // neutral time, so small caps; the length is a number, so it steps up to
  // white. The dot between them is the stylesheet's, never the string's.
  const sugLen = (min: number) => spanLabel(min);

  const durNow = end && toMin(end) > toMin(start) ? toMin(end) - toMin(start) : 0;
  const durOptions = DUR_CHOICES.map((m) => ({ value: String(m), label: durLabel(m) }));
  const durValue = DUR_CHOICES.includes(durNow) ? String(durNow) : "custom";
  const durWord = durNow > 0 ? durLabel(durNow) : "None";

  // THE EVENT SHEET ON THE SHEET BAR (the form sheets, 2026-09-02, after the
  // task sheet's picks "The sheet bar and grouped rows" and "A menu drops
  // from the value"). EVENT: the title as the row, with the memory's
  // suggestions as rows under it. WHEN: the date, the start and the end
  // typed at the right of their labels, the length as a value that opens
  // the dropdown, the Move chips as a strip. REPEAT: the repeat and, while
  // it repeats, Until and the date; Apply To on a recurring edit. WHERE:
  // the area and the place. TASKS: what is attached, what fits, and the
  // rest. TRAINING: the door as a switch. The actions are the last group.
  return createPortal(
    <div className="sheet-scrim" onClick={onCancel}>
      <div className="card xs form-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        {review ? <CalendarReview label={[title.trim(), date, start + (end ? " – " + end : ""), location, recurrence !== "none" && recurrence, recurringEdit && SCOPE_WORD[scope]].filter(Boolean).join(" · ")}
          before={mode === "edit" ? [initial?.date,initial?.start,initial?.end].filter(Boolean).join(" · ") : undefined}
          busy={saving} confirm={() => save(true)} cancel={() => {
            if (initial?.date) setDate(initial.date);
            setStart(initial?.start ?? "09:00"); setEnd(initial?.end ?? addMinutes(initial?.start ?? "09:00",60)); setReview(false);
          }} /> : <SheetBar title={mode === "new" ? "New Event" : "Edit Event"} onCancel={cancel} onSave={() => save()} saveLabel="Review" />}
        <div className="sheet-form" hidden={review} {...(review ? { inert: "" } : {})}>
          {source && <div className="pad-x"><Provenance source={source} {...(openSourceFor ? { onOpen: openSourceFor(source) } : {})} /></div>}
          <div className="grp xs-grp"><div className="eyebrow">Event</div></div>
          <div className="pad-x"><div className="card xs-group">
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="sky"><CalendarGlyph /></Tile>
              <input
                className={"xs-input" + (err && !title.trim() ? " input-error" : "")}
                placeholder="What's Happening?"
                aria-label="Event title"
                value={title}
                /* A new event opens on its title, keyboard up (the Logging Standard, 2026-10-17); an edit opens quiet. */
                autoFocus={mode === "new"}
                data-autofocus={mode === "new" || undefined}
                enterKeyHint="done"
                onChange={(e) => { setTitle(e.target.value); if (err) setErr(false); }}
                /* ENTER SAVES (the Logging Standard, rule 4, 2026-10-17): a sheet whose other fields have their defaults is one
                   Return from saved; one that is missing a date or a start says so, exactly as the Save tap does. */
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
              />
            </div>
            {/* Memory: past events offered whole while typing, as rows under
                the name, the exercise sheet's library form. */}
            {titleSugs.map((s) => {
              const t = fmtTime(s.start);
              return (
                <div key={s.title} className="row xs-row" role="button" tabIndex={0} onClick={() => applySug(s)}>
                  <span className={"cat-dot cat-bg-" + catColor(s.category)} />
                  <div className="row-grow">
                    <div className="conn-name">{s.title}</div>
                    <div className="facts"><span className="fact date">{t.time} {t.ap}</span><span className="fact"><b>{sugLen(s.durationMin)}</b></span></div>
                  </div>
                </div>
              );
            })}
          </div></div>

          <div className="grp xs-grp"><div className="eyebrow">When</div></div>
          <div className="pad-x"><div className="card xs-group">
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="orange"><Calendar className="ic" /></Tile>
              <div className="conn-name">Date</div>
              {/* Tomorrow is a move of the DAY, so it lives on the Date row, not among the minute nudges, and only
                  while the event is on today (the moment it is wanted). */}
              <RowCtxAction when={!!date && (date === todayIso() || date === addDays(todayIso(), 1))} label="Today" selected={date === todayIso()} onAct={() => { setDate(todayIso()); if (err) setErr(false); }} />
              <RowCtxAction when={!!date && (date === todayIso() || date === addDays(todayIso(), 1))} label="Tomorrow" selected={date === addDays(todayIso(), 1)} onAct={() => { setDate(addDays(todayIso(), 1)); if (err) setErr(false); }} />
              <PickValue kind="date" ariaLabel="Date" value={date} invalid={err && !date}
                onChange={(v) => { setDate(v); if (err) setErr(false); }} />
            </div>
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="green"><ClockGlyph /></Tile>
              <div className="conn-name">Start</div>
              <PickValue kind="time" ariaLabel="Start" value={start} onChange={onStart} />
            </div>
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="teal"><ClockGlyph /></Tile>
              <div className="conn-name">End</div>
              <PickValue kind="time" ariaLabel="End" value={end} invalid={endInvalid}
                onChange={(v) => { setEnd(v); if (err) setErr(false); }} />
            </div>
            {/* THE SHARED LIST (2026-08-24): one set of lengths for the day
                row, the plan sheet and this sheet (schedule/durations.ts). */}
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="blue"><Hourglass className="ic" /></Tile>
              <div className="conn-name">Length</div>
              <HeadMenu variant="value" ariaLabel="Length" value={durValue} label={durWord} off={durNow === 0}
                options={durOptions} onPick={(v) => { setEnd(addMinutes(start, Number(v))); if (err) setErr(false); }} />
            </div>
            {/* Move chips (Dave 2026-08-07: "moving stuff around... feels
                like work. I want it to be something people want to tap").
                These shift start and end together, so length stays the
                job of the row above and one control never does two things. */}
            {/* row-tap: chip strip, each chip its own pick; the strip is not an item */}
            <div className="row xs-strip">
              <div className="segmented xs-nudge" role="group" aria-label="Move the event">
                {NUDGES.map(([mins, label]) => {
                  const nextStart = toMin(start) + mins;
                  // Refuse rather than clamp. addMinutes clamps at midnight,
                  // which would pin start or end and silently change the
                  // duration: a "move" control that resizes the event is a
                  // bug, not a nudge.
                  const blocked = nextStart < 0 || nextStart + durNow > 24 * 60 - 1;
                  return (
                    <div
                      key={mins}
                      className={"seg" + (blocked ? " seg-off" : "")}
                      role="button"
                      tabIndex={blocked ? -1 : 0}
                      aria-disabled={blocked}
                      onClick={() => {
                        if (blocked) return;
                        setStart(minToHHMM(nextStart));
                        if (end) setEnd(minToHHMM(nextStart + durNow));
                        if (err) setErr(false);
                      }}
                      onKeyDown={onPressKey(() => {
                        if (blocked) return;
                        setStart(minToHHMM(nextStart));
                        if (end) setEnd(minToHHMM(nextStart + durNow));
                        if (err) setErr(false);
                      })}
                    >
                      {label}
                    </div>
                  );
                })}
              </div>
            </div>
            {/* ITS OWN REMINDER (fine:53, Dave, 22 December 2026: "Choose per event"). Usual is what every event gets from Settings. */}
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="purple"><BellGlyph /></Tile>
              <div className="conn-name">Reminder</div>
              <HeadMenu variant="value" ariaLabel="Reminder" value={remindMin === null ? "" : String(remindMin)} label={remindWord(remindMin)} off={remindMin === null}
                options={REMIND_OPTIONS} onPick={(v) => setRemindMin(v === "" ? null : Number(v))} />
            </div>
          </div></div>
          <WebAlertNote when={remindMin !== null && remindMin !== NO_REMINDER} />
          {endInvalid && <div className="input-error xs-error">End must be after start</div>}
          {err && !endInvalid && <div className="input-error xs-error">Needs Title · Date · Start</div>}
          {conflict && !endInvalid && (
            <div className="input-hint xs-note">
              <span className="fact warn">{conflictText ?? "Overlaps Another Event"}</span>
              {suggestSlot && (
                <button type="button" className="note-fix" onClick={() => {
                  const dur = durNow || 60;
                  const next = suggestSlot(date);
                  setStart(next); setEnd(addMinutes(next, dur)); if (err) setErr(false);
                }}>Use Next Free Slot</button>
              )}
            </div>
          )}

          <div className="grp xs-grp"><div className="eyebrow">Repeat</div></div>
          <div className="pad-x"><div className="card xs-group">
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="purple"><RepeatGlyph /></Tile>
              <div className="conn-name">Repeat</div>
              <HeadMenu variant="value" ariaLabel="Repeat" value={recurrence} off={recurrence === "none"}
                options={reps.map(([val, label]) => ({ value: val, label }))} onPick={(v) => pickRepeat(v as EventRecurrence)} />
            </div>
            {/* UP-CORE-11 (2026-09-05) · WHICH DAYS. Bio Monday and Wednesday,
                practice Tuesday and Thursday: none of that could be said, so
                a timetable was entered as four separate events or as one
                that lied. One event, the days it actually runs. Picking
                none means the day the event itself is on, which is what
                weekly has always meant. */}
            {recurrence === "weekly" && (
              /* row-tap: seven day chips, each its own toggle; the row has no single field to hand a tap to */
              <div className="row xs-row">
                <Tile tone="green"><Calendar className="ic" /></Tile>
                <div className="row-grow">
                  <div className="conn-name">On</div>
                  <div className="chip-row chip-wrap-row">
                    {DOW_LABELS.map((label, n) => (
                      <div
                        key={n}
                        className={"chip" + (pickedDays.includes(n) ? " active" : "")}
                        role="checkbox"
                        aria-checked={pickedDays.includes(n)}
                        aria-label={DOW_FULL[n]}
                        tabIndex={0}
                        onClick={() => setDays((cur) => (cur.includes(n) ? cur.filter((d) => d !== n) : [...cur, n].sort((a, b) => a - b)))}
                      >{label}</div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {/* Said to the chat, "every 6 weeks" and "the first Monday of the month" are shown here as they are, and kept by a Save. */}
            {(recurrence === "weekly" || (recurrence !== "none" && (initial?.interval ?? 1) > 1 && recurrence === initial?.recurrence)) && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="orange"><RepeatGlyph /></Tile>
                <div className="conn-name">Every</div>
                <HeadMenu variant="value" ariaLabel="Every" value={String(interval)} off={interval === 1}
                  options={[...new Set([1, ...(recurrence === "weekly" ? [2] : []), initial?.recurrence === recurrence ? Math.max(1, initial?.interval ?? 1) : 1])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: stepWords(n, recurrence === "weekly" ? "week" : recurrence === "daily" ? "day" : "month") }))}
                  onPick={(v) => setInterval(Number(v))} />
              </div>
            )}
            {recurrence === "monthly" && !!initial?.nth?.length && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="green"><Calendar className="ic" /></Tile>
                <div className="conn-name">On</div>
                <HeadMenu variant="value" ariaLabel="On" value={nth.length ? "nth" : "date"}
                  options={[{ value: "nth", label: nthWords(initial.nth, weekdayOf(date)) }, { value: "date", label: `The ${ordinal(Number(date.slice(8)))}` }]}
                  onPick={(v) => setNth(v === "nth" ? initial?.nth ?? [] : [])} />
              </div>
            )}
            {/* N3 (2026-08-21): a repeat can END. Until now every repeating
                event ran forever, so "fall clinics through November" could
                not be said. */}
            {recurrence !== "none" && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="indigo"><Calendar className="ic" /></Tile>
                <div className="conn-name">Until</div>
                <HeadMenu variant="value" ariaLabel="Until" value={until === "" ? "forever" : "date"} label={until ? dateWord(until) : undefined} off={until === ""}
                  options={[{ value: "forever", label: "Forever" }, { value: "date", label: "Pick a Date" }]}
                  onPick={(v) => setUntil(v === "forever" ? "" : (until || date))} />
              </div>
            )}
            {recurrence !== "none" && until !== "" && (
              <div {...fieldDoor} className="row xs-row xs-date">
                <PickValue kind="date" ariaLabel="Until date" value={until} onChange={setUntil} />
              </div>
            )}
            {recurringEdit && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="graphite"><Shuffle className="ic" /></Tile>
                <div className="conn-name">Apply To</div>
                <HeadMenu variant="value" ariaLabel="Apply to" value={scope}
                  options={(["this", "future", "series"] as const).map((v) => ({ value: v, label: SCOPE_WORD[v] }))}
                  onPick={(v) => setScope(v as EventScope)} />
              </div>
            )}
          </div></div>
          {untilBad && <div className="input-error xs-error">{untilBad}</div>}

          <div className="grp xs-grp"><div className="eyebrow">Where</div></div>
          <div className="pad-x"><div className="card xs-group">
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="blue"><Tag className="ic" /></Tile>
              <div className="conn-name">Area</div>
              <HeadMenu variant="value" ariaLabel="Area" value={category} repick={!areaSet}
                options={categories.map((c) => ({ value: c.id, label: c.name, dot: slot(c) as string }))} onPick={changeArea} />
            </div>
            {/* WHAT IT IS FOR (Dave's pass-off, 2026-09-26: "no way to attach
                a project"). The task sheet's Project row, on the event: a
                pick fills a new event's area, the menu is in order with a
                search at its top. */}
            {projects.length > 0 && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="indigo"><FolderKanban className="ic" /></Tile>
                <div className="conn-name">Project</div>
                <HeadMenu variant="value" ariaLabel="Project" value={projectId} label={projectWord} off={projectId === ""}
                  options={[{ value: "", label: "None" }, ...projectOptions]}
                  search="Search Projects"
                  onPick={pickProject} />
              </div>
            )}
            {/* WHO IT IS WITH (2026-10-27). The task sheet's Person row, on the
                event, so a person can be changed or taken off (None). */}
            {people.length > 0 && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="teal"><User className="ic" /></Tile>
                <div className="conn-name">Person</div>
                <HeadMenu variant="value" ariaLabel="Person" value={personId} label={personWord} off={personId === ""}
                  options={[{ value: "", label: "None" }, ...personsHere.map((p) => ({ value: p.id, label: p.name }))]}
                  onPick={pickPerson} />
              </div>
            )}
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="pink"><PinGlyph /></Tile>
              <div className="conn-name">Place</div>
              <input className="xs-input xs-field" placeholder="Optional" aria-label="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            {/* THE ZONE IT HAPPENS IN (his pick, fine:37, "Local with event zone if different"). The time above stays his own clock's;
                a place on another clock is named here, and the event's page then says that clock's time beside his. */}
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="sky"><Clock className="ic" /></Tile>
              <div className="conn-name">Time Zone</div>
              <HeadMenu variant="value" ariaLabel="Time Zone" value={zone} off={zone === ""} search="Search Places"
                options={zones} onPick={setZone} />
            </div>
            {/* LEAVE BY (UP-CORE-07, 2026-09-05). "Parents driving to
                practice and execs crossing town pay for the one number
                time-blind people cannot compute: when to stand up." The
                minutes are typed once per place and offered every time
                after; nothing is routed, learned or located. The rows exist
                only next to a place, because that is the only thing they
                mean anything about. */}
            {place && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="teal"><Timer className="ic" /></Tile>
                <div className="row-grow">
                  <div className="conn-name">Travel</div>
                  {/* ONE TAP FILLS IT (Dave's pick, 2026-09-26). The minutes
                      typed for this place last time were a grey line he then
                      had to re-pick from the menu; now the line is the offer,
                      in the inline-fix capsule this sheet already uses for
                      Use Next Free Slot, and tapping it sets Travel. */}
                  {travelMin === null && remembered !== undefined && (
                    <div className="conn-meta">
                      <button type="button" className="note-fix"
                        onClick={() => { setTravelCustom(false); setForgetTravel(false); setTravelMin(remembered); }}>
                        {`Use Last Time's ${remembered} Min`}
                      </button>
                    </div>
                  )}
                </div>
                <HeadMenu variant="value" ariaLabel="Travel" value={travelMin === null ? "" : String(travelMin)} label={travelMin === null ? "None" : `${travelMin} Min`} off={travelMin === null}
                  options={[
                    { value: "", label: "None" },
                    // "45 Min" (Dave's pass-off, 2026-09-26: durations spelled and
                    // capitalized for minutes-only).
                    ...TRAVEL_CHOICES.map((m) => ({ value: String(m), label: `${m} Min` })),
                    { value: "custom", label: "Custom" },
                    // Only offered when there is something to forget, so the
                    // row never advertises a memory that does not exist.
                    ...(remembered !== undefined ? [{ value: "forget", label: "Forget This Place" }] : []),
                  ]}
                  onPick={(v) => {
                    if (v === "custom") { setTravelCustom(true); return; }
                    setTravelCustom(false);
                    if (v === "forget") { setForgetTravel(true); setTravelMin(null); setBufferMin(null); return; }
                    setForgetTravel(false);
                    setTravelMin(v === "" ? null : Number(v));
                  }} />
              </div>
            )}
            {place && travelCustom && (
              <div {...fieldDoor} className="row xs-row xs-date">
                <input
                  type="number" min={1} max={480} inputMode="numeric"
                  className="xs-input" aria-label="Travel minutes"
                  value={travelMin ?? ""}
                  onChange={(e) => { const n = parseInt(e.target.value, 10); setTravelMin(Number.isFinite(n) && n > 0 ? n : null); }}
                />
              </div>
            )}
            {place && travelMin !== null && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="sky"><ClockGlyph /></Tile>
                <div className="conn-name">Buffer</div>
                <HeadMenu variant="value" ariaLabel="Buffer" value={bufferMin === null ? "" : String(bufferMin)} label={bufferMin === null ? "None" : `${bufferMin} Min`} off={bufferMin === null}
                  options={[{ value: "", label: "None" }, ...BUFFER_CHOICES.map((m) => ({ value: String(m), label: `${m} Min` }))]}
                  onPick={(v) => setBufferMin(v === "" ? null : Number(v))} />
              </div>
            )}
            {place && leaveBy && (
              <div {...fieldDoor} className="row xs-row">
                <Tile tone="purple"><PinGlyph /></Tile>
                <div className="row-grow"><div className="conn-name">Leave By</div></div>
                {/* The computed time is itself editable (A26 coverage map).
                    Moving it moves the TRAVEL minutes, so there is one number
                    behind both and they can never disagree. */}
                <PickValue
                  kind="time" ariaLabel="Leave by" value={leaveBy}
                  onChange={(v) => {
                    if (!/^\d{2}:\d{2}$/.test(v)) return;
                    const lead = minutesBetween(v, start);
                    const next = lead - (bufferMin ?? 0);
                    if (next > 0) { setTravelMin(next); setTravelCustom(false); }
                  }}
                />
              </div>
            )}
            {/* Suggestions are labelled and drawn as what they are, chips under the field,
                not three bold unlabelled rows that read as content (2026-10-05 review). */}
            {locSugs.length > 0 && (
              /* row-tap: chip strip, each chip its own pick; the strip is not an item */
              <div className="row xs-strip xs-sug">
                <div className="xs-sug-label">Recent Places</div>
                <div className="chip-row">
                  {locSugs.map((l) => (
                    <div key={l} className="chip" role="button" tabIndex={0} onClick={() => setLocation(l)} onKeyDown={onPressKey(() => setLocation(l))}>
                      <PinGlyph />{l}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div></div>

          {/* UP-CORE-10 (2026-09-05) · THE MEETING ITSELF. An imported Google
              event arrived with its video link, its description and its
              guest list dropped on the floor (map.ts read five fields), so
              "Join" was a thing you went to another app to find and who was
              in the room was a thing you found out by walking in. The link
              and the notes are editable here, for a hand-made event too. */}
          <div className="grp xs-grp"><div className="eyebrow">Meeting</div></div>
          <div className="pad-x"><div className="card xs-group">
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="indigo"><Link2 className="ic" /></Tile>
              <div className="conn-name">Link</div>
              <input className="xs-input xs-field" placeholder="Optional" aria-label="Meeting Link" value={url} onChange={(e) => setUrl(e.target.value)} />
            </div>
            {/* A PARAGRAPH, NOT A VALUE (Dave 2026-09-19: the Notes control
                "is a single-line input, so it can\'t hold multi-line text").
                A dial-in and a passcode are two lines, and an agenda is
                several. So this row is the sheet\'s own .xs-textarea, and it
                drops .xs-field with it: that class right-aligns a value
                against its label, which is right for a number and wrong for
                something you write, for the reason .xs-row-write states. */}
            <div {...fieldDoor} className="row xs-row xs-textrow xs-notes">
              <Tile tone="yellow"><FileText className="ic" /></Tile>
              <div className="conn-name">Notes</div>
              <textarea className="xs-input xs-textarea" rows={3} placeholder="Optional" aria-label="Meeting Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            {/* WHO IS IN THE ROOM. Google's list, read-only because nothing
                here writes it back (the coverage map forbids write-back).
                A guest already in Contacts opens the one person card the app
                has; one who is not is a single tap to add, with the real
                name and address, never a guess. */}
            {(initial?.attendees ?? []).map((a) => {
              const known = onOpenPerson ? knownPeople.find((p) => p.email && p.email.toLowerCase() === a.email) : undefined;
              return (
                // THE WHOLE ROW IS THE DOOR (Dave 2026-09-15): a known guest's
                // row opens their card, an unknown one's does its one verb, Add.
                <div className="row xs-row" key={a.email} role="button" tabIndex={0}
                  aria-label={(known && onOpenPerson ? "Open " : "Add ") + (a.name || a.email)}
                  onClick={() => guestTap(a, known?.id)}
                  onKeyDown={(e) => { if (e.target === e.currentTarget) onPressKey(() => guestTap(a, known?.id))(e); }}>
                  <Tile tone="teal"><User className="ic" /></Tile>
                  <div className="row-grow">
                    <div className="conn-name truncate">{a.name || a.email}</div>
                    {a.name && <div className="conn-meta truncate">{a.email}</div>}
                  </div>
                  {/* NO PILL ON A ROW (Dave 2026-10-05, locked): the row's one verb is one quiet word, the same as its tap. */}
                  <RowCtxAction when={!!known && !!onOpenPerson} label="Open" ariaLabel={"Open " + (a.name || a.email)} onAct={() => known && onOpenPerson?.(known.id)} />
                  <RowCtxAction when={!known && !!onAddPerson} label="Add" ariaLabel={"Add " + (a.name || a.email)} onAct={() => onAddPerson?.(a)} />
                </div>
              );
            })}
          </div></div>

          {canAttach && (attached.length > 0 || offers.length > 0 || rest.length > 0) && (
            <>
              <div className="grp xs-grp"><div className="eyebrow">Tasks</div></div>
              <div className="pad-x"><div className="card xs-group">
                {attached.map((t) => (
                  // The sheet has no page to open a task on, so the row does
                  // the checklist's reversible verb, the tick (Dave 2026-09-15:
                  // "I want all rows clickable"). Detach stays button-only.
                  <div className={"row xs-row" + (t.done ? " completed" : "")} key={t.id} role="button" tabIndex={0}
                    aria-label={(t.done ? "Mark not done: " : "Mark done: ") + t.text}
                    onClick={() => onToggleTask?.(t.id)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget) onPressKey(() => onToggleTask?.(t.id))(e); }}>
                    <div
                      className="task-check-tap"
                      role="checkbox"
                      aria-checked={t.done}
                      aria-label={t.done ? "Mark not done" : "Mark done"}
                      onClick={(e) => { e.stopPropagation(); onToggleTask?.(t.id); }}
                    >
                      <div className={"task-check " + (t.done ? "done" : "cat-bd-" + catColor(t.category))} />
                    </div>
                    <KindGlyph kind="task" />
                    <div className="conn-name truncate">{titleCase(t.text)}</div>
                    <RowCtxAction when label="Detach" ariaLabel={"Detach " + t.text} onAct={() => setTaskIds((ids) => ids.filter((x) => x !== t.id))} />
                  </div>
                ))}
                {/* BLENDING (2026-08-21): ranked by how well the task fits
                    THIS block, each with the one reason it is offered. One
                    reason, in words. Never a percentage. */}
                {offers.map((o) => (
                  <div key={o.task.id} className="row xs-row" role="button" tabIndex={0}
                    onClick={() => { setTaskIds((ids) => [...ids, o.task.id]); onBlend?.(blockKind({ title, location }), o.task.category); }}>
                    <span className={"cat-dot cat-bg-" + catColor(o.task.category)} />
                    <div className="row-grow">
                      <div className="conn-name truncate">{titleCase(o.task.text)}</div>
                      {!sameWhy && <div className="conn-meta">{o.why}</div>}
                    </div>
                    <RowCtxAction when label="Add" ariaLabel={"Add " + o.task.text} onAct={() => { setTaskIds((ids) => [...ids, o.task.id]); onBlend?.(blockKind({ title, location }), o.task.category); }} />
                  </div>
                ))}
                {/* The area's other open tasks are ROWS, the same as the ranked offers above (2026-10-05 review: they were
                    grey capsules inside the card, and a long title clipped at the card edge). A row wraps a long title to
                    two lines and takes the same quiet Add and the two-line clamp (.row .conn-name.truncate); it has no reason line, because it was not ranked. */}
                {rest.map((t) => (
                  <div key={t.id} className="row xs-row" role="button" tabIndex={0}
                    onClick={() => { setTaskIds((ids) => [...ids, t.id]); onBlend?.(blockKind({ title, location }), t.category); }}>
                    <span className={"cat-dot cat-bg-" + catColor(t.category)} />
                    <div className="row-grow"><div className="conn-name truncate">{titleCase(t.text)}</div></div>
                    <RowCtxAction when label="Add" ariaLabel={"Add " + t.text} onAct={() => { setTaskIds((ids) => [...ids, t.id]); onBlend?.(blockKind({ title, location }), t.category); }} />
                  </div>
                ))}
              </div></div>
            </>
          )}

          {/* THE TRAINING DOOR (D4-C). The calendar has no built-in idea of
              which block is the gym, so the athlete says so here, once.
              No On/Off line under the name (§AK, 2026-09-22): the switch
              and the name already say it, and a line that repeats them is
              a placeholder. */}
          <div className="grp xs-grp"><div className="eyebrow">Training</div></div>
          <div className="pad-x"><div className="card xs-group">
            <div {...fieldDoor} className="row xs-row">
              <Tile tone="orange"><BarbellGlyph /></Tile>
              <div className="row-grow">
                <div className="conn-name">{gym ? "This Block Opens the Gym" : "Training Door"}</div>
                {!gym && <div className="facts"><span className="fact">Opens the Gym at Start</span></div>}
              </div>
              <div className={"switch" + (gym ? "" : " off")} role="switch" aria-checked={gym} aria-label="Training door" tabIndex={0}
                onClick={() => setGym((g) => !g)} />
            </div>
          </div></div>

          {mode === "edit" && ((onMoveToAnytime && recurrence === "none") || onDuplicate || onLogDecision || onDelete) && (
            <div className="pad-x xs-actions"><div className="card xs-group">
              {onMoveToAnytime && recurrence === "none" && (
                <div className="row xs-row" role="button" tabIndex={0} onClick={onMoveToAnytime}>
                  {/* An action, not a place to go: an arrow up out of the timed day, and no chevron (the review, 2026-10-05). */}
                  <Tile tone="sky"><ArrowUp className="ic" /></Tile>
                  <div className="conn-name">Move to Anytime</div>
                </div>
              )}
              {/* Brain Manual v1 (2026-09-27): one tap files the decision
                  behind this event. Purple is the decision hue in the
                  colour key. */}
              {onLogDecision && (
                <div className="row xs-row" role="button" tabIndex={0} onClick={onLogDecision}>
                  <Tile tone="purple"><Brain className="ic" /></Tile>
                  <div className="conn-name">Log the Decision</div>
                  <div className="chev"></div>
                </div>
              )}
              {/* E2 (2026-08-21): most new events are a near-copy of one
                  that already exists. A copy is always a ONE-OFF. */}
              {onDuplicate && (
                <div className="row xs-row" role="button" tabIndex={0} onClick={onDuplicate}>
                  <Tile tone="indigo"><Plus className="ic" /></Tile>
                  <div className="conn-name">Duplicate</div>
                </div>
              )}
              {onDelete && (
                <button type="button" className="row xs-row xs-del" onClick={() => void (async () => {
                  // M050 (Dave, 22 December 2026): a delete is asked first, on every screen that opens this sheet.
                  if (!(await askDelete({ name: titleCase(title.trim() || initial?.title || "This Event"), goes: deleteGoes(recurringEdit, scope) }))) return;
                  if (recurringEdit) onDelete(scope); else onDelete();
                })()}>Delete Event</button>
              )}
            </div></div>
          )}
          <div className="xs-foot" />
        </div>
        {/* Inside the card, whose click stops here, so Cancel on the confirm never cancels the sheet. */}
        {deleteSheet}
      </div>
    </div>,
    document.body,
  );
}
