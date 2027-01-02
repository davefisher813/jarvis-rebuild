// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import LiftDetailScreen from "./LiftDetailScreen";
import { EMPTY_CLASS } from "./classify";
import type { Workout, SetEntry } from "./types";
import type { MuscleGroup } from "./muscles";

// GYM-F-15 (2026-09-05): the Weekly Hard Sets row names a muscle and cites a
// published range that is about that muscle, but it was handed a map of ONE
// lift, so Incline Press read "Chest: 4 sets this week" while the Health page
// said Chest 14 (Bench + Dips + Incline). The row under-reported the muscle
// against a range about the muscle.

const T0 = new Date("2026-09-05T09:00:00").getTime();
let sid = 0;
const sets = (n: number): SetEntry[] => Array.from({ length: n }, () => ({ id: `s${sid++}`, w: 135, r: 8 }));
const workout = (date: string, exercises: { name: string; sets: number }[]): Workout => ({
  id: `w${date}`,
  data: {
    programId: "p", dayId: "d", dayName: "Push", date, startedAt: 0, endedAt: 1,
    exercises: exercises.map((e) => ({ exerciseId: e.name, name: e.name, kind: "weight_reps" as const, unit: "lb", sets: sets(e.sets) })),
  },
});

const chestMap = new Map<string, MuscleGroup[]>([
  ["Incline Press", ["chest"]], ["Bench Press", ["chest"]], ["Dips", ["chest"]], ["Rows", ["back"]],
]);

const base = {
  name: "Incline Press", kind: "weight_reps" as const, unit: "lb",
  defs: [], logs: [], onSetGoal: () => {}, onBack: () => {},
};

