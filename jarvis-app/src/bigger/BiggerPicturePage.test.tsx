// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import "@testing-library/jest-dom";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import { subscribeToast, resetToasts } from "../shared/toast";
import BiggerPicturePage from "./BiggerPicturePage";
import type { ProjectRow } from "./progress";
import type { GoalReach } from "./reach";

// THE TWO LENSES (§AK and §AM, 2026-09-26). The unlensed single frame these
// tests used to render is gone: Life always mounts this page as one of its
// segments, and its rows stacked up to five greys under one title.
afterEach(cleanup);

const row = (over: Partial<ProjectRow["project"]["data"]> = {}): ProjectRow => ({
  project: { id: "p1", data: { title: "Remodel Bridge Website", status: "active", due: "2026-09-06", ...over } },
  progress: { done: 3, total: 8, pct: 38 },
  stalled: false,
  lastAt: null,
});

const reach = (): GoalReach => ({ progress: null } as unknown as GoalReach);

// THE PROJECTS LENS (§AK, 2026-09-26): an unstarted project's
// row carries its title and nothing under it, never "No tasks yet".
describe("BiggerPicturePage Projects lens, a project with no tasks", () => {
  it("prints no placeholder on the row", () => {
    const r: ProjectRow = { ...row({ category: "work" }), progress: null };
    const { container } = render(
      <BiggerPicturePage
        lens="projects"
        segments={<div />}
        goals={[]}
        reachOfGoal={reach}
        projectRows={[r]}
        sections={[{ id: "work", name: "Work", color: "blue" }]}
        onAddGoal={() => {}}
        onOpenGoal={() => {}}
        onAddProject={() => {}}
        onOpenProject={() => {}}
      />,
    );
    expect(container.textContent).toContain("Remodel Bridge Website");
    expect(container.textContent).not.toMatch(/No tasks yet/);
    expect(container.querySelector(".proj-row-ruled")).toBeTruthy();
    expect(container.textContent).not.toMatch(/No tasks yet/);
    // Not even an empty meter line holding its margin under the title.
    expect(container.querySelector(".proj-row-ruled .goal-meter")).toBeNull();
  });
});

// The count on a project line. The coloured cards that carried the noun are gone (D5 B, 22 December 2026).
describe("BiggerPicturePage project count", () => {
  const card = (progress: ProjectRow["progress"]) => render(
    <BiggerPicturePage
      lens="projects" segments={<div />} goals={[]} reachOfGoal={reach}
      projectRows={[{ ...row({ category: "work" }), progress }]}
      sections={[{ id: "work", name: "Work", color: "blue" }]}
      onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}}
    />,
  ).container.querySelector(".goal-meter .r-goal")?.textContent;
  it("says how many are done of how many", () => {
    expect(card({ done: 0, total: 1, pct: 0 })).toBe("0 of 1 Done");
    expect(card({ done: 3, total: 8, pct: 38 })).toBe("3 of 8 Done");
  });
});

// THE GOALS LENS LOGBOOK (§AM F5, 2026-09-26): a finished goal's line is its
// finish date, drawn as a neutral date, with nothing in it bolded.
describe("BiggerPicturePage Goals lens, a finished goal", () => {
  it("draws the finish date as a .fact.date", () => {
    const g = { id: "g1", data: { title: "Run a Half", state: "achieved" as const, achievedOn: "2026-09-12", tags: ["health"] } };
    const { container, getByText } = render(
      <BiggerPicturePage
        lens="goals"
        segments={<div />}
        goals={[g]}
        reachOfGoal={reach}
        projectRows={[]}
        sections={[{ id: "health", name: "Health", color: "green" }]}
        statusOf={() => ({ text: "Done", tone: "good" })}
        onAddGoal={() => {}}
        onOpenGoal={() => {}}
        onAddProject={() => {}}
        onOpenProject={() => {}}
      />,
    );
    fireEvent.click(getByText(/1 Done Goal/i).closest("button")!);
    const meter = container.querySelector(".goal-row-ruled .goal-meter") as HTMLElement;
    expect(meter.querySelector(".fact.date")?.textContent).toBe("Finished September 12");
    expect(meter.querySelector("b")).toBeNull();
  });
});

