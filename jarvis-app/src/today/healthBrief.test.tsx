// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { healthBrief } from "./healthBrief";
import type { Workout } from "../gym/types";
import type { MetricDef, MetricLog } from "../gym/metrics";

// Remodel stage 6, Alfred's audit item 14: "Insights belong in the Briefing, in words. Raw numbers stay one tap inside the module."
const T = (iso: string, h: number) => new Date(`${iso}T${String(h).padStart(2, "0")}:00:00`).getTime();
const shift = (iso: string, d: number) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
const today = new Date().toISOString().slice(0, 10);
const w = (id: string, date: string, sets: { w: number; r: number }[]): Workout =>
  ({ id, data: { programId: "p", dayId: "d", dayName: "Push", date, startedAt: T(date, 18), endedAt: T(date, 19), exercises: [{ exerciseId: "e", exerciseKey: "k1", name: "Incline Bench", kind: "weight_reps", unit: "lb", sets: sets.map((s, i) => ({ id: "s" + i, at: T(date, 18) + i * 60000, ...s })) }] } }) as Workout;
const sleepDef = { id: "sl", data: { name: "Sleep", type: "number", presetKey: "sleep" } } as unknown as MetricDef;
const night = (d: string, v: number) => ({ id: "n" + d, data: { metricId: "sl", date: d, value: v } }) as unknown as MetricLog;

afterEach(cleanup);

describe("healthBrief", () => {
  it("says nothing about a week with nothing logged", () => {
    expect(healthBrief([], [], [], today)).toEqual([]);
  });

  it("names the lift that moved, sleep over logged nights, and the week's training against the last, in words", () => {
    const ws = [w("a", shift(today, -14), [{ w: 125, r: 5 }]), w("b", shift(today, -9), [{ w: 130, r: 5 }]), w("c", shift(today, -2), [{ w: 135, r: 5 }, { w: 135, r: 5 }])];
    const logs = [night(shift(today, -1), 7), night(shift(today, -2), 8), night(shift(today, -3), 7.5)];
    const rows = healthBrief(ws, [sleepDef], logs, today);
    expect(rows.map((r) => r.title)).toEqual(["Incline Bench", "Sleep", "Training"]);
    expect(rows[0]!.facts[0]).toMatch(/^Up 10 Lb at 5 Reps Since /);
    expect(rows[1]!.facts).toEqual(["7h 30m a Night", "3 of 7 Nights Logged"]);
    expect(rows[2]!.facts).toEqual(["1 Workout This Week", "1 More Set Than Last Week"]);
  });

  it("keeps a lift whose last session was before this week out of it", () => {
    const ws = [w("a", shift(today, -30), [{ w: 125, r: 5 }]), w("b", shift(today, -20), [{ w: 135, r: 5 }])];
    expect(healthBrief(ws, [], [], today)).toEqual([]);
  });

  it("needs three logged nights before it speaks of sleep", () => {
    expect(healthBrief([], [sleepDef], [night(shift(today, -1), 7), night(shift(today, -2), 8)], today)).toEqual([]);
  });
});

describe("The Briefing's Health group", () => {
  it("draws the rows under Health and every row opens Health", async () => {
    const { default: TodayPage } = await import("./TodayPage");
    let opened = 0;
    const props = { greeting: "Good Morning", dateLong: "Wednesday, May 20", summary: { events: 0, due: 0, overdue: 0, moves: 0 }, todayEvents: [], now: "08:00", nowLabel: "8:00", tomorrowEvents: [], tomorrowDate: "Thu, May 21", tasks: [], today, onSeeAllSchedule: () => {}, onSeeAllTasks: () => {}, briefHealth: [{ id: "health-sleep", title: "Sleep", facts: ["7h 30m a Night", "3 of 7 Nights Logged"] }], onOpenHealth: () => { opened++; } };
    render(<TodayPage {...(props as unknown as Parameters<typeof TodayPage>[0])} />);
    expect(screen.getByText("Health")).toBeTruthy();
    fireEvent.click(screen.getByText("Sleep"));
    expect(opened).toBe(1);
  });
});
