import { amountsHidden } from "../money/amountView";
import { KindGlyph } from "../shared/anatomy";
import { PageHero } from "../core/CorePage";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent } from "react";
import { onPressKey } from "../shared/pressable";
import type { Goal } from "../life/types";
import type { Project } from "../projects/types";
import type { GoalReach } from "./reach";
import { reachLine } from "./reach";
import type { MeasureState, Health, GoalPace } from "./measure";
import { HEALTH_LABEL, HEALTH_CLASS, nextMilestone } from "./measure";
import { CHECKIN_LABEL, type CheckinWord } from "./checkin";
import ProjectRowRuled from "./ProjectRowRuled";
import RowActionSheet from "../shared/RowActionSheet";
import { closable, projStatus, type ProjectRow } from "./progress";
import { savingsLine, savingsPct, savedRows, savedTotal } from "./savings";
import RemoveSavingsSheet from "./RemoveSavingsSheet";
import { catColor, goalTone } from "../shared/categories";
import { haptics } from "../shared/haptics";
import BackPill from "../shared/BackPill";
import { useLeaveVia } from "../shell/navOrigin";
import { fmtDay } from "../decisions/DecisionsFlow";
import { formatMoney } from "../money/types";
import { monthDay } from "../money/bills";
import { lineCase, titleCase } from "../shared/casing";
import { TargetGlyph, ForkGlyph, FolderGlyph, DollarGlyph } from "../shared/glyphs";
import { FormSheet, Group, FieldRow, Note } from "../shared/FormSheet";
import { distanceFor, todayISO } from "../tasks/grouping";
import { PenLine } from "../shared/icons";
import MilestoneActualSheet from "./MilestoneActualSheet";
import RuledSwipe from "../shared/RuledSwipe";
import RowMenuButton from "../shared/RowMenuButton";
import { useOptionalDecisions } from "../data/NotesProvider";
import type { DecisionRecord } from "../decisions/types";

// Session 6.6: a goal is a PLACE, not an edit form. One glance answers "is
// this moving, and what happens next": an aggregate progress line in the hero
// (counts live here and ONLY here; project rows carry next actions instead,
// so nothing on the page repeats), the linked projects, an Add Project that
// links to this goal at birth, and at most ONE gated link suggestion.

const CHEV = (
  <div className="chev" />
);
const PLUS = (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
);
const TARGET = (
  <TargetGlyph />
);


