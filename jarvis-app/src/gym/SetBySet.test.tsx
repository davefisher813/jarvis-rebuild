// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SetBySet, { planFacts, setCells } from "./SetBySet";
import type { WorkoutExercise } from "./types";

// Pick k (Dave's final picks, 2026-12-19): "Keep the original prescription
// above each set strip. One cell per logged set, in order. Mark changed values
// with a filled cell. Show a skipped exercise once."
const squat: WorkoutExercise = {
  exerciseId: "sq", name: "squat", kind: "weight_reps", unit: "lb",
  plan: [{ id: "p1", w: 90, r: 8 }, { id: "p2", w: 90, r: 8 }, { id: "p3", w: 90, r: 8 }],
  sets: [
    { id: "w0", w: 45, r: 10, warmup: true },
    { id: "s1", w: 90, r: 8 },
    { id: "s2", w: 90, r: 6 },
    { id: "s3", w: 90, r: 8 },
    { id: "s4", w: 90, r: 8 },
  ],
};
const row: WorkoutExercise = { exerciseId: "rw", name: "row", kind: "weight_reps", unit: "lb", plan: [{ id: "q1", w: 50, r: 10 }], sets: [], skipped: true };

describe("Set by Set (pick k)", () => {
  it("keeps the original prescription above the strip", () => {
    expect(planFacts(squat)).toEqual(["3 Sets", "90 × 8"]);
    // AMENDED 24 December 2026 (the workout redesign, Dave: "a new design"): a weight that never changes is said once.
    expect(planFacts({ ...squat, plan: [{ id: "a", w: 90, r: 8 }, { id: "b", w: 90, r: 6 }] })).toEqual(["90 × 8, 6"]);
    expect(planFacts({ ...squat, plan: undefined })).toEqual([]);
  });

  it("one cell per logged set, in order; a changed or extra set is filled; a warm-up never is", () => {
    const cells = setCells(squat);
    expect(cells.map((c) => c.text)).toEqual(["45 Lb × 10", "90 Lb × 8", "90 Lb × 6", "90 Lb × 8", "90 Lb × 8"]);
    expect(cells.map((c) => c.changed)).toEqual([false, false, true, false, true]);
  });

  it("an older record with no plan marks nothing", () => {
    expect(setCells({ ...squat, plan: undefined }).some((c) => c.changed)).toBe(false);
  });

  it("shows a skipped exercise once, as one line", () => {
    const { container } = render(<SetBySet exercises={[squat, row]} />);
    expect(screen.getAllByText("Skipped")).toHaveLength(1);
    expect(container.querySelectorAll(".sbs-cell")).toHaveLength(5);
    expect(container.querySelectorAll(".sbs-cell.is-changed")).toHaveLength(2);
    expect(screen.getByLabelText("Plan: 3 Sets, 90 × 8")).toBeTruthy();
  });
});
