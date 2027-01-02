import { useRecentlyDeleted } from "../shared/RecentlyDeleted";
import { recordReads } from "../ai/whatItSees";
import { sendThisOnce } from "../ai/sendOnce";
import { useSaysSpot } from "../shell/lastPlace";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useProjects, useCategories, useGoals, useTasks, useNotes, useDecisions, useOptionalGym, useOptionalMetrics, useOptionalStrands, useOptionalPeople, useOptionalSchedule } from "../data/NotesProvider";
import type { Person } from "../people/types";
import type { EventItem } from "../schedule/types";
import { sheetEvents } from "../schedule/sheetEvents";
import { sheetProjects, sheetPeople } from "../tasks/screens/sheetLinks";
import { checkinText, readCheckin, CHECKIN_LABEL, type CheckinWord } from "./checkin";
import { ENTITY_GOAL } from "../life/types";
import { bucketOf, type ProjectRow } from "./progress";
import type { Project, ProjectData } from "../projects/types";
import type { Goal, GoalData } from "../life/types";
import { goalStatus } from "./goalStatus";
import type { Category } from "../categories/types";
import type { TaskItem } from "../tasks/TasksService";
import { saveTaskEdit } from "../tasks/saveTaskEdit";
import BiggerPicturePage from "./BiggerPicturePage";
import Payoff, { payoffLine } from "../shared/Payoff";
import ProjectSheet from "../projects/ProjectSheet";
import TaskSheet, { type TaskDraft } from "../tasks/screens/TaskSheet";
import type { Recurrence } from "../notes/types";
import ProjectDetailPage from "../projects/ProjectDetailPage";
import { loadLinks, linkedThreadsFor } from "../messages/threadLink";
import { attemptWrite } from "../shared/guard";
import { unfileProject, refileProject, type UnfiledFromProject } from "../projects/unfile";
import { unfileGoal, refileGoal, type UnfiledFromGoal } from "../life/unfileGoal";
import { linksBackWords } from "../data/trash";
import GoalSheet from "../life/GoalSheet";
import { rankProjects } from "./progress";
import { reachOf, type GoalReach, fileableGoals, sheetGoals } from "./reach";
import { measureState, paceLine, healthOf, type MeasureContext } from "./measure";
import { learnedDurations, readCommittedDurationsWindowed } from "../schedule/learnedDurations";
import { supabase } from "../auth/supabaseClient";
import type { WindowClient } from "../brain/window";
import type { Workout } from "../gym/types";
import type { MetricLog } from "../gym/metrics";
import { holdLine } from "../projects/shape";
import { openWorkOf } from "../today/goalPulse";
import GoalDetailPage from "./GoalDetailPage";
import { relatedProjectsForGoal, nextActionOf, isLinkDismissed, dismissLink } from "./related";
import { stalledCandidate, dismissProjStep, PROJ_STEP_KEY } from "./stalled";
import { readSamples } from "../shared/timeSense";
import { usePushDepth } from "../shared/pushNav";
import { emit } from "../events";
import { useAI } from "../ai/useAI";
import { useAIContext } from "../ai/useAIContext";
import { identityToText } from "../ai/context";
import { firstStepPrompt, parseFirstStep } from "../tasks/firstStep";
import { showToast } from "../shared/toast";
import { cardAway } from "../shared/cardAway";
import { editSavedAt, removeSavedAt } from "./savings";
import { todayISO } from "../tasks/grouping";
import { TargetGlyph, FolderOpenGlyph } from "../shared/glyphs";
import NoticeCard from "../today/NoticeCard";
import { Facts } from "../messages/factsLine";
import { lineCase, titleCase } from "../shared/casing";

// Hoisted: a fresh object per render would make every consumer's memo stale.
const EMPTY_REACH: GoalReach = { filedIds: [], taggedIds: [], openTagged: 0, progress: null };

type Sheet =
  | { kind: "closed" }
  | { kind: "newProject"; goalId?: string } // contextual add: born linked
  | { kind: "editProject"; id: string }
  | { kind: "newGoal" }
  | { kind: "editGoal"; id: string }
  // A project STEP is a task. The row had a whole button branch waiting for a
  // handler that no caller ever passed (2026-08-24 audit), so you could tick a
  // step off and never open it.
  | { kind: "editStep"; id: string }
  | { kind: "newStep"; projectId: string };