// DAVE'S AUDIT, 2026-10-04: "does Show Everything actually do anything?" With a status or an area narrowing the list it
// resets both and says so; with nothing narrowing it, the row is a status line and not a button that does nothing.
describe("BiggerPicturePage Goals Options sheet", () => {
  const goals = [
    { id: "g1", data: { title: "Run Three Times a Week", state: "on_track" as const, tags: ["health"] } },
    { id: "g2", data: { title: "Run a Half", state: "achieved" as const, achievedOn: "2026-09-12", tags: ["health"] } },
  ];
  const page = () => render(
    <BiggerPicturePage lens="goals" segments={<div />} goals={goals} reachOfGoal={reach} projectRows={[]}
      sections={[{ id: "health", name: "Health", color: "green" }]}
      onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}} />,
  );
  const toasts: string[] = [];
  let stop = () => {};
  beforeEach(() => { toasts.length = 0; stop = subscribeToast((t) => { if (t) toasts.push(t.message); }); });
  afterEach(() => { stop(); resetToasts(); });

  it("narrowed to Active, Show Everything names what it was showing, widens the list, confirms, and closes", () => {
    const { container } = page();
    expect(container.textContent).not.toContain("Run a Half");
    fireEvent.click(screen.getByLabelText("Goals Options"));
    expect(document.querySelector(".opt-val")?.textContent).toBe("Active");
    fireEvent.click(screen.getByText("Show Everything"));
    expect(document.querySelector(".opt-bar")).toBeNull();
    expect(container.textContent).toContain("Run a Half");
    expect(toasts).toContain("Showing Everything");
  });

  it("already showing everything: no button that does nothing, a status line that says so", () => {
    const { container } = page();
    fireEvent.click(screen.getByLabelText("Goals Options"));
    fireEvent.click(screen.getByText("Show Everything"));
    fireEvent.click(screen.getByLabelText("Goals Options"));
    const row = screen.getByText("Showing Everything").closest(".row")!;
    expect(row.getAttribute("role")).toBeNull();
    expect(row.querySelector(".chev")).toBeNull();
    expect(screen.queryByText("Show Everything")).toBeNull();
    // Done still dismisses it.
    fireEvent.click(document.querySelector(".opt-done")!);
    expect(document.querySelector(".opt-bar")).toBeNull();
    expect(container.textContent).toContain("Run a Half");
  });
});

