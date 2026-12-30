// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { useEffect, useState } from "react";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useProjects } from "../data/NotesProvider";
import type { ProjectsService } from "./ProjectsService";
import ProjectDetailPage from "./ProjectDetailPage";
import { setCategoryRegistry } from "../shared/categories";
import type { Project, ProjectData } from "./types";

// Dave, 28 December 2026: "Everything should be EASY for users." A finished project can be opened again from its own page, and a
// held one can be picked back up whether or not its hold has run out.
afterEach(cleanup);
setCategoryRegistry([]);

const iso = (daysFromNow: number) => {
  const d = new Date(Date.now() + daysFromNow * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const today = iso(0);
const project = (data: Partial<ProjectData>): Project => ({ id: "p1", data: { title: "Kitchen remodel", status: "active", ...data } });

describe("a done project can be opened again", () => {
  it("draws Reopen Project where the finish block stood, as one quiet block", () => {
    const onReopen = vi.fn();
    render(<ProjectDetailPage project={project({ status: "done", closedOn: iso(-2) })} onBack={() => {}} onEdit={() => {}} today={today} onFinish={() => {}} onReopen={onReopen} />);
    const reopen = screen.getByRole("button", { name: "Reopen Project" });
    expect(reopen).toHaveClass("btn", "btn-block");
    expect(reopen).not.toHaveClass("btn-primary");
    expect(reopen.parentElement).toHaveClass("pad-x", "conn-action");
    expect(screen.queryByRole("button", { name: "Mark Done" })).toBeNull();
    fireEvent.click(reopen);
    expect(onReopen).toHaveBeenCalledTimes(1);
  });

  it("is not offered while the project is still open", () => {
    render(<ProjectDetailPage project={project({})} onBack={() => {}} onEdit={() => {}} today={today} onFinish={() => {}} onReopen={() => {}} />);
    expect(screen.queryByRole("button", { name: "Reopen Project" })).toBeNull();
    expect(screen.getByRole("button", { name: "Mark Done" })).toBeInTheDocument();
  });
});

let ref: { svc: ProjectsService; id: string } | null = null;
function Held({ start }: { start: Partial<ProjectData> }) {
  const projects = useProjects();
  const [p, setP] = useState<Project | null>(null);
  useEffect(() => {
    void (async () => {
      const id = (await projects.create({ title: "Kitchen remodel", status: "on_hold", ...start }))!;
      ref = { svc: projects, id };
      setP((await projects.get(id))!);
    })();
  }, [projects, start]);
  return p ? <ProjectDetailPage project={p} onBack={() => {}} onEdit={() => {}} today={today} onFinish={() => {}} /> : null;
}
const NO_DATE = {};
const LATER = { holdUntil: iso(30) };
const PASSED = { holdUntil: iso(-1) };

describe("any held project can be picked back up", () => {
  it("a hold with no date offers it as the quiet block under Mark Done, and the tap makes the project active", async () => {
    render(<NotesProvider userId="proj-pickup-nodate"><Held start={NO_DATE} /></NotesProvider>);
    const pick = await screen.findByRole("button", { name: "Pick It Back Up" });
    const done = screen.getByRole("button", { name: "Mark Done" });
    expect(pick).not.toHaveClass("btn-primary");
    expect(done).toHaveClass("btn-primary");
    expect(done.compareDocumentPosition(pick) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(pick);
    await waitFor(async () => expect((await ref!.svc.get(ref!.id))!.data.status).toBe("active"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Pick It Back Up" })).toBeNull());
  });

  it("a hold with time still on it offers it too, and clears the date with the hold", async () => {
    render(<NotesProvider userId="proj-pickup-later"><Held start={LATER} /></NotesProvider>);
    const pick = await screen.findByRole("button", { name: "Pick It Back Up" });
    expect(pick).not.toHaveClass("btn-primary");
    fireEvent.click(pick);
    await waitFor(async () => {
      const d = (await ref!.svc.get(ref!.id))!.data;
      expect(d.status).toBe("active");
      expect(d.holdUntil ?? null).toBeNull();
    });
  });

  it("a hold that has run out makes it the filled move, above a quiet Mark Done", async () => {
    render(<NotesProvider userId="proj-pickup-passed"><Held start={PASSED} /></NotesProvider>);
    const pick = await screen.findByRole("button", { name: "Pick It Back Up" });
    const done = screen.getByRole("button", { name: "Mark Done" });
    expect(pick).toHaveClass("btn-primary");
    expect(done).not.toHaveClass("btn-primary");
    expect(pick.compareDocumentPosition(done) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("an active project is offered no pick-up", () => {
    render(<NotesProvider userId="proj-pickup-none"><ProjectDetailPage project={project({})} onBack={() => {}} onEdit={() => {}} today={today} onFinish={() => {}} /></NotesProvider>);
    expect(screen.queryByRole("button", { name: "Pick It Back Up" })).toBeNull();
  });
});
