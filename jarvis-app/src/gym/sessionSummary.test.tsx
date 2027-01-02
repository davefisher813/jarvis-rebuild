// @vitest-environment jsdom
// SESSION SUMMARY (24 December 2026): what a finished workout says back. Every number is one the gym already keeps.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useGym } from "../data/NotesProvider";
import type { GymService } from "./GymService";
import type { Program, SetEntry, Workout, WorkoutData } from "./types";
import { sessionSummary } from "./sessionSummary";
import { suggestOptionsFor } from "./suggestOptions";
import GymFlow from "./GymFlow";
import SessionSummary from "./SessionSummary";
import { askThread } from "../chat/aboutRecord";
import { COACH_THREAD } from "../chat/coachThread";

vi.mock("../shared/toast", () => ({ showToast: () => {}, hideToast: () => {} }));
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const iso = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const s = (w: number, r: number, x: Partial<SetEntry> = {}): SetEntry => ({ id: `${w}-${r}-${Math.random()}`, w, r, ...x });
const work = (id: string, back: number, sets: SetEntry[], extra: Partial<WorkoutData> = {}, name = "Bench Press"): Workout => {
  const at = new Date(iso(back) + "T17:00:00").getTime();
  return { id, data: { programId: "p1", dayId: "push", dayName: "Push Day", date: iso(back), startedAt: at, endedAt: at + 38 * 60_000,
    exercises: [{ exerciseId: "bench", name, kind: "weight_reps", unit: "lb", sets }], ...extra } };
};
const program = { id: "p1", data: { name: "Strength", createdAt: 1, weeks: [{ days: [
  { id: "push", name: "Push Day", exercises: [{ id: "bench", name: "Bench Press", kind: "weight_reps", unit: "lb", repRange: { min: 6, max: 8 }, sets: [s(185, 8), s(185, 8), s(185, 8)] }] },
  { id: "pull", name: "Pull Day", exercises: [{ id: "row", name: "Barbell Row", kind: "weight_reps", unit: "lb", sets: [s(135, 8)] }] },
] }] } } as unknown as Program;
const read = (w: Workout, all: Workout[]) => sessionSummary({ workout: w, workouts: all, programs: [program], active: program, today: iso(0), options: suggestOptionsFor });

beforeEach(() => localStorage.clear());

describe("what the summary says", () => {
  it("counts the working sets, the minutes and the best, and puts the lift beside last time", () => {
    const old = work("a", 7, [s(180, 8), s(180, 8)]), now = work("b", 0, [s(95, 8, { warmup: true }), s(185, 8), s(185, 8), s(185, 7)]);
    const r = read(now, [old, now]);
    expect(r.lead).toBe("Trained for 38 minutes, 3 sets, 1 new best.");
    expect(r.lifts[0]).toMatchObject({ name: "Bench Press", best: true });
    expect(r.lifts[0]!.facts.slice(0, 2)).toEqual(["185 Lb × 8", "Up 5 Lb"]);
    expect(r.upNext).toMatchObject({ dayId: "pull", name: "Pull Day" });
  });
  it("shows a lighter day as two numbers and no word for it", () => {
    const old = work("a", 7, [s(200, 8)]), now = work("b", 0, [s(185, 6)]);
    const facts = read(now, [old, now]).lifts[0]!.facts.join(" ");
    expect(facts).toContain("185 Lb × 6");
    expect(facts).toContain("Was 200 Lb × 8");
    expect(facts).not.toMatch(/down|less|lower|worse|drop|lost|behind/i);
  });
  it("a first time is the first time, and the same is the same", () => {
    const one = work("a", 7, [s(185, 8)]), two = work("b", 0, [s(185, 8)]);
    expect(read(one, [one, two]).lifts[0]!.facts).toEqual(["185 Lb × 8", "First Time Logged"]);
    expect(read(two, [one, two]).lifts[0]!.facts[1]).toMatch(/^Same as /);
  });
  it("Next Time is what the step rule opens at, and an older workout promises nothing", () => {
    const old = work("a", 7, [s(180, 8)]), now = work("b", 0, [s(185, 8), s(185, 8), s(185, 8)]);
    expect(read(now, [old, now]).next.map((n) => n.name)).toEqual(["Bench Press"]);
    const back = read(old, [old, now]);
    expect(back.next).toEqual([]);
    expect(back.upNext).toBeNull();
  });
  it("a length it cannot know is not said", () => {
    const at = Date.now();
    const quick = work("q", 0, [s(185, 8)], { startedAt: at, endedAt: at, dayId: "quick-log", programId: "" });
    expect(read(quick, [quick]).lead).toBe("Logged 1 set.");
    expect(read(work("t", 0, [s(185, 8)], { backdated: true } as Partial<WorkoutData>), []).minutes).toBeNull();
  });
});