export default function GoalDetailPage({
  backTo = "All Areas", goal,
  reach,
  projects,
  measure = null,
  pace = null,
  health,
  onDrop,
  onOpenDecision,
  nextActionTextOf,
  suggestion,
  onBack,
  onEdit,
  onDelete,
  onOpenProject,
  onAddProject,
  onLinkSuggestion,
  onDismissSuggestion,
  onAddSavings,
  onEditSavings,
  onRemoveSavings,
  onAchieve,
  onReopen,
  onPickUp,
  moving = 0,
  rowOf,
  holdLineOf,
  onCloseProject,
  moveTargets = [],
  onMoveProject,
  checkin = null,
  onCheckin,
  onMilestoneDone,
  onMilestoneActual,
  onAddMilestone,
  onDeleteMilestone,
  onRenameMilestone,
}: {
  /** What Back goes to: the list he came from, or Life. */
  backTo?: string;
  goal: Goal;
  // ARCHITECTURE C: one object carries both routes into this goal's work, so
  // the page can never show a filed number and a tagged number derived from
  // two different passes over the data.
  reach: GoalReach;
  projects: Project[]; // linked to this goal
  // The open work this goal WATCHES through its areas. Never filed here, never
  // copied here: these are the same task records the Tasks tab renders.
  // PICKS 13/14/15, all DERIVED by the flow and passed in whole so this page
  // holds no second opinion about any of them.
  measure?: MeasureState | null;
  pace?: GoalPace | null;
  health?: Health;
  // PICK 17: putting a goal down on purpose, with the reason kept.
  onDrop?: (why: string) => void;
  // Pick 25: tapping the decision banner opens the record.
  onOpenDecision?: (id: string) => void;
  // True when the user actually has areas to pick from. Without it the empty
  // goal would be offered a door that opens onto nothing.
  nextActionTextOf: (projectId: string) => string | null;
  suggestion?: Project | null; // at most one, pre-gated by the caller
  onBack: () => void;
  onEdit: () => void;
  /** Delete a goal that was dropped (Alfred's deep audit 2026-10-13: a dropped goal had no way to be deleted). Asks first; the caller owns Undo. */
  onDelete?: () => void;
  onOpenProject: (id: string) => void;
  onAddProject: () => void;
  onLinkSuggestion?: (projectId: string) => void;
  onDismissSuggestion?: (projectId: string) => void;
  onAddSavings?: (amount: number) => void; // Money v1: append a dated entry
  /** Correct one logged entry's amount; index is its place in goal.data.saved. */
  onEditSavings?: (index: number, amount: number) => void;
  /** Remove one logged entry, after the confirm. */
  onRemoveSavings?: (index: number) => void;
  // Finishing a goal was buried in the edit sheet behind a segmented control.
  // The biggest moment in the app does not live inside a form.
  onAchieve?: () => void;
  // WHAT IS FINISHED OR PUT DOWN CAN BE TAKEN BACK (Dave, 28 December 2026: "Everything should be EASY for users."). An achieved
  // goal's page ended in nothing, and a dropped goal's page offered only Delete: the toast's Undo was the one way back, and it is
  // gone in seconds. The flow owns both writes and their Undo.
  onReopen?: () => void;
  onPickUp?: () => void;
  // C-35 (Astra, 2026-09-12): projects under this goal whose bucket is moving.
  moving?: number;
  // The goal's projects, drawn with the Projects lens's own row (Dave
  // 2026-09-13: "mirror goals"): the ranked row for its count and status, the
  // hold line, and Close when the work is done.
  rowOf?: (projectId: string) => ProjectRow | undefined;
  holdLineOf?: (projectId: string) => string | null;
  onCloseProject?: (projectId: string) => void;
  // Move to Goal from a project row here too (Dave 2026-09-13).
  moveTargets?: { id: string; title: string }[];
  onMoveProject?: (projectId: string, goalId: string | null) => void;
  // C-37: the last self-reported check-in, and the tap that records one.
  // The card renders only when the derived health is unmeasured and there is
  // no work to measure; nothing here ever touches GoalData.state.
  checkin?: { word: CheckinWord; on: string } | null;
  onCheckin?: (word: CheckinWord) => void;
  // C-36: ticking and adding milestones, written by the flow.
  onMilestoneDone?: (id: string, done: boolean) => void;
  /** Record what was reached and the day it was (M079). */
  onMilestoneActual?: (id: string, actual: string, on: string) => void;
  onAddMilestone?: (text: string) => void;
  /** Swipe left on a milestone: Delete (the flow owns the Undo). Swipe right on an open one is the tick. */
  onDeleteMilestone?: (id: string) => void;
  /** A milestone's new words, from the Rename sheet behind its row's menu. The flow stores them in Title Case and owns the Undo. */
  onRenameMilestone?: (id: string, text: string) => void;
}) {
  // THE ONE BACK (Dave 2026-10-18): the Life tab's Goals lens is where this page opens; a cross-tab jump names where it came from.
  const leave = useLeaveVia(backTo, onBack);
  const target = goal.data.moneyTarget;
  const progress = reach.progress;
  // Derived, never asserted: every task under every project of this goal is
  // closed AND nothing it watches is still open. Before architecture C this
  // read the filed side only, so a goal could offer to finish itself while
  // eight tagged tasks sat open in the areas it covers.
  const allWorkDone = !!progress && progress.total > 0 && progress.done >= progress.total;
  // Reaches NOTHING: no projects, no watched areas, no dollar target. Pick C
  // made "add a project" the wrong first move for this case. Tags are the
  // default way in ("tags by default, attach projects when big enough"), so
  // the loud offer on an empty goal is to name the areas it covers, which
  // costs two taps and usually fills the goal immediately from work that
  // already exists.
  const empty = projects.length === 0 && !target;
  // WAVE 4, DUPLICATE DOORS (2026-08-29). The page foot renders exactly one
  // primary, and on an empty untagged goal that primary IS "Add a Project".
  // Computed once, here, from the same three conditions the foot uses, so the
  // two can never drift into showing the same door twice or none at all.
  const bottomAddsProject =
    !!onAchieve && goal.data.state !== "achieved" && !goal.data.dropped && empty;
  // PICK 25 (Dave 2026-08-22): DECISIONS ATTACH TO THE GOAL. They already
  // could -- goals have been in the attach picker all along -- and the goal
  // page was the one place that never showed the result. The project page has
  // carried this banner since Screen 04: you reopen the thing six weeks later
  // and the reason is sitting there before you can second-guess it. A goal is
  // exactly where that matters most.
  //
  // Optional on purpose, matching ProjectDetailPage: outside a provider the
  // banner simply does not exist rather than crashing the page.
  const decisions = useOptionalDecisions();
  const [decision, setDecision] = useState<DecisionRecord | null>(null);
  useEffect(() => {
    if (!decisions) return;
    let on = true;
    void decisions.getByLink("goal", goal.id).then((d) => { if (on) setDecision(d); });
    return () => { on = false; };
  }, [decisions, goal.id]);
  const [dropOpen, setDropOpen] = useState(false);
  const [deleteAsk, setDeleteAsk] = useState(false);
  const [dropWhy, setDropWhy] = useState("");
  const [savingsOpen, setSavingsOpen] = useState(false);
  const [savingsAmt, setSavingsAmt] = useState("");
  // A tap on a logged entry: which one (its place in the stored list), and
  // which step of correcting it is open.
  const [savingsRow, setSavingsRow] = useState<{ index: number; step: "menu" | "edit" | "remove" } | null>(null);
  const [savingsEditAmt, setSavingsEditAmt] = useState("");
  const [savingsAll, setSavingsAll] = useState(false);
  const [moveFor, setMoveFor] = useState<string | null>(null);
  const movingProject = moveFor ? projects.find((x) => x.id === moveFor) ?? null : null;
  const live = goal.data.state !== "achieved" && !goal.data.dropped;
  // C-36
  // THE FIRST MILESTONE NEEDS NO MEASURE FIRST (Dave, 28 December 2026: "Everything should be EASY for users."). The section was
  // drawn only once Done Means had been set to Milestones in the edit sheet, so a new goal had nowhere to add its first one. A live
  // goal with no finish line of any kind (no measure, no dollar target) draws the head and its Add Milestone, and the first one
  // added starts the list. A goal measured another way is left alone: a list started there would replace its measure.
  const milestones = goal.data.measure?.kind === "milestones" ? goal.data.measure.items
    : !goal.data.measure && !target && live && onAddMilestone ? []
    : null;
  const next = nextMilestone(goal.data.measure);
  const [addingMs, setAddingMs] = useState(false);
  const [msDraft, setMsDraft] = useState("");
  const msInput = useRef<HTMLInputElement>(null);
  // THE WHOLE ROW IS THE DOOR (Dave 2026-09-15: "I want all rows
  // clickable"). A milestone has no page of its own, so its row does its one
  // reversible verb, the tick; the key path only answers the row itself, so
  // Enter on an inner control is that control's.
  // M079 (Dave, 22 December 2026: "Goal > Milestone > Record actual"): the tick is kept the moment it is made, and the sheet that follows
  // asks what was really reached and on which day. Cancel leaves the tick, dated today.
  const [recording, setRecording] = useState<string | null>(null);
  // THE MENU IS IN SIGHT (Dave, 28 December 2026: "Everything should be EASY for users."). Delete was the swipe and the hold alone,
  // and a milestone's words could not be changed at all. The tap is still the tick; the button at the right of each row opens
  // Rename and Delete, the door the task, note and money rows already wear (shared/RowMenuButton).
  const [msMenu, setMsMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const msDoor = (id: string, text: string) => (onRenameMilestone || onDeleteMilestone)
    ? <RowMenuButton what={titleCase(text)} onMenu={() => setMsMenu(id)} />
    : null;
  const menuFor = msMenu ? milestones?.find((m) => m.id === msMenu) ?? null : null;
  const renameValid = !!renameText.trim();
  const commitRename = () => { if (!renaming || !renameValid || !onRenameMilestone) return; onRenameMilestone(renaming, renameText.trim()); setRenaming(null); };
  const tick = (id: string, done: boolean) => { if (done) haptics.confirm(); else haptics.selection(); onMilestoneDone?.(id, done); if (done && onMilestoneActual) setRecording(id); };
  const rowKey = (fn: () => void) => (e: RKeyboardEvent) => { if (e.target === e.currentTarget) onPressKey(fn)(e); };
  const commitMs = () => { const v = msDraft.trim(); if (v && onAddMilestone) onAddMilestone(v); setMsDraft(""); setAddingMs(false); };
  // C-37: only where nothing can be measured and nothing is being worked.
  const askCheckin = !!onCheckin && health === "unmeasured" && !target && !goal.data.measure && !progress && reach.openTagged === 0
    && goal.data.state !== "achieved" && !goal.data.dropped;
  const ringPct = target ? Math.min(100, Math.round(savingsPct(target, goal.data.saved))) : 0;
  // The hero's one grey line. Empty when there is nothing to say (no work
  // filed, an empty measure, a finished goal with no record): the status
  // already says it, and a row with nothing to say shows nothing (§AK).
  const heroLine = measure ? measure.line : reachLine(reach, health === "done");
  const savingsValid = Number.isFinite(Number(savingsAmt)) && Number(savingsAmt) > 0;
  return (
    <div className="screen ruled proj-ruled goal-ruled">
      <div className="nav-bar">
        <BackPill label={leave.label} onClick={leave.onBack} />
        <div className="nav-title" />
        <button className="nav-action-text" onClick={onEdit}>Edit</button>
      </div>
      <PageHero className="hero-under-bar" title={titleCase(goal.data.title)} lead="How far along it is, and what moves it." />

      <div className="pad-x"><div className="card list-card-ruled proj-detail-hero">
        {/* C-35: on a dollar goal the ring shows the dollar measure, and the
            percent inside it is the one percent this page is allowed, because
            the bar below already draws the same number (G8 applies to text
            lines, not to the one ring). */}
        {target
          ? <div className="dring goal-ring" role="img" aria-label={savingsLine(target, goal.data.saved)} style={{ "--pct": `${ringPct}%` } as CSSProperties}><div><b>{ringPct}%</b><span>saved</span></div></div>
          // THE HERO GLYPH WEARS THE GOAL'S TONE (the ship-blocker review: it was a
          // flat graphite tile). The same tone the list row draws its target in
          // (goalTone: the watched area's colour, brand red when it watches
          // none), as a tile fill, so a goal looks the same on the way in as on
          // the way down the list, in both themes.
          : <div className={"proj-icon " + goalTone(goal.data.tags).replace("cat-fg-", "cat-bg-")}>{TARGET}</div>}
        {/* proj-detail-title, not nav-large: goal titles run long and the
            34px screen-title size wraps them badly */}
        {/* PICK 15: HEALTH IS DERIVED, NEVER TYPED. GoalData.state has said
            "on_track" since the day each goal was made and nothing has ever
            updated it. This reads the same evidence the rest of the page
            reads, at render time, and is never written back.
            Unmeasured says nothing (§AK, 2026-09-26): "No Measure" was a
            placeholder, and the check-in card below already asks about it. */}
        {health && health !== "unmeasured" && <div className={"eyebrow " + HEALTH_CLASS[health]}>{HEALTH_LABEL[health]}</div>}
        {/* C-35: the projects moving it. Counts only. A count with no state,
            so it is white (§AM, 2026-09-26), as the goal row draws the same
            count; the grey belongs to the measure line under it, which is
            the card's one grey (§AK counts per card, not per line). Not
            green: the count includes projects that are behind. */}
        {moving > 0 && goal.data.measure?.kind !== "projects" && <div className="facts"><span className="fact"><b>{lineCase(`${moving} ${moving === 1 ? "project" : "projects"}`)}</b></span></div>}
        {/* The ONLY place counts appear on this page. Honest null: a goal
            with no tasks under it yet draws no line instead of claiming 0%. A
            dollar target replaces the counts line with the DERIVED savings
            line (Money v1); the bar then tracks dollars, not tasks. */}
        {target ? (
          <>
            <div className="bp-sub">{savingsLine(target, goal.data.saved)}</div>
            {savedTotal(goal.data.saved) > 0 && !amountsHidden() && (
              <div className="bp-bar"><div className="bp-bar-fill" style={{ width: Math.max(2, savingsPct(target, goal.data.saved)) + "%" }} /></div>
            )}
          </>
        ) : (
          <>
            {/* A finish line outranks the task fractions: "2 of 3 This week"
                is what he asked to be measured on, and the task counts are
                the machinery under it. Without one, reachLine still says the
                honest thing about what the goal can see. */}
            {heroLine && <div className="bp-sub">{heroLine}</div>}
            {/* PICK 14: the arithmetic a date makes possible. Absent when
                there is nothing to pace. The date or the rate alone, in the
                Colour Key's tone for what it means (§AM, 2026-09-26): past
                its date red, due today or tomorrow amber, a date with room
                small caps, a rate the app worked out sky. */}
            {pace && <div className="facts"><span className={"fact " + pace.tone}>{pace.when}</span></div>}
            {(measure || progress) && (
              <div className="bp-bar"><div className="bp-bar-fill" style={{ width: Math.max(2, measure ? measure.pct : progress!.pct) + "%" }} /></div>
            )}
          </>
        )}
      </div></div>

      {/* C-37: THE CHECK-IN (Astra, 2026-09-12). Asked only because nothing
          here can be measured yet. Three words, one tap; the answer is an
          asked-rank strand linked to the goal and a goal.checkin event. It
          never writes GoalData.state and never changes derived health, so
          the moment a real measure arrives this card is gone and the
          measure speaks. */}
      {askCheckin && onCheckin && (
        <div className="pad-x"><div className="card pad goal-checkin">
          <div className="conn-name">How Is This Going?</div>
          {/* Plain words (E17, 28 December 2026): it said "Nothing Here Can Be Measured Yet". */}
          <div className="conn-meta">Nothing to Count Here Yet</div>
          <div className="dec-outcome-acts">
            {(["ahead", "on_track", "behind"] as CheckinWord[]).map((w) => (
              <button type="button" key={w} className={"pill-act" + (checkin?.word === w ? " on" : "")} aria-pressed={checkin?.word === w} onClick={() => onCheckin(w)}>{CHECKIN_LABEL[w]}</button>
            ))}
          </div>
          {/* The last answer is the pressed pill above; the line under it
              says only when, as a neutral date in small caps (§AM F5,
              2026-09-26). It was a receipt line, the tappable pile control,
              carrying the word, the date and two typed middle dots. */}
          {checkin && <div className="facts"><span className="fact date">Checked In {monthDay(checkin.on)}</span></div>}
        </div></div>
      )}

      {/* C-36: MILESTONES. The next one first, with its Done; then the list
          with the task-check anatomy; then Add Milestone. */}
      {milestones && (
        <>
          {next && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">Next Milestone</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {/* NO PILL ON A ROW (Dave 2026-10-05). The row is the door and its one
                    verb is the tick, so the state sits on the row as the same ring every
                    task wears (state, not a command) and the whole row does the tick. */}
                {/* row-tap: RuledSwipe's onOpen is the row's door, and its swipe is the check's second way */}
                <RuledSwipe label={titleCase(next.text)} className="task-row p2 ms-row"
                  rowProps={{ role: "button", tabIndex: 0, "aria-label": "Mark " + titleCase(next.text) + " done", onKeyDown: rowKey(() => tick(next.id, true)) }}
                  onOpen={() => tick(next.id, true)}
                  onRight={() => tick(next.id, true)}
                  onDelete={onDeleteMilestone ? () => onDeleteMilestone(next.id) : undefined}>
                  <div className="task-check-tap" role="checkbox" aria-checked={false} aria-label="Mark done"
                    onClick={(e) => { e.stopPropagation(); tick(next.id, true); }}>
                    <div className="task-check" />
                  </div>
                  <KindGlyph kind="goal" />
                  <div className="task-title">
                    {/* The head above says it is next; a grey "Up Next"
                        under the name said it twice (§AK, 2026-09-26). */}
                    <span className="task-name">{titleCase(next.text)}</span>
                  </div>
                  {msDoor(next.id, next.text)}
                </RuledSwipe>
              </div></div>
            </>
          )}
          {/* THE ADD IS ON THE HEAD (Dave 2026-10-05, locked: a section-level action
              lives in the head, never inside a card or at the foot of a list). With
              nothing to list there is no card, and no "No Milestones Yet" line (a row
              with nothing to say shows nothing): the head and its capsule are the
              section. */}
          <div className="sh2 sh2-quiet">
            <span className="t">Milestones</span>{milestones.length > 0 && <span className="n">{milestones.length}</span>}
            {onAddMilestone && !addingMs && <button className="see-all pill-action" onClick={() => setAddingMs(true)}>Add Milestone</button>}
          </div>
          {(milestones.length > 0 || addingMs) && (
          <div className="pad-x"><div className="card list-card-ruled">
            {milestones.map((m) => (
              /* row-tap: RuledSwipe's onOpen is the row's door, and its swipe is the check's second way */
              <RuledSwipe key={m.id} label={titleCase(m.text)} className={"task-row p2 ms-row" + (m.done ? " completed" : "")}
                rowProps={{ role: "button", tabIndex: 0, "aria-label": (m.done ? (onMilestoneActual ? "What you reached: " : "Mark not done: ") : "Mark done: ") + titleCase(m.text), onKeyDown: rowKey(() => { if (m.done && onMilestoneActual) setRecording(m.id); else tick(m.id, !m.done); }) }}
                onOpen={() => { if (m.done && onMilestoneActual) setRecording(m.id); else tick(m.id, !m.done); }}
                onRight={m.done ? undefined : () => tick(m.id, true)}
                onDelete={onDeleteMilestone ? () => onDeleteMilestone(m.id) : undefined}>
                <div
                  className="task-check-tap"
                  role="checkbox"
                  aria-checked={!!m.done}
                  aria-label={m.done ? "Mark not done" : "Mark done"}
                  onClick={(e) => { e.stopPropagation(); tick(m.id, !m.done); }}
                >
                  <div className={"task-check" + (m.done ? " done" : "")} />
                </div>
                <KindGlyph kind="goal" />
                <div className="task-title">
                  <span className="task-name">{titleCase(m.text)}</span>
                  {m.done && <div className="r-k"><span className="r-goal fact good">Done {monthDay(m.done)}</span>{m.actual && <span className="fact">{m.actual}</span>}</div>}
                </div>
                {msDoor(m.id, m.text)}
              </RuledSwipe>
            ))}
            {addingMs && onAddMilestone && (
              <div className="row" onClick={() => msInput.current?.focus()}>
                <input ref={msInput} className="input" placeholder="The Next Milestone · Enter Adds" value={msDraft} autoFocus
                  onChange={(e) => setMsDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitMs(); } if (e.key === "Escape") { setAddingMs(false); setMsDraft(""); } }}
                  onBlur={commitMs} />
              </div>
            )}
          </div></div>
          )}
        </>
      )}

      {recording && onMilestoneActual && milestones?.some((m) => m.id === recording) && (
        <MilestoneActualSheet item={milestones.find((m) => m.id === recording)!} today={todayISO()}
          onSave={(actual, on) => { onMilestoneActual(recording, actual, on); setRecording(null); }} onCancel={() => setRecording(null)} />
      )}
      {menuFor && (
        <RowActionSheet title={titleCase(menuFor.text)} onCancel={() => setMsMenu(null)} actions={[
          ...(onRenameMilestone ? [{ label: "Rename", onPick: () => { setRenameText(titleCase(menuFor.text)); setRenaming(menuFor.id); } }] : []),
          ...(onDeleteMilestone ? [{ label: "Delete", destructive: true, onPick: () => onDeleteMilestone(menuFor.id) }] : []),
        ]} />
      )}
      {renaming && onRenameMilestone && (
        <FormSheet title="Rename Milestone" onCancel={() => setRenaming(null)} saveDisabled={!renameValid} onSave={commitRename}>
          <Group label="Milestone">
            <FieldRow label="Name" ariaLabel="Milestone name" value={renameText} onChange={setRenameText} autoFocus enterKeyHint="go" onEnter={commitRename} />
          </Group>
        </FormSheet>
      )}
      {target && onAddSavings && (
        <>
          {/* BOTH CAPSULES ARE ON THE HEAD (Dave 2026-10-05): Add to Savings, and the
              fold that was a row at the foot of the list (See All, Show Fewer). With
              nothing saved there is no list to group, so there is no card either. */}
          <div className="sh2 sh2-quiet">
            <span className="t">Savings</span>{goal.data.saved && goal.data.saved.length > 0 && <span className="n">{goal.data.saved.length}</span>}
            <span className="sec-left">
              {(goal.data.saved?.length ?? 0) > 5 && (
                <button className="see-all pill-action" onClick={() => setSavingsAll((v) => !v)}>{savingsAll ? "Show Fewer" : "See All"}</button>
              )}
              <button className="see-all pill-action" onClick={() => { setSavingsAmt(""); setSavingsOpen(true); }}>Add to Savings</button>
            </span>
          </div>
          {(goal.data.saved?.length ?? 0) > 0 && (
          <div className="pad-x"><div className="card list-card-ruled">
            {savedRows(goal.data.saved).slice(0, savingsAll ? undefined : 5).map(({ entry: e, index }) => {
              const open = () => { if (onEditSavings || onRemoveSavings) setSavingsRow({ index, step: "menu" }); };
              return (
                <div className="task-row p2" key={index} role="button" tabIndex={0}
                  aria-label={`${formatMoney(e.amount)} on ${monthDay(e.d)}, edit or remove`}
                  onClick={open} onKeyDown={rowKey(open)}>
                  <div className="task-check-tap gm-slot"><DollarGlyph /></div>
                  {/* The day it was saved is a neutral date: small caps (§AM F5). */}
                  <div className="task-title"><span className="task-name">{formatMoney(e.amount)}</span><div className="r-k"><span className="fact date">{monthDay(e.d)}</span></div></div>
                </div>
              );
            })}
          </div></div>
          )}
        </>
      )}

      {decision && (
        <div className="pad-x">
          <div className="promo-card" role={onOpenDecision ? "button" : undefined} tabIndex={onOpenDecision ? 0 : undefined}
            onClick={onOpenDecision ? () => onOpenDecision(decision.id) : undefined}>
            <div className="promo-head">
              <div className="promo-badge b-purple"><ForkGlyph /></div>
              <div className="promo-body">
                <div className="promo-title">{decision.data.decision}</div>
                {/* §AK/§AM (2026-09-26), as the project page's banner: the
                    reason is the card's one grey, and only when there is one
                    ("No reason recorded" stated nothing). The day it was
                    decided is a neutral date, small caps on a facts line of
                    its own, never a middle dot typed into the reason. */}
                {decision.data.why && <div className="promo-sub">Because {decision.data.why}</div>}
                <div className="facts"><span className="fact date">Decided {fmtDay(decision.data.createdAt)}</span></div>
              </div>
              {onOpenDecision && <div className="chev promo-chev" />}
            </div>
          </div>
        </div>
      )}

      {/* THE ADD IS ON THE HEAD (Dave 2026-10-05). A goal with no projects, whose page already offers the filled Add a
          Project at the bottom, has no section at all: the primary is the one door, and a head over nothing would only
          say Projects. Otherwise the head holds the capsule, and the list under it is drawn only when there is one. */}
      {(projects.length > 0 || !bottomAddsProject) && (
        <div className="sh2 sh2-quiet">
          <span className="t">Projects</span>{projects.length > 0 && <span className="n">{projects.length}</span>}
          {!bottomAddsProject && <button className="see-all pill-action" onClick={onAddProject}>Add Project</button>}
        </div>
      )}
      {projects.length > 0 && (
      <div className="pad-x"><div className="card list-card-ruled">
        {projects.map((p) => {
          const row: ProjectRow = rowOf?.(p.id) ?? { project: p, progress: null, stalled: false, lastAt: null };
          return (
            <ProjectRowRuled key={p.id}
              title={p.data.title}
              glyphTone={"cat-fg-" + (p.data.category ? catColor(p.data.category) : "graphite")}
              next={nextActionTextOf(p.id)}
              meter={row.progress ? lineCase(`${row.progress.done} of ${row.progress.total} done`) : ""}
              hold={holdLineOf?.(p.id) ?? null}
              status={projStatus(row)}
              bar={row.progress}
              onOpen={() => onOpenProject(p.id)}
              onClose={closable(row) && onCloseProject ? () => onCloseProject(p.id) : undefined}
              onHold={onMoveProject ? () => setMoveFor(p.id) : undefined} />
          );
        })}
      </div></div>
      )}

      {movingProject && onMoveProject && (
        <RowActionSheet title="Move to Goal" onCancel={() => setMoveFor(null)} actions={[
          ...moveTargets.map((g) => ({ label: g.title, onPick: () => onMoveProject(movingProject.id, g.id), disabled: g.id === movingProject.data.goalId })),
          { label: "No Goal", onPick: () => onMoveProject(movingProject.id, null), disabled: !movingProject.data.goalId },
        ]} />
      )}

      {/* FROM YOUR AREAS IS GONE (Dave 2026-09-13: "Why are all of these random
          tasks and projects and goals combining?"). It listed every open task
          in the areas this goal watches, which is work nobody filed here and
          nothing on this page could edit, move or remove. A goal's page is its
          own projects; the tasks live on those projects and on Tasks. */}
      {suggestion && onLinkSuggestion && onDismissSuggestion && (
        <>
          <div className="sh2 sh2-quiet">
            <span className="t">Looks Related</span>
            <button className="see-all pill-action" aria-label="Dismiss suggestion" onClick={() => onDismissSuggestion(suggestion.id)}>Dismiss</button>
          </div>
          <div className="pad-x"><div className="card list-card-ruled">
            <div className="suggestion-row" role="button" tabIndex={0} aria-label={"Open " + suggestion.data.title}
              onClick={() => onOpenProject(suggestion.id)} onKeyDown={rowKey(() => onOpenProject(suggestion.id))}>
              <div className="sug-title">&ldquo;{suggestion.data.title}&rdquo;</div>
              <button className="btn-sm" onClick={(e) => { e.stopPropagation(); onLinkSuggestion(suggestion.id); }}>Link</button>
            </div>
          </div></div>
        </>
      )}
      <div className="screen-foot" />
      {savingsOpen && onAddSavings && (
        <FormSheet title="Add to Savings" onCancel={() => setSavingsOpen(false)} saveDisabled={!savingsValid}
          onSave={() => { if (!savingsValid) return; onAddSavings(Number(savingsAmt)); setSavingsOpen(false); }}>
          <Group label="Amount">
            <FieldRow tone="green" glyph={<DollarGlyph />} label="Dollars" value={savingsAmt} onChange={setSavingsAmt} placeholder="0" inputMode="decimal" ariaLabel="Amount in dollars" />
          </Group>
        </FormSheet>
      )}

      {savingsRow && (() => {
        const entry = (goal.data.saved ?? [])[savingsRow.index];
        if (!entry) return null;
        const close = () => setSavingsRow(null);
        if (savingsRow.step === "menu") {
          return (
            <RowActionSheet
              title={`Saved ${formatMoney(entry.amount)} on ${monthDay(entry.d)}`}
              actions={[
                ...(onEditSavings ? [{ label: "Edit Amount", onPick: () => { setSavingsEditAmt(String(entry.amount)); setSavingsRow({ index: savingsRow.index, step: "edit" }); } }] : []),
                ...(onRemoveSavings ? [{ label: "Remove Entry", destructive: true, onPick: () => setSavingsRow({ index: savingsRow.index, step: "remove" }) }] : []),
              ]}
              // The sheet calls this before a pick; the pick then sets the next step.
              onCancel={close}
            />
          );
        }
        if (savingsRow.step === "edit" && onEditSavings) {
          const valid = Number.isFinite(Number(savingsEditAmt)) && Number(savingsEditAmt) > 0;
          return (
            <FormSheet title="Edit Amount" onCancel={close} saveDisabled={!valid}
              onSave={() => { if (!valid) return; onEditSavings(savingsRow.index, Number(savingsEditAmt)); close(); }}>
              <Group label="Amount">
                <FieldRow tone="green" glyph={<DollarGlyph />} label="Dollars" value={savingsEditAmt} onChange={setSavingsEditAmt} placeholder="0" inputMode="decimal" ariaLabel="Amount in dollars" />
              </Group>
            </FormSheet>
          );
        }
        if (savingsRow.step === "remove" && onRemoveSavings) {
          return <RemoveSavingsSheet entry={entry} all={goal.data.saved} onRemove={() => { onRemoveSavings(savingsRow.index); close(); }} onCancel={close} />;
        }
        return null;
      })()}

      {/* WHAT THE PAGE OFFERS IS WHAT IS AVAILABLE (Dave 2026-08-22, picks 11
          and 8). Mark Achieved used to be the primary action on a goal with no
          projects, no tasks and no measure: the loudest control in the app
          inviting him to declare victory over something never started. And it
          said "Achieved" for a goal whose only evidence was task counts, which
          is a different claim: Raise 100k is not finished because a golf event
          is. So the offer follows the evidence.
            nothing under it  -> the move that exists is adding a project
            work all done     -> ask, do not assert
            work outstanding  -> the quiet tier; finishing early is allowed,
                                 it is just not the shouted move

          A LIVE GOAL CAN ALWAYS BE FINISHED (Dave, 28 December 2026, on his "Get a New Job" goal: he had the job and the page
          gave him Add a Project and Drop This Goal and no way to say it was done). The offer above took Mark Achieved off the
          page whenever nothing was filed under the goal, and a goal reached with nothing filed under it is exactly his case.
          Adding a project is still the first move on an empty goal; finishing stands under it in the quiet tier it has when
          work is outstanding. "Everything should be EASY for users": a basic action never waits on other content.
          THIS AMENDS PICKS 11 AND 8 OF 22 AUGUST 2026, by his order of 28 December 2026: the offer still follows the evidence (which
          button is filled is his ruling and did not move), and Mark Achieved is on every live goal's page whatever is filed under it. */}
      {onAchieve && goal.data.state !== "achieved" && !goal.data.dropped && empty && (
        <div className="pad-x conn-action">
          <button className="btn btn-primary btn-block" onClick={onAddProject}>Add a Project</button>
        </div>
      )}
      {onAchieve && goal.data.state !== "achieved" && !goal.data.dropped && (
        <div className="pad-x conn-action">
          {allWorkDone && !empty
            ? <button className="btn btn-primary btn-block" onClick={onAchieve}>All Work Done, Finish It</button>
            : <button className="btn btn-block" onClick={onAchieve}>Mark Achieved</button>}
        </div>
      )}

      {/* A FINISHED GOAL CAN BE OPENED AGAIN (Dave, 28 December 2026: "Everything should be EASY for users."). The page of an achieved
          goal ended in nothing, so a goal marked by mistake, or one that came back, stayed finished once the toast had gone. One
          quiet block, the page's only one; the flow puts the goal back among the live ones and gives the Undo. */}
      {onReopen && goal.data.state === "achieved" && !goal.data.dropped && (
        <div className="pad-x conn-action">
          <button className="btn btn-block" onClick={onReopen}>Reopen This Goal</button>
        </div>
      )}

      {/* PICK 17: DROPPING A GOAL WRITES A DECISION (Dave 2026-08-22).
          Deleting one threw away the only part worth keeping. Six weeks later
          the question is never "what was that goal called", it is "why did I
          stop", and the app had no answer because there was nothing left to
          ask. Dropping now writes a Decision Record linked to the goal, and
          the goal itself is KEPT: it stops counting as live, it stops
          nagging from Today, and its reason is one tap away forever.

          Quiet tier, always: putting something down is a legitimate move and
          the app should not argue, but it is never the shouted one. */}
      {onDrop && !goal.data.dropped && goal.data.state !== "achieved" && (
        <div className="pad-x conn-action">
          {/* WORDS ONLY (the hierarchy sweep, 26 December 2026: "Mark Achieved and Drop This Goal weigh the same"; his pick of
              22 December: "a second button is words only"). Finishing is the page's one block; putting it down stands under
              it as words, still a full 48 high and the full width to tap. */}
          <button className="btn btn-tertiary btn-block" onClick={() => { setDropWhy(""); setDropOpen(true); }}>Drop This Goal</button>
        </div>
      )}
      {goal.data.dropped && (
        <div className="pad-x conn-action">
          {/* LIFE-F-27 (2026-09-05): the second clause was unconditional, so
              a goal dropped without a decision record (the write can come
              back empty) promised a reason that is not in Decisions. The
              drop's own toast already branches on decisionId; this line
              says the date it has and nothing it does not.
              §AM (2026-09-26): the date is a neutral date, small caps on its
              own facts line; the pointer is the one grey, on the line under
              it, never joined to the date by a typed middle dot. */}
          <div className="facts"><span className="fact date">Dropped {monthDay(goal.data.dropped.on)}</span></div>
          {goal.data.dropped.decisionId && <div className="conn-meta">The Reason Is in Your Decisions</div>}
        </div>
      )}
      {/* A DROPPED GOAL CAN BE PICKED BACK UP (Dave, 28 December 2026: "Everything should be EASY for users."). Putting a goal down
          left Delete as the only move on its page. Coming back to it is the page's one block; deleting stands under it as words
          (his pick of 22 December: "a second button is words only"), still a full 48 high and the full width to tap. With no way
          to pick it up, Delete is the block it was. */}
      {goal.data.dropped && onPickUp && (
        <div className="pad-x conn-action">
          <button className="btn btn-block" onClick={onPickUp}>Pick It Back Up</button>
        </div>
      )}
      {goal.data.dropped && onDelete && (
        <div className="pad-x conn-action">
          <button className={onPickUp ? "btn btn-tertiary btn-block" : "btn btn-block"} onClick={() => setDeleteAsk(true)}>Delete This Goal</button>
        </div>
      )}
      {deleteAsk && onDelete && (
        <RowActionSheet title={`Delete \u201c${goal.data.title}\u201d, Restore It With Undo`} cancelFirst onCancel={() => setDeleteAsk(false)}
          actions={[{ label: "Delete Goal", destructive: true, onPick: onDelete }]} />
      )}
      {dropOpen && onDrop && (
        <FormSheet title="Drop This Goal" saveLabel="Drop It" onCancel={() => setDropOpen(false)} onSave={() => { onDrop(dropWhy.trim()); setDropOpen(false); }}>
          <Group label="Why">
            {/* Never disabled. A reason you cannot articulate at 11pm is
                still a real reason, and a Save that refuses to save is
                how a record stops getting written at all. */}
            <FieldRow tone="purple" glyph={<PenLine className="ic" />} value={dropWhy} onChange={setDropWhy} placeholder="e.g. the season ended" ariaLabel="Why" right={false} />
          </Group>
          <Note>Optional · Whatever you write is kept with the decision</Note>
        </FormSheet>
      )}

    </div>
  );
}
