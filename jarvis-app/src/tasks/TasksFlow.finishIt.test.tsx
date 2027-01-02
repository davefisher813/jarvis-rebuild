// @vitest-environment jsdom
// 2026-10-04: "Finish It", the toast action offered when the last task of a
// project is ticked, celebrated whatever its write did. A write that threw
// had its "Couldn't Save" overwritten by "project finished", and update()
// answering false (the project deleted on another device inside the toast's
// five seconds) celebrated a project that does not exist. This renders the
// real flow and presses the real action the way ToastHost does.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useEffect, useState } from "react";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useTasks, useProjects, useCategories } from "../data/NotesProvider";
import { ProjectsService } from "../projects/ProjectsService";
import TasksFlow from "./TasksFlow";
import { todayISO } from "./grouping";
import { subscribeToast, resetToasts } from "../shared/toast";
import ToastHost from "../shared/ToastHost";
import type { TasksService } from "./TasksService";

vi.mock("../people/MessageDraftSheet", () => ({ default: () => null }));

let projectsSvc: ProjectsService | null = null;
let projectId = "";
let taskId = "";
let taskSvc: TasksService;
function Seeded() {
  const tasks = useTasks();
  const projects = useProjects();
  const cats = useCategories();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      const cid = await cats.create("Bridge", "blue");
      projectsSvc = projects;
      projectId = (await projects.create({ title: "Launch Site", status: "active", category: cid! }))!;
      taskSvc = tasks;
      taskId = (await tasks.createTask("Ship the Last Page", { category: cid!, projectId, due: todayISO() }))!;
      setReady(true);
    })();
  }, [tasks, projects, cats]);
  return ready ? <><TasksFlow all /><ToastHost /></> : null;
}

let seen: string[] = [];
let stop = () => {};
beforeEach(() => {
  resetToasts();
  seen = [];
  stop = subscribeToast((t) => { if (t) seen.push(t.message); });
});
afterEach(() => { stop(); vi.restoreAllMocks(); });

async function tickLast() {
  render(<NotesProvider userId={"finish-it-" + Math.random().toString(36).slice(2)}><Seeded /></NotesProvider>);
  await screen.findByText("Ship the Last Page", {}, { timeout: 4000 });
  fireEvent.click(screen.getAllByLabelText("Mark done")[0]!);
  return screen.findByRole("button", { name: "Finish It" }, { timeout: 4000 });
}

async function pressFinishIt() {
  const finish = await tickLast();
  await act(async () => { fireEvent.click(finish); });
}

describe("TasksFlow: Finish It", () => {
  it("keeps Undo next to Finish It and restores the last task without closing the project", async () => {
    await tickLast();
    expect((await taskSvc.task(taskId))?.done).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await taskSvc.task(taskId))?.done).toBe(false));
    expect((await projectsSvc!.get(projectId))?.data.status).toBe("active");
    expect(screen.queryByRole("button", { name: "Finish It" })).toBeNull();
  });

  it("a write that lands finishes the project and its own Undo leaves the completed task alone", async () => {
    await pressFinishIt();
    await waitFor(async () => expect((await projectsSvc!.get(projectId))?.data.status).toBe("done"), { timeout: 4000 });
    expect(seen.at(-1)).toMatch(/Launch Site/);
    await projectsSvc!.update(projectId, { title: "Renamed Project" });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await projectsSvc!.get(projectId))?.data.status).toBe("active"));
    const project = (await projectsSvc!.get(projectId))!.data;
    expect(project.closedOn ?? null).toBeNull();
    expect(project.title).toBe("Renamed Project");
    expect((await taskSvc.task(taskId))?.done).toBe(true);
  });

  it("a write that throws says Couldn't Save and never celebrates", async () => {
    vi.spyOn(ProjectsService.prototype, "update").mockRejectedValue(new Error("offline"));
    await pressFinishIt();
    await waitFor(() => expect(seen).toContain("Couldn't Save · Check Your Connection"));
    expect(seen.at(-1)).toBe("Couldn't Save · Check Your Connection");
    expect(seen.some((m) => /Launch Site/.test(m) && m !== seen[0])).toBe(false);
    expect((await projectsSvc!.get(projectId))?.data.status).toBe("active");
  });

  it("update answering false (the project is gone) is a failed save, not a celebration", async () => {
    vi.spyOn(ProjectsService.prototype, "update").mockResolvedValue(false);
    await pressFinishIt();
    await waitFor(() => expect(seen).toContain("Couldn't Save · Check Your Connection"));
    expect(seen.at(-1)).toBe("Couldn't Save · Check Your Connection");
  });
});
