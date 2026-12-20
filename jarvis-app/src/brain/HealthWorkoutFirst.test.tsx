// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import HealthBody from "./HealthBody";
import type { Program, Workout } from "../gym/types";
import { SCRATCH_DAY_ID } from "../gym/nextDay";
import { periodFor, periodOverview } from "../insights/analytics";

// WORKOUT FIRST (Dave 2026-10-09, items 1 and 2, mockup 1): "Most people
// don't have programs. Stop assuming a Program on the Health screen." "Add a
// prominent Start Workout CTA on the Health screen, same visual weight as the
// red Log button, thumb-reachable. One tap starts a workout." And the
// workouts he has done, under the doors.
afterEach(cleanup);

const program = {
  id: "p1", entityType: "program",
  data: { name: "Block", weeks: [{ id: "w1", label: "Week 1", days: [
    { id: "d1", name: "push", exercises: [{ id: "e1", name: "Bench Press", kind: "weight_reps", sets: [] }] },
  ] }] },
} as unknown as Program;

const at = (date: string, h: number) => new Date(`${date}T${String(h).padStart(2, "0")}:00:00`).getTime();
const workout = (id: string, date: string, dayName: string, minutes: number, names: string[]): Workout => ({
  id, data: {
    programId: "", dayId: SCRATCH_DAY_ID, dayName, date, startedAt: at(date, 8), endedAt: at(date, 8) + minutes * 60_000,
    exercises: names.map((n, i) => ({ exerciseId: "x" + i, name: n, kind: "weight_reps", sets: [{ id: "s" + i, w: 100, r: 5 }] })),
  },
});
const today = "2026-10-10";
const base = {
  program: null, workouts: [] as Workout[], today, isEvening: false, gymEvent: null,
  overview: periodOverview([], null, [], periodFor("7d", today)),
  findings: [], logActions: [],
  onStart: () => {}, onAdjustTime: () => {}, onOpenGym: () => {}, onOpenRecords: () => {}, onOpenFinding: () => {},
  view: "health" as const, onView: () => {},
};