describe("LiftDetailScreen weekly hard sets", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); });
  afterEach(() => { vi.useRealTimers(); });

  const workouts = [workout("2026-09-02", [
    { name: "Incline Press", sets: 4 }, { name: "Bench Press", sets: 6 }, { name: "Dips", sets: 4 }, { name: "Rows", sets: 5 },
  ])];

  // 2026-09-14: the two numbers became two separate CELLS rather than a
  // sentence and a follow-up line, and the heading stopped saying "hard sets"
  // -- nothing in this app records whether a set was taken near failure, so
  // calling them hard asserts something the data does not carry.
  it("sums every lift that trains the muscle, the way the Health page does", () => {
    render(<LiftDetailScreen {...base} workouts={workouts} muscleGroup="chest" muscleMap={chestMap} />);
    expect(screen.getByText("Chest Working Sets")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.queryByText(/Hard Sets/)).toBeNull();
  });

  it("names this lift's own share, so neither number is a mystery", () => {
    render(<LiftDetailScreen {...base} workouts={workouts} muscleGroup="chest" muscleMap={chestMap} />);
    expect(screen.getByText("This Exercise")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("states the window the numbers cover rather than saying this week", () => {
    render(<LiftDetailScreen {...base} workouts={workouts} muscleGroup="chest" muscleMap={chestMap} />);
    expect(screen.getAllByText(/ to /).length).toBeGreaterThan(0);
    expect(screen.getByText("Warm-Ups and Drop Sets Left Out")).toBeInTheDocument();
  });

  it("keeps the research behind its own disclosure, apart from the recorded total", () => {
    render(<LiftDetailScreen {...base} workouts={workouts} muscleGroup="chest" muscleMap={chestMap} />);
    expect(screen.queryByText(/Schoenfeld/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Evidence and Calculation" }));
    expect(screen.getByText(/Schoenfeld/)).toBeInTheDocument();
  });

  // §AM (2026-09-26): the count and how it counts are one fact, the number
  // in white, and a primary lift (the default) says nothing more.
  it("lists the sets behind the number on tap", () => {
    render(<LiftDetailScreen {...base} workouts={workouts} muscleGroup="chest" muscleMap={chestMap} />);
    expect(screen.queryByText("Bench Press")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "View Contributing Sets" }));
    expect(screen.getByText("Bench Press")).toBeInTheDocument();
    const count = screen.getAllByText((_, el) => !!el?.classList.contains("fact") && el.textContent === "6 Sets");
    expect(count.length).toBe(1);
    expect(count[0]!.querySelector("b")?.textContent).toBe("6");
    expect(screen.queryByText("Primary")).toBeNull();
  });

  it("a lift with no muscle set claims nothing at all", () => {
    render(<LiftDetailScreen {...base} workouts={workouts} muscleMap={chestMap} />);
    expect(screen.queryByText(/sets this week/)).toBeNull();
  });
});

// UP-ATH-08 (2026-09-06): a lift goal, once set, could only be changed from
// Bigger Picture. The card on the lift's own page is the door to it.
describe("the goal card on a lift's page", () => {
  const goal = {
    id: "g1",
    data: {
      title: "Touch 30",
      measure: { kind: "lift" as const, exercise: "Incline Press", measureKind: "weight_reps" as const, target: { w: 225, r: 5 }, unit: "lb" },
    },
  };

  const history = [workout("2026-09-02", [{ name: "Incline Press", sets: 4 }])];

  it("opens the goal sheet when it is tapped", () => {
    const onSetGoal = vi.fn();
    render(<LiftDetailScreen {...base} onSetGoal={onSetGoal} workouts={history} goal={goal as never} />);
    fireEvent.click(screen.getByLabelText("Edit Goal"));
    expect(onSetGoal).toHaveBeenCalledTimes(1);
  });

  it("answers Enter and Space too, because it is a button", () => {
    const onSetGoal = vi.fn();
    render(<LiftDetailScreen {...base} onSetGoal={onSetGoal} workouts={history} goal={goal as never} />);
    fireEvent.keyDown(screen.getByLabelText("Edit Goal"), { key: "Enter" });
    expect(onSetGoal).toHaveBeenCalledTimes(1);
  });

  // Pass-off item 8 (2026-09-26): readable at a glance. The amount left is
  // the card's white trailing value, the line under the title reads the
  // current best in white against the target, the rep floor is named only
  // above 1, the card is plain in flight and green once hit.
  // AMENDED 2026-10-16 (the board, screen 5): the goal is a row in the goal-and-milestones card; the row stays plain
  // and a hit goal says Done in the key's green at the row's end.
  it("leads with the amount left, names the rep floor only above 1, and turns green when hit", () => {
    render(<LiftDetailScreen {...base} workouts={history} goal={goal as never} />);
    const card = screen.getByLabelText("Edit Goal");
    expect(card).not.toHaveClass("banner-yellow");
    expect(card).not.toHaveClass("banner-good");
    expect(card.closest(".lift-goals")).not.toBeNull();
    // best set is 135 × 8, so 90 Lb to go toward 225 at 5+
    const left = screen.getByText("90 Lb to Go");
    expect(left.tagName).toBe("B");
    expect(left.closest(".row-value")).not.toBeNull();
    expect(screen.getByText("135").tagName).toBe("B");
    expect(card.textContent).toContain("of 225 Lb × 5");
    expect(card.textContent).not.toMatch(/at \d\+/);
    expect(card.querySelector(".bp-bar-fill")).not.toBeNull();
  });

  it("drops the rep floor at 1 and shows a green Hit once the goal is met", () => {
    const one = { ...goal, data: { ...goal.data, measure: { ...goal.data.measure, target: { w: 135, r: 1 } } } };
    render(<LiftDetailScreen {...base} workouts={history} goal={one as never} />);
    const card = screen.getByLabelText("Edit Goal");
    expect(card).not.toHaveClass("banner-good");
    expect(screen.getByText("Done")).toHaveClass("fact", "lime");
    expect(screen.getByText("Done").closest(".row-value")).not.toBeNull();
    expect(card.textContent).not.toContain("×");
    expect(screen.queryByText(/to Go/)).toBeNull();
  });
});

// Pass-off item 8 (2026-09-26): two muscle rows named the way Select mode
// names them, each value its row's one grey, both opening the same question.
describe("the classification card on a lift's page", () => {
  const history = [workout("2026-09-02", [{ name: "Incline Press", sets: 4 }])];
  const cls = { ...EMPTY_CLASS, primary: ["chest" as const], secondary: ["triceps" as const], equipment: "barbell" as const };
  it("lists primary and secondary muscles as two rows that open the Muscles question", () => {
    const onEditClass = vi.fn();
    render(<LiftDetailScreen {...base} workouts={history} classification={cls} onEditClass={onEditClass} />);
    const primary = screen.getByText("Primary Muscles").closest(".row")!;
    const secondary = screen.getByText("Secondary Muscles").closest(".row")!;
    expect(primary.querySelector(".fact")!.textContent).toBe("Chest");
    expect(secondary.querySelector(".fact")!.textContent).toBe("Triceps");
    expect(primary.querySelectorAll(".fact")).toHaveLength(1);
    expect(primary.textContent).not.toMatch(/also/i);
    fireEvent.click(primary);
    fireEvent.click(secondary);
    expect(onEditClass.mock.calls).toEqual([["muscles"], ["muscles"]]);
  });

  it("asks for muscles on the Primary row only when none are set, in Title Case", () => {
    render(<LiftDetailScreen {...base} workouts={history} classification={EMPTY_CLASS} onEditClass={() => {}} />);
    expect(screen.getByText("Assign Muscles")).toHaveClass("fact", "amber");
    expect(screen.getByText("Assign Muscles").closest(".row")!.textContent).toContain("Primary Muscles");
    expect(screen.getByText("Secondary Muscles").closest(".row")!.querySelector(".fact")).toBeNull();
  });
});

// Health Push E: H-31 the caption, H-34 tap a point.
describe("LiftDetailScreen: the chart says what it is, and answers a tap", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); });
  afterEach(() => { vi.useRealTimers(); });

  const two = [workout("2026-08-26", [{ name: "Incline Press", sets: 3 }]), workout("2026-09-02", [{ name: "Incline Press", sets: 3 }])];

  // AMENDED 2026-09-26 (pass-off item 7): the card is the insight, clean.
  // A caps kicker names the number, the estimate wears the estimate ink, and
  // Epley with the caveat sit behind Evidence. The second capsule and the
  // unlabelled Change cell are gone.
  // AMENDED 2026-10-16 (Dave, V): the estimate's own move ("Up 161 Lb") is
  // not said any more; the one change line is the comparable gain at its rep
  // count, the hub's number, and two equal sessions have none to state.
  it("names the estimate with a kicker, says no move when nothing changed, and keeps Epley behind Evidence", () => {
    render(<LiftDetailScreen {...base} workouts={two} />);
    expect(screen.queryByText(/not a tested max/)).not.toBeInTheDocument();
    expect(screen.getByText("Estimated Max")).toHaveClass("eyebrow");
    expect(screen.queryByText(/^(Up|Down) \d+(\.\d+)? Lb$|^No Change$/)).toBeNull();
    expect(screen.queryByText("Estimated One-Rep Max")).not.toBeInTheDocument();
    expect(screen.queryByText("Change")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Evidence" }));
    expect(screen.getByText("Does Not Show")).toBeInTheDocument();
    expect(screen.getByText("A tested max, or a weight to attempt")).toBeInTheDocument();
    expect(screen.getByText(/^Epley/)).toBeInTheDocument();
    // The range pill states both ends as dates.
    expect(screen.getAllByText("Aug 26 to Sep 2").length).toBeGreaterThanOrEqual(1);
  });

  // AMENDED 2026-09-16 (Dave: "uniform everything"). The three readings were
  // one span carrying two middots of its own, which is a sentence with
  // punctuation in it -- components.css draws the separator so no string has
  // to. AMENDED 2026-09-26 (§AM): the date is a neutral date, so small caps
  // (.fact.date) rather than the health "now" hue; the estimate wears the
  // estimate primitive (sky); the set between them is the line's one grey.
  it("tapping a point reads its date, set, and estimate as three facts", () => {
    render(<LiftDetailScreen {...base} workouts={two} />);
    expect(screen.queryByText(/^Est \d+ Lb$/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Workout 1 of 2" }));
    // The date appears in the Milestones card too, so read the one in the
    // chart's own facts line, which sits beside the estimate.
    const est = screen.getByText(/^Est \d+ Lb$/);
    expect(est, "the estimate wears the estimate primitive").toHaveClass("fact", "est");
    const line = est.parentElement!;
    const date = line.querySelector(".fact.date")!;
    expect(date.textContent, "the date is small caps on the same line").toBe("Aug 26");
    expect(line.querySelectorAll(".fact.cyan").length, "no health hue on a neutral date").toBe(0);
    // The separator is the CSS's, never the string's.
    expect(line.textContent).not.toMatch(/\u00b7/);
  });
});

// 2026-09-14 (the reference's Exercise progress page): the best recorded set
// leads, with its date and the session count, and the Epley estimate waits
// behind a row, labelled as an estimate.
describe("LiftDetailScreen: best recorded set and milestones", () => {
  it("leads with the best set, counts the sessions, and shows the estimate on tap", () => {
    const workouts = [
      { id: "w1", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-09-01", startedAt: 1, endedAt: 2, exercises: [{ exerciseId: "e", name: "Incline Bench", kind: "weight_reps", unit: "lb", sets: [{ id: "a", w: 125, r: 5 }] }] } },
      { id: "w2", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-09-07", startedAt: 1, endedAt: 2, exercises: [{ exerciseId: "e", name: "Incline Bench", kind: "weight_reps", unit: "lb", sets: [{ id: "b", w: 135, r: 5 }] }] } },
    ] as never;
    render(<LiftDetailScreen name="Incline Bench" kind="weight_reps" unit="lb" workouts={workouts} defs={[]} logs={[]} onSetGoal={() => {}} onBack={() => {}} />);
    // AMENDED 2026-10-16 (Dave's approved board, screen 5): the best in purple on the left, the estimate in white on
    // the right, the workout count a pill under them; no section head over the card.
    expect(screen.queryByText("Performance and History")).toBeNull();
    expect(screen.getByText("Best")).toHaveClass("eyebrow", "eyebrow-best");
    expect(screen.getAllByText("135 Lb × 5")[0]).toHaveClass("lift-big", "lift-big-best");
    expect(screen.getByText("2 Workouts")).toHaveClass("se-chip");
    expect(screen.queryByText("Change")).not.toBeInTheDocument();
    expect(screen.queryByText("Estimated One-Rep Max")).not.toBeInTheDocument();
    expect(screen.getByText("Estimated Max")).toHaveClass("eyebrow");
    expect(screen.getByText("158 Lb")).toHaveClass("lift-big");
    expect(screen.getByText("158 Lb")).not.toHaveClass("lift-big-best");
    expect(screen.getByText("First Workout")).toBeInTheDocument();
  });
});

// ONE NUMBER (Dave 2026-10-16, V). The Health hub said "+140 Lb" (the top
// weight at one rep count) and this page said "Up 161 Lb" (the change in the
// chart's estimate) about one lift. Both read the comparable gain now and both
// name the rep count; the estimate stays the headline and is labelled as one.
describe("LiftDetailScreen says the hub's gain, not the estimate's change", () => {
  it("reads the comparable gain at its rep count, in the hub's own words", async () => {
    const { comparableGain, gainLine } = await import("../insights/findings");
    const ws: Workout[] = [
      { id: "a", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-08-24", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Incline Press", kind: "weight_reps", unit: "lb", sets: [{ id: "s1", w: 125, r: 2 }] }] } },
      { id: "b", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-08-31", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Incline Press", kind: "weight_reps", unit: "lb", sets: [{ id: "s2", w: 265, r: 2 }] }] } },
    ];
    render(<LiftDetailScreen {...base} workouts={ws} />);
    const g = comparableGain(ws, { name: "Incline Press", kind: "weight_reps", unit: "lb" })!;
    expect(screen.getByText(gainLine(g, "word"))).toBeInTheDocument();
    expect(screen.getByText("Up 140 Lb at 2 Reps Since Aug 24")).toBeInTheDocument();
    // The estimate's own change (Epley: 133 to 283, "Up 150 Lb") is no longer said.
    expect(screen.queryByText(/^Up 150 Lb/)).toBeNull();
    expect(screen.queryByText(/^Up \d+ Lb$/)).toBeNull();
  });
});

