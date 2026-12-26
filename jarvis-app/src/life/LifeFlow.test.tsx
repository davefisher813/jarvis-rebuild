// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useEffect, useState } from "react";
import { NotesProvider, useProjects, useGoals, useTasks, useCategories } from "../data/NotesProvider";
import LifeFlow from "./LifeFlow";
import { todayISO } from "../tasks/grouping";

// THE LIFE PAGES FOLD (remodel stage 2b, Alfred's audit 2026-12-19). Items 7 to 10: Goals, Projects, Reminders and Tasks FOLD IN,
// "Done work is While You Were Away, what is waiting on Dave is Needs You, and anything else is a question for the talk bar". Item 6:
// Areas REBUILT, "Areas become how HAiGEN shows its work, not shelves he browses". The five-lens strip and the four list pages it
// opened are gone; their own tests went with them (the list anatomy, the Done fold, the stalled-project offer, the segment memory).
// What stays is what a link needs: one task, project or goal still opens, over Areas, and Back comes home to Areas.

function Seeded() {
  const c = useCategories(); const t = useTasks();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void (async () => {
      const work = (await c.create("Work", "blue"))!;
      await t.createTask("Pay the deposit", { category: work, due: todayISO() });
      setReady(true);
    })();
  }, [c, t]);
  return ready ? <LifeFlow /> : null;
}

describe("LifeFlow is Areas", () => {
  it("lands on Areas under the menu's own name for it, All Areas, with no lens strip", async () => {
    render(<NotesProvider userId="life-areas-1"><Seeded /></NotesProvider>);
    expect(await screen.findByText("Work", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(document.querySelector(".core-title")).toHaveTextContent("All Areas");
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    // Each area says what HAiGEN sees in it, not what is filed there (the remodel's finish: a section, never a folder card).
    expect(screen.getByText("1 Due Today")).toBeInTheDocument();
    expect(screen.getByText("Pay the Deposit")).toBeInTheDocument();
    expect(screen.getByText("Next Up")).toBeInTheDocument();
  });
});

function Linked({ kind }: { kind: "project" | "goal" | "task" }) {
  const p = useProjects(); const g = useGoals(); const t = useTasks();
  const [ids, setIds] = useState<{ project: string; goal: string; task: string } | null>(null);
  const [intent, setIntent] = useState<{ value?: string; nonce: number }>({ nonce: 0 });
  useEffect(() => {
    void (async () => {
      const goal = (await g.create({ title: "Build a six-month runway", state: "on_track" }))!;
      const project = (await p.create({ title: "Kitchen remodel", status: "active", goalId: goal }))!;
      const task = (await t.createTask("Pay the deposit", { due: todayISO() }))!;
      setIds({ project, goal, task });
    })();
  }, [p, g, t]);
  if (!ids) return null;
  const spend = () => setIntent((i) => ({ nonce: i.nonce }));
  return (
    <>
      <button onClick={() => setIntent((i) => ({ value: ids[kind], nonce: i.nonce + 1 }))}>Link It</button>
      <LifeFlow
        segment={intent.value ? (kind === "project" ? "projects" : kind === "goal" ? "goals" : "tasks") : undefined}
        segmentNav={intent.nonce}
        {...(kind === "project" ? { projectOpenId: intent.value, projectNonce: intent.nonce, onProjectOpened: spend } : {})}
        {...(kind === "goal" ? { goalOpenId: intent.value, goalNonce: intent.nonce, onGoalOpened: spend } : {})}
        {...(kind === "task" ? { taskOpenId: intent.value, taskNonce: intent.nonce, onTaskOpened: spend } : {})}
      />
    </>
  );
}

describe("a link opens its one record over Areas, and Back comes home", () => {
  for (const [kind, title] of [["project", "Kitchen Remodel"], ["goal", "Build a Six-Month Runway"]] as const) {
    it(`a ${kind} link opens its page; Back lands on Areas and the link is spent`, async () => {
      render(<NotesProvider userId={"life-link-" + kind}><Linked kind={kind} /></NotesProvider>);
      await screen.findByText("Link It");
      expect(await screen.findByText(/^Add an area and HAiGEN/, {}, { timeout: 3000 })).toBeInTheDocument();
      fireEvent.click(screen.getByText("Link It"));
      await waitFor(() => expect(document.querySelector(".nav-back")).not.toBeNull(), { timeout: 3000 });
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
      fireEvent.click(document.querySelector(".nav-back")!);
      expect(await screen.findByText(/^Add an area and HAiGEN/)).toBeInTheDocument();
      expect(document.querySelector(".nav-back")).not.toBeInTheDocument();
    });
  }

  it("a goal link already in hand when Life mounts opens the goal page (The Briefing's door)", async () => {
    function Arrive() {
      const g = useGoals();
      const [id, setId] = useState<string | null>(null);
      const [spent, setSpent] = useState(false);
      useEffect(() => { void g.create({ title: "Build a six-month runway", state: "on_track" }).then((x) => setId(x ?? null)); }, [g]);
      return id ? <LifeFlow segment="goals" segmentNav={3} goalOpenId={spent ? undefined : id} goalNonce={1} onGoalOpened={() => setSpent(true)} /> : null;
    }
    render(<NotesProvider userId="life-link-arrive"><Arrive /></NotesProvider>);
    await waitFor(() => expect(document.querySelector(".nav-back")).not.toBeNull(), { timeout: 3000 });
    expect(screen.getAllByText("Build a Six-Month Runway").length).toBeGreaterThan(0);
  });

  it("a task link opens its sheet over Areas, with no task list behind it", async () => {
    render(<NotesProvider userId="life-link-task"><Linked kind="task" /></NotesProvider>);
    await screen.findByText(/^Add an area and HAiGEN/, {}, { timeout: 3000 });
    fireEvent.click(screen.getByText("Link It"));
    // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins. Detail B: a tap opens the reading sheet, and Edit opens the editor.
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }, { timeout: 3000 }));
    await waitFor(() => expect(screen.getByText("Edit Task")).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getByText(/^Add an area and HAiGEN/)).toBeInTheDocument();
    expect(document.querySelector(".task-row")).toBeNull();
    fireEvent.click(screen.getByText("Cancel"));
    await waitFor(() => expect(screen.queryByText("Edit Task")).not.toBeInTheDocument());
    expect(screen.getByText(/^Add an area and HAiGEN/)).toBeInTheDocument();
  });
});
