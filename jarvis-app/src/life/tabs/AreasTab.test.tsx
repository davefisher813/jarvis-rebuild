// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useEffect, useState } from "react";
import { NotesProvider, useCategories, useTasks, useProjects, useGoals } from "../../data/NotesProvider";
import AreasTab from "./AreasTab";

// AREAS TAB (LIFE_AREAS_TAB_HANDOFF, 2026-09-16). Health is seeded with an
// explicit kind so the test does not depend on suggestKind's name guessing;
// Bridge is left with no kind (plain, the common case for a freshly made
// area) and Budget is explicitly money-kind, the one area type this tab
// never shows a row for (BrainPage's old "Your Areas" rule, moved here).
function Seeded() {
  const cats = useCategories();
  const tasks = useTasks();
  const projects = useProjects();
  const goals = useGoals();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void (async () => {
      const health = (await cats.create("Health", "green"))!;
      await cats.update(health, { kind: "health" });
      const bridge = (await cats.create("Bridge", "blue"))!;
      const budget = (await cats.create("Budget", "yellow"))!;
      await cats.update(budget, { kind: "money" });

      await tasks.createTask("Book the venue", { category: bridge });
      await tasks.createTask("Order jerseys", { category: bridge });
      await projects.create({ title: "Spring Fundraiser", category: bridge, status: "active" });
      await goals.create({ title: "Raise $10k", state: "on_track", tags: [bridge] });
      await tasks.createTask("Book a checkup", { category: health });
      await tasks.createTask("Log a lift", { category: budget }); // never counted: money is excluded whole

      setReady(true);
    })();
  }, [cats, tasks, projects, goals]);
  return ready ? <AreasTab onOpenCategory={vi.fn()} /> : null;
}

// REBUILT FOR REAL (the remodel's finish, Alfred 2026-12-19, 6:43 PM, on Dave's walk of the live app: "Life is the old areas page
// with the colored folder cards." Audit item 6: "Areas become how HAiGEN shows its work, not shelves he browses."). The page opens
// the way the stack does: one sentence in HAiGEN's words across every area, then each area as a section under its edge mark, with
// what is late, due and done there and the task HAiGEN would deal next. No card, no tile; the area's page is one tap in (Open).
const section = (name: string) => [...document.querySelectorAll(".core-sect")].find((s) => s.querySelector(".core-h2")?.textContent === name) as HTMLElement | undefined;

