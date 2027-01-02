import { KindGlyph } from "../shared/anatomy";
import { PageHero } from "../core/CorePage";
import { useEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent as RKeyboardEvent } from "react";
import RuledSwipe from "../shared/RuledSwipe";
import RowCtxAction from "../shared/RowCtxAction";
import { draftStore } from "../shared/draftStore";
import { onPressKey } from "../shared/pressable";
import { PROJECT_META, type Project, type ProjectData } from "./types";
import { catColor, catName } from "../shared/categories";
import { useOptionalDecisions, useOptionalProjects, useOptionalGoals, useOptionalCategories } from "../data/NotesProvider";
import type { DecisionRecord } from "../decisions/types";
import type { Goal } from "../life/types";
import type { Category } from "../categories/types";
import { fmtDay } from "../decisions/DecisionsFlow";
import HeadMenu from "../shared/HeadMenu";
import { fieldDoor } from "../shared/FormSheet";
import { distanceFor } from "../tasks/grouping";
import { dayPhrase } from "../money/bills";
import { dayTone } from "../messages/factsLine";
import { attemptWrite } from "../shared/guard";
import { lineCase, titleCase } from "../shared/casing";
import { areaFromTasks } from "./backfill";
import { fileableGoals } from "../bigger/reach";
import { listInAreas, homeArea, keepIfTied } from "../shared/areaLinks";
import { holdLine, holdExpired, sizeOf, sizeLine } from "./shape";
import { projectPaceParts } from "../bigger/progress";
import { haptics } from "../shared/haptics";
import { ForkGlyph } from "../shared/glyphs";
import BackPill from "../shared/BackPill";
import { useLeaveVia } from "../shell/navOrigin";

const initialOf = (s: string) => (s.trim()[0] ?? "?").toUpperCase();

// One draft per project; the project's id follows the versioned stem.
const NOTE_DRAFT_KEY = "jarvis.project.note.draft.v1:";

// The Decision Record payoff (Screen 04): the whole feature exists for this
// moment. You reopen the project six weeks later and the reason is sitting
// there before you can second-guess it. Deterministic lookup, newest live
// decision attached to this project; absent when there is none.
const FORK = (
  <ForkGlyph />
);

// A step: one of the project's own tasks, flattened by the caller so this
// page never touches a service to render its own contents.
export interface ProjectStep {
  id: string;
  text: string;
  done: boolean;
  due?: string | null;
  category?: string;
}