// 2026-10-04: the Done receipt at the foot of the Active view counted and
// listed EVERY finished project or goal, whatever the Area menu or the search
// box had chosen: Area = Work still read "3 Done Projects" and opened Home's.
describe("BiggerPicturePage: the Done receipt obeys the Area cut and the search", () => {
  const pr = (id: string, title: string, category: string, status: string): ProjectRow => ({
    project: { id, data: { title, status, category, due: "2026-09-06" } as ProjectRow["project"]["data"] },
    progress: { done: 1, total: 2, pct: 50 }, stalled: false, lastAt: null,
  });
  const sections = [{ id: "work", name: "Work", color: "blue" }, { id: "home", name: "Home", color: "green" }];
  const projects = [
    pr("a", "Work Live", "work", "active"),
    pr("b", "Work Done", "work", "done"),
    pr("c", "Home Done One", "home", "done"),
    pr("d", "Home Done Two", "home", "done"),
  ];
  const goalRow = (id: string, title: string, area: string) => ({ id, data: { title, state: "achieved" as const, achievedOn: "2026-09-12", tags: [area] } });
  const pickArea = (name: string) => {
    fireEvent.click(document.querySelector('.hdr-controls .dd[aria-label="Area"]')!);
    fireEvent.click(screen.getByRole("menuitemradio", { name }));
  };
  const projectsPage = () => render(
    <BiggerPicturePage lens="projects" segments={<div />} goals={[]} reachOfGoal={reach} projectRows={projects} sections={sections}
      onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}} />,
  );
  const goalsPage = () => render(
    <BiggerPicturePage lens="goals" segments={<div />} reachOfGoal={reach} projectRows={[]} sections={sections}
      goals={[goalRow("g1", "Run a Half", "home"), goalRow("g2", "Ship the Site", "work"), goalRow("g3", "Ship the Deck", "work")]}
      onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}} />,
  );
  const receipt = () => document.querySelector(".receipt-line .rl-t")?.textContent;

  it("Area counts and opens only that area's finished projects", () => {
    projectsPage();
    expect(receipt()).toBe("3 Done Projects");
    pickArea("Work");
    expect(receipt()).toBe("1 Done Project");
    fireEvent.click(document.querySelector(".receipt-line")!);
    expect(screen.getByText("Work Done")).toBeInTheDocument();
    expect(screen.queryByText("Home Done One")).toBeNull();
    expect(screen.queryByText("Home Done Two")).toBeNull();
  });

  it("the search counts only the finished projects it matches, and a search matching none draws no receipt", () => {
    projectsPage();
    fireEvent.change(screen.getByPlaceholderText("Search Projects"), { target: { value: "two" } });
    expect(receipt()).toBe("1 Done Project");
    fireEvent.change(screen.getByPlaceholderText("Search Projects"), { target: { value: "zzz" } });
    expect(receipt()).toBeUndefined();
  });

  it("the Goals lens does the same for achieved goals", () => {
    goalsPage();
    expect(receipt()).toBe("3 Done Goals");
    pickArea("Home");
    expect(receipt()).toBe("1 Done Goal");
    fireEvent.click(document.querySelector(".receipt-line")!);
    expect(screen.getByText("Run a Half")).toBeInTheDocument();
    expect(screen.queryByText("Ship the Site")).toBeNull();
    pickArea("All Areas");
    fireEvent.change(screen.getByPlaceholderText("Search Goals"), { target: { value: "deck" } });
    expect(receipt()).toBe("1 Done Goal");
  });
});

// THE CATALOG HARD GATE (Dave 2026-10-05): Title Case on every line the app
// writes, and a separator is drawn by CSS, never typed into a string (R6). The
// search scope read "Active projects" beside Tasks' "Today Tasks"; the Options
// sheet's value baked a middle dot ("Active \u00b7 Health", "All Statuses \u00b7
// All Areas") into one grey run.
describe("BiggerPicturePage: the catalog (scope words, Options value)", () => {
  const goals = [
    { id: "g1", data: { title: "Run Three Times a Week", state: "on_track" as const, tags: ["health"] } },
    { id: "g2", data: { title: "Run a Half", state: "achieved" as const, achievedOn: "2026-09-12", tags: ["health"] } },
  ];
  const sections = [{ id: "health", name: "Health", color: "green" }];
  const goalsPage = () => render(
    <BiggerPicturePage lens="goals" segments={<div />} goals={goals} reachOfGoal={reach} projectRows={[]}
      sections={sections} onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}} />,
  );
  const projectsPage = () => render(
    <BiggerPicturePage lens="projects" segments={<div />} goals={[]} reachOfGoal={reach} projectRows={[row({ category: "health" })]}
      sections={sections} onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}} />,
  );
  const scope = () => document.querySelector(".hdr-scope-n")?.textContent ?? "";

  it("the scope's place is Title Case on both lenses", () => {
    goalsPage();
    fireEvent.change(screen.getByPlaceholderText("Search Goals"), { target: { value: "run" } });
    expect(scope()).toBe("1 Result in Active Goals");
    cleanup();
    projectsPage();
    fireEvent.change(screen.getByPlaceholderText("Search Projects"), { target: { value: "remodel" } });
    expect(scope()).toBe("1 Result in Active Projects");
  });

  it("the Options value is one comma list, never a middle dot in the string", () => {
    goalsPage();
    // Narrow by area so the value carries two answers.
    fireEvent.click(document.querySelector('.hdr-controls .dd[aria-label="Area"]')!);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Health/ }));
    fireEvent.click(screen.getByLabelText("Goals Options"));
    const narrowed = document.querySelector(".opt-val")!.textContent!;
    expect(narrowed).toBe("Active, Health");
    expect(narrowed).not.toContain("\u00b7");
    fireEvent.click(screen.getByText("Show Everything"));
    fireEvent.click(screen.getByLabelText("Goals Options"));
    const all = document.querySelector(".opt-val")!.textContent!;
    expect(all).toBe("All Statuses, All Areas");
    expect(all).not.toContain("\u00b7");
  });
});