describe("AreasTab", () => {
  it("leads with what HAiGEN sees across the areas, then a section per non-money area, Health first", async () => {
    render(<NotesProvider userId="areas-1"><Seeded /></NotesProvider>);
    expect(await screen.findByText("Bridge", {}, { timeout: 3000 })).toBeInTheDocument();
    // The menu calls this page All Areas, under Your Life, so the page says the same (26 December 2026: "The menu's word is the page's own name").
    expect(document.querySelector(".core-title")!.textContent).toBe("All Areas");
    expect(document.querySelector(".core-micro")!.textContent).toBe("Your Life");
    expect(document.querySelector(".core-lead")!.textContent).toBe("Across your areas, nothing is late or due today.");
    const names = [...document.querySelectorAll(".core-sect .core-h2")].map((h) => h.textContent);
    expect(names).toEqual(["Health", "Bridge"]);
    // Money-kind is excluded outright, its task included.
    expect(screen.queryByText("Budget")).not.toBeInTheDocument();
    // No folder tiles: the old card is gone.
    expect(document.querySelector(".area-card, .area-cards")).toBeNull();
    // The area's edge mark (pick b) sits on its head.
    expect(section("Bridge")!.querySelector(".core-h2 .hg-edge")).not.toBeNull();
  });

  it("each area says what is open and names the task HAiGEN would deal next, each a door", async () => {
    const onOpenTask = vi.fn();
    function WithTask() {
      const cats = useCategories(); const tasks = useTasks();
      const [ready, setReady] = useState(false);
      useEffect(() => { void (async () => { const b = (await cats.create("Bridge", "blue"))!; await tasks.createTask("Book the venue", { category: b }); setReady(true); })(); }, [cats, tasks]);
      return ready ? <AreasTab onOpenCategory={vi.fn()} onOpenTask={onOpenTask} /> : null;
    }
    render(<NotesProvider userId="areas-next"><WithTask /></NotesProvider>);
    await screen.findByText("Bridge", {}, { timeout: 3000 });
    const lines = [...section("Bridge")!.querySelectorAll(".core-line")];
    expect(lines.map((l) => l.querySelector(".core-line-title")!.textContent)).toEqual(["1 Open", "Book the Venue"]);
    expect(lines[1]!.querySelector(".core-line-facts")!.textContent).toBe("Next Up");
    fireEvent.click(lines[1]!);
    expect(onOpenTask).toHaveBeenCalledTimes(1);
  });

  it("Open, and the area's status line, call onOpenCategory with that area's id", async () => {
    const onOpenCategory = vi.fn();
    function Two() {
      const cats = useCategories();
      const [ready, setReady] = useState(false);
      useEffect(() => { void (async () => { const h = (await cats.create("Health", "green"))!; await cats.update(h, { kind: "health" }); await cats.create("Bridge", "blue"); setReady(true); })(); }, [cats]);
      return ready ? <AreasTab onOpenCategory={onOpenCategory} /> : null;
    }
    render(<NotesProvider userId="areas-3"><Two /></NotesProvider>);
    await screen.findByText("Bridge", {}, { timeout: 3000 });
    fireEvent.click(within(section("Bridge")!).getByRole("button", { name: "Open" }));
    fireEvent.click(section("Health")!.querySelector(".core-line")!);
    expect(onOpenCategory).toHaveBeenCalledTimes(2);
    expect(onOpenCategory.mock.calls[0]![0]).not.toBe(onOpenCategory.mock.calls[1]![0]);
  });

  it("an area with nothing open says Nothing Open and deals nothing next", async () => {
    function Empty() {
      const cats = useCategories();
      const [ready, setReady] = useState(false);
      useEffect(() => { void cats.create("Personal", "purple").then(() => setReady(true)); }, [cats]);
      return ready ? <AreasTab onOpenCategory={vi.fn()} /> : null;
    }
    render(<NotesProvider userId="areas-4"><Empty /></NotesProvider>);
    await screen.findByText("Personal", {}, { timeout: 3000 });
    const lines = [...section("Personal")!.querySelectorAll(".core-line-title")].map((t) => t.textContent);
    expect(lines).toEqual(["Nothing Open"]);
  });

  it("Add Area is a quiet page door under the lead, and makes an area through the same sheet Settings uses", async () => {
    render(<NotesProvider userId="areas-add"><Seeded /></NotesProvider>);
    await screen.findByText("Bridge", {}, { timeout: 3000 });
    const add = within(document.querySelector(".core-tools") as HTMLElement).getByRole("button", { name: "Add Area" });
    fireEvent.click(add);
    expect(await screen.findByText("New Area")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/name/i), { target: { value: "Garden" } });
    fireEvent.click(screen.getByText("Save"));
    expect(await screen.findByText("Garden", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByText("New Area")).toBeNull();
  });

  // 26 December 2026, the hierarchy sweep: "An area with nothing in it takes as much room as one with work due."
  it("while any area holds open work, an area with none is one sentence at the foot, and its name is still its door", async () => {
    const onOpenCategory = vi.fn();
    function Mixed() {
      const cats = useCategories(); const tasks = useTasks();
      const [ready, setReady] = useState(false);
      useEffect(() => { void (async () => {
        const b = (await cats.create("Bridge", "blue"))!; await tasks.createTask("Book the venue", { category: b });
        await cats.create("Garden", "green"); await cats.create("Travel", "purple");
        setReady(true);
      })(); }, [cats, tasks]);
      return ready ? <AreasTab onOpenCategory={onOpenCategory} /> : null;
    }
    render(<NotesProvider userId="areas-quiet"><Mixed /></NotesProvider>);
    await screen.findByText("Bridge", {}, { timeout: 3000 });
    expect([...document.querySelectorAll(".core-sect .core-h2")].map((h) => h.textContent)).toEqual(["Bridge"]);
    expect(document.querySelector(".core-said")!.textContent!.replace(/\s+/g, " ").trim()).toBe("Garden and Travel have nothing open.");
    fireEvent.click(screen.getByRole("button", { name: "Travel" }));
    expect(onOpenCategory).toHaveBeenCalledTimes(1);
  });

  it("with nothing open anywhere the page is the map of his areas, every one a section", async () => {
    function Empty() {
      const cats = useCategories();
      const [ready, setReady] = useState(false);
      useEffect(() => { void (async () => { await cats.create("Garden", "green"); await cats.create("Travel", "purple"); setReady(true); })(); }, [cats]);
      return ready ? <AreasTab onOpenCategory={vi.fn()} /> : null;
    }
    render(<NotesProvider userId="areas-empty-map"><Empty /></NotesProvider>);
    await screen.findByText("Garden", {}, { timeout: 3000 });
    expect([...document.querySelectorAll(".core-sect .core-h2")].map((h) => h.textContent)).toEqual(["Garden", "Travel"]);
    expect(document.querySelector(".core-said")).toBeNull();
  });
});
