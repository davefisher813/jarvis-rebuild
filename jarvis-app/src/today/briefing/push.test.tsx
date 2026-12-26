// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { pushSays, readPush, type Pushed } from "./push";
import StuckOrMoving from "./StuckOrMoving";
import type { TaskItem } from "../../tasks/TasksService";
import type { Project } from "../../projects/types";
import { todayISO } from "../../tasks/grouping";

// THE BRIEFING, STUCK OR MOVING (26 December 2026): goals and projects by what each asks of him. Read from the same derivations the Goals
// and Projects pages draw, so the Briefing cannot say what those pages would not; no model writes a word of it.

const thing = (over: Partial<Pushed>): Pushed => ({ id: "x", kind: "project", title: "Thing", state: "steady", ...over });

describe("what the Briefing says first", () => {
  it("says what needs a push before what is moving, and says nothing when there is nothing", () => {
    expect(pushSays([])).toBe("");
    expect(pushSays([thing({ state: "stuck" }), thing({ state: "moving" }), thing({ state: "moving" }), thing({ state: "moving" }), thing({})])).toBe("One thing needs a push. Three are moving.");
    expect(pushSays([thing({ state: "stuck" }), thing({ state: "stuck" })])).toBe("Two things need a push.");
    expect(pushSays([thing({ state: "moving" })])).toBe("One is moving.");
    expect(pushSays([thing({}), thing({})])).toBe("Two things are holding steady.");
    expect(pushSays(Array.from({ length: 14 }, () => thing({ state: "stuck" })))).toMatch(/^More than twelve things need a push\.$/);
  });
});

describe("how a project is read", () => {
  const now = Date.now(), today = todayISO(new Date(now));
  const project = (id: string, title: string): Project => ({ id, data: { title, status: "active" }, createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString() } as unknown as Project);
  const task = (id: string, text: string, projectId: string, done: boolean): TaskItem => ({ id, data: { text, done, projectId }, createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString() } as unknown as TaskItem);

  it("work left with an open step is moving and names that step; all of it done is steady", () => {
    const projects = [project("p1", "rebuild the app"), project("p2", "golf event")];
    const tasks = [task("t1", "draft the email", "p1", false), task("t2", "pick a date", "p1", true), task("t3", "book the course", "p2", true)];
    const read = readPush({ tasks, projects, goals: [], samples: [{ id: "t2", t: now - 1000 }, { id: "t3", t: now - 1000 }], today, now });
    const p1 = read.find((t) => t.id === "p1")!, p2 = read.find((t) => t.id === "p2")!;
    expect(p1).toMatchObject({ kind: "project", title: "Rebuild the App", state: "moving", next: "Draft the Email", done: 1, total: 2 });
    expect(p2).toMatchObject({ state: "steady", why: "Everything Is Done", done: 1, total: 1 });
  });

  it("a project with no tasks is steady and says so, never stuck", () => {
    const read = readPush({ tasks: [], projects: [project("p3", "someday")], goals: [], samples: [], today, now });
    expect(read).toHaveLength(1);
    expect(read[0]).toMatchObject({ state: "steady", why: "No Tasks Yet" });
    expect(read[0]!.total).toBeUndefined();
  });
});

describe("how the Briefing draws them", () => {
  const things: Pushed[] = [
    thing({ id: "g1", kind: "goal", title: "Run Three Times a Week", state: "stuck", why: "Behind", done: 0, total: 3 }),
    thing({ id: "p1", title: "Rebuild the App", state: "moving", next: "Draft the Email", done: 1, total: 4 }),
    thing({ id: "p2", title: "Summer Cookout" }), thing({ id: "g2", kind: "goal", title: "Read Twelve Books" }), thing({ id: "g3", kind: "goal", title: "Date Night" }),
  ];

  it("three groups in order, each drawn only when it holds something", () => {
    render(<StuckOrMoving things={things} open={vi.fn()} />);
    expect([...document.querySelectorAll(".hg-group .micro")].map((m) => m.textContent)).toEqual(["Needs a Push", "Moving", "Holding Steady"]);
    cleanup();
    render(<StuckOrMoving things={things.filter((t) => t.state === "moving")} open={vi.fn()} />);
    expect([...document.querySelectorAll(".hg-group .micro")].map((m) => m.textContent)).toEqual(["Moving"]);
    cleanup();
    const { container } = render(<StuckOrMoving things={[]} open={vi.fn()} />);
    expect(container.textContent).toBe("");
  });

  it("what is stuck says why in the due colour, and what is moving shows how far along it is under its own name", () => {
    render(<StuckOrMoving things={things} open={vi.fn()} />);
    const stuck = screen.getByText("Run Three Times a Week").closest(".hg-line")!;
    expect(stuck.querySelector(".detail.core-tone-due")!.textContent).toBe("Behind");
    expect(stuck.querySelector(".hg-bar")).toBeNull();
    const moving = screen.getByText("Rebuild the App").closest(".hg-line")!;
    expect(moving.querySelector(".detail")!.textContent).toBe("Next: Draft the Email");
    expect(moving.querySelector(".hg-line-right")!.textContent).toBe("1 of 4");
    expect((moving.querySelector(".hg-bar i") as HTMLElement).style.width).toBe("25%");
  });

  it("the steady ones are one sentence, and each name opens its own record", () => {
    const open = vi.fn();
    render(<StuckOrMoving things={things} open={open} />);
    expect(document.querySelector(".hg-said")!.textContent!.replace(/\s+/g, " ").trim()).toBe("Summer Cookout, Read Twelve Books and Date Night are where you left them.");
    fireEvent.click(screen.getByRole("button", { name: "Read Twelve Books" }));
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: "g2", kind: "goal" }));
    fireEvent.click(screen.getByText("Rebuild the App"));
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ id: "p1", kind: "project" }));
  });

  it("one steady thing is said in the singular", () => {
    render(<StuckOrMoving things={[thing({ title: "Summer Cookout" })]} open={vi.fn()} />);
    expect(document.querySelector(".hg-said")!.textContent!.replace(/\s+/g, " ").trim()).toBe("Summer Cookout is where you left it.");
  });
});
