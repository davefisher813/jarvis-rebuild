import { useCallback, useEffect, useRef, useState } from "react";
import type { Store } from "@core";
import type { AIService } from "../ai/AIService";
import { HealthService } from "./HealthService";
import type {
  ConsentGrant, HealthCategoryId, LightsOutEntry, AteBeforeEntry, TookItEntry, CallItEntry, PointAtItEntry,
  MedRefillEntry, BagCheckEntry, LockerDocEntry, LockerDocKind, MedDefEntry, MealEntry, CheckInEntry,
} from "./types";
import { doseRows, doseToast } from "./meds";
import { stillThere, stillThereSummary, stillThereMessage, ateBeforeMarks } from "./timelines";
import { refillRunway, refillOffer } from "./refillRunway";
import { medWindowDays, type SessionStartCandidate } from "./medWindow";
import { buildDoctorReport, doctorReportText, reportWindow, ALL_REPORT_KINDS, type ReportKind } from "./doctorReport";
import { nightBeforeOffer, type FixedCommitment } from "./nightBefore";
import { eatingWindowOffers, type DayBlock } from "./eatingWindows";
import { defaultBagItems, latestBagCheck, toggleItem, checkAll } from "./bag";
import { thirdPracticeOffers } from "./thirdPractice";
import { weekShape } from "./weekShape";
import { restDayOffer } from "./twoDaysOff";
import { ageRuleFacts } from "./ageRule";
import { LOCKER_DOC_LABEL } from "./locker";
import { healthComebackMessage } from "./healthComeback";
import { handoffItems } from "./handoff";
import { OFFER_RECEIPT, type HealthOffer, type OfferUndo } from "./offers";
import type { SportSession } from "./loadCandidates";
import type { SeasonFeedDraft } from "./seasonFeed";
import { showToast } from "../shared/toast";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";
import { lineCase } from "../shared/casing";
import { saveTextFile } from "../shared/saveTextFile";
import { shareText, copyText } from "../shared/shareText";
import ShareLineScreen from "./screens/ShareLineScreen";
import WhatTheySeeScreen, { sharePreview } from "./screens/WhatTheySeeScreen";
import LightsOutScreen from "./screens/LightsOutScreen";
import AteBeforeScreen, { type AteBeforeCandidate } from "./screens/AteBeforeScreen";
import TookItScreen from "./screens/TookItScreen";
import CallItScreen from "./screens/CallItScreen";
import PointAtItScreen from "./screens/PointAtItScreen";
import RefillRunwayScreen from "./screens/RefillRunwayScreen";
import MedWindowScreen from "./screens/MedWindowScreen";
import DoctorReportScreen, { type ReportRange } from "./screens/DoctorReportScreen";
import NightBeforeScreen from "./screens/NightBeforeScreen";
import EatingWindowsScreen from "./screens/EatingWindowsScreen";
import TheBagScreen from "./screens/TheBagScreen";
import ThirdPracticeScreen from "./screens/ThirdPracticeScreen";
import WeekShapeScreen from "./screens/WeekShapeScreen";
import TwoDaysOffScreen from "./screens/TwoDaysOffScreen";
import AgeRuleScreen from "./screens/AgeRuleScreen";
import SayItToSomeoneScreen from "./screens/SayItToSomeoneScreen";
import SeasonFeedScreen from "./screens/SeasonFeedScreen";
import LockerScreen from "./screens/LockerScreen";
import HandoffScreen from "./screens/HandoffScreen";
import { clock12 } from "../shared/clock";
import BackPill from "../shared/BackPill";

// HMN-F-06 (2026-09-05): exported now that something outside this module
// chooses which screen to open (brain/CategoryDetail's More menu).
export type ScreenKey =
  | "share" | "whatTheySee" | "lightsOut" | "ateBefore" | "tookIt" | "callIt" | "pointAtIt"
  | "refillRunway" | "medWindow" | "doctorReport" | "nightBefore" | "eatingWindows" | "theBag"
  | "thirdPractice" | "weekShape" | "twoDaysOff" | "ageRule" | "sayItToSomeone" | "seasonFeed"
  | "locker" | "handoff";

