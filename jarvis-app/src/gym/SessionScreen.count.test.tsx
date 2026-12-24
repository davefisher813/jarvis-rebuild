// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import SessionScreen from "./SessionScreen";
import { countWord, nextPlanned, nowSet } from "./livePage.test.kit";
import type { Exercise, SetEntry } from "./types";
import type { LiveSession } from "./liveSession";

vi.mock("../shared/toast", () => ({ showToast: vi.fn(), hideToast: vi.fn(), subscribeToast: vi.fn() }));

// ---------------------------------------------------------------------------
// PASS-OFF ITEM 9 (Dave 2026-10-09): "UP NEXT · SET 3" showing while the
// counter says "0 of 3 Sets" is confusing. The head, the header, the Now row's
// number and every planned row read one count now (stateWord.setCount); these
// are the cases a gym floor reaches. And ITEM 8: the Now row is brought into
// view above the Log button whenever a new set becomes Now.
// ---------------------------------------------------------------------------

const exercise: Exercise = {
  id: "e1", name: "Lateral Raise", kind: "weight_reps", unit: "lb", exerciseKey: "k-lat",
  sets: [{ id: "p1", w: 20, r: 10 }, { id: "p2", w: 20, r: 10 }, { id: "p3", w: 20, r: 10 }],
};

const live = (logged: SetEntry[]): LiveSession => ({
  programId: "p", dayId: "d1", dayName: "Arm Day", date: "2026-10-10", startedAt: 0, idx: 0,
  exercises: [{ exerciseId: "e1", name: "Lateral Raise", kind: "weight_reps", unit: "lb", exerciseKey: "k-lat", sets: logged }],
});

function renderScreen(logged: SetEntry[]) {
  return render(
    <SessionScreen onAdopt={() => {}} live={live(logged)} exercise={exercise} dayExercises={[exercise]}
      programDay={{ id: "d1", name: "Arm Day", exercises: [exercise] }} history={[]} library={[]}
      onLog={() => {}} onSetLogged={() => {}} onSkip={() => {}} onMove={() => {}} onSwap={() => {}}
      onAddMidSession={() => {}} onFit={() => {}} onFinish={() => {}} onBack={() => {}} />,
  );
}
// AMENDED 24 December 2026 (the workout redesign, Dave: "a new design"): the field holds the
// set he is on, one line names the next, and the strip of marks says the count.

describe("one count on the logging screen", () => {
  beforeEach(() => { localStorage.clear(); });

  it("nothing logged: 0 of 3 Sets, Now is Set 1, the plan reads Set 2 and Set 3, and nothing says Up Next", () => {
    renderScreen([]);
    expect(countWord()).toBe("Exercise 1 of 1, 0 of 3 Sets");
    expect(nowSet()).toBe("Set 1 of 3");
    expect(nextPlanned()).toMatch(/^Set 2, /);
    expect(screen.queryByText(/Up Next/)).toBeNull();
  });

  it("one set logged: 1 of 3, Now is Set 2", () => {
    renderScreen([{ id: "a", w: 20, r: 10 }]);
    expect(countWord()).toBe("Exercise 1 of 1, 1 of 3 Sets");
    expect(nowSet()).toBe("Set 2 of 3");
    expect(nextPlanned()).toMatch(/^Set 3, /);
  });

  it("warm-ups logged move nothing: still 0 of 3, Now is Set 1", () => {
    renderScreen([{ id: "w1", w: 10, r: 10, warmup: true }]);
    expect(countWord()).toBe("Exercise 1 of 1, 0 of 3 Sets");
    expect(nowSet()).toBe("Set 1 of 3");
  });

  it("a skipped set comes off the target in both counts, and the Now row is the next set to lift", () => {
    renderScreen([{ id: "s", w: 20, r: 10, skipped: true }]);
    expect(countWord()).toBe("Exercise 1 of 1, 0 of 2 Sets");
    expect(nowSet()).toBe("Set 1 of 2");
    expect(nextPlanned()).toMatch(/^Set 2, /);
  });
});

describe("the set he is on clears the talk row", () => {
  // AMENDED 24 December 2026: the page moves itself, and only when the field is really under the bar.
  const rect = Element.prototype.getBoundingClientRect;
  afterEach(() => { Element.prototype.getBoundingClientRect = rect; vi.useRealTimers(); });

  const open = (fieldBottom: number) => {
    vi.useFakeTimers();
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const r = (top: number, bottom: number) => ({ top, bottom, height: bottom - top, left: 0, right: 390, width: 390, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
      return this.classList.contains("logbar") ? r(700, 840) : this.classList.contains("wl-field") ? r(fieldBottom - 200, fieldBottom) : r(0, 0);
    };
    const { container } = render(<div className="app-scroll"><SessionScreen onAdopt={() => {}} live={live([])} exercise={exercise} dayExercises={[exercise]}
      programDay={{ id: "d1", name: "Arm Day", exercises: [exercise] }} history={[]} library={[]}
      onLog={() => {}} onSetLogged={() => {}} onSkip={() => {}} onMove={() => {}} onSwap={() => {}}
      onAddMidSession={() => {}} onFit={() => {}} onFinish={() => {}} onBack={() => {}} /></div>);
    vi.runOnlyPendingTimers();
    return (container.querySelector(".app-scroll") as HTMLElement).scrollTop;
  };
  it("moves the page the least amount when the field is under the bar", () => { expect(open(760)).toBe(72); });
  it("and leaves it alone when the field already shows", () => { expect(open(600)).toBe(0); });
});
