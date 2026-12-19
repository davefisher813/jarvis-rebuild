import { describe, it, expect } from "vitest";
import { briefLife, doneToday } from "./stackLife";
import type { TaskItem } from "../tasks/TasksService";
import type { Project } from "../projects/types";
import type { Goal } from "../life/types";

const task = (id: string, extra: Record<string, unknown>): TaskItem => ({ id, data: { text: id, done: false, ...extra } } as unknown as TaskItem);
const project = (id: string, status = "active", goalId?: string): Project => ({ id, data: { title: "Project " + id, status, goalId } } as unknown as Project);
const goal = (id: string, extra: Record<string, unknown> = {}): Goal => ({ id, data: { title: "Goal " + id, state: "active", tags: [], ...extra } } as unknown as Goal);

describe("the stack carries Life (remodel stage 2)", () => {
  it("names active projects with their progress in words, never 0% for an empty one", () => {
    const tasks = [task("a", { projectId: "p1", done: true }), task("b", { projectId: "p1" }), task("c", { projectId: "p3", done: true })];
    const out = briefLife([], [project("p1"), project("p2"), project("p3"), project("p4", "done")], tasks, [], Date.now());
    const byId = Object.fromEntries(out.projects.map((r) => [r.id, r.facts]));
    expect(byId.p1).toEqual(["1 of 2 Done"]);
    expect(byId.p2).toEqual(["No Tasks Yet"]);
    expect(byId.p3).toEqual(["All 1 Done"]);
    expect(byId.p4).toBeUndefined();
  });

  it("names at most three live goals, in their own order, achieved and dropped left out", () => {
    const goals = [goal("g1", { order: 2 }), goal("g2", { order: 1 }), goal("g3", { state: "achieved" }), goal("g4", { dropped: true }), goal("g5", { order: 3 }), goal("g6", { order: 4 })];
    expect(briefLife(goals, [], [], [], Date.now()).goals.map((g) => g.id)).toEqual(["g2", "g1", "g5"]);
  });

  it("reports today's finished tasks newest first, once each, only while still done", () => {
    const start = new Date("2030-01-02T00:00:00").getTime();
    const end = new Date("2030-01-03T00:00:00").getTime();
    const tasks = [task("x", { done: true }), task("y", { done: true }), task("z", { done: false }), task("old", { done: true })];
    const samples = [
      { id: "x", t: start + 1000 }, { id: "y", t: start + 5000 }, { id: "x", t: start + 2000 },
      { id: "z", t: start + 3000 }, { id: "old", t: start - 1000 }, { t: start + 4000 },
    ];
    expect(doneToday(tasks, samples, start, end).map((d) => d.id)).toEqual(["y", "x"]);
  });
});
