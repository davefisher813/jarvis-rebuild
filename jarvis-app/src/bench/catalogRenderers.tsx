import { useEffect, useState, type ReactNode } from "react";
import { useGym } from "../data/NotesProvider";
import type { GymService } from "../gym/GymService";
import type { Workout } from "../gym/types";
import GymFlow from "../gym/GymFlow";
import ReceiptSheet from "../gym/ReceiptSheet";
import UploadFlow from "../gym/UploadFlow";
import VoiceSetSheet from "../gym/VoiceSetSheet";
import HealthBody from "../brain/HealthBody";
import YourDay from "../today/YourDay";
import QuickCapture from "../capture/QuickCapture";
import VoiceBar from "../shell/VoiceBar";
import ToastHost from "../shared/ToastHost";
import { AIService } from "../ai/AIService";
import { writeLive, clearLive } from "../gym/liveSession";
import { receiptFor } from "../gym/prs";
import { periodOverview } from "../insights/analytics";
import { setCategoryRegistry } from "../shared/categories";
import { todayISO } from "../tasks/grouping";
import type { SurfaceId, CatalogState } from "../catalog/catalogSpec";
import { PROGRAM, LOWER, history, liveLower, isoDaysAgo } from "./catalogSeed";
import { PREVIEWS } from "./catalogPreviews";

// Every surface the book names, drawn from the real component. A renderer gets the state id the bench has already checked against the book.
// Some states are reached the way a person reaches them, by tapping: `Steps` does the taps after the first paint, then marks the stage ready.
// tools/catalog/render.mjs waits for that mark before it captures.

export type Renderer = (state: string) => ReactNode;
/** THE THIRD GATE IN CODE: each surface's renderer takes only the states the book names for it, so a comparison with any other state is a
 *  compiler error (TS2367), and tools/kit-gate.mjs type-checks this file on every build. */
export type Renderers = { [K in SurfaceId]?: (state: CatalogState<K>) => ReactNode };

const noop = () => {};

/** Taps in order (by visible text or a selector), then marks the stage ready. Fails loudly on the page if a tap finds nothing. */
type Step = { text: string; within?: string; starts?: boolean } | { sel: string } | { type: string; into: string } | { enter: string } | { wait: number };
function Steps({ steps, children }: { steps: Step[]; children: ReactNode }) {
  useEffect(() => {
    let alive = true;
    const stage = () => document.querySelector(".cat-stage");
    const find = async (pick: () => Element | null) => {
      for (let i = 0; i < 80 && alive; i++) {
        const el = pick();
        if (el) return el as HTMLElement;
        await new Promise((r) => setTimeout(r, 50));
      }
      return null;
    };
    void (async () => {
      await new Promise((r) => setTimeout(r, 300));
      for (const s of steps) {
        if ("wait" in s) { await new Promise((r) => setTimeout(r, s.wait)); continue; }
        if ("enter" in s) {
          const el = await find(() => document.querySelector(s.enter));
          if (!el) { stage()?.setAttribute("data-catalog-failed", "no field " + s.enter); return; }
          el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        if ("type" in s) {
          const el = (await find(() => document.querySelector(s.into))) as HTMLInputElement | null;
          if (!el) { stage()?.setAttribute("data-catalog-failed", "no field " + s.into); return; }
          const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const set = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
          set.call(el, s.type);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          continue;
        }
        const el = await find(() => {
          if ("sel" in s) return document.querySelector(s.sel);
          const scope = s.within ? document.querySelector(s.within) : document;
          return [...(scope?.querySelectorAll("button, [role=button], a, .row") ?? [])]
            .find((e) => {
              const t = (e.textContent ?? "").trim();
              return t === s.text || e.getAttribute("aria-label") === s.text || (!!s.starts && t.startsWith(s.text));
            }) ?? null;
        });
        if (!el) { stage()?.setAttribute("data-catalog-failed", "no tap for " + JSON.stringify(s)); return; }
        el.click();
        await new Promise((r) => setTimeout(r, 250));
      }
      await new Promise((r) => setTimeout(r, 400));
      if (alive) stage()?.setAttribute("data-catalog-ready", "1");
    })();
    return () => { alive = false; };
  }, [steps]);
  return <>{children}</>;
}

/** Seeds the signed-in store once (the block, its six weeks, a live session if asked), then draws. */
function Seeded({ live, noHistory, children }: { live?: number; noHistory?: boolean; children: (gym: GymService, workouts: Workout[], programId: string) => ReactNode }) {
  const gym = useGym();
  const [ready, setReady] = useState<{ workouts: Workout[]; programId: string } | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const programId = (await gym.createProgram(PROGRAM)) ?? "";
      try { localStorage.setItem("jarvis.gym.activeProgram.v1", programId); } catch { /* private mode */ }
      if (!noHistory) for (const w of history(programId)) await gym.saveWorkout(w);
      if (live != null) writeLive(liveLower(programId, live)); else clearLive();
      const workouts = await gym.listWorkouts();
      if (alive) setReady({ workouts, programId });
    })();
    return () => { alive = false; };
  }, [gym, live, noHistory]);
  return ready ? <>{children(gym, ready.workouts, ready.programId)}</> : null;
}

const flow = (props: Partial<Parameters<typeof GymFlow>[0]> = {}) => <GymFlow onBack={noop} backLabel="Health" {...props} />;