describe("Start Workout leads the Health page", () => {
  it("with no program, is the first card, wears the Log button's classes, and starts an empty workout in one tap", () => {
    const onStart = vi.fn();
    const { container } = render(<HealthBody {...base} onStart={onStart} />);
    const btn = screen.getByRole("button", { name: "Start Workout" });
    // The session's Log button is `.btn.btn-primary.btn-launch.btn-lg`: the same weight.
    expect(btn).toHaveClass("btn", "btn-primary", "btn-launch", "btn-lg", "btn-block");
    // The stack's form (the remodel, 19 Dec): Start leads the first section, before the week.
    expect([...container.querySelectorAll(".core-h2")].map((h) => h.textContent).slice(0, 2)).toEqual(["Ready to Train", "This Week"]);
    fireEvent.click(btn);
    expect(onStart).toHaveBeenCalledWith(SCRATCH_DAY_ID);
    // Nothing on the page asks for a program.
    expect(screen.queryByText("Set Up a Program")).toBeNull();
    expect(screen.queryByText("Next in Your Program")).toBeNull();
    expect(screen.getByText("Ready to Train")).toBeInTheDocument();
  });

  // THE START SURFACE IS ONE ACTION (Dave 2026-10-17: "Log It as You Go" and "Up Next" are the same thing; the card IS the
  // one action and must be advertised, full prominent button treatment, not a quiet subtext line under a heading; everything
  // else gets the standard small treatment). The board's grey next-day line (2026-10-16, screen 6) is overridden by his words.
  it("with a program, the next day IS the red button, two lines in white, and one tap starts that day", () => {
    const onStart = vi.fn();
    const { container } = render(<HealthBody {...base} program={program} onStart={onStart} />);
    const go = screen.getByRole("button", { name: /^Start Push/ });
    expect(go).toHaveClass("btn", "btn-primary", "btn-launch", "btn-lg", "btn-block", "h-hero-go");
    expect(go.querySelector(".h-hero-go-t")!.textContent).toBe("Start Push");
    // The facts ride inside the button as facts spans (the dots are the CSS's), never a grey line under a heading.
    const facts = [...go.querySelectorAll(".facts > .fact")].map((f) => f.textContent);
    expect(facts[0]).toBe("Next in Your Program");
    expect(facts).toContain("1 Exercise");
    for (const f of go.querySelectorAll(".fact")) expect(f.className).toBe("fact");
    expect(container.querySelector(".h-hero-next")).toBeNull();
    expect(screen.queryByText("Log It as You Go"), "the button says it; the words are not said twice").toBeNull();
    fireEvent.click(go);
    expect(onStart).toHaveBeenLastCalledWith("d1");
    // Under it, the standard small capsules: Log a New Workout (the empty session) and Change Workout (the next-day sheet).
    // The stack's form (the remodel, 19 Dec): the small actions under the one filled button are the stack's quiet doors.
    const acts = container.querySelector(".h-hero-cta .h-hero-acts") as HTMLElement;
    const small = [...acts.querySelectorAll("button")] as HTMLElement[];
    expect(small.map((b) => b.textContent)).toEqual(["Log a New Workout", "Change Workout"]);
    for (const b of small) expect(b).toHaveClass("core-door");
    fireEvent.click(small[0]!);
    expect(onStart).toHaveBeenLastCalledWith(SCRATCH_DAY_ID);
    fireEvent.click(small[1]!);
    const sheet = document.querySelector(".sheet-scrim") as HTMLElement;
    expect(within(sheet).getByRole("button", { name: "Change Workout" })).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Start Workout" }));
    expect(onStart).toHaveBeenLastCalledWith("d1");
    // No second filled red beside it.
    expect(container.querySelectorAll(".btn-primary")).toHaveLength(1);
  });

  it("while a workout is open, says so and resumes it, with no second start", () => {
    const onResume = vi.fn();
    render(<HealthBody {...base} live={{ dayName: "workout", nextExercise: "Bench Press", setNo: 1, setTotal: 3, logged: 2 }} onResume={onResume} />);
    expect(screen.getByText("Workout in Progress")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start Workout" })).toBeNull();
    const resume = screen.getByRole("button", { name: "Resume Workout" });
    expect(resume).toHaveClass("btn-primary", "btn-launch", "btn-lg");
    fireEvent.click(resume);
    expect(onResume).toHaveBeenCalled();
  });
});

describe("Recent Workouts", () => {
  const four = [
    workout("a", "2026-10-02", "Workout", 40, ["Squat"]),
    workout("b", "2026-10-09", "push day", 52, ["Bench Press", "Dips", "Flys"]),
    workout("c", "2026-10-06", "Workout", 30, ["Row"]),
    workout("d", "2026-10-08", "Workout", 45, ["Squat", "Lunge"]),
  ];

  it("lists the three newest, each a door to its workout, with its date, what was logged and how long", () => {
    const onOpenWorkout = vi.fn();
    render(<HealthBody {...base} workouts={four} onOpenWorkout={onOpenWorkout} onOpenHistory={() => {}} />);
    // The stack's form (the remodel, 19 Dec): each workout is a plain line, its facts in the one grey, the dot drawn by CSS.
    const sect = screen.getByText("Recent Workouts").closest(".core-sect") as HTMLElement;
    const rows = [...sect.querySelectorAll("button.core-line")] as HTMLElement[];
    expect(rows.map((r) => r.querySelector(".core-line-title")!.textContent)).toEqual(["Push Day", "Workout", "Workout"]);
    const facts = [...rows[0]!.querySelectorAll(".core-fact")];
    expect(facts.map((f) => f.textContent)).toEqual(["Oct 9", "3 Exercises", "52 Min"]);
    for (const f of facts) expect(f.className).toBe("core-fact");
    for (const f of facts) expect(f.textContent).not.toMatch(/[·•]/);
    fireEvent.click(rows[0]!);
    expect(onOpenWorkout).toHaveBeenCalledWith("b");
  });

  it("See All opens History", () => {
    const onOpenHistory = vi.fn();
    render(<HealthBody {...base} workouts={four} onOpenWorkout={() => {}} onOpenHistory={onOpenHistory} />);
    const head = screen.getByText("Recent Workouts").closest(".core-secthead") as HTMLElement;
    const all = within(head).getByRole("button", { name: "See All" });
    expect(all).toHaveClass("core-door");
    fireEvent.click(all);
    expect(onOpenHistory).toHaveBeenCalled();
  });

  it("is not drawn with no workout, or without a door to open one", () => {
    render(<HealthBody {...base} onOpenWorkout={() => {}} />);
    expect(screen.queryByText("Recent Workouts")).toBeNull();
    cleanup();
    render(<HealthBody {...base} workouts={four} />);
    expect(screen.queryByText("Recent Workouts")).toBeNull();
  });
});

// QUICK LOG (Dave 2026-10-16, T): Same as Last Time and Log a Past Workout,
// two taps from the card where Start lives, on its head and never alone in a
// card (catalog rule 12).
describe("the Start card's Quick Log", () => {
  it("is a head capsule that opens both, each one more tap", () => {
    const onSame = vi.fn(), onPast = vi.fn();
    render(<HealthBody {...base} onSameAsLastTime={onSame} onLogPast={onPast} />);
    const quick = screen.getByRole("button", { name: "Quick Log" });
    expect(quick.closest(".core-secthead"), "on the section's head").not.toBeNull();
    fireEvent.click(quick);
    fireEvent.click(screen.getByRole("button", { name: "Same as Last Time" }));
    expect(onSame).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Quick Log" }));
    fireEvent.click(screen.getByRole("button", { name: "Log a Past Workout" }));
    expect(onPast).toHaveBeenCalledTimes(1);
  });
  it("is not drawn without the wiring, nor while a workout is open", () => {
    const { unmount } = render(<HealthBody {...base} />);
    expect(screen.queryByRole("button", { name: "Quick Log" })).toBeNull();
    unmount();
    render(<HealthBody {...base} onSameAsLastTime={() => {}} live={{ dayName: "push", logged: 2, nextExercise: null, setNo: 1, setTotal: 3 }} />);
    expect(screen.queryByRole("button", { name: "Quick Log" })).toBeNull();
  });
});

// THE BOARD, SCREEN 6 (Dave's approved mockup board, 2026-10-16): the order of
// the cards and the colour each thing wears on the Health hub.
describe("the Health hub's board order and colours", () => {
  // (Dave 2026-10-17 overrides the board's Ready to Train card: with a program the next day is the red button itself, no
  // heading and no grey line above it; the rest of the order is the board's.)
  it("Ready to Train (eyebrow, the next day's red button, its small capsules), This Week (white stats, green bars), the three doors", () => {
    const ws = [workout("w1", "2026-10-09", "Push", 47, ["Bench Press"]), workout("w2", "2026-10-07", "Pull", 38, ["Row"])];
    const withWeek = { ...base, program, workouts: ws, overview: periodOverview(ws, null, [], periodFor("7d", today)) };
    const { container } = render(<HealthBody {...withWeek} onOpenExercises={() => {}} onOpenHistory={() => {}} />);
    const html = container.innerHTML;
    const at = (needle: string) => { const i = html.indexOf(needle); expect(i, needle).toBeGreaterThan(-1); return i; };
    expect(html).not.toContain(">Log It as You Go<");
    expect(html).not.toContain("Next in Your Program: ");
    expect(at(">Ready to Train<")).toBeLessThan(at(">Start Push<"));
    expect(at(">Start Push<")).toBeLessThan(at(">Next in Your Program<"));
    expect(at(">Next in Your Program<")).toBeLessThan(at(">Log a New Workout<"));
    expect(at(">Log a New Workout<")).toBeLessThan(at(">Change Workout<"));
    expect(at(">Change Workout<")).toBeLessThan(at(">This Week<"));
    expect(at(">This Week<")).toBeLessThan(at('class="h-bars core-bars"'));
    expect(at('class="h-bars core-bars"')).toBeLessThan(at(">Your Training<"));
    // The only red on the page is the next day's Start.
    expect([...container.querySelectorAll(".btn-primary")].map((b) => b.querySelector(".h-hero-go-t")!.textContent)).toEqual(["Start Push"]);
    // The week in words, in the board's order, in the ink (the stack's form, the remodel, 19 Dec).
    const week = screen.getByText("This Week").closest(".core-sect") as HTMLElement;
    const titles = [...week.querySelectorAll(".core-line-title")];
    expect(titles.map((e) => e.textContent)).toEqual(["2 Workouts", expect.stringMatching(/Working Sets?$/), expect.stringMatching(/^\d.*(Min|m)$/)]);
    for (const t of titles) expect(t.className).toBe("core-line-title");
    // Seven day bars, the trained ones green (.on), labelled by one letter.
    const bars = [...container.querySelectorAll(".h-bar")];
    expect(bars).toHaveLength(7);
    expect(bars.filter((b) => b.classList.contains("on"))).toHaveLength(2);
    for (const b of bars) expect(b.textContent).toMatch(/^[MTWFS]$/);
    // The doors: Program, History, Exercises.
    const doors = screen.getByText("Your Training").closest(".core-sect") as HTMLElement;
    expect([...doors.querySelectorAll(".core-line-title")].map((e) => e.textContent)).toEqual(["Program", "History", "Exercises"]);
  });
});
