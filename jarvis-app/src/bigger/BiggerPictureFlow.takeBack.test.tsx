// @vitest-environment jsdom
// Dave, 28 December 2026: "Everything should be EASY for users." What is finished, dropped, renamed or removed on a goal's or a
// project's page can be taken back from that page, and each of those writes hands back an Undo. Every case here drives the real flow
// over the real services and reads the record back.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { useEffect, useState } from "react";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useGoals, useProjects, useTasks, useDecisions } from "../data/NotesProvider";
import type { GoalService } from "../life/GoalService";
import type { GoalData } from "../life/types";
import type { ProjectsService } from "../projects/ProjectsService";
import type { ProjectData } from "../projects/types";
import type { DecisionService } from "../decisions/DecisionService";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";
import BiggerPictureFlow from "./BiggerPictureFlow";

const iso = (daysAgo: number) => {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

let seen: ToastState[] = [];
let stop = () => {};
beforeEach(() => { resetToasts(); localStorage.clear(); seen = []; stop = subscribeToast((t) => { if (t) seen.push(t); }); });
afterEach(() => { stop(); cleanup(); resetToasts(); });
const toast = async (message: string | RegExp) => {
  let found: ToastState | undefined;
  await waitFor(() => {
    found = seen.find((t) => (typeof message === "string" ? t.message === message : message.test(t.message)));
    expect(found, "no toast said " + String(message)).toBeTruthy();
  });
  expect(found!.actionLabel).toBe("Undo");
  return found!.onAction!;
};

// ---- a goal ----
let g: { svc: GoalService; decisions: DecisionService; id: string } | null = null;
function SeedGoal({ data }: { data: GoalData }) {
  const goals = useGoals();
  const decisions = useDecisions();
  const [id, setId] = useState("");
  useEffect(() => {
    void (async () => {
      const gid = (await goals.create(data))!;
      g = { svc: goals, decisions, id: gid };
      setId(gid);
    })();
  }, [goals, decisions, data]);
  return id ? <BiggerPictureFlow openGoalId={id} /> : null;
}
const goalNow = async () => (await g!.svc.get(g!.id))!.data;
const mountGoal = (user: string, data: GoalData) => render(<NotesProvider userId={user}><SeedGoal data={data} /></NotesProvider>);

describe("an achieved goal is reopened from its page", () => {
  it("goes back to On Track with the achieved date cleared, and Undo puts the finish and its day back", async () => {
    const on = iso(5);
    mountGoal("u-reopen-goal", { title: "Get a new job", state: "achieved", achievedOn: on });
    fireEvent.click(await screen.findByRole("button", { name: "Reopen This Goal" }));
    await waitFor(async () => {
      const d = await goalNow();
      expect(d.state).toBe("on_track");
      expect(d.achievedOn ?? null).toBeNull();
    });
    // It is a live goal again, on the same page.
    expect(await screen.findByRole("button", { name: "Mark Achieved" })).toBeInTheDocument();
    (await toast("Goal Reopened"))();
    await waitFor(async () => {
      const d = await goalNow();
      expect(d.state).toBe("achieved");
      expect(d.achievedOn).toBe(on);
    });
  });

  it("Undo gives no day to a goal that was finished without one", async () => {
    mountGoal("u-reopen-goal-undated", { title: "Get health insurance", state: "achieved" });
    fireEvent.click(await screen.findByRole("button", { name: "Reopen This Goal" }));
    await waitFor(async () => expect((await goalNow()).state).toBe("on_track"));
    (await toast("Goal Reopened"))();
    await waitFor(async () => expect((await goalNow()).state).toBe("achieved"));
    await waitFor(async () => expect((await goalNow()).achievedOn ?? null).toBeNull());
  });
});

describe("a dropped goal", () => {
  it("the drop's own toast has an Undo that makes the goal live again and takes back the decision it wrote", async () => {
    mountGoal("u-drop-undo", { title: "Run a half marathon", state: "on_track" });
    fireEvent.click(await screen.findByRole("button", { name: "Drop This Goal" }));
    fireEvent.change(await screen.findByLabelText("Why"), { target: { value: "the season ended" } });
    fireEvent.click(screen.getByText("Drop It"));
    await waitFor(async () => expect((await goalNow()).dropped?.on).toBe(iso(0)));
    expect((await g!.decisions.getByLink("goal", g!.id))?.data.decision).toBe("Dropped Run a half marathon");
    (await toast(/^Dropped/))();
    await waitFor(async () => expect((await goalNow()).dropped ?? null).toBeNull());
    await waitFor(async () => expect(await g!.decisions.getByLink("goal", g!.id)).toBeNull());
    // Undo lands on the goal's own page, live.
    expect(await screen.findByRole("button", { name: "Drop This Goal" })).toBeInTheDocument();
  });

  it("is picked back up from its page, keeps the reason it was dropped for, and Undo puts the drop back as it was", async () => {
    const dropped = { on: iso(9) };
    mountGoal("u-pick-up", { title: "Read every evening", state: "on_track", dropped });
    fireEvent.click(await screen.findByRole("button", { name: "Pick It Back Up" }));
    await waitFor(async () => expect((await goalNow()).dropped ?? null).toBeNull());
    expect(await screen.findByRole("button", { name: "Mark Achieved" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete This Goal" })).toBeNull();
    (await toast("Goal Picked Back Up"))();
    await waitFor(async () => expect((await goalNow()).dropped).toEqual(dropped));
  });
});

describe("a goal's milestones", () => {
  it("the first one is added to a goal with no measure, and makes milestones its measure", async () => {
    mountGoal("u-first-ms", { title: "Get a new job", state: "on_track" });
    fireEvent.click(await screen.findByRole("button", { name: "Add Milestone" }));
    const field = screen.getByPlaceholderText(/The Next Milestone/);
    fireEvent.change(field, { target: { value: "Update the resume" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(async () => {
      const m = (await goalNow()).measure;
      expect(m?.kind).toBe("milestones");
      expect(m?.kind === "milestones" ? m.items.map((i) => i.text) : []).toEqual(["Update the resume"]);
    });
    expect((await screen.findAllByText("Update the Resume")).length).toBeGreaterThan(0);
  });

  it("one is renamed from its row's menu, kept in Title Case with its tick, and Undo puts the old words back", async () => {
    const done = iso(2);
    mountGoal("u-rename-ms", { title: "Open the gym", state: "on_track", measure: { kind: "milestones", items: [{ id: "m1", text: "Sign the lease", done, actual: "Signed" }, { id: "m2", text: "Buy racks" }] } });
    fireEvent.click(await screen.findByRole("button", { name: "More Actions for Sign the Lease" }));
    fireEvent.click(within(document.querySelector(".action-sheet") as HTMLElement).getByText("Rename"));
    fireEvent.change(screen.getByLabelText("Milestone name"), { target: { value: "sign the new lease" } });
    fireEvent.click(screen.getByText("Save"));
    const items = async () => { const m = (await goalNow()).measure; return m?.kind === "milestones" ? m.items : []; };
    await waitFor(async () => expect((await items())[0]).toEqual({ id: "m1", text: "Sign the New Lease", done, actual: "Signed" }));
    expect((await items())[1]!.text).toBe("Buy racks");
    (await toast("Milestone Renamed"))();
    await waitFor(async () => expect((await items())[0]!.text).toBe("Sign the lease"));
  });

  it("one is deleted from the same menu, with the Undo the swipe gives", async () => {
    mountGoal("u-delete-ms", { title: "Open the gym", state: "on_track", measure: { kind: "milestones", items: [{ id: "m1", text: "Sign the lease", done: iso(1) }, { id: "m2", text: "Buy racks" }] } });
    fireEvent.click(await screen.findByRole("button", { name: "More Actions for Sign the Lease" }));
    fireEvent.click(within(document.querySelector(".action-sheet") as HTMLElement).getByText("Delete"));
    const ids = async () => { const m = (await goalNow()).measure; return m?.kind === "milestones" ? m.items.map((i) => i.id) : []; };
    await waitFor(async () => expect(await ids()).toEqual(["m2"]));
    (await toast("Milestone Deleted"))();
    await waitFor(async () => expect(await ids()).toEqual(["m1", "m2"]));
  });

  it("a list lost by changing Done Means in the edit sheet is said, and Undo puts it back", async () => {
    const measure = { kind: "milestones" as const, items: [{ id: "m1", text: "Sign the lease", done: iso(3) }, { id: "m2", text: "Buy racks" }] };
    mountGoal("u-lost-ms", { title: "Open the gym", state: "on_track", measure });
    fireEvent.click(await screen.findByText("Edit"));
    await screen.findByText("Edit Goal");
    fireEvent.click(screen.getAllByLabelText("Finish line").find((el) => el.tagName === "BUTTON")!);
    fireEvent.click(screen.getByRole("menuitemradio", { name: "None" }));
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => expect((await goalNow()).measure ?? null).toBeNull());
    (await toast("Milestones Removed"))();
    await waitFor(async () => expect((await goalNow()).measure).toEqual(measure));
  });

  it("an edit that keeps the list says nothing about it", async () => {
    mountGoal("u-kept-ms", { title: "Open the gym", state: "on_track", measure: { kind: "milestones", items: [{ id: "m1", text: "Sign the lease" }] } });
    fireEvent.click(await screen.findByText("Edit"));
    fireEvent.change(await screen.findByLabelText("Goal title"), { target: { value: "Open the second gym" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => expect((await goalNow()).title).toBe("Open the Second Gym"));
    expect(seen.some((t) => t.message === "Milestones Removed")).toBe(false);
  });
});

// ---- a project ----
let p: { svc: ProjectsService; id: string } | null = null;
function SeedProject({ data, lens }: { data: ProjectData; lens?: boolean }) {
  const projects = useProjects();
  const tasks = useTasks();
  const [id, setId] = useState("");
  useEffect(() => {
    void (async () => {
      const pid = (await projects.create(data))!;
      // One finished task, so the Projects lens offers to close the row.
      const tid = (await tasks.createTask("Order tile", { projectId: pid }))!;
      await tasks.toggleDone(tid);
      p = { svc: projects, id: pid };
      setId(pid);
    })();
  }, [projects, tasks, data]);
  if (!id) return null;
  return lens ? <BiggerPictureFlow lens="projects" /> : <BiggerPictureFlow openId={id} />;
}
const projectNow = async () => (await p!.svc.get(p!.id))!.data;

describe("a project marked done has its Undo", () => {
  it("from Mark Done on its page: Undo puts back the status it had and clears the closed date", async () => {
    const until = iso(-30);
    const data: ProjectData = { title: "Kitchen remodel", status: "on_hold", holdUntil: until };
    render(<NotesProvider userId="u-proj-done-undo"><SeedProject data={data} /></NotesProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Mark Done" }));
    await waitFor(async () => expect((await projectNow()).status).toBe("done"));
    expect((await projectNow()).closedOn).toBe(iso(0));
    (await toast("Project Finished"))();
    await waitFor(async () => {
      const d = await projectNow();
      expect(d.status).toBe("on_hold");
      expect(d.holdUntil).toBe(until);
      expect(d.closedOn ?? null).toBeNull();
    });
    // The celebration goes, and the project's own page is back.
    expect(await screen.findByRole("button", { name: "Mark Done" })).toBeInTheDocument();
  });

  it("from Close on its row in the Projects lens: the same toast and the same Undo", async () => {
    const data: ProjectData = { title: "Kitchen remodel", status: "active" };
    render(<NotesProvider userId="u-proj-close-undo"><SeedProject data={data} lens /></NotesProvider>);
    // The row says Close in two places, the words on the row and the swipe's tray; both are the one write.
    fireEvent.click((await screen.findAllByRole("button", { name: "Close Kitchen Remodel" })).find((b) => b.classList.contains("row-ctx"))!);
    await waitFor(async () => expect((await projectNow()).status).toBe("done"));
    (await toast("Project Finished"))();
    await waitFor(async () => {
      const d = await projectNow();
      expect(d.status).toBe("active");
      expect(d.closedOn ?? null).toBeNull();
    });
  });
});

describe("a done project is reopened from its page", () => {
  it("goes back to Active with the closed date cleared, and Undo puts the finish and its day back", async () => {
    const on = iso(6);
    const data: ProjectData = { title: "Garage cleanout", status: "done", closedOn: on };
    render(<NotesProvider userId="u-proj-reopen"><SeedProject data={data} /></NotesProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Reopen Project" }));
    await waitFor(async () => {
      const d = await projectNow();
      expect(d.status).toBe("active");
      expect(d.closedOn ?? null).toBeNull();
    });
    expect(await screen.findByRole("button", { name: "Mark Done" })).toBeInTheDocument();
    (await toast("Project Reopened"))();
    await waitFor(async () => {
      const d = await projectNow();
      expect(d.status).toBe("done");
      expect(d.closedOn).toBe(on);
    });
  });
});