// DRAWING A (30 December 2026): last time and next time are one line a lift.
describe("Last Time and Next", () => {
  const draw = (w: Workout, all: Workout[], over: Partial<ReturnType<typeof read>> = {}) => {
    const view = render(<SessionSummary workout={w} summary={{ ...read(w, all), ...over }} backLabel="History" onBack={() => {}} onEdit={() => {}} onNote={async () => true} />);
    const heads = [...view.container.querySelectorAll(".core-h2")].map((h) => h.textContent);
    const line = (name: string) => [...view.container.querySelectorAll(".wl-lift")].find((l) => l.querySelector("b")?.textContent === name);
    const said = (name: string) => ({ facts: [...line(name)!.querySelectorAll(".fact")].map((f) => f.textContent), right: line(name)!.querySelector(".wl-r")?.textContent, gold: line(name)!.querySelector(".wl-gold")?.textContent });
    return { heads, line, said };
  };
  it("says the best in gold, what it was, and what comes next, once each", () => {
    const old = work("a", 7, [s(180, 8)]), now = work("b", 0, [s(185, 8), s(185, 8), s(185, 8)]);
    const { heads, said } = draw(now, [old, now]);
    expect(heads).toEqual(["What You Did", "Last Time and Next", "Up Next", "How It Went"]);
    expect(said("Bench Press")).toMatchObject({ facts: ["New Best", "Was 180 × 8"], gold: "New Best" });
    expect(said("Bench Press").right).toMatch(/^Next \d+ × \d+$/);
    expect(said("Pull Day").facts[0]).not.toBe("Next Workout");
  });
  it("an older workout has no next, so it keeps today's number and the plain heading", () => {
    const old = work("a", 7, [s(180, 8)]), now = work("b", 0, [s(185, 8)]);
    const { heads, said } = draw(old, [old, now]);
    expect(heads).toEqual(["What You Did", "Against Last Time", "How It Went"]);
    expect(said("Bench Press")).toMatchObject({ facts: ["First Time Logged"], right: "180 × 8" });
  });
  it("a lift the step rule leaves to him says so, with the reason, and a lift with only a next still has its line", () => {
    const now = work("b", 0, [s(185, 8)]);
    const { said } = draw(now, [now], { next: [{ key: "bench0", name: "Bench Press", call: true, facts: ["Your Call on the Day", "Same for 3 Workouts"] }, { key: "x", name: "Plank", facts: ["1 Min", "Held"] }] });
    expect(said("Bench Press")).toMatchObject({ facts: ["First Time Logged", "Same for 3 Workouts"], right: "Your Call" });
    expect(said("Plank")).toMatchObject({ facts: [], right: "Next 1 Min" });
  });
});

describe("the page", () => {
  it("opens from its id, keeps a note he adds, and Talk It Over opens the coach's chat", async () => {
    let gym: GymService | null = null, id = "";
    function Grab() { gym = useGym(); return null; }
    const view = render(<NotesProvider userId="sum-page"><Grab /></NotesProvider>);
    await waitFor(() => expect(gym).toBeTruthy());
    await act(async () => { id = (await gym!.saveWorkout(work("x", 0, [s(185, 8)]).data))!; });
    view.rerender(<NotesProvider userId="sum-page"><Grab /><GymFlow startWorkoutId={id} onBack={() => {}} /></NotesProvider>);
    expect(await screen.findByText("Trained for 38 minutes, 1 set.", undefined, { timeout: 4000 })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Add a Note"));
    fireEvent.change(screen.getByLabelText("Workout Note"), { target: { value: "Felt quick" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save" })); });
    expect(await screen.findByText("Felt quick")).toBeInTheDocument();
    expect((await gym!.listWorkouts()).find((w) => w.id === id)!.data.note).toBe("Felt quick");
    fireEvent.click(screen.getByRole("button", { name: "Talk It Over" }));
    expect(askThread()).toBe(COACH_THREAD);
  });
});
