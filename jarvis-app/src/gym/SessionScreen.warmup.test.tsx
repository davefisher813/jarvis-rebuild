// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import SessionScreen from "./SessionScreen";
import { countWord, cta, flip, nextPlanned, nowSet, setsIn } from "./livePage.test.kit";
import type { Exercise, SetEntry, Workout } from "./types";
import type { LiveSession } from "./liveSession";

vi.mock("../shared/toast", () => ({ showToast: vi.fn(), hideToast: vi.fn(), subscribeToast: vi.fn() }));
import { showToast } from "../shared/toast";

// ---------------------------------------------------------------------------
// THE WARM-UP, SIMPLIFIED (2026-09-29). Dave: "Edit the warm up feature. It is
// way too complicated. It seems like it's on some automode but it's a huge
// pain to deal with. I should also be EASILY able to mark sets as warm ups and
// vice versa."
//
// His screenshot: two warm-ups of his own logged (180 x 8, 270 x 6), and under
// them two dashed "Warm-Up" rows the ramp still offered (160 x 5, 225 x 3),
// because the ramp was counted off by HOW MANY warm-ups were logged rather
// than by what was lifted. The ramp is a suggestion for the Now card now, and
// the card has a Work | Warm-Up pill.
// ---------------------------------------------------------------------------

// Plan 225 x 5, ramp on: the rack's ramp is 45 x 10, 90 x 8, 135 x 5, 190 x 3.
const bench = (over: Partial<Exercise> = {}): Exercise => ({
  id: "e1", name: "Bench Press", kind: "weight_reps", unit: "lb", ramp: true, stepAfter: 1,
  sets: [{ id: "p1", w: 225, r: 5 }, { id: "p2", w: 225, r: 5 }], ...over,
});

const live = (sets: SetEntry[]): LiveSession => ({
  programId: "p", dayId: "d1", dayName: "Push", date: "2026-09-29", startedAt: 0, idx: 0,
  exercises: [{ exerciseId: "e1", name: "Bench Press", kind: "weight_reps", unit: "lb", sets }],
});

function renderScreen(sets: SetEntry[] = [], over: Partial<Parameters<typeof SessionScreen>[0]> = {}, ex: Exercise = bench()) {
  return render(
    <SessionScreen onAdopt={() => {}}
      live={live(sets)}
      exercise={ex}
      dayExercises={[ex]}
      programDay={{ id: "d1", name: "Push", exercises: [ex] }}
      history={[]}
      library={[]}
      onLog={() => {}}
      onSetLogged={() => {}}
      onSkip={() => {}}
      onMove={() => {}}
      onSwap={() => {}}
      onAddMidSession={() => {}}
      onFit={() => {}}
      onFinish={() => {}}
      onBack={() => {}}
      {...over}
    />,
  );
}

// AMENDED 24 December 2026 (the workout redesign, Dave: "a new design"): the field
// says which side it is on, and one word beside it goes to the other.
const warmed = (w: number, r: number, id = `w${w}`): SetEntry => ({ id, w, r, warmup: true });