function localDay(atMs: number = Date.now()): string {
  const d = new Date(atMs);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function defaultWeekDates(startMs: number = Date.now()): string[] {
  return Array.from({ length: 7 }, (_, i) => localDay(startMs + i * 86400000));
}

// HMN-F-22 (2026-09-05): two branches on this flow returned bare null when
// the thing they needed was absent, which paints a blank screen with no way
// off it. Every screen in this module ends in a way out, so the absence gets
// a screen of its own with the same nav bar the real ones carry.
function NothingHere({ title, sub, onBack, backLabel }: { title: string; sub: string; onBack: () => void; backLabel: string }) {
  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
      </div>
      <div className="empty-state">
        <div className="empty-title">{title}</div>
        <div className="empty-sub">{sub}</div>
      </div>
    </div>
  );
}

function currentSeason(now: number = Date.now()): string {
  const d = new Date(now);
  return d.getFullYear() + "-q" + (Math.floor(d.getMonth() / 3) + 1);
}

// Wires every Track 3 screen to a real HealthService. Screens stay
// presentational (props in, callbacks out); this component owns the data.
//
// EXTERNAL CANDIDATES, same pattern the foundation established with
// `candidates`/`callItDuration`: everything this module reads from the
// calendar or from tasks arrives as a plain prop from outside, so
// src/health never imports src/schedule or src/tasks directly. Whatever
// wires Health into the real app (still out of scope here, same Track 3
// follow-up the foundation already named) supplies these shapes.
export default function HealthFlow({
  store, ownerId, service, candidates = [], callItDuration, initialScreen = "share", initialHandOff, onExit, backLabel = "Health",
  sportSessions = [], weekDates, athleteAgeYears, monthsInSeason,
  nightBeforeCommitments = [], eatingWindowBlocks = [], sessionStarts = [],
  bagEvent, ai, onOffer, onLandParentTask, onCommitSeasonFeed, people = [], parentList = false,
}: {
  // HMN-F-06 (2026-09-05), option A: the app hands in the service the rest
  // of it already uses (data/NotesProvider's useHealth), so a dose logged
  // through one of these screens is the same row the health area page's own
  // loggers read. The bench and this module's tests build one from a bare
  // store instead, which is what those two props are still for. An onEvent
  // sink sat here too and nothing ever passed one, the bench and the tests
  // included (button audit 2026-09-16), so the service's own default stands.
  service?: HealthService;
  store?: Store;
  ownerId?: string;
  candidates?: AteBeforeCandidate[];
  callItDuration?: number;
  initialScreen?: ScreenKey;
  // UP-ATH-05 (2026-09-06): a Still There? summary handed in from outside, so
  // the health area page's own grafted Point at It (brain/CategoryDetail) can
  // walk into Say It to Someone carrying the same message this flow's copy of
  // Point at It builds for itself.
  initialHandOff?: string;
  onExit: () => void;
  /** The screen onExit returns to, said by whoever mounts the flow (the Health area's name, or its settings page). */
  backLabel?: string;
  // Part 2 (The Third Practice, Week Shape, Two Days Off, The Age Rule):
  // the same calendar candidates, reduced to which org and how long.
  sportSessions?: SportSession[];
  weekDates?: string[]; // 7 local-ISO dates; defaults to today plus the next 6
  athleteAgeYears?: number;
  monthsInSeason?: number;
  // Part 1 (The Night Before): tomorrow's fixed commitments.
  nightBeforeCommitments?: FixedCommitment[];
  // Part 3 (Eating Windows): tomorrow's fixed blocks.
  eatingWindowBlocks?: DayBlock[];
  // Part 4 (The Med Window): today's session starts, with a real timestamp.
  sessionStarts?: SessionStartCandidate[];
  // Part 3 (The Bag): the one calendar event a checklist binds to.
  bagEvent?: { eventId: string; eventTitle: string; date: string };
  // Part 8 (The Season Feed): optional, since extraction needs a live model.
  ai?: AIService;
  // Fired when a calendar-shaped offer is taken (The Night Before, Eating
  // Windows, The Third Practice, Two Days Off, The Age Rule). The real
  // Routine-block/task creation is schedule/tasks' job, out of scope here;
  // this is the seam a real wiring layer hangs off.
  // HMN-F-06 (2026-09-05): a wired caller writes something real here (the
  // health area page lands it as a task), so this may answer with false when
  // the write failed; the receipt below waits for that answer.
  // UP-ATH-10 (2026-09-06): a typed offer, not a sentence. Every screen used
  // to hand over a string and every string became the same untimed task;
  // protecting an hour tonight is not a to-do. The wiring layer decides how
  // to make each kind; see health/offers.ts.
  // A caller that made something reversible hands its Undo back, and the
  // receipt below carries it. A bare boolean, or nothing, behaves exactly as
  // it did before.
  onOffer?: (offer: HealthOffer) => void | Promise<boolean | void | OfferUndo>;
  // Refill Runway's call, specifically: the catalog is explicit this lands
  // on the PARENT's list, not a generic offer, so it gets its own seam.
  onLandParentTask?: (line: string) => void | Promise<boolean | void>;
  // Same shape, same reason: The Season Feed's receipt counts events, and a
  // count is the loudest claim on this flow, so it waits for the answer too.
  onCommitSeasonFeed?: (draft: SeasonFeedDraft) => void | Promise<boolean | void>;
  // UP-ATH-07 (2026-09-06): the athlete's own people, with a number on them.
  // Same EXTERNAL CANDIDATES seam as everything else here: src/health never
  // imports src/people, so whatever wires this module in supplies the list.
  people?: { id: string; name: string; phone: string }[];
  // Health Push D (H-49): the Refill Runway's receipt names the list the
  // call landed on. On the Student template that is the parent's list.
  parentList?: boolean;
}) {
  const svc = useState(() => service ?? new HealthService(store!, ownerId ?? ""))[0];
  const [screen, setScreen] = useState<ScreenKey>(initialScreen);
  // UP-ATH-05: the dated summary in flight between Point at It and Say It to
  // Someone. Null on every other path through this flow.
  const [handOff, setHandOff] = useState<string | null>(initialHandOff ?? null);
  // 2026-09-14: the moment of the last discomfort tap, for its details.
  const lastTap = useRef<number | null>(null);

  const [grants, setGrants] = useState<ConsentGrant[]>([]);
  const [lightsOut, setLightsOut] = useState<(LightsOutEntry & { pending?: boolean })[]>([]);
  const [medDefs, setMedDefs] = useState<MedDefEntry[]>([]);
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [checkins, setCheckins] = useState<CheckInEntry[]>([]);
  // Health Push F (H-47): the report's window and kinds, chosen on the screen.
  const [reportRange, setReportRange] = useState<ReportRange>("6w");
  const [reportCustom, setReportCustom] = useState<{ from: string; to: string }>(() => ({ from: localDay(Date.now() - 42 * 86400000), to: localDay() }));
  const [reportKinds, setReportKinds] = useState<ReportKind[]>(ALL_REPORT_KINDS);
  const [ateBefore, setAteBefore] = useState<AteBeforeEntry[]>([]);
  const [tookIt, setTookIt] = useState<(TookItEntry & { pending?: boolean })[]>([]);
  const [callIt, setCallIt] = useState<CallItEntry[]>([]);
  const [pointAtIt, setPointAtIt] = useState<PointAtItEntry[]>([]);
  const [medRefill, setMedRefill] = useState<MedRefillEntry[]>([]);
  const [bagCheck, setBagCheck] = useState<BagCheckEntry[]>([]);
  const [lockerDocs, setLockerDocs] = useState<LockerDocEntry[]>([]);
  const [trustedAdult, setTrustedAdultState] = useState<{ name: string; phone: string }>({ name: "", phone: "" });
  const [ageRuleGate, setAgeRuleGate] = useState(false);

  const reload = useCallback(async () => {
    const [g, lo, ab, ti, ci, pa, mr, bc, ld, ta, gate, md, me, ck] = await Promise.all([
      svc.getConsent(), svc.listLightsOut(), svc.listAteBefore(), svc.listTookIt(), svc.listCallIt(), svc.listPointAtIt(),
      svc.listMedRefill(), svc.listBagCheck(), svc.listLockerDoc(), svc.getTrustedAdult(), svc.wasAgeRuleShown(currentSeason()),
      svc.listMedDefs(), svc.listMeal(), svc.listCheckIn(),
    ]);
    setGrants(g); setLightsOut(lo); setAteBefore(ab); setTookIt(ti); setCallIt(ci); setPointAtIt(pa);
    setMedRefill(mr); setBagCheck(bc); setLockerDocs(ld); setMedDefs(md); setMeals(me); setCheckins(ck);
    setTrustedAdultState(ta ? { name: ta.data.name, phone: ta.data.phone } : { name: "", phone: "" });
    setAgeRuleGate(gate);
  }, [svc]);

  useEffect(() => { void reload(); }, [reload]);

  // HMN-F-22 (2026-09-05): marking The Age Rule seen used to happen inside
  // the render branch below, so a re-render for any reason fired a write and
  // StrictMode's double render fired two. A write is an effect; it belongs
  // here. It runs once per season, only while that screen is the one open,
  // and it says so when it cannot land, because a silent failed write is how
  // the card comes back next season as if it had never been shown.
  useEffect(() => {
    if (screen !== "ageRule" || ageRuleGate) return;
    let on = true;
    void svc.markAgeRuleShown(currentSeason())
      .then(() => { if (on) setAgeRuleGate(true); })
      .catch(() => { if (on) showToast({ error: true, message: WRITE_FAILED_MESSAGE }); });
    return () => { on = false; };
  }, [screen, ageRuleGate, svc]);

  const answeredFor: Record<string, boolean> = {};
  for (const e of ateBefore) if (e.data.eventId) answeredFor[e.data.eventId] = e.data.ate;

  const patterns = stillThere(pointAtIt);

  // BACK ON TRACK, EXTENDED TO HEALTH. Reads the mark history BEFORE the new
  // tap lands (same ordering TodayFlow.onToggleTask uses for tasks), so the
  // celebration is judged against the real gap, not one that already closed.
  // Health Push D: this returns the line instead of toasting it, because the
  // loggers now raise a receipt with Undo a beat later and toast.ts keeps
  // one toast: the celebration would have been replaced before it was read.
  // The receipt carries the comeback line when there is one.
  const celebrateOnLog = (marksBefore: { at: number }[]): string | null => healthComebackMessage(marksBefore, localDay());
  // THE TWIN OF CategoryDetail's healthWrite, and it needed it for the same
  // reason (states sweep, 2026-09-20). Four writes here ran as
  // `void svc.x().then(reload)`, which discards the promise, and two of the
  // four were UNDO handlers. Line 320 in this same file already did it right
  // with a `.catch(WRITE_FAILED_MESSAGE)`, which is what made the other four
  // invisible: the pattern was present, just not everywhere.
  const healthWrite = (write: () => Promise<unknown>) => {
    void write()
      .then(() => reload())
      .catch(() => showToast({ error: true, message: WRITE_FAILED_MESSAGE }));
  };

  const receipt = (cheer: string | null, said: string, undo: () => void) =>
    showToast({ message: cheer ?? said, actionLabel: "Undo", onAction: undo });

  const today = localDay();

  // HMN-F-06 (2026-09-05): every offer on these screens used to announce
  // itself on the tap, before the caller it hands the line to had written
  // anything. Now that the screens are reachable (the health area page's
  // More row) that receipt has to be true: it waits for the write, and says
  // so when the write failed. A caller that returns nothing (the bench, the
  // module's own tests) is unchanged.
  //
  // HMN-F-22 (2026-09-05), folded in here rather than repeated per handler:
  // every seam on this flow is optional, and a missing seam is not a failed
  // write, it is nothing happening at all. With no seam this says nothing,
  // because "Wind Down added" on a HealthFlow mounted without onOffer is the
  // same lie as a receipt that beats its own write. This is the ONE place
  // that decides whether a receipt is earned; no handler below toasts an
  // offer of its own. The argument is generic because The Season Feed hands
  // over a draft rather than a line, and onDone runs only on a real write,
  // so a failed commit leaves the person on the screen they can retry from.
  //
  // UP-ATH-10 (2026-09-06): an offer that MADE something can hand its Undo
  // back with the answer, so the one receipt this flow raises is also the way
  // out of it. A seam that returns a plain boolean or nothing is unchanged.
  const take = <T,>(
    fn: ((arg: T) => void | Promise<boolean | void | OfferUndo>) | undefined,
    arg: T,
    said: string,
    onDone?: () => void,
  ) => {
    if (!fn) return;
    void (async () => {
      const r = await Promise.resolve(fn(arg)).catch(() => false);
      const undo = r && typeof r === "object" && typeof r.undo === "function" ? r.undo : undefined;
      showToast(r === false
        ? { message: WRITE_FAILED_MESSAGE }
        : { message: said, ...(undo ? { actionLabel: "Undo", onAction: undo } : {}) });
      if (r !== false) onDone?.();
    })();
  };

  switch (screen) {
    case "share":
      return (
        <ShareLineScreen
          owner={svc.sharingOwner}
          grants={grants}
          // HMN-F-22 (2026-09-05): a failed grant write left the switch
          // looking flipped with nothing behind it. It says so and reloads,
          // which puts the switch back where the store actually has it.
          onToggle={async (c: HealthCategoryId, granted: boolean) => {
            try { await svc.setGrant(c, granted); } catch { showToast({ error: true, message: WRITE_FAILED_MESSAGE }); }
            await reload();
          }}
          previewFor={(c) => sharePreview(c, { lightsOut, ateBefore, tookIt, callIt, pointAtIt })}
          onOpenWhatTheySee={() => setScreen("whatTheySee")}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "whatTheySee":
      return (
        <WhatTheySeeScreen
          grants={grants} lightsOut={lightsOut} ateBefore={ateBefore} tookIt={tookIt} callIt={callIt} pointAtIt={pointAtIt}
          onManage={() => setScreen("share")}
          onBack={() => setScreen("share")} backLabel="The Share Line"
        />
      );
    case "lightsOut":
      return (
        <LightsOutScreen
          last={lightsOut[lightsOut.length - 1] ?? null}
          // Health Push D (H-41): the receipt carries Undo, and the last time
          // can be corrected in place.
          onLog={() => {
            const cheer = celebrateOnLog(lightsOut.map((e) => ({ at: e.data.at })));
            const d = svc.logLightsOut();
            receipt(cheer, "Bedtime logged", () => { healthWrite(() => svc.removeLightsOut(d.at)); });
            void reload();
          }}
          onEditTime={(id, at) => { void svc.updateLightsOut(id, at).then(() => reload()).catch(() => showToast({ error: true, message: WRITE_FAILED_MESSAGE })); }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "ateBefore":
      return (
        <AteBeforeScreen
          candidates={candidates}
          answered={answeredFor}
          marks={ateBeforeMarks(ateBefore)}
          // The answer is final and its receipt carries Undo (the Logging Standard, rule 5, 2026-10-17), the same
          // receipt every other logger here raises; the comeback line rides on it when there is one.
          onMark={(c, ate) => {
            const cheer = ate ? celebrateOnLog(ateBefore.filter((e) => e.data.ate).map((e) => ({ at: e.data.at }))) : null;
            const d = svc.logAteBefore({ eventId: c.eventId, eventTitle: c.eventTitle, date: c.date, ate });
            receipt(cheer, "Ate Before Logged", () => { healthWrite(() => svc.removeAteBefore(d.at)); });
            void reload();
          }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "tookIt":
      return (
        <TookItScreen
          doses={doseRows(tookIt, medDefs)}
          meds={medDefs}
          // Health Push D (H-38): the dose names its med and amount, the
          // receipt says so, and Undo takes the tap back.
          onLog={(med) => {
            const cheer = celebrateOnLog(tookIt.map((e) => ({ at: e.data.at })));
            const d = svc.logTookIt(undefined, undefined, med ? { medId: med.id, amount: med.data.amount } : undefined);
            receipt(cheer, doseToast(med?.data.amount), () => { healthWrite(() => svc.removeTookIt(d.at)); });
            void reload();
          }}
          onUndo={(row) => { healthWrite(() => svc.removeTookIt(row.at)); }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "callIt":
      return (
        <CallItScreen
          durationMin={callItDuration}
          history={callIt.map((e) => ({ at: e.data.at, rpe: e.data.rpe, durationMin: e.data.durationMin }))}
          // ZERO CONFIRMATIONS, UNDO INSTEAD (the Logging Standard, rule 5, 2026-10-17): the one tap is final and the
          // receipt is the way back, as Lights Out and Took It already do.
          onLog={(rpe) => {
            const cheer = celebrateOnLog(callIt.map((e) => ({ at: e.data.at })));
            const d = svc.logCallIt({ rpe, durationMin: callItDuration });
            receipt(cheer, "Effort Logged", () => { healthWrite(() => svc.removeCallIt(d.at)); });
            void reload();
          }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "pointAtIt": {
      const summaries = patterns.map((p) => stillThereSummary(pointAtIt, p));
      return (
        <PointAtItScreen
          patterns={patterns}
          // HMN-F-23 (2026-09-05): the dated taps behind each pattern, which
          // is what the catalog says gets handed over.
          summaries={summaries}
          // The tap is final and its receipt carries Undo (rule 5), the same receipt every other logger here raises.
          onLog={(x, y, side, region) => {
            const d = svc.logPointAtIt({ x, y, side, ...(region ? { region } : {}) });
            lastTap.current = d.at;
            receipt(null, "Spot Logged", () => { healthWrite(() => svc.removePointAtIt(d.at)); });
            void reload();
          }}
          // The ref is read ONCE into a const: narrowing a .current does not
          // survive into a closure, because nothing stops it changing first.
          onDetail={(detail) => { const at = lastTap.current; if (at != null) healthWrite(() => svc.updatePointAtIt(at, detail)); }}
          // UP-ATH-05 (2026-09-06): the summary travels with the tap. Before
          // this the button walked to Say It to Someone empty-handed, so the
          // athlete had to remember and retype the dates the screen had just
          // shown them.
          onHandToSomeone={() => { setHandOff(stillThereMessage(patterns, summaries)); setScreen("sayItToSomeone"); }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    }

    case "refillRunway":
      return (
        <RefillRunwayScreen
          state={refillRunway(medRefill, tookIt)}
          // Health Push D: the fill counts from the day it was received, and
          // the receipt carries Undo.
          onLogFill={(dosesInFill, filledAt) => {
            const d = svc.logMedRefill({ filledAt, dosesInFill });
            showToast({ message: "Fill logged", actionLabel: "Undo", onAction: () => { healthWrite(() => svc.removeMedRefill(d.at)); } });
            void reload();
          }}
          // HMN-F-22 (2026-09-05): this toast used to fire whether or not
          // there was a seam to land the call on, so a HealthFlow mounted
          // without onLandParentTask said "Sent to the parent's list" with
          // nothing sent. It reports only what actually left.
          onLandParentTask={() => {
            const line = refillOffer(refillRunway(medRefill, tookIt));
            // HMN-F-06: the catalog wrote this for a parent's list, and there
            // is one list in this app. The receipt names the list it landed on.
            // Health Push D (H-49): on the Student template the list is the
            // parent's, and the receipt says which.
            if (line) take(onLandParentTask, line, parentList ? "Added to the parent's list" : "Added to your list");
          }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "medWindow":
      return (
        <MedWindowScreen
          days={medWindowDays(tookIt, ateBefore, sessionStarts, lightsOut)}
          hasFood={ateBefore.some((a) => a.data.ate)}
          onOpenDoctorReport={() => setScreen("doctorReport")}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "doctorReport": {
      // H-47: the window and kinds he chose; meals offered once one exists.
      const report = buildDoctorReport({ tookIt, ateBefore, lightsOut, callIt, meals, medDefs, checkins }, { ...reportWindow(reportRange, reportCustom), kinds: reportKinds });
      return (
        <DoctorReportScreen
          report={report}
          range={reportRange}
          onRange={setReportRange}
          custom={reportCustom}
          onCustom={setReportCustom}
          kinds={reportKinds}
          onToggleKind={(k) => setReportKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]))}
          hasAteBefore={ateBefore.length > 0}
          hasMeals={meals.length > 0}
          hasCheckins={checkins.length > 0}
          // HMN-F-22 (2026-09-05): Export This Log used to toast the
          // report's own first line and export nothing at all. It hands the
          // text to the OS now, through the same share sheet the backup
          // export uses (S3-Q16), and says so only after the file left.
          onExport={async () => {
            try {
              const sent = await saveTextFile(
                doctorReportText(report),
                `jarvis-health-log-${report.toDate}.txt`,
                { title: "The Family's Own Log" },
              );
              if (sent) showToast({ message: "Log exported" });
            } catch {
              showToast({ error: true, message: "Couldn't Export · Try Again" });
            }
          }}
          // UP-ATH-11 (2026-09-06): the web half. saveTextFile's browser path
          // is an anchor download, which a phone browser and an in-app
          // webview both swallow, so the one surface that cannot reach a
          // share sheet gets the plain text instead.
          onCopy={async () => {
            try {
              await copyText(doctorReportText(report));
              showToast({ message: "Copied to your clipboard" });
            } catch {
              showToast({ error: true, message: "Couldn't Copy · Try Again" });
            }
          }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    }
    case "nightBefore":
      return (
        <NightBeforeScreen
          offer={nightBeforeOffer(nightBeforeCommitments, Date.now())}
          // HMN-F-22 (2026-09-05): every offer toast on this flow used to
          // fire whether or not onOffer existed to place the block. The
          // toast now follows the offer instead of announcing it.
          onAddWindDown={() => {
            const offer = nightBeforeOffer(nightBeforeCommitments, Date.now());
            if (!offer) return;
            const line = "Wind Down at " + clock12(offer.windDownAt);
            take(onOffer, { kind: "windDown", at: offer.windDownAt, line }, OFFER_RECEIPT.windDown);
          }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "eatingWindows":
      return (
        <EatingWindowsScreen
          offers={eatingWindowOffers(eatingWindowBlocks)}
          // The gap itself is the ping time: a reminder to pack something is
          // useless after the gap it was for has started.
          onTakeOffer={(o) => take(onOffer, { kind: "reminder", at: o.gap.start, line: o.line }, OFFER_RECEIPT.reminder)}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "theBag": {
      // HMN-F-22 (2026-09-05): same blank dead end as the Season Feed. A
      // checklist binds to one calendar event; with none there is nothing to
      // check, and saying so beats an empty screen with no Back on it.
      if (!bagEvent) return <NothingHere title="No Bag to Check Yet" sub="The bag list binds to one event on the calendar" onBack={onExit} backLabel={backLabel} />;
      const latest = latestBagCheck(bagCheck, bagEvent.eventId);
      const items = latest?.data.items ?? defaultBagItems();
      return (
        <TheBagScreen
          eventTitle={bagEvent.eventTitle}
          items={items}
          onToggle={(key) => { svc.logBagCheck({ ...bagEvent, items: toggleItem(items, key) }); void reload(); }}
          onCheckAll={() => { svc.logBagCheck({ ...bagEvent, items: checkAll(items) }); void reload(); }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    }
    case "thirdPractice":
      return (
        <ThirdPracticeScreen
          offers={thirdPracticeOffers(sportSessions)}
          onProtectGap={(o) => take(onOffer, { kind: "protectGap", date: o.fact.date, orgs: o.fact.orgs, line: o.line }, OFFER_RECEIPT.protectGap)}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "weekShape":
      return (
        <WeekShapeScreen
          shape={weekShape(sportSessions, weekDates ?? defaultWeekDates())}
          onOpenTwoDaysOff={() => setScreen("twoDaysOff")}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "twoDaysOff":
      return (
        <TwoDaysOffScreen
          offer={restDayOffer(weekShape(sportSessions, weekDates ?? defaultWeekDates()))}
          onPlaceRestDay={(date) => take(onOffer, { kind: "restDay", date, line: "Rest Day" }, OFFER_RECEIPT.restDay)}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "ageRule": {
      const shape = weekShape(sportSessions, weekDates ?? defaultWeekDates());
      const facts = ageRuleFacts({
        ageYears: athleteAgeYears ?? 15,
        weeklyHours: shape.totalHours,
        monthsInSeason: monthsInSeason ?? 9,
        daysOffPerWeek: shape.daysWithNone,
      });
      return (
        <AgeRuleScreen
          facts={facts}
          // No day and no time on this one: the facts are about the season,
          // not about Thursday, so it is honestly a task.
          onProtectAGap={() => take(onOffer, { kind: "task", line: "Protect a gap this week" }, OFFER_RECEIPT.task)}
          onBack={onExit} backLabel={backLabel}
        />
      );
    }
    case "sayItToSomeone":
      return (
        <SayItToSomeoneScreen
          name={trustedAdult.name}
          phone={trustedAdult.phone}
          // HMN-F-22 (2026-09-05): this write had no catch, so the one
          // screen that has to work in a crisis could drop the person it
          // just promised to remember without a word.
          people={people}
          onSetTrustedAdult={(name, phone, personId) => {
            void svc.setTrustedAdult(name, phone, personId)
              .then(reload)
              .catch(() => showToast({ error: true, message: WRITE_FAILED_MESSAGE }));
          }}
          handOff={handOff ?? undefined}
          // UP-ATH-05: no saved person, or a different one this time. The
          // receipt waits for the sheet, and says nothing at all when the
          // person backed out of it, because a dismissed share sheet sent
          // nothing and "Sent" would be the same lie every other seam here
          // was just taught not to tell.
          onShare={(text) => {
            void shareText(text, "Still There?")
              .then((r) => { if (r === "copied") showToast({ message: "Copied to your clipboard" }); })
              .catch(() => showToast({ error: true, message: "Couldn't Hand That Over · Try Again" }));
          }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "seasonFeed":
      // HMN-F-22 (2026-09-05): with no AI service this returned null, which
      // is a blank screen with no way back, on a stack whose only exit is
      // the Back button it did not draw.
      if (!ai) return <NothingHere title="The Season Feed Isn't On" sub="Reading a schedule out of a photo needs HAiGEN's AI turned on" onBack={onExit} backLabel={backLabel} />;
      return (
        <SeasonFeedScreen
          ai={ai}
          // HMN-F-22 (2026-09-05), through HMN-F-06's helper: this counted
          // the draft's events and said they were added before the seam that
          // adds them had run, and said it with no seam there at all. It goes
          // through take like every other offer, so the count is a receipt
          // for a write, and a failed commit stays on this screen.
          onCommit={(draft) => take(
            onCommitSeasonFeed,
            draft,
            lineCase(draft.events.length + (draft.events.length === 1 ? " event added" : " events added")),
            onExit,
          )}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "locker":
      return (
        <LockerScreen
          docs={lockerDocs}
          today={today}
          onAdd={(kind: LockerDocKind, expiresAt: string) => {
            svc.logLockerDoc({ kind, label: LOCKER_DOC_LABEL[kind], expiresAt });
            void reload();
          }}
          // 2026-09-11: a failed Remove used to say nothing and leave the doc
          // there; same catch as every other write on this flow.
          onRemove={(id) => {
            void svc.removeLockerDoc(id)
              .then(reload)
              .catch(() => showToast({ error: true, message: WRITE_FAILED_MESSAGE }));
          }}
          onBack={onExit} backLabel={backLabel}
        />
      );
    case "handoff": {
      const state = refillRunway(medRefill, tookIt);
      return (
        <HandoffScreen
          items={handoffItems(state, lockerDocs, today)}
          // 2026-10-04: the door needs both seams the Season Feed uses, the
          // reader (ai) and the write (onCommitSeasonFeed). Without them it
          // opened a screen that could not do its job, so it is not drawn.
          onOpenSeasonFeed={ai && onCommitSeasonFeed ? () => setScreen("seasonFeed") : undefined}
          onOpenLocker={() => setScreen("locker")}
          onBack={onExit} backLabel={backLabel}
        />
      );
    }
    default:
      return null;
  }
}
