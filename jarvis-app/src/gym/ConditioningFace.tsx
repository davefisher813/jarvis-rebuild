import WorkoutMic from "./WorkoutMic";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CondBlock } from "./types";
import { COND_LABEL } from "./types";
import { intervalAt, intervalsDone, marksOwnRounds, mmss } from "./conditioning";
import { beep, beepDone, openAudio } from "./beep";
import { readHealthSettings } from "../health/settings";
import { haptics } from "../shared/haptics";
import { useWakeLock } from "../shared/useWakeLock";

// THE FACE (Check, Health, Stop, Dave 2026-09-02: "A ring that drains, and a
// Round button", plus "add ability to stop"; Closing Round, ruled 09-01:
// "while it runs, the timer owns the whole screen"; Landscape, ruled: "the
// number fills the width, everything else in the corners").
//
// One overlay, three moments. A three-second lead-in so the first rep is
// not spent finding the button. Then the clock: the ring drains around the
// number for every capped format, the round count under it, the last split
// under that; Round is the one big button on AMRAP and For Time, and
// interval formats (EMOM, Tabata) mark their own rounds on the beep. Stop is
// a slide, the SmartWOD move, because finishing is the one thing you never
// want to do by accident in round five. When the cap lands the clock ends
// itself. The screen stays awake while it runs and every boundary beeps, so
// nobody has to look.

const LEAD_SEC = 3;

export interface CondResult { elapsed: number; splits: number[] }

// GYM-F-01 (2026-09-05): the oscillator itself lives in gym/beep.ts now, so
// the rest timer can play the same cue at zero.