describe("the Now card opens on the side the ramp says", () => {
  beforeEach(() => { localStorage.clear(); vi.mocked(showToast).mockClear(); });

  it("Warm-Up, at the ramp's first step, before any working set", () => {
    renderScreen();
    expect(cta()).toHaveAccessibleName(/, Log Warm-Up 45 Lb × 10$/);
    expect(nowSet()).toBe("Warm-Up");
    expect(screen.getByLabelText("Warm-Up Weight")).toHaveValue("45");
  });

  it("with the ramp off it is Work, and the plan's numbers are what it names", () => {
    renderScreen([], {}, bench({ ramp: false }));
    expect(cta()).toHaveAccessibleName(/, Log 225 Lb × 5$/);
    expect(nowSet()).toMatch(/^Set \d of 2$/);
    
  });

  it("goes to Work once a working set has been logged, ramp steps left or not", () => {
    renderScreen([{ id: "s1", w: 225, r: 5 }]);
    expect(cta()).toHaveAccessibleName(/, Log 225 Lb × 5$/);
    expect(nowSet()).toMatch(/^Set \d of 2$/);
  });

  // THE BUG IN THE SCREENSHOT. Custom warm-ups no longer desync the ramp.
  it("reads the ramp against WHAT WAS LIFTED: 100 and 140 logged means the 190 is next, not the 45 and 90", () => {
    renderScreen([warmed(100, 8), warmed(140, 6)]);
    expect(cta()).toHaveAccessibleName(/, Log Warm-Up 190 Lb × 3$/);
  });

  it("and is Work when the athlete has warmed up past the whole ramp", () => {
    renderScreen([warmed(180, 8), warmed(270, 6)]);
    expect(cta()).toHaveAccessibleName(/, Log 225 Lb × 5$/);
    expect(nowSet()).toMatch(/^Set \d of 2$/);
  });

  it("advances to the next step by itself as each warm-up lands", () => {
    const onLog = vi.fn();
    const { rerender } = renderScreen([], { onLog });
    fireEvent.click(cta());
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 45, r: 10, warmup: true });
    const ex = bench();
    rerender(
      <SessionScreen onAdopt={() => {}} live={live([warmed(45, 10)])} exercise={ex} dayExercises={[ex]} programDay={{ id: "d1", name: "Push", exercises: [ex] }}
        history={[]} library={[]} onLog={onLog} onSetLogged={() => {}} onSkip={() => {}} onMove={() => {}} onSwap={() => {}}
        onAddMidSession={() => {}} onFit={() => {}} onFinish={() => {}} onBack={() => {}} />,
    );
    expect(cta()).toHaveAccessibleName(/, Log Warm-Up 90 Lb × 8$/);
  });
});

describe("the stale dashed ramp rows are gone", () => {
  beforeEach(() => { localStorage.clear(); });

  it("draws no Warm-Up row of its own: the Now card and the plan's rows are all there is", () => {
    renderScreen();
    // AMENDED 2026-10-10 (pass-off item 9): two planned working sets, and the
    // Now card on its Warm-Up side is a warm-up, so both of the plan's sets
    // stay under it as Set 1 and Set 2. It used to stand in for Set 1, which
    // left "Up Next · Set 2" under "0 of 2 Sets". Not six rows either way.
    expect(nowSet()).toBe("Warm-Up");
    expect(setsIn(), "nothing is drawn as if it were in").toEqual([]);
    expect(nextPlanned(), "the plan's first set comes after it").toBe("Set 1, 225 Lb × 5, Tap to Edit");
    expect(countWord()).toBe("Exercise 1 of 1, 0 of 2 Sets");
  });

  it("does not offer the passed-over 160 and 225 under warm-ups already logged", () => {
    renderScreen([warmed(180, 8), warmed(270, 6)]);
    expect(nowSet()).toBe("Set 1 of 2");
    expect(document.body.textContent).not.toMatch(/160(?: Lb)? × 5|225(?: Lb)? × 3/);
    // The logged ones stay put as rows, named for what they are.
    expect(setsIn()).toEqual(["Warm-Up 180 × 8, 270 × 6"]);
  });

  it("the rows after the Now card keep the WORK's numbers while the card is on Warm-Up", () => {
    renderScreen();
    expect(nextPlanned()).toContain("225 Lb × 5");
  });
});