// THE PLOT AREA (Alfred's live audit of 2dfafd4, 2026-10-17: on Bench Iso the
// trend line ran down and clipped at the bottom edge of the card). A falling
// series keeps every point, and every dot around it, inside the plot with
// room to spare; the baseline sits under the lowest dot; and a gold point
// says it is a PR when it is tapped.
// AMENDED (Dave, 22 December 2026: "where a pick and the current app disagree, the pick wins."
// M033, "Vertical bars"): the trend is bars from zero, not a line.
describe("LiftDetailScreen: the trend bars stay inside their plot area", () => {
  const ws: Workout[] = [
    { id: "a", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-08-24", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Bench Iso", kind: "weight_reps", unit: "lb", sets: [{ id: "s1", w: 185, r: 8 }] }] } },
    { id: "b", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-09-07", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Bench Iso", kind: "weight_reps", unit: "lb", sets: [{ id: "s2", w: 165, r: 6 }] }] } },
    { id: "c", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-09-21", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Bench Iso", kind: "weight_reps", unit: "lb", sets: [{ id: "s3", w: 145, r: 5 }] }] } },
    { id: "d", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-10-15", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Bench Iso", kind: "weight_reps", unit: "lb", sets: [{ id: "s4", w: 135, r: 3 }] }] } },
  ];
  it("every bar stands on the baseline inside the plot, its height is its number, and the tapped PR says PR", () => {
    const { container } = render(<LiftDetailScreen {...base} name="Bench Iso" workouts={ws} />);
    const chart = container.querySelector(".lift-progress .lift-chart")!;
    expect(chart.getAttribute("viewBox")).toBe("0 0 300 100");
    expect(chart.querySelector("path")).toBeNull();
    const floor = Number(chart.querySelector("line")!.getAttribute("y1"));
    const bars = [...chart.querySelectorAll("rect:not([role])")].map((r) => ({ y: Number(r.getAttribute("y")), h: Number(r.getAttribute("height")) }));
    expect(bars.length).toBe(4);
    for (const b of bars) { expect(b.y).toBeGreaterThanOrEqual(10); expect(b.y + b.h).toBeCloseTo(floor); }
    expect(floor).toBeLessThan(100);
    // From zero: 234 and 149 estimated pounds are in that ratio.
    expect(bars[3]!.h / bars[0]!.h).toBeCloseTo(149 / 234, 1);
    // The one gold dot is the first session (the only PR on a falling line) and it is named.
    const golds = chart.querySelectorAll('rect[fill="var(--hl-gold)"]');
    expect(golds.length).toBe(1);
    expect(golds[0]!.querySelector("title")!.textContent).toBe("PR");
    // Tapping it reads PR in gold under the chart; tapping a later point does not.
    fireEvent.click(chart.querySelector('[aria-label="Workout 1 of 4"]')!);
    expect(container.querySelector(".fact.pr")!.textContent).toBe("PR");
    fireEvent.click(chart.querySelector('[aria-label="Workout 4 of 4"]')!);
    expect(container.querySelector(".fact.pr")).toBeNull();
  });
});