export default function ConditioningFace({ name, cond, onFinish, onCancel }: {
  name: string;
  cond: CondBlock;
  onFinish: (r: CondResult) => void;
  /** Only for a clock that never really started: the lead-in, or the first
   *  second with no rounds marked. Anything that happened is logged
   *  (GYM-F-10), never discarded. */
  onCancel: () => void;
}) {
  const [phase, setPhase] = useState<"lead" | "run">("lead");
  const [now, setNow] = useState(0);            // seconds since the phase began
  const [splits, setSplits] = useState<number[]>([]);
  const [pulse, setPulse] = useState(0);
  const startRef = useRef<number>(performance.now());
  const audioRef = useRef<AudioContext | null>(null);
  const lastBeepRef = useRef<number>(-1);
  const finishedRef = useRef(false);
  const own = marksOwnRounds(cond);

  // S5-Q30 (2026-09-04): the screen lock itself now lives in one shared
  // hook (src/shared/useWakeLock.ts), held for the whole session from
  // SessionScreen rather than just this clock -- this call stays so the
  // face still holds it on its own when it renders standalone (a bench
  // harness, a future caller outside a session), and doubling up costs
  // nothing: the API is fine with two overlapping requests.
  useWakeLock();

  // Audio wants a user gesture too; the tap that opened this face is one.
  useEffect(() => {
    // Silent unless he turned it on (fine:42); every beep below swallows a missing context.
    audioRef.current = readHealthSettings().condSound ? openAudio() : null;
    return () => {
      audioRef.current?.close().catch(() => {});
    };
  }, []);

  // The clock. 100ms is smooth enough for tenths nobody reads and cheap
  // enough to run for twenty minutes.
  useEffect(() => {
    startRef.current = performance.now();
    setNow(0);
    const t = setInterval(() => setNow((performance.now() - startRef.current) / 1000), 100);
    return () => clearInterval(t);
  }, [phase]);

  const finish = useCallback((elapsed: number, cue = true) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    // The finish cue belongs to a clock that ran its course or was slid home.
    // Stopping early is acknowledged, not celebrated.
    if (cue) { beepDone(audioRef.current); haptics.success(); } else { haptics.impact(); }
    onFinish({ elapsed: Math.min(elapsed, cond.capSec), splits });
  }, [cond.capSec, onFinish, splits]);

  // Lead-in: 3, 2, 1, go.
  useEffect(() => {
    if (phase !== "lead") return;
    const left = Math.ceil(LEAD_SEC - now);
    if (left !== lastBeepRef.current && left <= 3 && left >= 1) { lastBeepRef.current = left; beep(audioRef.current, 660, 110); }
    if (now >= LEAD_SEC) { lastBeepRef.current = -1; beep(audioRef.current, 990, 260); haptics.impact(); setPhase("run"); }
  }, [now, phase]);

  const elapsed = phase === "run" ? Math.min(now, cond.capSec) : 0;
  const capLeft = cond.capSec - elapsed;
  const iv = own ? intervalAt(cond, elapsed) : null;
  // The number that counts: the interval left on EMOM/Tabata, the cap left on
  // an AMRAP, the running time on a For Time.
  const shown = iv ? iv.left : cond.format === "for_time" ? elapsed : capLeft;
  const ringFrac = iv
    ? iv.left / Math.max(1, iv.phase === "work" ? (cond.intervalSec ?? 60) : (cond.restSec ?? 10))
    : capLeft / Math.max(1, cond.capSec);
  const roundNo = own ? (iv?.round ?? 1) : splits.length + 1;
  const roundsDone = own ? intervalsDone(cond, elapsed) : splits.length;
  const lastSplit = splits.length ? splits[splits.length - 1]! - (splits[splits.length - 2] ?? 0) : null;

  // Boundary beeps: the last three seconds of every interval and of the cap,
  // and the cap itself ends the clock.
  useEffect(() => {
    if (phase !== "run") return;
    const left = Math.ceil(iv ? iv.left : capLeft);
    const key = (iv ? iv.round * 1000 + (iv.phase === "rest" ? 500 : 0) : 0) + left;
    if (left <= 3 && left >= 1 && key !== lastBeepRef.current) { lastBeepRef.current = key; beep(audioRef.current, 660, 110); }
    if (iv && iv.left <= 0.11 && elapsed < cond.capSec) haptics.impact();
    if (now >= cond.capSec) finish(cond.capSec);
  }, [now, phase, iv, capLeft, elapsed, cond.capSec, finish]);

  const round = () => {
    if (phase !== "run" || own) return;
    setSplits((s) => [...s, elapsed]);
    setPulse((p) => p + 1);
    haptics.impact();
    beep(audioRef.current, 990, 90);
  };

  // GYM-F-10 (2026-09-05, fork option B). Twelve minutes into an AMRAP the
  // thumb lands on the small top-left button and the clock and every split
  // used to be gone, with no undo and no confirm -- while the slide, the
  // deliberate action, was the guarded one. A LOGGED SET IS NEVER LOST, so
  // stopping early writes what actually happened (the elapsed time and the
  // splits so far) as an attempt, and the receipt carries a delete for the
  // attempt that should not be there. A clock that never really started (the
  // lead-in, or the first second with no rounds marked) has nothing to write
  // and simply closes.
  const stop = () => {
    if (phase === "lead" || (elapsed < 1 && splits.length === 0)) { onCancel(); return; }
    finish(elapsed, false);
  };

  // SLIDE TO FINISH. Drag the knob across; release past the end and the
  // clock stops with what it has. Release short and it springs back.
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x0: number; dx: number } | null>(null);
  const knobMax = () => Math.max(0, (trackRef.current?.clientWidth ?? 230) - 50);
  const onKnobDown = (e: React.PointerEvent) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setDrag({ x0: e.clientX, dx: 0 }); };
  const onKnobMove = (e: React.PointerEvent) => { if (drag) setDrag({ x0: drag.x0, dx: Math.max(0, Math.min(knobMax(), e.clientX - drag.x0)) }); };
  const onKnobUp = () => {
    if (drag && drag.dx >= knobMax() - 6) { setDrag(null); finish(elapsed); return; }
    setDrag(null);
  };

  const R = 122; const C = 2 * Math.PI * R;
  const [command,request]=useState("");
  const body = (
    <div className={"cond-face" + (phase === "lead" ? " lead" : "") + (iv?.phase === "rest" ? " rest" : "")} role="dialog" aria-label={`${COND_LABEL[cond.format]} clock`}>
      <div className="clock-speech">
        <WorkoutMic docked={false} lifts={[]} index={0} label={own?"Speak Finish":"Speak Round or Finish"} single={words=>{
          const action=words.trim().toLowerCase().replace(/[.!]$/,"");
          request(action==="finish"?"Finish":!own&&action==="round"?"Round":"Try Again");
        }}/>
        {command&&<div role="status">
          {command!=="Try Again"&&phase==="run" ? <button className="chip" onClick={()=>{
            request("");
            if(command==="Round")round();else finish(elapsed);
          }}>Confirm {command}</button> : "Try Again"}
          <button className="chip" onClick={()=>request("")}>Dismiss</button>
        </div>}
      </div>
      <div className="cf-top">
        <button className="cf-cancel" onClick={stop}>{phase === "lead" ? "Cancel" : "Stop"}</button>
        <span className="cf-fmt">{COND_LABEL[cond.format]} · {mmss(cond.capSec)}</span>
        <span className="cf-name">{name}</span>
      </div>

      <div className="cf-ring" onClick={round} role={own ? undefined : "button"} aria-label={own ? undefined : "Mark a round"}>
        <svg className="cf-svg" viewBox="0 0 260 260" aria-hidden="true">
          <circle cx="130" cy="130" r={R} className="cf-track" />
          <circle cx="130" cy="130" r={R} className="cf-arc" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, phase === "lead" ? 1 : ringFrac)))} />
        </svg>
        <div className="cf-mid">
          {phase === "lead"
            ? <div className="cf-num cf-lead" key={"l" + Math.ceil(LEAD_SEC - now)}>{Math.max(1, Math.ceil(LEAD_SEC - now))}</div>
            : <div className={"cf-num" + (pulse ? " pulse" : "")} key={pulse}>{mmss(shown)}</div>}
          <div className="cf-round">
            {phase === "lead" ? "Ready" : iv ? `${iv.phase === "rest" ? "Rest · " : ""}Round ${roundNo}${cond.rounds ? ` of ${cond.rounds}` : ""}` : `Round ${roundNo}`}
          </div>
          <div className="cf-last">
            {phase === "lead" ? " " : iv ? `${mmss(elapsed)} of ${mmss(cond.capSec)}` : lastSplit != null ? `Last ${mmss(lastSplit)}` : cond.format === "for_time" ? `Cap ${mmss(cond.capSec)}` : " "}
          </div>
        </div>
      </div>

      {/* Landscape: the corners carry what the ring carried. */}
      <span className="cf-corner cf-tl">{COND_LABEL[cond.format]} · {mmss(cond.capSec)}</span>
      <span className="cf-corner cf-tr">{iv ? `Round ${roundNo}${cond.rounds ? ` of ${cond.rounds}` : ""}` : `Round ${roundNo}`}</span>
      <span className="cf-corner cf-bl">{lastSplit != null ? `Last ${mmss(lastSplit)}` : `${roundsDone} Done`}</span>

      {!own && phase === "run" && (
        <button className="cf-roundbtn" onClick={round}>Round</button>
      )}
      <div className="cf-slide" ref={trackRef}>
        <span className="cf-slide-t">Slide to Finish</span>
        <div
          className={"cf-knob" + (drag ? " dragging" : "")}
          style={{ transform: `translateX(${drag?.dx ?? 0}px)` }}
          onPointerDown={onKnobDown} onPointerMove={onKnobMove} onPointerUp={onKnobUp} onPointerCancel={onKnobUp}
          role="button" aria-label="Slide to finish" tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter") finish(elapsed); }}
        />
      </div>
    </div>
  );
  return createPortal(body, document.body);
}
