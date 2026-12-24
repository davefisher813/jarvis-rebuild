import { useEffect, useRef, useState } from "react";
import { beepDone, openAudio } from "./beep";
import { readHealthSettings } from "../health/settings";
import { haptics } from "../shared/haptics";
import { scheduleRestOver, cancelRestOver } from "../shared/notifications";
import { clockLabel as mmss } from "../shared/duration";

/** Whole seconds left before `endsAt`, never negative. Ceil, so a fresh
 *  2:00 rest reads 2:00 for its first second and 0:00 only once the
 *  deadline has actually passed. */
export function restRemainingSec(endsAt: number, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/**
 * THE REST TIMER (catalog §4.3), with THE FILLER offered inside it (catalog
 * §4.2): "Rest 2:00 -- or do your T-Spine Rotations." Counts down on the
 * session screen; no notification needed while in-app. An inline card, not a
 * blocking sheet -- the athlete can keep logging while it runs.
 *
 * GYM-F-01 (2026-09-05): the countdown is a function of the CLOCK, not of
 * how many ticks fired. WKWebView suspends JS timers while the app is not
 * foreground, so a timer that decremented state once per tick sat at 2:00
 * through a 90-second glance at Music and then counted the whole rest again
 * from there. Now the caller hands in a wall-clock deadline (`endsAt`,
 * stamped on the live session so a killed app resumes the same rest), every
 * tick re-reads `endsAt - Date.now()`, and `visibilitychange` forces a
 * re-read the moment the app is foregrounded again. At zero it plays the
 * same three-note cue and success haptic the conditioning clock plays when
 * its cap lands, so a pocketed phone gets a cue at all.
 *
 * UP-ATH-03 (2026-09-06): the cue above only reaches a phone that is awake.
 * WKWebView suspends this component's timer the moment the app leaves the
 * foreground, so a phone face-down between sets got nothing at all. One
 * local notification is armed for the deadline on mount and cancelled when
 * the rest is dismissed or this leaves the screen, which is the only thing
 * that can fire while the app is asleep. iOS only; the web stays silent.
 *
 * `key`-remounted by the caller on every new deadline (React resets all
 * state on a key change), which is how the countdown restarts clean each
 * time rather than this component tracking which set it belongs to.
 */
export default function RestTimer({ endsAt, startedAt, fillerName, onLogFiller, onDismiss, notifyLine, onExtend }: {
  endsAt: number;
  /** When this rest began, for the strip's length (pick l). +30 Sec moves only
   *  the end, so the strip grows back by the thirty seconds it was given. */
  startedAt?: number;
  fillerName?: string;
  onLogFiller?: () => void;
  onDismiss: () => void;
  // What the lock screen says, e.g. "Bench Press set 3". Absent when the
  // athlete has the rest switch off on the Notifications page, and then no
  // notification is armed at all.
  notifyLine?: string;
  /** H-18 (Health Push B, 2026-09-12): +30s. The caller moves the deadline
   *  and remounts this on it, which re-arms the notification for free. */
  onExtend?: () => void;
}) {
  const [remaining, setRemaining] = useState(() => restRemainingSec(endsAt));
  // A timer that mounts already over (the app came back long after the rest
  // ended) has nothing to announce: the athlete is looking at it.
  const hadTimeRef = useRef(restRemainingSec(endsAt) > 0);
  const firedRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);

  // Audio wants a user gesture; the tap that logged the set is one.
  useEffect(() => {
    audioRef.current = openAudio();
    return () => { audioRef.current?.close().catch(() => {}); };
  }, []);

  useEffect(() => {
    const tick = () => setRemaining(restRemainingSec(endsAt));
    tick();
    const t = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [endsAt]);

  useEffect(() => {
    if (remaining > 0 || firedRef.current || !hadTimeRef.current) return;
    firedRef.current = true;
    // H-40 (Health Push C): the sound is a switch in Health Settings; the
    // haptic stays, because a pocketed phone still needs a cue.
    if (readHealthSettings().restSound) beepDone(audioRef.current);
    haptics.success();
  }, [remaining]);

  // UP-ATH-03: armed once per deadline, torn down with the timer. The cancel
  // covers every way off this card -- Continue, Skip Rest, the next set's
  // rest replacing this one, and leaving the session screen entirely -- so a
  // rest the athlete already walked away from never buzzes later.
  useEffect(() => {
    if (!notifyLine) return;
    void scheduleRestOver(endsAt, notifyLine);
    return () => { void cancelRestOver(); };
  }, [endsAt, notifyLine]);

  const over = remaining <= 0;
  // The strip's whole length: the rest as it was started, or, on a session
  // saved before startedAt existed, the time left when this mounted.
  const mountLeftRef = useRef(Math.max(1, endsAt - Date.now()));
  const totalMs = startedAt != null && endsAt > startedAt ? endsAt - startedAt : mountLeftRef.current;
  const left = over ? 0 : Math.min(1, (remaining * 1000) / totalMs);

  // PICK l, THE PROGRESS STRIP (Dave's final picks, 2026-12-19: a 7px countdown strip with remaining time). The time is the second
  // largest number on the page since 24 December 2026, so it reads from a bench.
  return (
    <div className="wl-rest">
      <div className="wl-rest-t">
        <span>{over ? "Rest Over" : "Rest"}</span>
        <b className="wl-clock">{mmss(remaining)}</b>
        {!over && onExtend && <button type="button" className="wl-link" onClick={onExtend}>+30 Sec</button>}
        <button type="button" className="wl-link" aria-label={over ? "Continue" : "Skip Rest"} onClick={onDismiss}>{over ? "Continue" : "Skip"}</button>
      </div>
      <Strip left={left} />
      {!over && fillerName && <button type="button" className="wl-link rest-filler-btn" onClick={onLogFiller}>Or Do {fillerName}</button>}
    </div>
  );
}

function Strip({ left }: { left: number }) {
  return (
    <div className="rest-bar" role="progressbar" aria-label="Rest Left" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(left * 100)}>
      <i className="rest-bar-fill" style={{ width: `${left * 100}%` }} />
    </div>
  );
}

/** The rest of a set that is not saved yet, counted from when it ended (the Room, 24 December 2026). It makes no sound, tells the lock
 *  screen nothing and has no buttons: those come with the set. */
export function RestLine({ endsAt, startedAt }: { endsAt: number; startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const remaining = restRemainingSec(endsAt, now);
  return (
    <div className="wl-rest">
      <div className="wl-rest-t"><span>Rest</span><b className="wl-clock">{mmss(remaining)}</b></div>
      <Strip left={Math.min(1, (remaining * 1000) / Math.max(1, endsAt - startedAt))} />
    </div>
  );
}