export default function ProjectDetailPage({
  backTo = "All Areas", project, onBack, onEdit, linkedNotes = [], onOpenNote, onOpenDecision, onChanged, onFinish, onReopen,
  steps = [], onToggleStep, onDeleteStep, onAddStep, onOpenStep, estimateFor, today, firstStep, onAddNote,
  linkedThreads = [], onOpenThread,
}: {
  /** What Back goes to: the list he came from, or Life. */
  backTo?: string;
  project: Project;
  onBack: () => void;
  onEdit: () => void;
  linkedNotes?: { id: string; title: string; category: string }[];
  onOpenNote?: (id: string) => void;
  onOpenDecision?: (id: string) => void;
  onChanged?: () => void;
  onFinish?: () => void;
  /** A finished project opened again (Dave, 28 December 2026: "Everything should be EASY for users."). The flow owns the write and its Undo. */
  onReopen?: () => void;
  // THE PROJECT'S OWN WORK (Dave, 2026-08-21: "improve how tasks, projects
  // and goals are tied together", and "some projects don't have all the
  // features"). A project page that does not show the project's tasks is a
  // filing card. The link existed in both directions in the data and was
  // rendered in neither: you could put a task in a project from the task
  // sheet and then never see it from the project again.
  steps?: ProjectStep[];
  onToggleStep?: (id: string) => void;
  /** Swipe left on a step: Delete (the flow owns the Undo). Swipe right on an open step is onToggleStep. */
  onDeleteStep?: (id: string) => void;
  // Opens the task sheet for a new step (the flow owns the sheet).
  onAddStep?: () => void;
  onOpenStep?: (id: string) => void;
  // PICK 22: the learned per-category estimate the planner already uses, so a
  // project's size and its calendar footprint cannot disagree. Passed in
  // rather than read here: this page touches no service for its own facts.
  estimateFor?: (category: string) => number;
  today?: string;
  // PICK 21: the offer on an empty project. The flow owns the AI call; this
  // page owns where it sits and what it looks like.
  firstStep?: ReactNode;
  // Pick 27: makes a note already connected to this project, titled by the
  // words typed into the field on this page (Dave 2026-10-17). The flow
  // creates it and refreshes `linkedNotes`; this page stays where it is.
  onAddNote?: (text: string) => void | Promise<void>;
  // EMAIL-F-19 (2026-09-05): "Project link chips are write-only: nothing ever
  // reads a thread's project." Email has let him file a conversation under a
  // project since N7 and this page never showed one. Passed in, like every
  // other fact here: the flow reads the link store, this page renders it.
  linkedThreads?: { threadId: string; subject?: string; from?: string }[];
  onOpenThread?: (threadId: string) => void;
}) {
  // THE ONE BACK (Dave 2026-10-18): the Life tab's Projects lens is where this page opens; a cross-tab jump names where it came from.
  const leave = useLeaveVia(backTo, onBack);
  // SEAMLESS LINKING (Dave 2026-08-18): Area and Goal are chip-pickers IN
  // the detail card, the one-tap in-place edit from the editing law. Local
  // copy so the change reads instantly; onChanged refreshes the list behind.
  const [data, setData] = useState<ProjectData>(project.data);
  useEffect(() => { setData(project.data); }, [project.id, project.data]);
  const projectsSvc = useOptionalProjects();
  const goalsSvc = useOptionalGoals();
  const categoriesSvc = useOptionalCategories();
  const [goalList, setGoalList] = useState<Goal[]>([]);
  const [catList, setCatList] = useState<Category[]>([]);
  useEffect(() => {
    let on = true;
    void goalsSvc?.list().then((g) => { if (on) setGoalList(g); });
    void categoriesSvc?.list().then((c) => { if (on) setCatList(c); });
    return () => { on = false; };
  }, [goalsSvc, categoriesSvc]);
  const saveField = (patch: Partial<ProjectData>) => {
    setData((d) => ({ ...d, ...patch }));
    if (projectsSvc) void attemptWrite(() => projectsSvc.update(project.id, patch)).then(() => onChanged?.());
  };
  // THE GOAL MENU FOLLOWS THE AREA, BOTH WAYS (Dave 2026-10-22, shared/areaLinks). These two rows save the moment they are picked, so the
  // three rules land in one write: the Goal menu lists the goals tied to the Area (None on top, the one already filed under stays listed);
  // a goal picked while there is no Area brings its own in; and an Area it no longer fits sends the goal back to None.
  const goalsHere = listInAreas(fileableGoals(goalList, data.goalId), (g) => g.data.tags, data.category ? [data.category] : [], data.goalId ?? "");
  const pickArea = (id: string) => {
    const category = id || undefined;
    const goalStays = !data.goalId || !category || keepIfTied(data.goalId, goalList, (g) => g.data.tags, [category]) === data.goalId;
    saveField({ category, ...(goalStays ? {} : { goalId: undefined }) });
  };
  const pickGoal = (id: string) => {
    const home = id && !data.category ? homeArea(goalList.find((g) => g.id === id)?.data.tags, catList.map((c) => c.id)) : undefined;
    saveField({ goalId: id || undefined, ...(home ? { category: home } : {}) });
  };

  // Add a step without leaving the project. The task sheet asks for a
  // category, a due date, a repeat and a project; a step here needs a
  // sentence, and the project it belongs to is already known.
  const [doneOpen, setDoneOpen] = useState(false);
  const openSteps = steps.filter((t) => !t.done);
  const doneSteps = steps.filter((t) => t.done);
  // THE WHOLE ROW IS THE DOOR (Dave 2026-09-15: "I want all rows
  // clickable"). A task row opens the task; only the ring completes it. Keys
  // answer the row itself, so Space on the ring stays the ring's.
  const stepDoor = (id: string, text: string) => onOpenStep ? {
    role: "button" as const,
    tabIndex: 0,
    "aria-label": "Open " + titleCase(text),
    onKeyDown: (e: RKeyboardEvent) => { if (e.target === e.currentTarget) onPressKey(() => onOpenStep(id))(e); },
  } : {};
  // UP-CORE-18: N left, D days, is the pace real. Null without a due date or
  // without tasks, which is most projects.
  const pace = today ? projectPaceParts(steps.length ? { done: doneSteps.length, total: steps.length, pct: 0 } : null, data.due, today) : null;

  const m = PROJECT_META[data.status];
  const size = estimateFor ? sizeOf(steps, estimateFor) : null;
  const hold = today ? holdLine(data, today) : null;
  const expired = today ? holdExpired(data, today) : false;
  const hasCat = !!data.category;
  // The one inference worth making about an older project, and it is an
  // OFFER, not a repair: no Area of its own, but its own steps agree on one.
  // Never silent. An Area JARVIS chose and never mentioned is worse than no
  // Area, because he would find it later and not know who put it there.
  const guessedArea = hasCat ? null : areaFromTasks(steps);
  const tag = hasCat ? catName(data.category!) : "";

  // THE NOTE FIELD (Dave 2026-10-17: "one normal-size note field with the Add
  // Note action on the detail surface, matching the app's standard entry
  // treatment"). Return or Add makes the note and the field empties with the
  // keyboard still up for the next one (the Logging Standard, rule 4); the
  // words are kept per keystroke and survive a remount (rule 8), spent only
  // by the save; a blur or a dismiss writes nothing.
  const noteDraft = useMemo(() => draftStore(NOTE_DRAFT_KEY + project.id), [project.id]);
  const [noteText, setNoteTextState] = useState(() => noteDraft.read());
  useEffect(() => { setNoteTextState(noteDraft.read()); }, [noteDraft]);
  const noteRef = useRef<HTMLInputElement>(null);
  const setNoteText = (v: string) => { setNoteTextState(v); noteDraft.write(v); };
  const addNote = () => {
    const t = noteText.trim();
    if (!t || !onAddNote) return;
    haptics.confirm();
    setNoteTextState("");
    noteDraft.clear();
    noteRef.current?.focus();
    void onAddNote(t);
  };

  // Optional on purpose: outside NotesProvider (bench, component tests) the
  // banner simply does not exist.
  const decisions = useOptionalDecisions();
  const [decision, setDecision] = useState<DecisionRecord | null>(null);
  useEffect(() => {
    if (!decisions) return;
    let on = true;
    void decisions.getByLink("project", project.id).then((d) => { if (on) setDecision(d); });
    return () => { on = false; };
  }, [decisions, project.id]);

  // One button, drawn in one of two places by whether the hold has run out (see the finish block below).
  const pickUp = data.status === "on_hold" && projectsSvc ? (
    <div className="pad-x conn-action">
      <button className={"btn btn-block" + (expired ? " btn-primary" : "")} onClick={() => saveField({ status: "active", holdUntil: undefined })}>Pick It Back Up</button>
    </div>
  ) : null;

  return (
    <div className="screen ruled proj-ruled">
      <div className="nav-bar"><BackPill label={leave.label} onClick={leave.onBack} /><div className="nav-title" /><button className="nav-action-text" onClick={onEdit}>Edit</button></div>
      <PageHero className="hero-under-bar" title={titleCase(data.title)} lead="What is done, what is next, and what it belongs to." />
      <div className="pad-x"><div className="card list-card-ruled proj-detail-hero">
        <div className={"proj-icon cat-bg-" + (hasCat ? catColor(data.category!) : "graphite")}>{initialOf(tag || data.title)}</div>
        <span className={"lm-qual lm-" + m.cls}>{m.label}</span>
        {/* Progress is the one number a project owes you, and it was nowhere
            on this page. A count, not a percentage: "5 of 9" is a fact you
            can act on, "56%" is a fact you can only feel. */}
        {steps.length > 0 && (
          <div className="proj-prog">
            <div className="proj-prog-bar"><span style={{ width: `${Math.round((doneSteps.length / steps.length) * 100)}%` }} /></div>
            <div className="conn-meta">{lineCase(`${doneSteps.length} of ${steps.length} done`)}</div>
          </div>
        )}
        {/* PICK 22 (Dave 2026-08-22): how big is this. Not a size someone
            types, which decays like every other self-report, and not a task
            count on its own, because four ten-minute tasks and four half-day
            tasks are not the same project. "About" is doing real work in that
            sentence: these are learned averages, not commitments.
            §AM (2026-09-26): an estimate the app worked out, so sky, and the
            time alone; the open count it led with restated the line above. */}
        {size && <div className="facts"><span className="fact est">{sizeLine(size)}</span></div>}
        {/* UP-CORE-18 (2026-09-05): the pace, the same arithmetic a goal with
            a By date has had since PICK 14. A fact about the numbers, never
            a prescription: "2 a day from here" is what is left over what is
            left, not advice about how to spend the week.
            THE DATE ALONE (§AM, 2026-09-26): it wears its meaning, past its
            date red, due today or tomorrow amber, a rate sky, a date with
            room to spare small caps. The count ("4 of 9 Left") went: it only
            restated the progress line above, and it was a second grey. */}
        {pace && (
          <div className="facts">
            <span className={"fact " + pace.tone}>{pace.when}</span>
          </div>
        )}
        {/* PICK 20: a hold with an end. A hold is stalled work, so amber on
            every render (§AM), the way the Bigger Picture row draws it.
            Expired, it becomes the one move worth offering, further down. */}
        {hold && <div className="facts"><span className="fact warn">{hold}</span></div>}
      </div></div>
      {decision && (
        <div className="pad-x">
          <div className="promo-card" role={onOpenDecision ? "button" : undefined} tabIndex={onOpenDecision ? 0 : undefined}
            onClick={onOpenDecision ? () => onOpenDecision(decision.id) : undefined}>
            <div className="promo-head">
              <div className="promo-badge b-purple">{FORK}</div>
              <div className="promo-body">
                {/* His own words, SHOWN in Title Case like every title (the ship-blocker
                    review: "Student template ships first" read lowercase after the
                    first word); the record keeps what he typed. */}
                <div className="promo-title">{titleCase(decision.data.decision)}</div>
                {/* §AK/§AM (2026-09-26): the reason is the card's one grey,
                    and only when there is one ("No reason recorded" stated
                    nothing). The day it was decided is a neutral date, so
                    small caps on a facts line of its own, never a middle dot
                    baked into the reason's string. */}
                {decision.data.why && <div className="promo-sub">Because {decision.data.why}</div>}
                <div className="facts"><span className="fact date">Decided {fmtDay(decision.data.createdAt)}</span></div>
              </div>
              {onOpenDecision && <div className="chev promo-chev" />}
            </div>
          </div>
        </div>
      )}
      {/* THE STEPS. Open work first, finished work folded away behind its
          own count, and one field to add another. Tapping the check
          completes the task everywhere in the app, because it IS the task:
          there is no second copy of it living on this page. */}
      {/* PICK 21 (Dave 2026-08-22): AN EMPTY PROJECT GETS A FIRST STEP.
          Four of his seven projects were unstarted, not unlinked, which is
          why the self-critique killed the suggest-links-by-category idea this
          replaced. A project with no tasks is not waiting to be connected to
          something, it is waiting to be BEGUN, and the empty add-field said
          nothing about how. */}
      {steps.length === 0 && firstStep}
      {(steps.length > 0 || onAddStep) && (
        <>
          {/* ONE WORD FOR ONE THING (Dave 2026-08-22, pick 30). This page called
   them Steps and the Tasks tab called the same records Tasks, so filing
   work into a project looked like moving it somewhere else. The word is
   Tasks everywhere a reader can see it; the props keep their names. */}
          {/* THE ADD IS ON THE HEAD (Dave 2026-10-05, locked: a section-level action
              lives in the section head, never inside a card and never at the foot
              of a list). With no tasks there is no list to group, so there is no
              card either: the head and its capsule are the whole section (rule 12,
              an action never sits alone in a box). The capsule opens the task
              sheet born into this project and its area, the same door as
              everywhere (Dave 2026-09-02). */}
          <div className="sh2 sh2-quiet">
            <span className="t">Tasks</span>{openSteps.length > 0 && <span className="n">{openSteps.length}</span>}
            {/* THE FINISHED DISCLOSURE IS ON THE HEAD (Dave 2026-10-05, the
                ship-blocker review: "1 Finished" floated as an orphan grey chip
                under the card). A fold over the section's own list is a
                section-level action, so it lives in the section head as its second
                capsule (a head holds one or two), ahead of the primary. */}
            {doneSteps.length > 0 && (
              <button type="button" className="see-all pill-action" aria-expanded={doneOpen} onClick={() => setDoneOpen(!doneOpen)}>
                {doneOpen ? "Hide Finished" : lineCase(`${doneSteps.length} finished`)}
              </button>
            )}
            {onAddStep && <button className="see-all pill-action" onClick={() => { haptics.selection(); onAddStep(); }}>Add a Task</button>}
          </div>
          {steps.length > 0 && (
          <div className="pad-x"><div className="card list-card-ruled">
            {/* THE SHARED TASK ROW'S SHAPE (the rulings, 2026-09-02): the
                check in its column, the name, and under it the chip and the
                day, the way every task row in the app reads. */}
            {openSteps.map((t) => {
              const dist = today && t.due ? distanceFor({ text: t.text, done: false, due: t.due, category: t.category ?? data.category ?? "" }, today) : null;
              return (
                // SWIPE (Dave 2026-10-13: swipe is the standard): right completes the step, left deletes it, tap opens it.
                /* row-tap: RuledSwipe's onOpen is the row's door, and its swipe is the check's second way */
                <RuledSwipe key={t.id} label={titleCase(t.text)} className="task-row p2 proj-step" rowProps={stepDoor(t.id, t.text)}
                  onOpen={onOpenStep ? () => onOpenStep(t.id) : undefined}
                  onRight={onToggleStep ? () => { haptics.selection(); onToggleStep(t.id); } : undefined}
                  onDelete={onDeleteStep ? () => onDeleteStep(t.id) : undefined}>
                  <div
                    className="task-check-tap"
                    role="checkbox"
                    aria-checked={false}
                    aria-label="Mark done"
                    onClick={(e) => { e.stopPropagation(); onToggleStep?.(t.id); }}
                  >
                    <div className={"task-check " + (hasCat ? "cat-bd-" + catColor(data.category!) : "cat-bd-graphite")} />
                  </div>
                  <KindGlyph kind="task" />
                  <div className="task-title">
                    <span className="task-name">{titleCase(t.text)}</span>
                    {/* §AM R8 (2026-09-26): a due or late step says so in its
                        chip alone; the day beside it only repeated the chip
                        ("TODAY today"). A step due tomorrow is due soon, so
                        amber; a later day is a neutral date, small caps. */}
                    {t.due && (
                      <div className="r-k">
                        {dist
                          ? <span className={"r-goal fact " + (dist.kind === "late" ? "red" : "warn")}>{lineCase(dist.label.toLowerCase())}</span>
                          : today && dayTone(t.due, today) === "warn"
                            ? <span className="r-goal fact warn">Tomorrow</span>
                            : <span className="fact date">{today ? dayPhrase(t.due, today) : fmtDay(t.due)}</span>}
                      </div>
                    )}
                  </div>
                </RuledSwipe>
              );
            })}
            {/* DONE IS GREEN, AND IT IS TITLE CASE (2026-10-05, the catalog hard
                gate). It was a plain grey "Every task is done": a done state in
                the one grey, the key's green drawn grey (§AM), in sentence case. */}
            {openSteps.length === 0 && steps.length > 0 && (
              <div className="row"><div className="row-grow"><div className="facts"><span className="fact good">Every Task Is Done</span></div></div></div>
            )}
          </div></div>
          )}
          {doneSteps.length > 0 && doneOpen && (
            <div className="pad-x proj-done-fold">
              {doneOpen && (
                <div className="card list-card-ruled">
                  {doneSteps.map((t) => (
                    /* row-tap: RuledSwipe's onOpen is the row's door, and its swipe is the check's second way */
                    <RuledSwipe key={t.id} label={titleCase(t.text)} className="task-row p2 proj-step completed" rowProps={stepDoor(t.id, t.text)}
                      onOpen={onOpenStep ? () => onOpenStep(t.id) : undefined}
                      onDelete={onDeleteStep ? () => onDeleteStep(t.id) : undefined}>
                      <div className="task-check-tap" role="checkbox" aria-checked aria-label="Mark not done"
                        onClick={(e) => { e.stopPropagation(); haptics.selection(); onToggleStep?.(t.id); }}>
                        <div className="task-check done" />
                      </div>
                      <KindGlyph kind="task" />
                      <div className="task-title"><span className="task-name">{titleCase(t.text)}</span></div>
                    </RuledSwipe>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* PICK 27 (Dave 2026-08-22): NOTES BELONG TO A PROJECT. The reverse
          lookup has existed since Session 6 and nothing fed it except a user
          who remembered to open the link picker afterwards, so this section
          was empty on every project he had. A note written from HERE is born
          connected. The head renders whenever the project can make one, not
          only when one already exists, because a section that appears only
          after you have already solved the problem solves nothing. */}
      {(linkedNotes.length > 0 || onAddNote) && (
        <>
          {/* THE FIELD IS ON THE SURFACE (Dave 2026-10-17: "one normal-size note
              field with the Add Note action on the detail surface, matching the
              app's standard entry treatment"). By his word this supersedes, for
              this section only, the 2026-10-05 lock that put the Add a Note
              capsule on the head: the head keeps its name and its count and
              carries no capsule, and the first row of the card is the field,
              the same row Plan My Day's add and the Brain's line field are (the
              standard field, and Add as the row's one quiet verb once there is
              something to add; Return adds too). The note is born connected and
              appears as the next row; this page never leaves. */}
          <div className="sh2 sh2-quiet">
            <span className="t">Linked Notes</span>{linkedNotes.length > 0 && <span className="n">{linkedNotes.length}</span>}
          </div>
          <div className="pad-x"><div className="card list-card-ruled">
            {onAddNote && (
              <div className="row hard-add-field" onClick={() => noteRef.current?.focus()}>
                <input
                  ref={noteRef}
                  className="input"
                  placeholder="Add a Note"
                  aria-label="Note"
                  enterKeyHint="done"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addNote(); } }}
                />
                <RowCtxAction when={!!noteText.trim()} label="Add" ariaLabel="Add Note" onAct={addNote} />
              </div>
            )}
            {linkedNotes.map((n) => (
              <div className="task-row p2 note-row" role={onOpenNote ? "button" : undefined} tabIndex={onOpenNote ? 0 : undefined} key={n.id} onClick={onOpenNote ? () => onOpenNote(n.id) : undefined}>
                <KindGlyph kind="note" />
                <div className="task-title"><span className="task-name">{titleCase(n.title)}</span></div>
                {onOpenNote && <div className="chev"></div>}
              </div>
            ))}
          </div></div>
        </>
      )}
      {/* EMAIL-F-19 (2026-09-05): the other half of N7's chip. He files a
          thread under a project in Email; this is where it comes back. The
          row opens the conversation in the Email tab. A link made before the
          thread's own words were stored reads as a plain conversation row,
          because inventing a subject here would be worse than not having
          one. */}
      {linkedThreads.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Linked Conversations</span><span className="n">{linkedThreads.length}</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {linkedThreads.map((t) => (
              <div className="task-row p2 note-row" role={onOpenThread ? "button" : undefined} tabIndex={onOpenThread ? 0 : undefined} key={t.threadId}
                onClick={onOpenThread ? () => onOpenThread(t.threadId) : undefined}>
                <KindGlyph kind="mail" />
                <div className="task-title">
                  <span className="task-name">{t.subject || "Conversation"}</span>
                  {t.from && <span className="task-meta">{t.from}</span>}
                </div>
                {onOpenThread && <div className="chev"></div>}
              </div>
            ))}
          </div></div>
        </>
      )}
      {/* WHAT IT BELONGS TO GOES UNDER THE WORK (the hierarchy sweep, 26 December 2026: "Details stand above Tasks. Active is said
          twice."). The tasks are what he came for, so they follow the head; the area and the goal are the filing, and stand last
          before the finish. The Status row went: the head above already says it, once. */}
      <div className="sh2 sh2-quiet"><span className="t">Details</span></div>
      <div className="pad-x"><div className="card list-card-ruled">
        <div className="row" {...fieldDoor}><div className="row-grow"><div className="conn-name">Area</div></div>
          {projectsSvc && catList.length > 0 ? (
            <HeadMenu variant="value" ariaLabel="Area" value={data.category ?? ""} off={!hasCat}
              options={[{ value: "", label: "None" }, ...catList.map((c) => ({ value: c.id, label: c.data.name, dot: c.data.color as string }))]}
              onPick={pickArea} />
          ) : hasCat ? <span className="proj-detail-cat"><span className={"cat-dot cat-bg-" + catColor(data.category!)} />{tag}</span> : <span className="row-value">None</span>}</div>
        {guessedArea && (
          <div className="row proj-guess" role="button" tabIndex={0} onClick={() => pickArea(guessedArea)}>
            <div className="row-grow">
              <div className="conn-name">Set Area to {catName(guessedArea)}</div>
              <div className="conn-meta">Most of This Project&rsquo;s Steps Are Already There</div>
            </div>
            <span className={"cat-dot cat-bg-" + catColor(guessedArea)} />
          </div>
        )}
        <div className="row" {...fieldDoor}><div className="row-grow"><div className="conn-name">Goal</div></div>
          {projectsSvc && goalList.length > 0 ? (
            <HeadMenu variant="value" ariaLabel="Goal" value={data.goalId ?? ""} off={!data.goalId}
              // LIFE-F-26 (2026-09-05): this dropped achieved goals and kept
              // dropped ones, so a project could still be filed under a goal
              // that had been put down on purpose.
              options={[{ value: "", label: "None" }, ...goalsHere.map((g) => ({ value: g.id, label: g.data.title }))]}
              onPick={pickGoal} />
          ) : <span className="row-value">{goalList.find((g) => g.id === data.goalId)?.data.title ?? "None"}</span>}</div>
      </div></div>
      {/* FINISHING IT, WHERE IT LIVES (Dave 2026-08-20: "ability to complete
          projects and goals"). Until now the only way to finish a project was
          to open the edit sheet, find the status segmented control, tap Done,
          and Save: four taps through a form for the best moment the app has.
          Goals already had this button on their own page; projects had
          nothing. Hidden once done, because finishing is not a toggle. */}
      {/* ANY HOLD CAN BE ENDED FROM HERE (Dave, 28 December 2026: "Everything should be EASY for users."). Pick It Back Up was drawn
          only once the hold's date had passed, so a project parked with no date, or one he wanted back early, could be resumed
          only through the edit sheet's status control. It is on every held project now: the filled move when the hold has run
          out, above Mark Done, and the quiet block under Mark Done while the hold still has time. */}
      {expired && pickUp}
      {onFinish && data.status !== "done" && (
        <div className="pad-x conn-action">
          {/* ONE FILLED PRIMARY PER SCREEN (capsule law X). An expired hold
              puts a second, more timely decision on this page, and two red
              fills is the screen shouting twice. Coming back to a parked
              project is the move its own hold just asked for, so it takes
              the fill and finishing drops to the quiet tier for that one
              case. Nothing is hidden; one of them is simply not shouted. */}
          <button className={"btn btn-block" + (expired ? "" : " btn-primary")} onClick={onFinish}>Mark Done</button>
          {/* Says it, does not block it. Finishing a project with open steps
              is a normal thing to do (the steps stopped mattering), and an
              app that argues with you at the finish line is the reason
              nobody marks anything done. */}
          {openSteps.length > 0 && (
            <div className="conn-meta proj-finish-note">
              {lineCase(openSteps.length === 1 ? "1 task is still open" : `${openSteps.length} tasks are still open`)}
            </div>
          )}
        </div>
      )}
      {!expired && pickUp}
      {/* A FINISHED PROJECT CAN BE OPENED AGAIN (Dave, 28 December 2026: "Everything should be EASY for users."). Finishing is not
          a toggle, and the finish block above leaves the page once it is done; nothing took its place, so the only way back was
          the edit sheet's status control. One quiet block, the page's only one. */}
      {onReopen && data.status === "done" && (
        <div className="pad-x conn-action">
          <button className="btn btn-block" onClick={onReopen}>Reopen Project</button>
        </div>
      )}
      <div className="screen-foot" />
    </div>
  );
}