// CLEAN ROWS, SECTION ACTIONS ON THE HEAD (Dave 2026-10-05, locked). The Add Project and Add Goal rows that ended the lists, and
// the lone capsule under a list with no receipt, are gone: the header's New Project and New Goal are the one door. A project
// whose work is all done wears no Close capsule: Close is its swipe and one quiet word on the row.
describe("BiggerPicturePage: no foot adds, no pill on a row", () => {
  const closable = (): ProjectRow => ({ ...row({ category: "work" }), progress: { done: 3, total: 3, pct: 100 } });
  const lens = (l: "projects" | "goals", extra: Record<string, unknown> = {}) =>
    render(
      <BiggerPicturePage
        lens={l}
        segments={<div />}
        goals={l === "goals" ? [{ id: "g1", data: { title: "Run a Half", state: "on_track" as const, tags: ["work"] } }] : []}
        reachOfGoal={reach}
        projectRows={l === "projects" ? [closable()] : []}
        sections={[{ id: "work", name: "Work", color: "blue" }]}
        onAddGoal={() => {}}
        onOpenGoal={() => {}}
        onAddProject={() => {}}
        onOpenProject={() => {}}
        {...extra}
      />,
    );

  it("the Projects lens ends with no Add Project row, and the header holds the one Add", () => {
    const onAddProject = vi.fn();
    const { container } = lens("projects", { onAddProject });
    expect(screen.queryByText("Add Project")).toBeNull();
    expect(container.querySelectorAll(".row-create, .row-act, .list-tail")).toHaveLength(0);
    fireEvent.click(screen.getByLabelText("New Project"));
    expect(onAddProject).toHaveBeenCalledTimes(1);
  });

  it("the Goals lens ends with no Add Goal row, and the header holds the one Add", () => {
    const onAddGoal = vi.fn();
    const { container } = lens("goals", { onAddGoal });
    expect(screen.queryByText("Add Goal")).toBeNull();
    expect(container.querySelectorAll(".row-create, .row-act")).toHaveLength(0);
    fireEvent.click(screen.getByLabelText("New Goal"));
    expect(onAddGoal).toHaveBeenCalledTimes(1);
  });

  it("a project with all its work done shows Close as a swipe and one quiet word, never a capsule", () => {
    const onClose = vi.fn();
    const { container } = lens("projects", { onCloseProject: onClose });
    expect(container.querySelectorAll(".pill-act, .proj-close")).toHaveLength(0);
    expect(container.querySelector(".proj-row-ruled .row-ctx")).toHaveTextContent("Close");
    expect([...container.querySelectorAll(".task-swipe > .task-verb")].map((b) => b.textContent)).toEqual(["Close"]);
    fireEvent.click(container.querySelector(".proj-row-ruled .row-ctx")!);
    expect(onClose).toHaveBeenCalledWith("p1");
  });
});

// A DROPPED GOAL IS SOMEWHERE THE LISTS CAN REACH (Alfred's deep audit 2026-10-13: invisible in Active, Achieved and All, yet found by
// search, and so impossible to open or delete). It has its own view, and All includes it.
describe("BiggerPicturePage: dropped goals", () => {
  const goals = [
    { id: "live", data: { title: "Live Goal", state: "on_track" as const, tags: ["work"] } },
    { id: "gone", data: { title: "Dropped Goal", state: "on_track" as const, tags: ["work"], dropped: { on: "2026-08-14" } } },
  ];
  const draw = () => render(
    <BiggerPicturePage lens="goals" segments={<div />} goals={goals} reachOfGoal={reach} projectRows={[]}
      sections={[{ id: "work", name: "Work", color: "blue" }]} onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}} />,
  );
  const pick = (label: string) => { fireEvent.click(screen.getByLabelText("View")); fireEvent.click(screen.getByRole("menuitemradio", { name: new RegExp("^" + label) })); };

  it("Active leaves it out, Dropped shows only it, and All shows everything", () => {
    const { container } = draw();
    expect(container.textContent).toContain("Live Goal");
    expect(container.textContent).not.toContain("Dropped Goal");
    pick("Dropped");
    expect(container.textContent).toContain("Dropped Goal");
    expect(container.textContent).not.toContain("Live Goal");
    pick("All");
    expect(container.textContent).toContain("Live Goal");
    expect(container.textContent).toContain("Dropped Goal");
  });
});

