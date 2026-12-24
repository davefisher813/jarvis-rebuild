// @vitest-environment jsdom
//
// THE ENGINE ASKS INSTEAD OF DOING (System Picks "stall" B and "block" B, 18
// December 2026), on the real session screen.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useState } from "react";
import SessionScreen from "./SessionScreen";
import type { Exercise, SetEntry, Workout } from "./types";
import type { LiveSession } from "./liveSession";

vi.mock("../shared/toast", () => ({ showToast: vi.fn(), hideToast: vi.fn(), subscribeToast: vi.fn() }));

const BENCH: Exercise = { id: "e1", name: "Bench Press", kind: "weight_reps", unit: "lb", exerciseKey: "k-bench", equipment: "barbell",
  sets: [{ id: "p1", w: 275, r: 6 }, { id: "p2", w: 275, r: 8 }, { id: "p3", w: 275, r: 8 }] };
const past = (date: string, w: number, reps: number[]): Workout => ({ id: "w" + date, data: { programId: "p", dayId: "d1", dayName: "Push", date, startedAt: 1, endedAt: 2,
  exercises: [{ exerciseId: "e1", name: "Bench Press", kind: "weight_reps", unit: "lb", exerciseKey: "k-bench", sets: reps.map((r, i) => ({ id: "h" + i, w, r })) }] } });

function mount(history: Workout[]) {
  const onAcceptSuggestion = vi.fn(() => () => {});
  const logged: { sets: SetEntry[] } = { sets: [] };
  function Host() {
    const [live, setLive] = useState<LiveSession>({ programId: "p", dayId: "d1", dayName: "Push", date: "2026-10-17", startedAt: 0, idx: 0,
      exercises: [{ exerciseId: "e1", name: "Bench Press", kind: "weight_reps", unit: "lb", exerciseKey: "k-bench", sets: [] }] });
    return <SessionScreen live={live} exercise={BENCH} dayExercises={[BENCH]} programDay={{ id: "d1", name: "Push", exercises: [BENCH] }} history={history}
      library={[]} onAdopt={() => {}} onLog={(e) => { logged.sets = [e]; }} onSetLogged={() => {}} onAcceptSuggestion={onAcceptSuggestion} onSkip={() => {}} onSwap={() => {}} onAddMidSession={() => {}}
      onMove={() => {}} onFinish={() => {}} onBack={() => {}} onFit={(patch) => setLive((l) => ({ ...l, ...patch }))} />;
  }
  render(<Host />);
  return { onAcceptSuggestion, logged };
}

beforeEach(() => localStorage.clear());

describe("a stall is his to decide", () => {
  const stall = [past("2026-10-03", 275, [6, 5, 5]), past("2026-10-10", 275, [6, 5, 4])];
  it("shows the two logs and three full-width choices, none picked, and fills in nothing of its own", () => {
    mount(stall);
    const box = screen.getByText("Two Workouts Under the Target").closest("section")!;
    expect(within(box).getByText("275 × 6, 5, 5")).toBeInTheDocument();
    expect(within(box).getByText("275 × 6, 5, 4")).toBeInTheDocument();
    expect(within(box).getAllByRole("button").map((b) => b.textContent)).toEqual(["Repeat", "Edit Target", "Review Rep Range"]);
    for (const b of within(box).getAllByRole("button")) { expect(b).toHaveClass("btn-secondary", "btn-block"); expect(b).not.toHaveClass("btn-primary"); }
    expect(screen.queryByText(/^Suggested/)).toBeNull();
  });
  it("Edit Target writes his number to the plan, and the question is gone", () => {
    const { onAcceptSuggestion } = mount(stall);
    fireEvent.click(screen.getByRole("button", { name: "Edit Target" }));
    expect(screen.getByText("A 10% Cut Is 245 Lb")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Target weight"), { target: { value: "265" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onAcceptSuggestion).toHaveBeenCalledWith(expect.objectContaining({ kind: "hold", next: { w: 265, r: 6 }, range: { low: 6, high: 8 }, settles: "2026-10-10" }));
    expect(screen.queryByText("Two Workouts Under the Target")).toBeNull();
    expect(screen.getByRole("button", { name: /, Log 265 Lb × 6$/ })).toBeInTheDocument();
  });
});

describe("a lighter workout is proposed, never filled in", () => {
  const up = [255, 260, 265, 270, 275].map((w, i) => past(`2026-09-${String(5 + i * 5).padStart(2, "0")}`, w, [8, 8, 8]));
  it("Go Lighter fills it; nothing does before that", () => {
    mount(up);
    expect(screen.queryByRole("button", { name: /, Log 245 Lb × 6$/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go Lighter" }));
    expect(screen.getByRole("button", { name: /, Log 245 Lb × 6$/ })).toBeInTheDocument();
    expect(screen.queryByText("A Lighter Workout?")).toBeNull();
  });
  it("training as planned is remembered on the first set, so it is not asked at the next workout", () => {
    const { logged } = mount(up);
    fireEvent.click(screen.getByRole("button", { name: "Train as Planned" }));
    fireEvent.click(screen.getByRole("button", { name: /, Log \d/ }));
    expect(logged.sets[0]).toMatchObject({ passedLighter: true, planRange: { low: 6, high: 8 } });
  });
});