describe("the Work | Warm-Up pill", () => {
  beforeEach(() => { localStorage.clear(); vi.mocked(showToast).mockClear(); });

  it("flips to Work in one tap, at the plan's working numbers", () => {
    renderScreen();
    flip("Work Set");
    expect(cta()).toHaveAccessibleName(/, Log 225 Lb × 5$/);
    expect(nowSet()).toMatch(/^Set \d of 2$/);
    expect(screen.getByLabelText("Set 1 Weight")).toHaveValue("225");
    expect(nowSet()).toBe("Set 1 of 2");
  });

  it("flips back to Warm-Up at the next ramp step", () => {
    renderScreen();
    flip("Work Set");
    flip("Warm-Up");
    expect(cta()).toHaveAccessibleName(/, Log Warm-Up 45 Lb × 10$/);
  });

  it("Warm-Up with the ramp off opens at half the working weight on the rack, editable", () => {
    renderScreen([], {}, bench({ ramp: false }));
    flip("Warm-Up");
    // 225 / 2 = 112.5, floored to what a 45 lb bar and 2.5 lb plates can build.
    expect(cta()).toHaveAccessibleName(/, Log Warm-Up 110 Lb × 8$/);
    fireEvent.change(screen.getByLabelText("Warm-Up Weight"), { target: { value: "95" } });
    expect(cta()).toHaveAccessibleName(/, Log Warm-Up 95 Lb × 8$/);
  });

  it("the choice survives typing", () => {
    renderScreen();
    fireEvent.change(screen.getByLabelText("Warm-Up Weight"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Warm-Up Reps"), { target: { value: "12" } });
    expect(cta()).toHaveAccessibleName(/, Log Warm-Up 50 Lb × 12$/);
    expect(nowSet()).toBe("Warm-Up");
    flip("Work Set");
    fireEvent.change(screen.getByLabelText("Set 1 Weight"), { target: { value: "230" } });
    expect(cta()).toHaveAccessibleName(/, Log 230 Lb × 5$/);
    expect(nowSet()).toMatch(/^Set \d of 2$/);
  });

  it("only the red button logs, and it writes warmup: true on the Warm-Up side", () => {
    const onLog = vi.fn();
    renderScreen([], { onLog });
    flip("Work Set");
    flip("Warm-Up");
    expect(onLog, "the pill never logs").not.toHaveBeenCalled();
    fireEvent.click(cta());
    expect(onLog).toHaveBeenCalledTimes(1);
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 45, r: 10, warmup: true });
  });

  it("and writes a plain working set on the Work side, with no warm-up flag", () => {
    const onLog = vi.fn();
    renderScreen([], { onLog });
    flip("Work Set");
    fireEvent.click(cta());
    expect(onLog.mock.calls[0]![0].warmup).toBeFalsy();
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 225, r: 5 });
  });

  it("a set can be called a warm-up on an exercise that has no ramp at all", () => {
    const onLog = vi.fn();
    renderScreen([], { onLog }, bench({ ramp: undefined }));
    flip("Warm-Up");
    fireEvent.click(cta());
    expect(onLog.mock.calls[0]![0]).toMatchObject({ warmup: true });
  });

  it("a warm-up does not move the place in the plan", () => {
    renderScreen([warmed(45, 10)], {}, bench({ ramp: false }));
    expect(nowSet()).toBe("Set 1 of 2");
    expect(nextPlanned()).toMatch(/^Set 2, /);
    // The header and the strip's head say the same count (one exercise in this day).
    expect(countWord()).toBe("Exercise 1 of 1, 0 of 2 Sets");
  });
});

describe("the suggestion belongs to the work", () => {
  beforeEach(() => { localStorage.clear(); });
  const past: Workout = { id: "w0", data: { programId: "p", dayId: "d1", dayName: "Push", date: "2026-09-22", startedAt: 0, endedAt: 0,
    exercises: [{ exerciseId: "e1", name: "Bench Press", kind: "weight_reps", unit: "lb", sets: [
      { id: "h1", w: 225, r: 5, moved: "clean" }, { id: "h2", w: 225, r: 5, moved: "clean" }] }] } };

  it("shows on the Work side and hides on the Warm-Up side", () => {
    renderScreen([], { history: [past] });
    // The Warm-Up side carries the ramp's own Suggested label (defect I), never the step.
    expect(screen.queryByText(/Step to/)).toBeNull();
    expect(screen.getByText("Suggested 45 Lb × 10")).toBeInTheDocument();
    flip("Work Set");
    // The plan's single target of 5 is a range of 3 to 5, every set was at the
    // top, so the step is 230 x 3 (section 10), and Work opens ON it (prefill,
    // Dave 2026-10-17), the line saying why.
    expect(screen.getByRole("button", { name: /, Log 230 Lb × 3/ })).toBeInTheDocument();
    expect(screen.getByText("All at the Top of 3 to 5", { selector: ".wl-cap .fact" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Why" }));
    expect(screen.getByText("Step to 230 × 3", { selector: ".fact" })).toBeInTheDocument();
    expect(screen.getByText("Last Time 225 × 5, 5", { selector: ".fact" })).toBeInTheDocument();
    expect(screen.queryByText("Suggested 45 Lb × 10")).toBeNull();
  });
});
