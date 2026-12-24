import { useState } from "react";
import { screen, fireEvent, within } from "@testing-library/react";
import SessionScreen from "./SessionScreen";
import type { SetEntry } from "./types";

// THE NEW LOGGING PAGE, READ THE WAY HE READS IT (24 December 2026, the workout redesign; Dave: "a new design"). The tests of the old
// page looked for its rows and its toast; these are the same questions asked of the new one, in one place.

/** The button that logs. Its spoken name says exactly what it will write. */
export const cta = () => screen.getByRole("button", { name: /, Log / });
/** The set in the field: "Set 2 of 3", "Warm-Up". */
export const nowSet = () => document.querySelector(".wl-field .wl-fh b")?.textContent ?? "";
/** The count the strip of marks says aloud. */
export const countWord = () => document.querySelector(".wl-marks")?.getAttribute("aria-label") ?? "";
/** The next planned set, spelled: "Set 2, 20 Lb × 10, Tap to Edit". */
export const nextPlanned = () => document.querySelector(".wl-then button")?.getAttribute("aria-label") ?? "";
/** The sets that are in, as they read: "Set 1 225 × 5". */
export const setsIn = () => [...document.querySelectorAll(".wl-sets .wl-set")].map((r) => `${r.querySelector(".wl-n")?.textContent} ${[...r.querySelectorAll(".wl-v")].map((v) => v.textContent).join(", ")}`);
/** Behind the back button: every lift, and the moves about the day. */
export const openWorkout = () => fireEvent.click(document.querySelector(".nav-bar .back-pill") as HTMLElement);
export const openMore = () => fireEvent.click(screen.getByRole("button", { name: "More" }));
export const undo = () => within(document.querySelector(".wl-sets") as HTMLElement).getByRole("button", { name: "Undo" });
export const flip = (to: "Work Set" | "Warm-Up") => fireEvent.click(within(screen.getByRole("group", { name: "Set type" })).getByRole("button", { name: to }));

type Props = Parameters<typeof SessionScreen>[0];
/** The page with a workout that really keeps what is logged, as GymFlow does. */
export function KeptSession(p: Props) {
  const [live, setLive] = useState(p.live);
  const put = (idx: number, sets: SetEntry[]) => setLive((l) => ({ ...l, exercises: l.exercises.map((e, i) => (i === idx ? { ...e, sets } : e)) }));
  const at = live.exercises[live.idx]!;
  return (
    <SessionScreen {...p} live={live} exercise={p.dayExercises.find((e) => e.id === at.exerciseId) ?? p.exercise}
      onLog={(e, i = live.idx, anyway) => {
        if (p.onLog(e, i, anyway) === false) return false;
        setLive((l) => ({ ...l, exercises: l.exercises.map((x, n) => (n === i ? { ...x, sets: [...x.sets, e] } : x)) }));
        return true;
      }}
      onSetLogged={(sets, i = live.idx) => { p.onSetLogged(sets, i); put(i, sets); }}
      onMove={(i) => { p.onMove(i); setLive((l) => ({ ...l, idx: i })); }}
      onFit={(f) => { p.onFit(f); setLive((l) => ({ ...l, ...f })); }} />
  );
}