// The goal's two actions ride its own line (D5 B, 22 December 2026: the coloured tiles and their overflow are gone).
describe("BiggerPicturePage goal lines carry their actions", () => {
  const goal = { id: "g1", data: { title: "Open the Gym", state: "on_track" as const, tags: ["work"] } };
  it("holding the line offers Mark Achieved and Delete, and Delete does its write", () => {
    const onAchieveGoal = vi.fn(); const onDeleteGoal = vi.fn();
    render(<BiggerPicturePage lens="goals" segments={<div />} goals={[goal]} reachOfGoal={reach} projectRows={[]}
      sections={[{ id: "work", name: "Work", color: "blue" }]}
      onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}} onAchieveGoal={onAchieveGoal} onDeleteGoal={onDeleteGoal} />);
    fireEvent.contextMenu(document.querySelector(".goal-row-ruled")!);
    expect([...document.querySelectorAll(".action-sheet button")].map((b) => b.textContent)).toEqual(["Mark Achieved", "Delete", "Cancel"]);
    fireEvent.click(screen.getByText("Mark Achieved"));
    expect(onAchieveGoal).toHaveBeenCalled();
  });
});

// Dave, 28 December 2026: "Everything should be EASY for users." More Work was cut from the open projects alone, so a finished
// project whose area is gone, or that never had one, was counted on Done and on All and drawn on neither.
describe("BiggerPicturePage Projects lens, a done project with no live area", () => {
  const rows: ProjectRow[] = [
    { project: { id: "p-open", data: { title: "Plan the Offsite", status: "active", category: "work" } }, progress: null, stalled: false, lastAt: null },
    { project: { id: "p-done", data: { title: "Garage Cleanout", status: "done" } }, progress: null, stalled: false, lastAt: null },
    { project: { id: "p-held", data: { title: "Learn Piano", status: "on_hold" } }, progress: null, stalled: false, lastAt: null },
  ];
  const draw = () => render(
    <BiggerPicturePage
      lens="projects" segments={<div />} goals={[]} reachOfGoal={reach} projectRows={rows}
      sections={[{ id: "work", name: "Work", color: "blue" }]}
      onAddGoal={() => {}} onOpenGoal={() => {}} onAddProject={() => {}} onOpenProject={() => {}}
    />,
  );
  const pick = (label: string) => { fireEvent.click(screen.getByLabelText("View")); fireEvent.click(screen.getByRole("menuitemradio", { name: new RegExp("^" + label) })); };
  const shown = (container: HTMLElement) => [...container.querySelectorAll(".proj-row-ruled .task-name")].map((n) => n.textContent);

  it("shows on the Done view, under More Work", () => {
    const { container } = draw();
    pick("Done");
    expect(shown(container)).toEqual(["Garage Cleanout"]);
    expect(screen.getByText("More Work").closest(".sh2")!.querySelector(".n")).toHaveTextContent("1");
    expect(screen.queryByText("No Projects Here")).toBeNull();
  });

  it("shows on All beside the rest, and Active and On Hold read as they did", () => {
    const { container } = draw();
    expect(shown(container)).toEqual(["Plan the Offsite"]);
    pick("On Hold");
    expect(shown(container)).toEqual(["Learn Piano"]);
    pick("All");
    expect(shown(container).sort()).toEqual(["Garage Cleanout", "Learn Piano", "Plan the Offsite"]);
  });
});