// THE BOARD, SCREEN 5 (Dave's approved mockup board, 2026-10-16): the order of
// the cards and the colour each thing wears.
describe("LiftDetailScreen: the board's order and colours", () => {
  const ws: Workout[] = [
    { id: "a", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-08-24", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Lat Pull Down", kind: "weight_reps", unit: "lb", sets: [{ id: "s1", w: 300, r: 3 }] }] } },
    { id: "b", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-09-07", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Lat Pull Down", kind: "weight_reps", unit: "lb", sets: [{ id: "s2", w: 330, r: 3 }] }] } },
    { id: "c", data: { programId: "p", dayId: "d", dayName: "Push", date: "2026-10-15", startedAt: 0, endedAt: 1, exercises: [{ exerciseId: "x", name: "Lat Pull Down", kind: "weight_reps", unit: "lb", sets: [{ id: "s3", w: 360, r: 3 }] }] } },
  ];
  it("name, Best card, Progress, Weekly Work, then the goal card; best gold (M091), bars teal, PR bars gold, this week red", () => {
    const { container } = render(<LiftDetailScreen {...base} name="Lat Pull Down" workouts={ws} />);
    const html = container.innerHTML;
    const at = (needle: string) => { const i = html.indexOf(needle); expect(i, needle).toBeGreaterThan(-1); return i; };
    expect(at('class="core-title"')).toBeLessThan(at('class="card pad lift-top"'));
    expect(at('class="card pad lift-top"')).toBeLessThan(at(">Progress<"));
    expect(at(">Progress<")).toBeLessThan(at(">Weekly Work<"));
    expect(at(">Weekly Work<")).toBeLessThan(at('class="card list-card-ruled lift-goals"'));
    // Dave's own name, cased, never renamed.
    expect(screen.getByText("Lat Pull Down", { selector: ".core-title" })).toBeInTheDocument();
    // Best equals the milestone's figure: one read (prs.bestBefore) on both.
    expect(screen.getByText("360 Lb × 3", { selector: ".lift-big-best" })).toBeInTheDocument();
    expect(screen.getByText("360 Lb × 3", { selector: ".lift-goals .fact" })).toBeInTheDocument();
    // The pills: workouts, PRs in gold, the span.
    expect(screen.getByText("3 Workouts")).toHaveClass("se-chip");
    expect(screen.getByText("3 PRs")).toHaveClass("se-chip", "se-chip-pr");
    expect(screen.getByText("Aug 24 to Oct 15")).toHaveClass("se-chip");
    // The bars are teal, a PR's gold (all three here), the axis grey facts.
    const chart = container.querySelector(".lift-progress .lift-chart")!;
    const gold = [...chart.querySelectorAll("rect")].filter((c) => c.getAttribute("fill") === "var(--hl-gold)");
    expect(gold.length).toBe(3);
    const axis = container.querySelector(".lift-axis")!;
    expect(axis.textContent).toContain("Aug 24");
    expect(axis.textContent).toContain("Oct 15");
    expect(axis.textContent).toContain("360 Lb × 3");
    // Weekly Work: six past weeks grey, this week in ink (31 December 2026: red read as something wrong), labelled W1 to W6 and Now.
    const bars = container.querySelectorAll(".lift-bars")[0]!;
    const rects = [...bars.querySelectorAll("rect")];
    expect(rects).toHaveLength(7);
    expect(rects[6]).toHaveAttribute("fill", "var(--hg-ink)");
    for (const r of rects.slice(0, 6)) expect(r).toHaveAttribute("fill", "var(--tx-4)");
    expect([...container.querySelectorAll(".lift-bar-labels span")].map((e) => e.textContent)).toEqual(["W1", "W2", "W3", "W4", "W5", "W6", "Now"]);
    // The milestone row carries the gold PR mark.
    expect(container.querySelector(".lift-goals .se-pr")).toHaveTextContent("PR");
    // Nothing on the page is lime but the goal's Done, and nothing wears the retired teal wash.
    expect(container.querySelector(".banner-blue")).toBeNull();
  });
});

// fine:72, "Last 8 weeks", his note "Should be able to access all history".
describe("LiftDetailScreen: the trend range", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); });
  afterEach(() => { vi.useRealTimers(); });
  const iso = (days: number) => { const d = new Date(T0); d.setDate(d.getDate() - days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const all = [120, 90, 14, 7].map((n) => workout(iso(n), [{ name: "Incline Press", sets: 3 }]));
  it("opens on the last eight weeks, and all history is one tap away", () => {
    const { container } = render(<LiftDetailScreen {...base} workouts={all} />);
    expect(container.querySelectorAll(".lift-chart rect[role]")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Workout 3 of 4" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All History" }));
    expect(container.querySelectorAll(".lift-chart rect[role]")).toHaveLength(4);
  });
  it("with no trend in eight weeks it shows all of it and draws no switch", () => {
    const { container } = render(<LiftDetailScreen {...base} workouts={all.slice(0, 2)} />);
    expect(container.querySelectorAll(".lift-chart rect[role]")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Last 8 Weeks" })).toBeNull();
  });
});