// One surface for goals and projects. Replaces LifeMapFlow and ProjectsFlow.
// openGoalId (2026-08-09): goal deep-links used to be set by the shell and
// then dropped on the floor here, so tapping a linked goal landed on the
// list instead of the goal.
export default function BiggerPictureFlow({ openId, openNonce, onOpenConsumed, openGoalId, goalNonce, onGoalConsumed, onOpenNote, onOpenDecision, onGoEmail, lens = "goals", title, segments, onExit }: {
  openId?: string; openGoalId?: string;
  /** THE LISTS FOLD (remodel stage 2b, Alfred's audit items 7 and 8: Goals and Projects fold in). With onExit this flow hosts
   *  one goal or project page and never draws the list: when no page is open it hands back, and the Life tab shows Areas. */
  onExit?: () => void;
  // LIFE-F-07 (2026-09-05): both ids used to be read once, in the useState
  // initialisers below, so searching a project while already on Life >
  // Projects (or a goal on Goals, or tapping one in Recent Captures) closed
  // the overlay onto the list it was already showing: LifeFlow only remounts
  // this flow when the LENS changes, and a lens that is already right changes
  // no key. The nonces come from the shell's one-shot intents
  // (shell/intents.ts) so asking for the same id twice still navigates.
  openNonce?: number; goalNonce?: number;
  // LIFE-F-08 (2026-09-05): and the callbacks that spend them. Without these
  // the id sat in the shell until a bottom-tab tap, so opening a project,
  // going Back, tapping Goals and tapping Projects opened the detail over
  // the list on its own.
  onOpenConsumed?: () => void; onGoalConsumed?: () => void;
  onOpenNote?: (id: string) => void; onOpenDecision?: (id: string) => void;
  // EMAIL-F-19 (2026-09-05): opens a conversation filed under this project
  // in the Email tab. Absent outside the shell, in which case the linked
  // conversations still list, they simply do not navigate.
  onGoEmail?: (threadId: string) => void;
  // LIFE (2026-09-01): which zoom level this render is, and the head it
  // wears when it is a segment of the Life tab. See BiggerPicturePage.
  lens?: "projects" | "goals"; title?: string; segments?: ReactNode;
} = {}) {
  const projectsSvc = useProjects();
  const goalsSvc = useGoals();
  const catsSvc = useCategories();
  const tasksSvc = useTasks();
  const notesSvc = useNotes();
  const decisionsSvc = useDecisions();

  const [projects, setProjects] = useState<Project[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const reloadRef = useRef<() => unknown>(() => undefined);
  // The list's last line and the Trash it opens, standing on this lens's kind (E1, E6).
  const deleted = useRecentlyDeleted(onExit ? null : lens === "projects" ? "project" : "goal", title ?? (lens === "projects" ? "Projects" : "Goals"), lens === "projects" ? projects : goals, () => void reloadRef.current());
  const [categories, setCategories] = useState<Category[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  // ONE GOAL, ONE STORY (Dave 2026-09-10, on health-specific goals). A lift or
  // training goal is measured off the WORKOUT LOG, not off filed projects, and
  // measureState has always known how to read one -- it just needs the
  // workouts (measure.ts:126). This flow never passed them, so a squat goal
  // read as a full bar on the health page and as "No Measure" on the Life >
  // Goals lens two taps away: the same goal telling two different stories.
  // Optional because the gym service is not mounted in every test harness,
  // and absent simply means those two measure kinds read as unmeasured, which
  // is exactly what they did before.
  const gymSvc = useOptionalGym();
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  // Same story, one measure kind over (Dave's ask 2026-09-12): a metric goal
  // reads MetricLog[], not the workout list, and without it a weight goal
  // read as a full bar on the Health page and unmeasured here. Same optional
  // contract: absent metrics service, absent evidence, unmeasured -- exactly
  // what it did before this measure kind existed.
  const metricsSvc = useOptionalMetrics();
  const [metricLogs, setMetricLogs] = useState<MetricLog[]>([]);
  // C-37 (Astra, 2026-09-12): the check-ins, read back off the strands
  // linked to each goal. Optional store, optional card.
  const strandsSvc = useOptionalStrands();
  const [checkins, setCheckins] = useState<Map<string, { word: CheckinWord; on: string }>>(new Map());
  const loadCheckins = useCallback(async () => {
    if (!strandsSvc) return;
    try {
      const all = await strandsSvc.list();
      const m = new Map<string, { word: CheckinWord; on: string }>();
      for (const s of all) {
        if (s.data.link?.entityType !== ENTITY_GOAL) continue;
        const c = readCheckin(s.data.text);
        if (!c) continue;
        const cur = m.get(s.data.link.entityId);
        if (!cur || cur.on < c.on) m.set(s.data.link.entityId, c);
      }
      setCheckins(m);
    } catch { /* the card simply shows no last check-in */ }
  }, [strandsSvc]);
  useEffect(() => { void loadCheckins(); }, [loadCheckins]);
  const checkinOf = useCallback((id: string): string | null => {
    const c = checkins.get(id);
    return c ? CHECKIN_LABEL[c.word] : null;
  }, [checkins]);
  // C-35: the projects under a goal whose bucket is moving.
  const movingOf = useCallback((id: string): number =>
    projectRowsRef.current.filter((r) => r.project.data.goalId === id && bucketOf(r) === "moving").length, []);
  const [sheet, setSheet] = useState<Sheet>({ kind: "closed" });
  const projectRowsRef = useRef<ProjectRow[]>([]);
  const [payoff, setPayoff] = useState<{ kind: "project" | "goal"; title: string; line: string } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(openId ?? null);
  const [goalDetailId, setGoalDetailId] = useState<string | null>(openGoalId ?? null);
  // The project or goal whose page is open, for a return to it (shell/lastPlace.ts).
  useSaysSpot(detailId ? "project" : goalDetailId ? "goal" : null, detailId ?? goalDetailId);
  // LIFE-F-07: open on an id that ARRIVES, the way TasksFlow already does for
  // a task (TasksFlow.tsx:349-352), not only on one that was there at mount.
  useEffect(() => {
    if (!openId) return;
    setDetailId(openId);
    onOpenConsumed?.();
     
  }, [openId, openNonce]);
  useEffect(() => {
    if (!openGoalId) return;
    setGoalDetailId(openGoalId);
    onGoalConsumed?.();
     
  }, [openGoalId, goalNonce]);
  // Bumps after a dismissal so the derived suggestion re-reads storage.
  const [dismissTick, setDismissTick] = useState(0);
  const [linkedNotes, setLinkedNotes] = useState<{ id: string; title: string; category: string }[]>([]);
  const [loading, setLoading] = useState(true);
  // THE SAME FIVE ROWS HERE TOO (Dave 2026-09-16 "same 5 options"; pass-off
  // 2026-09-26). This flow handed the task sheet no people and no events,
  // so a step opened from a project had a shorter Where group than the same
  // task opened from Life. The lists come from the same services every
  // other flow reads; optional, because a bench renders this flow without
  // them.
  const peopleSvc = useOptionalPeople();
  const schedSvc = useOptionalSchedule();
  const [people, setPeople] = useState<Person[]>([]);
  const [allEvents, setAllEvents] = useState<EventItem[]>([]);

  // The first read failed with nothing on screen (research standard, section 5 rule 18, 2026-10-19): the skeleton sat for good. The page says what
  // could not be read and offers Retry; a later refresh that fails keeps what is on screen.
  const [loadFailed, setLoadFailed] = useState(false);
  const loadedRef = useRef(false);
  const read = useCallback(async () => {
    const [p, g, c, t, w, ml, ppl, ev] = await Promise.all([
      projectsSvc.list(), goalsSvc.list(), catsSvc.list(), tasksSvc.listTasks(),
      gymSvc ? gymSvc.listWorkouts() : Promise.resolve([] as Workout[]),
      metricsSvc ? metricsSvc.listLogs() : Promise.resolve([] as MetricLog[]),
      peopleSvc ? peopleSvc.list() : Promise.resolve([] as Person[]),
      schedSvc ? schedSvc.listEvents() : Promise.resolve([] as EventItem[]),
    ]);
    setProjects(p); setGoals(g); setCategories(c); setTasks(t); setWorkouts(w); setMetricLogs(ml); setPeople(ppl); setAllEvents(ev); setLoading(false);
  }, [projectsSvc, goalsSvc, catsSvc, tasksSvc, gymSvc, metricsSvc, peopleSvc, schedSvc]);
  const reload = useCallback(async () => {
    try {
      await read();
      loadedRef.current = true;
      setLoadFailed(false);
    } catch {
      if (!loadedRef.current) setLoadFailed(true);
    }
  }, [read]);
  reloadRef.current = reload;
  useEffect(() => { void reload(); }, [reload]);

  useEffect(() => {
    if (!detailId) { setLinkedNotes([]); return; }
    let on = true;
    notesSvc.notesLinkedTo(detailId).then((n) => { if (on) setLinkedNotes(n); });
    return () => { on = false; };
  }, [detailId, notesSvc]);

  usePushDepth(detailId ? 2 : goalDetailId ? 1 : 0);

  // Derived, never self-reported. Samples are read once per render pass.
  const samples = useMemo(() => readSamples(), [tasks]);
  // PICK 22: the SAME learned per-category durations Plan My Day places
  // blocks with, so a project's stated size and its calendar footprint can
  // never tell two different stories.
  //
  // S4-Q28 (2026-09-04): read through the window, not just this device's
  // local log, so the same durations a second device committed count here
  // too. See learnedDurations.ts's readCommittedDurationsWindowed.
  const [estimates, setEstimates] = useState<Record<string, number>>({});
  useEffect(() => {
    let on = true;
    readCommittedDurationsWindowed(supabase as unknown as WindowClient | null, Date.now()).then((samples) => {
      if (on) setEstimates(learnedDurations(samples, Date.now()));
    });
    return () => { on = false; };
  }, []);
  const estimateFor = useCallback((cat: string) => estimates[cat] ?? 45, [estimates]);
  const projectRows = useMemo(
    () => rankProjects(projects, tasks, samples, Date.now()),
    [projects, tasks, samples],
  );
  projectRowsRef.current = projectRows;
  // ARCHITECTURE C: one derivation per goal, memoised across the page and the
  // detail view so the list row and the hero can never disagree.
  const reachCache = useMemo(() => {
    const m = new Map<string, ReturnType<typeof reachOf>>();
    for (const g of goals) m.set(g.id, reachOf(tasks, projects, g));
    return m;
  }, [goals, tasks, projects]);
  const reachOfGoal = useCallback(
    (id: string) => reachCache.get(id) ?? EMPTY_REACH,
    [reachCache],
  );

  const detail = detailId ? projects.find((p) => p.id === detailId) : undefined;
  const editingProject = sheet.kind === "editProject" ? projects.find((p) => p.id === sheet.id) : undefined;
  const editingGoal = sheet.kind === "editGoal" ? goals.find((g) => g.id === sheet.id) : undefined;

  // Stalled-project First Step (6.7): an active project with nothing open
  // under it is stuck by definition. One offer at a time; dismissals stay
  // quiet for 7 days; AI drafts the smallest opening move, accepting creates
  // it born-linked and due today.
  const ai = useAI();
  const gatherContext = useAIContext();
  const today = todayISO();
  const [projStep, setProjStep] = useState<{ projectId: string; step: string } | null>(null);
  const [projStepBusy, setProjStepBusy] = useState(false);
  const stalled = useMemo(
    () => (ai.available && !loading ? stalledCandidate(projects, tasks, today) : null),
    // dismissTick re-reads dismissal storage after Not Now
    [ai.available, loading, projects, tasks, today, dismissTick],
  );
  const projStepAsk = async () => {
    if (!stalled || projStepBusy) return;
    // A project in a private area, or under a goal that watches one, asks first, each time (fine:96; ai/sendOnce.ts).
    if (!(await sendThisOnce(stalled.data, goals.find((g) => g.id === stalled.data.goalId)?.data))) return;
    setProjStepBusy(true);
    try {
      // Same shared prompt as the task-level First Step in TasksFlow: one
      // feature, one wording, one system prompt (Phase 3). Context failure
      // must not block the offer.
      const identity = await gatherContext().then(identityToText).catch(() => "");
      const p = firstStepPrompt(stalled.data.title, "project", identity);
      const step = parseFirstStep(await ai.complete([{ role: "user", content: p.user }], p.system, { reads: recordReads(stalled.data) }));
      if (!step) throw new Error("empty");
      setProjStep({ projectId: stalled.id, step });
    } catch {
      showToast({ error: true, message: "Couldn't Reach HAiGEN \u00b7 Try Again" });
    } finally {
      setProjStepBusy(false);
    }
  };
  // B12 (2026-08-24): fires once. The busy flag is shared with First Step's
  // ask, so it must ALWAYS release: an early return that kept it set would
  // dead-lock the sibling button, which is worse than the double write.
  // The double-write B12 tolerated became visible (Dave 2026-08-26: "Update
  // workout feature" twice on Today). Accepting a step that already exists
  // open on the project is a no-op create; everything else about the accept
  // (dismissal, event, receipt) still runs, so the button never dead-ends.
  const stepExists = (text: string, projectId: string) =>
    tasks.some((t) => !t.data.done && t.data.projectId === projectId && t.data.text.trim().toLowerCase() === text.trim().toLowerCase());
  const projStepAccept = async () => {
    if (projStepBusy || !projStep || !stalled || projStep.projectId !== stalled.id) return;
    setProjStepBusy(true);
    try {
      if (!stepExists(projStep.step, stalled.id)) await tasksSvc.createTask(projStep.step, { projectId: stalled.id, category: stalled.data.category || undefined, due: today });
      dismissProjStep(stalled.id, today);
      setProjStep(null);
      setDismissTick((n) => n + 1);
      emit({ type: "suggestion.accepted", props: { kind: "proj_step" } });
      await reload();
      showToast({ message: "First Step on Today" });
    } finally {
      setProjStepBusy(false);
    }
  };
  // PICK 21: the same offer, aimed at the project he is LOOKING AT rather
  // than the one the list picked. Separate state deliberately: the two offers
  // can be on screen in the same session and must not overwrite each other.
  const [openStep, setOpenStep] = useState<{ projectId: string; step: string } | null>(null);
  const [openStepBusy, setOpenStepBusy] = useState(false);
  const openStepAsk = async (proj: Project) => {
    if (openStepBusy) return;
    if (!(await sendThisOnce(proj.data, goals.find((g) => g.id === proj.data.goalId)?.data))) return;
    setOpenStepBusy(true);
    try {
      const identity = await gatherContext().then(identityToText).catch(() => "");
      const p = firstStepPrompt(proj.data.title, "project", identity);
      const step = parseFirstStep(await ai.complete([{ role: "user", content: p.user }], p.system, { reads: recordReads(proj.data) }));
      if (!step) throw new Error("empty");
      setOpenStep({ projectId: proj.id, step });
    } catch {
      showToast({ error: true, message: "Couldn't Reach HAiGEN \u00b7 Try Again" });
    } finally {
      setOpenStepBusy(false);
    }
  };
  const openStepAccept = async (proj: Project) => {
    if (openStepBusy || !openStep || openStep.projectId !== proj.id) return;
    setOpenStepBusy(true);
    try {
      if (!stepExists(openStep.step, proj.id)) {
        await attemptWrite(() => tasksSvc.createTask(openStep.step, {
          projectId: proj.id, category: proj.data.category || undefined, due: today,
        }));
      }
      setOpenStep(null);
      emit({ type: "suggestion.accepted", props: { kind: "proj_step" } });
      await reload();
      showToast({ message: "First Step on Today" });
    } finally {
      setOpenStepBusy(false);
    }
  };
  const projStepDismiss = () => {
    if (!stalled) return;
    cardAway(PROJ_STEP_KEY, () => { dismissProjStep(stalled.id, today); setProjStep(null); setDismissTick((n) => n + 1); }, () => { setProjStep(projStep); setDismissTick((n) => n + 1); });
    emit({ type: "suggestion.dismissed", props: { kind: "proj_step" } });
  };

  // ---- The life frame (merged here 2026-08-26; model in review/life.ts) ----
  // THE AREA-PULSE MACHINERY IS RETIRED WITH THE ENTITY (2026-08-29, the
  // unification). evidenceByArea / starvedArea / areaWordOf / the quiet-area
  // card all rode life_area, which nothing else in the app pointed at and
  // no onboarding ever created. The goal-level pulse (comeback and heavy
  // words) survives untouched -- it was always derived per goal (bigger/goalStatus.ts).
  // update() resolving false means the row is gone (a stale cache id): a
  // failed save to the person tapping, so it throws into the guard.
  const mustUpdate = async (p: Promise<boolean>) => { if (!(await p)) throw new Error("row missing"); };

  // The goal a project climbs to, by title, for the task sheet's derived Goal
  // row (Dave 2026-09-09: "task modals need to include events and goals as
  // well... it should autofill when it can"). Dropped and achieved goals do
  // not answer: a task filed today is not "for" something he abandoned or
  // already finished.
  const goalTitleOf = (id: string | undefined) => {
    if (!id) return undefined;
    const g = goals.find((x) => x.id === id);
    return g && !g.data.dropped && g.data.state !== "achieved" ? g.data.title : undefined;
  };

  // THE ONE ASK. The quiet-area card retired with the area entity; the
  // stalled project is the ask now, still at most one.
  // THE ONE ASK AS A NOTICE ROW (Goals and Projects, Dave 2026-09-02: "A
  // notice row"). On the Life tab the stalled-project ask wears the same
  // anatomy as a mail notice on Today: the tile in orange, the project's
  // name, one line of why, one pill. Not Now is the swipe. It sits in the
  // list instead of over it.
  // THREE THINGS WERE WRONG WITH THIS ROW (Dave 2026-09-09: "why is there a
  // random goal at the top that I can't even click on? Remove this or give
  // the concept real value to the user and it has to be fully functional").
  //
  // It is a stalled PROJECT, and it was wearing the goal target, which is the
  // glyph every goal row on that same screen wears -- so on the Goals segment
  // it read as a goal he did not recognise. It now wears the folder, the mark
  // its own kind uses everywhere else.
  //
  // Its body did nothing. A notice row is tappable when it is given onOpen
  // (NoticeCard :269), and this one never was, so the one thing a person
  // instinctively does with a named row -- tap the name -- was dead. It opens
  // the project now.
  //
  // And it was showing on the Goals segment, where nothing else on screen is
  // a project. The ask lives with its own kind: Projects. See the `offer`
  // gate in BiggerPicturePage.
  const stalledRow = stalled ? (
    <div className="heads-up-stream stream-grouped one-ask-row">
      <div className="card stream-card">
        <NoticeCard
          form="row"
          icon={<FolderOpenGlyph />}
          tone="cat-fg-orange"
          title={titleCase(stalled.data.title)}
          // ITS MOMENT HAS COME (Dave 2026-10-05): a project with nothing moving is the ask, so its one verb shows on the row as
          // text, the same action as the swipe. No capsule on a row.
          due
          // STALLED IS AMBER (2026-10-05, the catalog hard gate): why this row is here is
          // the key's "needs you soon", and it was drawn in the row's plain grey.
          sub={projStep && projStep.projectId === stalled.id ? "Start With: " + projStep.step : <Facts facts={[{ text: "Nothing Is Moving Here", tone: "warn" }]} />}
          action={projStep && projStep.projectId === stalled.id
            ? { label: projStepBusy ? "Adding…" : "Add", onClick: () => void projStepAccept() }
            : { label: projStepBusy ? "Thinking…" : "First Step", onClick: () => void projStepAsk() }}
          onOpen={() => setDetailId(stalled.id)}
          onDismiss={projStepDismiss}
        />
      </div>
    </div>
  ) : null;

  // Finishing something big earns a moment. Only on the TRANSITION into done:
  // saving an already-finished project must not re-congratulate anyone.
  // B10/B12 (2026-08-23): DELETING SOMETHING SHOULD NOT BE SILENT AND SHOULD
  // NOT BE FINAL.
  //
  // These four call sites did `await svc.remove(id)` and closed the sheet.
  // No attemptWrite, so a failed delete was completely invisible AND the
  // sheet closed anyway, which reads as success. No undo, on a record that
  // took real thought to write. Deleting a project also orphans every task
  // pointing at it, and deleting a goal orphans its projects.
  //
  // The shape is DecisionsFlow's, which already got this right: snapshot the
  // data, guard the write, and hand back an Undo that recreates it.
  //
  // LIFE-F-25 (2026-09-05): the recreated record used to get a NEW id, so
  // undoing the delete of a project with six filed tasks gave the project
  // back and left all six reading "No project" (a goal came back with its
  // projects unfiled the same way), while the toast said only "Project
  // deleted". It comes back under its OWN id now, which is what makes the
  // links real again: nothing else points at anything, and the row is gone
  // by the time Undo is tappable, so the id is free to take (the pattern
  // NotesService.restoreNote uses, HMN-F-15).
  // DELETE A STEP, from its sheet or by swiping it, with the same Undo. recreateFrom is the one function every Undo-after-delete
  // calls (B1-3), and with the old id the step comes back as itself, checklist, plan, extra areas and repeat included
  // (LIFE-F-15, 2026-09-05).
  const deleteStep = async (id: string, fromSheet: boolean) => {
    const kept = tasks.find((x) => x.id === id)?.data;
    const ok = await attemptWrite(() => tasksSvc.deleteTask(id));
    if (fromSheet) setSheet({ kind: "closed" });
    await reload();
    if (!ok || !kept) return;
    showToast({
      message: "Step Deleted",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        await attemptWrite(() => tasksSvc.recreateFrom(kept, id));
        await reload();
      })(),
    });
  };

  const removeWithUndo = async (
    kind: "project" | "goal",
    id: string,
    close: () => void,
  ) => {
    const svc = kind === "project" ? projectsSvc : goalsSvc;
    const kept = (kind === "project" ? projects : goals).find((x) => x.id === id)?.data;
    // The unfiling the comment above this function names and never did: a
    // project delete orphans its tasks, a goal delete orphans its projects,
    // same unresolved-pointer shape unfileArea already fixes for areas.
    let unfiledTasks: UnfiledFromProject = { tasks: [] };
    let unfiledProjects: UnfiledFromGoal = { projects: [] };
    const ok = await attemptWrite(async () => {
      if (kind === "project") unfiledTasks = await unfileProject(id, tasksSvc);
      else unfiledProjects = await unfileGoal(id, projectsSvc);
      await svc.remove(id);
    });
    if (!ok) return; // attemptWrite already said what went wrong; sheet stays open
    close();
    await reload();
    if (!kept) return;
    showToast({
      message: kind === "project" ? "Project Deleted" : "Goal Deleted",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        await attemptWrite(() => svc.create(kept as never, id));
        // The links go back by the Trash's own rule, and what came back is said (M050; data/trash.ts).
        let links = "";
        if (kind === "project") await attemptWrite(async () => { links = linksBackWords(await refileProject(id, unfiledTasks, tasksSvc)); });
        else await attemptWrite(async () => { links = linksBackWords(await refileGoal(id, unfiledProjects, projectsSvc)); });
        if (links) showToast({ message: `${kind === "project" ? "Project" : "Goal"} Restored \u00b7 ${links}` });
        await reload();
      })(),
    });
  };

  // LIFE-F-17 (2026-09-05): these two saves ran naked. A rejected create or
  // update left the sheet open with its button reading "Saving" for good,
  // Cancel the only way out and the draft lost, and on a project marked Done
  // the celebration played over a write that had failed. Both writes are
  // guarded now, the sheet closes only when the write landed, and the payoff
  // is gated on the same boolean. Returning it lets the sheet release its
  // own latch (see ProjectSheet / GoalSheet).
  const saveProject = async (d: ProjectData): Promise<boolean> => {
    const was = sheet.kind === "editProject" ? projects.find((p) => p.id === sheet.id)?.data.status : undefined;
    let ok = true;
    if (sheet.kind === "newProject") ok = await attemptWrite(() => projectsSvc.create(d));
    else if (sheet.kind === "editProject") ok = await attemptWrite(() => mustUpdate(projectsSvc.update(sheet.id, d)));
    if (!ok) return false;
    setSheet({ kind: "closed" });
    await reload();
    if (d.status === "done" && was !== "done" && sheet.kind === "editProject") {
      const mine = tasks.filter((t) => (t.data as { projectId?: string }).projectId === sheet.id);
      setPayoff({
        kind: "project",
        title: d.title,
        line: payoffLine({ tasksDone: mine.filter((t) => (t.data as { done?: boolean }).done).length }),
      });
    }
    return true;
  };
  const saveGoal = async (d: GoalData): Promise<boolean> => {
    const before = sheet.kind === "editGoal" ? goals.find((g) => g.id === sheet.id)?.data : undefined;
    const was = before?.state;
    let ok = true;
    if (sheet.kind === "newGoal") ok = await attemptWrite(() => goalsSvc.create(d));
    else if (sheet.kind === "editGoal") ok = await attemptWrite(() => mustUpdate(goalsSvc.update(sheet.id, d)));
    if (!ok) return false;
    setSheet({ kind: "closed" });
    await reload();
    // A LIST LOST IN AN EDIT COMES BACK (Dave, 28 December 2026: "Everything should be EASY for users."). Changing Done Means away
    // from Milestones writes the new measure over the list, ticks and dates and all, and nothing said so. The save stands, and the
    // toast puts the list back as it was, with the By date if this same save took it off.
    const lost = before?.measure?.kind === "milestones" && before.measure.items.length > 0 && d.measure?.kind !== "milestones" ? before.measure : null;
    if (lost && sheet.kind === "editGoal") {
      const id = sheet.id;
      showToast({
        message: "Milestones Removed",
        actionLabel: "Undo",
        onAction: () => void (async () => {
          await attemptWrite(() => mustUpdate(goalsSvc.update(id, { measure: lost, ...(before?.by && !d.by ? { by: before.by } : {}) })));
          await reload();
        })(),
      });
    }
    if (d.state === "achieved" && was !== "achieved" && sheet.kind === "editGoal") {
      const mine = projects.filter((p) => p.data.goalId === sheet.id);
      const ids = new Set(mine.map((p) => p.id));
      setPayoff({
        kind: "goal",
        title: d.title,
        line: payoffLine({
          projectsDone: mine.filter((p) => p.data.status === "done").length,
          tasksDone: tasks.filter((t) => {
            const pid = (t.data as { projectId?: string }).projectId;
            return !!pid && ids.has(pid) && (t.data as { done?: boolean }).done === true;
          }).length,
        }),
      });
    }
    return true;
  };

  // ---- Goal detail (Session 6.6): the goal as a place ----
  const goalDetail = goalDetailId ? goals.find((g) => g.id === goalDetailId) : undefined;
  // A hosted flow with nothing open (Back from the page, a delete, a link to a record that is gone) hands back once it has read.
  const exitNow = !!onExit && !loading && !detail && !goalDetail;
  useEffect(() => { if (exitNow) onExit!(); }, [exitNow]);
  // PICKS 13/14/15: one context, one derivation, handed to the page whole.
  const measureCtxFor = useCallback((g: Goal): MeasureContext => ({
    reach: reachOfGoal(g.id),
    tasks,
    projects: projects.filter((p) => p.data.goalId === g.id),
    samples,
    today,
    now: Date.now(),
    // See the comment on `workouts` above: without this a lift goal reads
    // unmeasured here and fully measured on the health page.
    workouts,
    metricLogs,
  }), [reachOfGoal, tasks, projects, samples, today, workouts, metricLogs]);
  const goalMeasure = goalDetail ? measureState(goalDetail.data.measure, measureCtxFor(goalDetail)) : null;
  // THE STATUS CAPSULE (Goals and Projects, 2026-09-02). The lensed Goals
  // page prints one word per goal: a comeback, then a heavy word, then Behind
  // or Idle, and where none of those is true
  // because nothing is wrong, the measure's own health speaks: On Track or
  // Done. A goal with no measure and no work gets no capsule at all.
  // SAY IT ONCE, AND SAY IT IN THE CAPSULE (Dave 2026-09-09: "Goals says 'done' twice", then "Done should be marker off like 'on
  // track'"): the status belongs in the capsule, and the row's line carries the finish date instead (goalRowRuled). The word itself is
  // decided in bigger/goalStatus.ts, which Needs You reads too, so the two pages cannot disagree about one goal.
  const statusOf = useCallback((id: string): { text: string; tone: "good" | "warn" } | null => {
    const g = goals.find((x) => x.id === id);
    return g ? goalStatus(g, measureCtxFor(g)) : null;
  }, [goals, measureCtxFor]);
  // PICK 17: the drop writes the decision FIRST, then marks the goal. Order
  // matters for the same reason the meeting booking's does: a goal marked
  // dropped with no record of why is exactly the state this feature exists
  // to prevent, and it is the unrecoverable half.
  const dropGoal = async (g: Goal, why: string) => {
    // LIFE-F-17 (2026-09-05): the decision write was naked. It is the half
    // this feature exists for, so a rejected write stops the drop instead of
    // marking the goal dropped with no record of why; the guard's toast has
    // already said what happened.
    let decisionId: string | null = null;
    const wrote = await attemptWrite(async () => {
      decisionId = await decisionsSvc.create({
        decision: "Dropped " + g.data.title,
        ...(why ? { why } : {}),
        linkedType: "goal", linkedId: g.id, linkedLabel: g.data.title,
      });
    });
    if (!wrote) return;
    const ok = await attemptWrite(() => goalsSvc.update(g.id, { ...g.data, dropped: { on: today, ...(decisionId ? { decisionId } : {}) } }));
    if (!ok) return;
    setGoalDetailId(null);
    await reload();
    // THE DROP HAS ITS UNDO (Dave, 28 December 2026: "Everything should be EASY for users."). Drop This Goal stands under Mark
    // Achieved and its toast only said where the reason went. Undo puts the goal back among the live ones, on its own page, and
    // takes away the decision this drop wrote a moment ago: a live goal headed "Dropped" by its own record would be wrong twice.
    const made: string | null = decisionId;
    showToast({
      message: made ? "Dropped · The Reason Is in Your Decisions" : "Dropped",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        const back = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, dropped: null })));
        if (!back) return;
        if (made) await attemptWrite(() => decisionsSvc.remove(made));
        setGoalDetailId(g.id);
        await reload();
      })(),
    });
  };
  // A DROPPED GOAL PICKED BACK UP, from its own page, any day after. The decision that says why it was put down stays: it is his
  // record of what happened. Undo puts the drop back exactly as it was, its day and its decision.
  const pickUpGoal = async (g: Goal) => {
    if (!g.data.dropped) return;
    const ok = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, dropped: null })));
    await reload();
    if (!ok) return;
    showToast({
      message: "Goal Picked Back Up",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data })));
        await reload();
      })(),
    });
  };
  // AN ACHIEVED GOAL OPENED AGAIN, from its own page. It goes back among the live goals as On Track, and the achieved date is
  // cleared, because GoalService stamps that date only where there is none and a second finish must carry its own day. Undo puts
  // the finish back with the day it had; a goal finished before the stamp existed had no day, and is given none.
  const reopenGoal = async (g: Goal) => {
    if (g.data.state !== "achieved") return;
    const ok = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, state: "on_track", achievedOn: null })));
    await reload();
    if (!ok) return;
    showToast({
      message: "Goal Reopened",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        await attemptWrite(async () => {
          await mustUpdate(goalsSvc.update(g.id, { ...g.data }));
          if (!g.data.achievedOn) await mustUpdate(goalsSvc.update(g.id, { achievedOn: null }));
        });
        await reload();
      })(),
    });
  };
  const goalProjects = goalDetail ? projects.filter((p) => p.data.goalId === goalDetail.id) : [];

  // C-37: the check-in. An asked-rank strand linked to the goal, and the
  // event. The goal record is not touched: never GoalData.state, never the
  // derived health.
  const doCheckin = async (g: Goal, word: CheckinWord) => {
    if (!strandsSvc) return;
    let id: string | null = null;
    const ok = await attemptWrite(async () => { id = await strandsSvc.seed(checkinText(g.data.title, word, today), "values", today, { entityType: ENTITY_GOAL, entityId: g.id }); });
    if (!ok) return;
    if (!id) { showToast({ message: "The Brain Is Full · Prune It in What HAiGEN Knows" }); return; }
    emit({ type: "goal.checkin", entityType: ENTITY_GOAL, entityId: g.id, props: { kind: word } });
    await loadCheckins();
    showToast({ message: "Check-In Saved · " + CHECKIN_LABEL[word] });
  };

  // C-36: the milestone writes. The measure is replaced whole; a tick stamps
  // today, an untick clears the stamp.
  const setMilestone = async (g: Goal, id: string, done: boolean) => {
    const m = g.data.measure;
    if (!m || m.kind !== "milestones") return;
    const items = m.items.map((i) => (i.id === id ? { ...i, ...(done ? { done: today } : { done: undefined, actual: undefined }) } : i));
    const ok = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, measure: { kind: "milestones", items } })));
    if (ok) await reload();
  };
  const recordMilestone = async (g: Goal, id: string, actual: string, on: string) => {
    // Read from the store, not from the page: the tick that opened this sheet may still be on its way back.
    const live = (await goalsSvc.list()).find((x) => x.id === g.id) ?? g;
    const m = live.data.measure;
    if (!m || m.kind !== "milestones") return;
    const items = m.items.map((i) => (i.id === id ? { ...i, done: on, actual: actual || undefined } : i));
    const ok = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...live.data, measure: { kind: "milestones", items } })));
    if (ok) await reload();
  };
  // THE FIRST ONE STARTS THE LIST (Dave, 28 December 2026: "Everything should be EASY for users."). A live goal with no finish
  // line of any kind takes its first milestone here, and that makes milestones its measure. A goal measured another way, or
  // saving toward a dollar target, is never touched: the list would replace what it is measured by.
  const addMilestone = async (g: Goal, text: string) => {
    const m = g.data.measure;
    const t = text.trim();
    if (!t || (m && m.kind !== "milestones")) return;
    if (!m && (g.data.state === "achieved" || g.data.dropped || g.data.moneyTarget)) return;
    const items = [...(m ? m.items : []), { id: "ms-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t }];
    const ok = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, measure: { kind: "milestones", items } })));
    if (ok) await reload();
  };
  // DELETE A MILESTONE by swiping it, with an Undo that puts the whole list back as it was.
  const deleteMilestone = async (g: Goal, id: string) => {
    const m = g.data.measure;
    if (!m || m.kind !== "milestones") return;
    const before = m.items;
    const ok = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, measure: { kind: "milestones", items: before.filter((i) => i.id !== id) } })));
    await reload();
    if (!ok) return;
    showToast({
      message: "Milestone Deleted",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, measure: { kind: "milestones", items: before } })));
        await reload();
      })(),
    });
  };
  // RENAME A MILESTONE, from the menu on its row (Dave, 28 December 2026: "Everything should be EASY for users."). Its words are
  // kept in Title Case like every title; its tick, its day and what was reached stay. Undo puts the list back as it was.
  const renameMilestone = async (g: Goal, id: string, text: string) => {
    const m = g.data.measure;
    const t = titleCase(text.trim());
    if (!m || m.kind !== "milestones" || !t) return;
    const before = m.items;
    if (!before.some((i) => i.id === id && i.text !== t)) return;
    const ok = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, measure: { kind: "milestones", items: before.map((i) => (i.id === id ? { ...i, text: t } : i)) } })));
    await reload();
    if (!ok) return;
    showToast({
      message: "Milestone Renamed",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, measure: { kind: "milestones", items: before } })));
        await reload();
      })(),
    });
  };
  const nextActionTextOf = useCallback(
    (projectId: string) => nextActionOf(tasks, projectId)?.data.text ?? null,
    [tasks],
  );
  // At most ONE suggestion, strongest overlap, permanent dismissals honored.
  const goalSuggestion = useMemo(() => {
    void dismissTick; // re-derive after a dismissal
    if (!goalDetail) return null;
    return relatedProjectsForGoal(goalDetail, projects).find((p) => !isLinkDismissed(goalDetail.id, p.id)) ?? null;
  }, [goalDetail, projects, dismissTick]);

  // The payoff takeover renders BELOW every hook (hotfix 2026-08-15): it
  // briefly sat above the two hooks up top, which meant completing a project
  // or goal rendered fewer hooks, and dismissing the payoff rendered more:
  // React #310, app-wide crash. Same class as the TodayFlow loading return;
  // both are now pinned by the rules-of-hooks lint gate.
  if (payoff) {
    return (
      <Payoff kind={payoff.kind} title={payoff.title} line={payoff.line || undefined} onDone={() => setPayoff(null)} />
    );
  }

  const linkSuggestion = async (projectId: string) => {
    if (!goalDetail) return;
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) return;
    // LIFE-F-17: a failed link used to be silent, and the acceptance event
    // fired anyway, teaching the suggestion engine a link that never existed.
    const ok = await attemptWrite(() => mustUpdate(projectsSvc.update(projectId, { ...proj.data, goalId: goalDetail.id })));
    if (!ok) return;
    emit({ type: "suggestion.accepted", entityType: "project", entityId: projectId, props: { kind: "link" } });
    await reload();
  };
  const dismissSuggestion = (projectId: string) => {
    if (!goalDetail) return;
    dismissLink(goalDetail.id, projectId);
    emit({ type: "suggestion.dismissed", entityType: "project", entityId: projectId, props: { kind: "link" } });
    setDismissTick((t) => t + 1);
  };

  // A PROJECT MARKED DONE HAS ITS UNDO (Dave, 28 December 2026: "Everything should be EASY for users."). Mark Done on the page and
  // Close on the row played the payoff and left nothing to take it back with. The same toast a goal's finish gives: Undo puts
  // back the status it had, hold and all, and clears the closed date ProjectsService stamps on the way in. `fromDetail` is whether
  // the page being left was the project's own, which is where Undo should land. It says Finished: "Done" in a toast is a word the
  // saved law reads as a claim that the write has reached the server, and this door has no way to know that yet.
  const projectDoneToast = (p: Project, fromDetail: boolean) => showToast({
    message: "Project Finished",
    actionLabel: "Undo",
    onAction: () => void (async () => {
      const ok2 = await attemptWrite(() => mustUpdate(projectsSvc.update(p.id, { ...p.data, closedOn: null })));
      if (!ok2) return;
      setPayoff(null);
      if (fromDetail) setDetailId(p.id);
      await reload();
    })(),
  });
  // A DONE PROJECT OPENED AGAIN, from its own page. Active, with the closed date cleared so a second finish carries its own day.
  // Undo puts the finish back with the day it had; one closed before the stamp existed had no day, and is given none.
  const reopenProject = async (p: Project) => {
    if (p.data.status !== "done") return;
    const ok = await attemptWrite(() => mustUpdate(projectsSvc.update(p.id, { ...p.data, status: "active", closedOn: null })));
    await reload();
    if (!ok) return;
    showToast({
      message: "Project Reopened",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        await attemptWrite(async () => {
          await mustUpdate(projectsSvc.update(p.id, { ...p.data }));
          if (!p.data.closedOn) await mustUpdate(projectsSvc.update(p.id, { closedOn: null }));
        });
        await reload();
      })(),
    });
  };

  if (detail) {
    return (
      <>
        <ProjectDetailPage
          backTo={onExit ? "All Areas" : lens === "projects" ? "Projects" : "Goals"}
          project={detail}
          estimateFor={estimateFor}
          today={today}
          onAddNote={async (text) => {
            // PICK 27, born connected: the same link the head's capsule made
            // since 2026-08-22. THE WORDS ARE THE TITLE (Dave 2026-10-17: the
            // field is on the detail surface, and what he typed into it is
            // the note). The page stays and the new row appears under the
            // field (the Logging Standard, rule 4); the row opens it, as
            // every note row does. The capsule used to open the editor
            // instead; createNote refuses a blank title, and a null id is a
            // failed write here, so the standard toast says so.
            const ok = await attemptWrite(async () => {
              const id = await notesSvc.createNote(
                text,
                detail.data.category ?? "",
                [{ id: "proj-" + detail.id, kind: "project", label: detail.data.title, targetId: detail.id }],
              );
              if (!id) throw new Error("note not created");
            });
            if (ok) setLinkedNotes(await notesSvc.notesLinkedTo(detail.id));
          }}
          firstStep={ai.available ? (
            <div className="pad-x">
              <div className="promo-card">
                <div className="promo-head">
                  <div className="promo-badge b-amber"><TargetGlyph /></div>
                  <div className="promo-body">
                    <div className="promo-title">Nothing in It Yet</div>
                    <div className="promo-sub">{openStep && openStep.projectId === detail.id ? <>Start With: {openStep.step}</> : "One Small Opening Move Is Enough"}</div>
                  </div>
                </div>
                <div className="promo-acts">
                  {openStep && openStep.projectId === detail.id ? (
                    <>
                      <button className="promo-pill quiet" onClick={() => setOpenStep(null)}>Not That</button>
                      <button className="promo-pill" disabled={openStepBusy} onClick={() => void openStepAccept(detail)}>{openStepBusy ? "Adding…" : "Add This Step"}</button>
                    </>
                  ) : (
                    <button className="promo-pill" disabled={openStepBusy} onClick={() => void openStepAsk(detail)}>{openStepBusy ? "Thinking…" : "First Step"}</button>
                  )}
                </div>
              </div>
            </div>
          ) : undefined}
          linkedNotes={linkedNotes}
          // EMAIL-F-19: the read side of N7's project chip. The link store is
          // device-local and synchronous, so it is read here at render rather
          // than held in state.
          linkedThreads={linkedThreadsFor(loadLinks(), "project", detail.id)}
          onOpenThread={onGoEmail}
          onOpenNote={onOpenNote}
          onOpenDecision={onOpenDecision}
          onChanged={() => void reload()}
          onBack={() => setDetailId(null)}
          onEdit={() => setSheet({ kind: "editProject", id: detail.id })}
          steps={tasks
            .filter((t) => t.data.projectId === detail.id)
            .map((t) => ({ id: t.id, text: t.data.text, done: !!t.data.done, due: t.data.due ?? null, category: t.data.category }))}
          onToggleStep={async (id) => {
            // Completing is a SET, not a flip (Dave's six taps, 30 December
            // 2026; see TasksFlow.onToggle): an open step goes through
            // completeTask; only a step read as finished reopens.
            const t = await tasksSvc.task(id);
            await attemptWrite(async () => {
              if (t && !t.done) { if (!(await tasksSvc.completeTask(id)).ok) throw new Error("not written"); }
              else if (!(await tasksSvc.toggleDone(id))) throw new Error("not written");
            });
            await reload();
          }}
          onOpenStep={(id) => setSheet({ kind: "editStep", id })}
          onDeleteStep={(id) => void deleteStep(id, false)}
          onAddStep={() => setSheet({ kind: "newStep", projectId: detail.id })}
          onFinish={async () => {
            const p = detail;
            // LIFE-F-17 (2026-09-05): the boolean was discarded, so Mark Done
            // played the celebration and left the detail page even when the
            // status write had failed, with "Couldn't save" showing under it
            // and the project still open.
            const ok = await attemptWrite(() => mustUpdate(projectsSvc.update(p.id, { ...p.data, status: "done" })));
            await reload();
            if (!ok) return;
            const mine = tasks.filter((t) => (t.data as { projectId?: string }).projectId === p.id);
            setDetailId(null);
            setPayoff({
              kind: "project",
              title: p.data.title,
              line: payoffLine({ tasksDone: mine.filter((t) => (t.data as { done?: boolean }).done).length }),
            });
            projectDoneToast(p, true);
          }}
          onReopen={() => void reopenProject(detail)}
        />
        {sheet.kind === "editProject" && (
          <ProjectSheet
            mode="edit"
            categories={categories}
            goals={goals}
            initial={editingProject?.data}
            onSave={saveProject}
            onDelete={() => removeWithUndo("project", sheet.id, () => { setSheet({ kind: "closed" }); setDetailId(null); })}
            onCancel={() => setSheet({ kind: "closed" })}
          />
        )}
        {/* THE TASK SHEET FOR A NEW STEP (Dave 2026-09-02, "every place you
            can add a task must render the add task modal"). Born into the
            project AND its area, because a task created from inside a
            project already answered both questions; the sheet lets the rest
            (due, repeat, the plan) be said in the same breath. */}
        {sheet.kind === "newStep" && (() => {
          const proj = projects.find((p) => p.id === sheet.projectId);
          return (
            <TaskSheet
              mode="new"
              categories={categories.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color }))}
              projects={sheetProjects(projects, goals)}
              people={sheetPeople(people)}
              events={sheetEvents(allEvents, today)}
              goals={sheetGoals(goals)}
              initial={{ category: proj?.data.category ?? "", projectId: sheet.projectId, goalId: proj?.data.goalId ?? "" }}
              /* This door writes d.reminder below, so a clock time in the words is read here (rule 3, 2026-10-17), as TasksFlow does. */
              readsReminder
              onSave={async (d: TaskDraft) => {
                await attemptWrite(() => tasksSvc.createTask(d.text, {
                  projectId: d.projectId || sheet.projectId,
                  goalId: d.goalId || undefined,
                  personId: d.personId,
                  eventId: d.eventId,
                  category: d.category || undefined,
                  extraCategories: d.extraCategories,
                  due: d.due || null,
                  recurrence: d.repeat ? (d.repeat as "daily" | "weekly" | "monthly") : undefined,
                  plan: d.plan,
                  steps: d.steps,
                  notes: d.notes,
                  // 2026-09-11: the sheet's Length row, kept as TasksFlow keeps it.
                  estimateMin: d.estimateMin,
                  priority: d.priority,
                  reminder: d.reminder,
                }));
                setSheet({ kind: "closed" });
                await reload();
              }}
              onCancel={() => setSheet({ kind: "closed" })}
            />
          );
        })()}
        {sheet.kind === "editStep" && (() => {
          const t = tasks.find((x) => x.id === sheet.id);
          if (!t) return null;
          return (
            <TaskSheet
              mode="edit"
              categories={categories.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color }))}
              // LIFE-F-14 (2026-09-05): this sheet predates multi-category,
              // recurrence and plans, so opening a step from inside its
              // project showed Repeat as None and no Project or plan rows,
              // and saving wrote setCategory (which REPLACES the set,
              // TasksService.ts:307-309), wiping every extra area off a task
              // whose due date was the only thing that changed. It is the
              // same sheet the Tasks tab opens, so it now reads and writes
              // exactly what TasksFlow.openEdit and TasksFlow.onSave do.
              projects={sheetProjects(projects, goals)}
              people={sheetPeople(people)}
              events={sheetEvents(allEvents, today)}
              goals={sheetGoals(goals, t.data.goalId)}
              otherPlans={tasks.map((x) => ({ id: x.id, text: x.data.text, plan: x.data.plan }))}
              selfId={sheet.id}
              source={t.data.source}
              initial={{
                text: t.data.text,
                category: t.data.category ?? "",
                extraCategories: t.data.extraCategories,
                due: t.data.due ?? "",
                repeat: t.data.recurrence ?? "",
                projectId: t.data.projectId ?? "",
                goalId: t.data.goalId ?? "",
                personId: t.data.personId,
                eventId: t.data.eventId ?? "",
                plan: t.data.plan,
                steps: t.data.steps,
                // 2026-09-11: Length read None here and an edit to it was dropped.
                estimateMin: t.data.estimateMin,
                priority: t.data.priority,
                // 2026-09-19: and notes were WORSE than dropped. The save
                // below has always called setNotes, so a box that opened
                // empty (because this literal never read them) wrote that
                // emptiness over whatever the task actually had, on any save
                // of a step opened from its project. Silent, and no undo.
                notes: t.data.notes,
              }}
              completed={t.data.done === true}
              onSave={async (d: TaskDraft) => {
                // The one shared chain (saveTaskEdit.ts): a write that did not
                // land keeps the sheet open and answers false; Mark Done sets,
                // never flips (issue 102).
                const saved = await saveTaskEdit(tasksSvc, sheet.id, d, { closeNow: d.closeNow, reload });
                if (!saved) return false;
                setSheet({ kind: "closed" });
                await reload();
                return true;
              }}
              onDelete={() => deleteStep(sheet.id, true)}
              onCancel={() => setSheet({ kind: "closed" })}
            />
          );
        })()}
      </>
    );
  }

  // MOVE TO GOAL (Dave 2026-09-13, "do the suggestions as well"): refile a
  // project from its row, on the Projects lens or on a goal's page, with Undo,
  // without opening its sheet. The service merges the patch, so an undefined
  // goalId takes the project off its goal, the same write the sheet's None
  // makes.
  const moveProject = async (id: string, goalId: string | null) => {
    const proj = projects.find((x) => x.id === id);
    if (!proj) return;
    const before = proj.data.goalId;
    const ok = await attemptWrite(() => mustUpdate(projectsSvc.update(id, { goalId: goalId ?? undefined })));
    await reload();
    if (!ok) return;
    const name = goalId ? goals.find((g) => g.id === goalId)?.data.title ?? null : null;
    showToast({
      message: name ? lineCase("Moved to " + name) : "Taken Off Its Goal",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        await attemptWrite(() => mustUpdate(projectsSvc.update(id, { goalId: before })));
        await reload();
      })(),
    });
  };

  // Closing a finished project, from the Projects lens or from a goal's page:
  // one write, one payoff, wherever the row is (Dave 2026-09-13, the goal page
  // draws the lens's row now).
  const closeProject = async (id: string) => {
          // PICK 6: the row closes itself where the work is already finished.
          // The same write and the same payoff the detail page already used,
          // so a project finished from the list celebrates identically to one
          // finished from inside it.
          const proj = projects.find((x) => x.id === id);
          if (!proj) return;
          // LIFE-F-17: same discarded boolean as the detail page's Mark Done.
          const ok = await attemptWrite(() => mustUpdate(projectsSvc.update(id, { ...proj.data, status: "done" })));
          await reload();
          if (!ok) return;
          const mine = tasks.filter((t) => (t.data as { projectId?: string }).projectId === id);
          setPayoff({
            kind: "project",
            title: proj.data.title,
            line: payoffLine({ tasksDone: mine.filter((t) => (t.data as { done?: boolean }).done).length }),
          });
          projectDoneToast(proj, false);
        };

  // MARK ACHIEVED, wherever the goal is: the detail page's button and the Goals lens's swipe are the same write, the same payoff
  // and the same Undo. `fromDetail` is whether the page being left was the goal's own, which is where Undo should land.
  const achieveGoal = async (g: Goal, fromDetail: boolean) => {
    // LIFE-F-17 (2026-09-05): unguarded, and the payoff played
    // whatever happened. A goal that failed to save must not be
    // celebrated.
    const ok = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, state: "achieved" })));
    await reload();
    if (!ok) return;
    const mine = projects.filter((p) => p.data.goalId === g.id);
    const ids = new Set(mine.map((p) => p.id));
    // HE STAYS ON THE GOAL'S PAGE (the walk of 28 December 2026). Marking it from its own page used to drop him on the Goals list, where
    // the goal he had just finished was folded away under "1 Done Goal": the thing he acted on left the screen with its only way back
    // (the page's Reopen This Goal) one fold and one tap away. The page now stands under the payoff, saying Achieved, with Reopen on it.
    setPayoff({
      kind: "goal",
      title: g.data.title,
      line: payoffLine({
        projectsDone: mine.filter((p) => p.data.status === "done").length,
        tasksDone: tasks.filter((t) => {
          const pid = (t.data as { projectId?: string }).projectId;
          return !!pid && ids.has(pid) && (t.data as { done?: boolean }).done === true;
        }).length,
      }),
    });
    // LIFE-F-16 (2026-09-05): Mark Achieved sits directly above Drop
    // This Goal and was one quiet tap with no way back: it left live
    // goals, Today's nudges, the AI context and every picker, and the
    // edit sheet has no state control. It gets the Undo every other
    // irreversible tap in this app gets, restoring the state it had
    // and clearing the achieved date GoalService stamps on the way in.
    showToast({
      message: "Goal Achieved",
      actionLabel: "Undo",
      onAction: () => void (async () => {
        // g.data is the snapshot read before the achieve, so this
        // puts the goal's own state back rather than guessing one.
        const ok2 = await attemptWrite(() => mustUpdate(goalsSvc.update(g.id, { ...g.data, achievedOn: null })));
        if (!ok2) return;
        setPayoff(null);
        setGoalDetailId(g.id);
        await reload();
      })(),
    });
  };

  if (goalDetail && !detail) {
    return (
      <>
        <GoalDetailPage
          backTo={onExit ? "All Areas" : lens === "projects" ? "Projects" : "Goals"}
          goal={goalDetail}
          reach={reachOfGoal(goalDetail.id)}
          measure={goalMeasure}
          pace={paceLine(goalMeasure, goalDetail.data.measure, goalDetail.data.by, today)}
          health={healthOf(goalDetail, goalMeasure, goalDetail.data.measure, measureCtxFor(goalDetail), openWorkOf(reachOfGoal(goalDetail.id)))}
          onDrop={(why) => void dropGoal(goalDetail, why)}
          onOpenDecision={onOpenDecision}
          moving={movingOf(goalDetail.id)}
          checkin={checkins.get(goalDetail.id) ?? null}
          onCheckin={strandsSvc ? (word) => void doCheckin(goalDetail, word) : undefined}
          onMilestoneDone={(id, done) => void setMilestone(goalDetail, id, done)}
          onMilestoneActual={(id, actual, on) => void recordMilestone(goalDetail, id, actual, on)}
          onAddMilestone={(text) => void addMilestone(goalDetail, text)}
          onDeleteMilestone={(id) => void deleteMilestone(goalDetail, id)}
          onRenameMilestone={(id, text) => void renameMilestone(goalDetail, id, text)}
          projects={goalProjects}
          rowOf={(id) => projectRows.find((r) => r.project.id === id)}
          holdLineOf={(id: string) => { const p = projects.find((x) => x.id === id); return p ? holdLine(p.data, today) : null; }}
          onCloseProject={(id) => void closeProject(id)}
          moveTargets={fileableGoals(goals).map((g) => ({ id: g.id, title: g.data.title }))}
          onMoveProject={(id, goalId) => void moveProject(id, goalId)}
          nextActionTextOf={nextActionTextOf}
          suggestion={goalSuggestion}
          onBack={() => setGoalDetailId(null)}
          onEdit={() => setSheet({ kind: "editGoal", id: goalDetail.id })}
          onDelete={() => void removeWithUndo("goal", goalDetail.id, () => setGoalDetailId(null))}
          onAchieve={() => void achieveGoal(goalDetail, true)}
          onReopen={() => void reopenGoal(goalDetail)}
          onPickUp={() => void pickUpGoal(goalDetail)}
          onOpenProject={(id) => setDetailId(id)}
          onAddProject={() => setSheet({ kind: "newProject", goalId: goalDetail.id })}
          onLinkSuggestion={(id) => void linkSuggestion(id)}
          onDismissSuggestion={dismissSuggestion}
          onAddSavings={async (amount) => {
            // Dated entry, derived progress. Only real logged money ever
            // lands here (never skipped purchases: Money v1 law).
            //
            // LIFE-F-18 (2026-09-05): the entry used to be dated with
            // toISOString(), the UTC day, so $200 logged at 9pm Eastern on
            // the 31st landed on the 1st and the next month's rollup counted
            // it. `today` is this page's local day (todayISO, above). The
            // write is guarded so a dropped save is an error, not silence.
            const d = today;
            await attemptWrite(() => goalsSvc.update(goalDetail.id, { saved: [...(goalDetail.data.saved ?? []), { d, amount }] }));
            await reload();
          }}
          // A logged entry can be wrong, and the total with it (Dave 2026-10-01,
          // a demo-week tester). Both writes are by the entry's place in the
          // stored list, guarded so a stale tap changes nothing, and both hand
          // back an Undo that puts the list as it was.
          onEditSavings={async (index, amount) => {
            const before = goalDetail.data.saved ?? [];
            const next = editSavedAt(before, index, amount);
            if (!next) return;
            const ok = await attemptWrite(() => goalsSvc.update(goalDetail.id, { saved: next }));
            await reload();
            if (!ok) return;
            showToast({
              message: "Amount Changed",
              actionLabel: "Undo",
              onAction: () => void (async () => {
                await attemptWrite(() => goalsSvc.update(goalDetail.id, { saved: before }));
                await reload();
              })(),
            });
          }}
          onRemoveSavings={async (index) => {
            const before = goalDetail.data.saved ?? [];
            const next = removeSavedAt(before, index);
            if (!next) return;
            const ok = await attemptWrite(() => goalsSvc.update(goalDetail.id, { saved: next }));
            await reload();
            if (!ok) return;
            showToast({
              message: "Entry Removed",
              actionLabel: "Undo",
              onAction: () => void (async () => {
                await attemptWrite(() => goalsSvc.update(goalDetail.id, { saved: before }));
                await reload();
              })(),
            });
          }}
        />
        {(sheet.kind === "newProject" || sheet.kind === "editGoal") && sheet.kind === "newProject" && (
          <ProjectSheet
            mode="new"
            categories={categories}
            goals={goals}
            initial={{ goalId: sheet.goalId }}
            onSave={saveProject}
            onCancel={() => setSheet({ kind: "closed" })}
          />
        )}
        {sheet.kind === "editGoal" && (
          <GoalSheet
            mode="edit"
            categories={categories}
            initial={editingGoal?.data}
            onSave={saveGoal}
            onDelete={() => removeWithUndo("goal", sheet.id, () => { setSheet({ kind: "closed" }); setGoalDetailId(null); })}
            onCancel={() => setSheet({ kind: "closed" })}
          />
        )}
      </>
    );
  }

  if (onExit) return null;
  if (deleted.page) return deleted.page;
  return (
    <>
      <BiggerPicturePage
        foot={deleted.line}
        lens={lens}
        title={title}
        segments={segments}
        goals={goals}
        reachOfGoal={reachOfGoal}
        measureOfGoal={(id: string) => { const g = goals.find((x) => x.id === id); return g ? measureState(g.data.measure, measureCtxFor(g)) : null; }}
        statusOf={statusOf}
        checkinOf={checkinOf}
        projectRows={projectRows}
        // THE FRAME IS THE CATEGORIES (2026-08-29): same ids, Brain's order.
        sections={[...categories].sort((a, b) => (a.data.order ?? 0) - (b.data.order ?? 0)).map((c) => ({ id: c.id, name: c.data.name, color: c.data.color }))}
        loading={loading}
        loadFailed={loadFailed}
        onRetryLoad={() => { setLoadFailed(false); void reload(); }}
        offer={stalledRow}
        nextActionTextOf={nextActionTextOf}
        holdLineOf={(id: string) => { const p = projects.find((x) => x.id === id); return p ? holdLine(p.data, today) : null; }}
        // Single-goal default: with exactly one goal, a new project starts
        // linked to it, visibly, one tap to undo in the sheet. A default, not
        // a hidden action.
        onAddProject={() => setSheet({ kind: "newProject", goalId: goals.length === 1 ? goals[0]!.id : undefined })}
        onOpenProject={(id) => setDetailId(id)}
        onCloseProject={(id) => void closeProject(id)}
        onMoveProject={(id, goalId) => void moveProject(id, goalId)}
        onAddGoal={() => setSheet({ kind: "newGoal" })}
        onOpenGoal={(id) => setGoalDetailId(id)}
        onAchieveGoal={(id) => { const g = goals.find((x) => x.id === id); if (g) void achieveGoal(g, false); }}
        onDeleteGoal={(id) => void removeWithUndo("goal", id, () => {})}
      />
      {(sheet.kind === "newProject" || sheet.kind === "editProject") && (
        <ProjectSheet
          mode={sheet.kind === "newProject" ? "new" : "edit"}
          categories={categories}
          goals={goals}
          initial={sheet.kind === "newProject" ? { goalId: sheet.goalId } : editingProject?.data}
          onSave={saveProject}
          onDelete={sheet.kind === "editProject" ? () => removeWithUndo("project", sheet.id, () => setSheet({ kind: "closed" })) : undefined}
          onCancel={() => setSheet({ kind: "closed" })}
        />
      )}
      {(sheet.kind === "newGoal" || sheet.kind === "editGoal") && (
        <GoalSheet
          mode={sheet.kind === "newGoal" ? "new" : "edit"}
          categories={categories}
          initial={editingGoal?.data}
          onSave={saveGoal}
          onDelete={sheet.kind === "editGoal" ? () => removeWithUndo("goal", sheet.id, () => setSheet({ kind: "closed" })) : undefined}
          onCancel={() => setSheet({ kind: "closed" })}
        />
      )}
    </>
  );
}