const programAi = new AIService({
  available: true,
  fetchImpl: (async () => ({
    ok: true,
    json: async () => ({ text: JSON.stringify({
      name: "Coach Ray's Off-Season",
      days: [
        { name: "Day 1, Lower", exercises: [
          { name: "Back Squat", sets: 4, target: { w: 225, r: 5 }, kind: "weight_reps", unit: "lb" },
          { name: "Romanian Deadlift", sets: 3, target: { w: 185, r: 8 }, kind: "weight_reps", unit: "lb" },
          { name: "Walking Lunge", sets: 3, target: { r: 12 }, kind: "reps" },
        ] },
        { name: "Day 2, Upper", exercises: [
          { name: "Bench Press", sets: 4, target: { w: 185, r: 5 }, kind: "weight_reps", unit: "lb" },
          { name: "Chin-Up", sets: 3, target: { r: 8 }, kind: "reps" },
        ] },
      ],
    }) }),
  })) as unknown as typeof fetch,
});

const LIVE: Renderers = {
  "coach.builder": (state) => (
    <Seeded>{() => (
      <Steps steps={state === "program" ? [] : state === "day" ? [{ text: "Lower A", starts: true }] : [{ text: "Lower A", starts: true }, { text: "Add Exercise" }]}>
        {flow()}
      </Steps>
    )}</Seeded>
  ),
  "coach.from-doc": (state) => (
    <Steps steps={state === "drop" ? [] : [{ type: "Day 1 Lower: Back Squat 4x5 @ 225, RDL 3x8 @ 185, Walking Lunge 3x12. Day 2 Upper: Bench 4x5 @ 185, Chin-Up 3x8", into: "textarea" }, { text: "Read the Pasted Text" }]}>
      <UploadFlow ai={programAi} onSave={noop} onCancel={noop} />
    </Steps>
  ),
  "client.session": (state) => (
    <Seeded live={state === "first-set" ? 0 : 2}>{() => (
      <Steps steps={state === "swap-skip" ? [{ text: "More", within: ".screen-session" }] : []}>{flow({ startDayId: LOWER.id })}</Steps>
    )}</Seeded>
  ),
  "client.exercise": (state) => (
    <Seeded noHistory={state === "first-time"}>{() => (
      <Steps steps={[]}>{flow({ startLift: state === "first-time"
        ? { name: "Front Squat", exerciseKey: "ek-front", kind: "weight_reps", unit: "lb" }
        : { name: "Back Squat", exerciseKey: "ek-squat", kind: "weight_reps", unit: "lb" } })}</Steps>
    )}</Seeded>
  ),
  "client.history": (state) => (
    <Seeded noHistory={state === "empty"}>{() => (
      <Steps steps={[]}>{flow({ startHistory: state === "lifts" ? "lifts" : "sessions" })}</Steps>
    )}</Seeded>
  ),
  "client.finish": (state) => (
    <Seeded>{(_g, workouts, programId) => {
      const live = liveLower(programId, 3);
      const sq = live.exercises[0]!;
      const now = Date.now();
      const done = live.exercises.map((e, i) => i === 0 ? sq : state === "partial" && i === 2 ? { ...e, skipped: true } : { ...e, sets: e.plan!.map((p) => ({ ...p, state: "reported" as const })) });
      const receipt = receiptFor(done, workouts, live.startedAt, now);
      return <Steps steps={[]}><ReceiptSheet dayName={LOWER.name} receipt={receipt} workouts={workouts} onDone={noop} /></Steps>;
    }}</Seeded>
  ),
  "dave.home": (state) => (
    <Seeded live={state === "resume" ? 2 : undefined}>{(_g, workouts, programId) => {
      const today = todayISO();
      return (
        <Steps steps={[]}>
          <div className="screen ruled">
            <HealthBody
              program={{ id: programId, data: PROGRAM }} workouts={workouts} today={today} isEvening={false} gymEvent={{ start: "17:30" }} findings={[]}
              overview={periodOverview(workouts, null, [], { key: "7d", from: isoDaysAgo(6), to: today, days: 7 })}
              live={state === "resume" ? { dayName: LOWER.name, nextExercise: "Back Squat", setNo: 3, setTotal: 3, logged: 2 } : null}
              onResume={noop} onStart={noop} onAdjustTime={noop} onOpenGym={noop} onOpenRecords={noop} onOpenFinding={noop}
              logActions={[]} view="health" onView={noop} onOpenExercises={noop} onOpenHistory={noop} onOpenWorkout={noop}
            />
          </div>
          <VoiceBar screen="brain" onTap={noop} onMic={noop} onSearch={noop} onWhatNow={noop} />
        </Steps>
      );
    }}</Seeded>
  ),
  "dave.calendar": () => {
    setCategoryRegistry([{ id: "c-health", name: "Health", color: "green" }]);
    const ev = { id: "e-gym", data: { title: "Lower A", date: todayISO(), start: "17:30", end: "18:30", category: "c-health" } };
    return (
      <Steps steps={[]}>
        <div className="screen ruled">
          <YourDay events={[ev]} locked={[]} now="08:30" nowLabel="8:30" onSeeAll={noop} />
        </div>
      </Steps>
    );
  },
  "dave.capture": (state) => state === "read-back" ? (
    <Steps steps={[{ type: "Log 230 for 5", into: ".sheet-scrim input" }, { wait: 300 }]}>
      <VoiceSetSheet name="Back Squat" kind="weight_reps" unit="lb" lastSet={{ id: "l1", w: 225, r: 5 }} onLog={noop} onClose={noop} />
    </Steps>
  ) : (
    <Seeded>{() => (
      <Steps steps={[{ type: "Back squat 230 for 5", into: ".sheet-scrim textarea" }, { wait: 200 }, ...(state === "logged" ? [{ enter: ".sheet-scrim textarea" }] : [])]}>
        <QuickCapture ai={new AIService({ available: false })} onClose={noop} screen="brain" />
        <ToastHost />
      </Steps>
    )}</Seeded>
  ),
};

export const RENDERERS: Renderers = { ...LIVE, ...PREVIEWS };
