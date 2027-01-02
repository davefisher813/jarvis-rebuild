import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeLive, clearLive } from "../gym/liveSession";
// SPEC MOVED (Catalog V3.1, 2026-08-18): Title Case everywhere; copy assertions updated.
// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { useEffect, useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useTasks, useCategories, useProjects } from "../data/NotesProvider";
import CategoryDetail from "./CategoryDetail";

// The one log section (Dave 2026-09-10: "Daily logs should be combined with
// metrics in the most efficient way possible").
const LOG_HEAD = "Your Progress";

// The category page (2026-08-03): a receipts-and-actions page, not an archive.

function Seeded({ kind }: { kind?: "org" }) {
  const tasks = useTasks();
  const cats = useCategories();
  const projects = useProjects();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Bridge", "blue");
      if (kind) await cats.update(id!, { kind });
      await tasks.createTask("Email Sam", { category: id! });
      await projects.create({ title: "Golf Event", category: id!, status: "active" });
      setCid(id!);
    })();
  }, [tasks, cats, projects, kind]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail", () => {
  // EVERY AREA PAGE SHOWS ALL FOUR (Dave 2026-09-09, ruling it directly:
  // "every single page that shows your categories shows goals shows projects
  // shows tasks it should show events and they should all have an add
  // button"). Projects used to be gated on the area being an ORG, which this
  // test asserted; that gate is gone, so the assertion inverts.
  // Dave, 23 December 2026, 12:41 AM: "Empty sections do not render at all". A section that holds something keeps its own add; one line starts any of the rest.
  it("draws only the sections that hold something, and one line that starts the rest", async () => {
    render(<NotesProvider userId="u1"><Seeded /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Email Sam")).toBeInTheDocument());
    expect(screen.getByText("Up Next")).toBeInTheDocument();
    expect(screen.getByText("Add Task")).toBeInTheDocument();
    for (const head of ["Goals Here", "Coming Up"]) expect(screen.queryByText(head), head).toBeNull();
    expect(screen.getByText(/^Add to /)).toBeInTheDocument();
    expect(screen.queryByText("Record")).not.toBeInTheDocument();
  });

  it("org kind adds the Projects block with next actions, born-tagged Add Project", async () => {
    render(<NotesProvider userId="u2"><Seeded kind="org" /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Projects")).toBeInTheDocument());
    expect(screen.getByText("Golf Event")).toBeInTheDocument();
    expect(screen.getByText("Add Project")).toBeInTheDocument();
  });

  // Dave 2026-09-09, from the Bridge area: "I should be able to add goals from
  // the screen in the pic. I can with tasks and projects only." Goals Here was
  // gated on there already BEING a goal, so an area with none showed no
  // section and offered no door: the only way to start one was to leave for
  // Bigger Picture and tag it back to the area by hand.
  it("an area with no goals still starts one, from its one add line", async () => {
    render(<NotesProvider userId="u3"><Seeded /></NotesProvider>);
    fireEvent.click(await screen.findByText(/^Add to /));
    fireEvent.click(screen.getByText("Add Goal"));
    await waitFor(() => expect(screen.getByText("New Goal")).toBeInTheDocument());
  });

  // Dave 2026-09-09, on the Bridge page: "There's also no events section on
  // these pages." There was one, and it was gated on the area already HAVING
  // an event and sat below Up Next, Notes and People, which is under the fold
  // on a phone. It now stands like Projects does, above the task list, with
  // its own door.
  it("an area with no events still starts one, from its one add line", async () => {
    render(<NotesProvider userId="u4"><Seeded /></NotesProvider>);
    fireEvent.click(await screen.findByText(/^Add to /));
    fireEvent.click(screen.getByText("Add Event"));
    await waitFor(() => expect(screen.getByText("New Event")).toBeInTheDocument());
  });

  // The calendar is the most time-bound thing an area owns, so it goes above
  // the task list rather than below everything.
  it("Coming Up is written above Up Next, not under the fold", () => {
    const src = readFileSync(join(__dirname, "CategoryDetail.tsx"), "utf8");
    expect(src.indexOf('<span className="t">Coming Up</span>')).toBeLessThan(src.indexOf('<span className="t">Up Next</span>'));
  });
});

// People-kind pages become people pages (2026-08-10, Dave: "actual features
// with real value not a place for tasks"). The page shows the people tagged
// to the category, upcoming birthdays, and the category's coming events.
import { useSchedule, usePeople } from "../data/NotesProvider";
import { fireEvent } from "@testing-library/react";
import { vi } from "vitest";

function SeededFamily({ onOpenPerson, onOpenContacts }: { onOpenPerson?: (id: string) => void; onOpenContacts?: () => void }) {
  const cats = useCategories();
  const people = usePeople();
  const schedule = useSchedule();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Family", "pink"); // name suggests kind people
      await people.create({ name: "Mom", group: "contacts", relationship: "Mother", categoryIds: [id!] });
      await people.create({ name: "Randy", group: "contacts" }); // untagged: must NOT appear
      const in3 = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
      await schedule.createEvent("Sunday Dinner", { date: in3, start: "18:00", category: id! });
      setCid(id!);
    })();
  }, [cats, people, schedule]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} onOpenPerson={onOpenPerson} onOpenContacts={onOpenContacts} /> : null;
}

describe("CategoryDetail people kind (2026-08-10)", () => {
  it("shows the category's people with relationship, not untagged people", async () => {
    render(<NotesProvider userId="pk1"><SeededFamily /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Your People")).toBeInTheDocument());
    expect(screen.getByText("Mom")).toBeInTheDocument();
    expect(screen.getByText(/Mother/)).toBeInTheDocument();
    expect(screen.queryByText("Randy")).not.toBeInTheDocument();
  });

  it("tapping a person hands off through onOpenPerson", async () => {
    const onOpenPerson = vi.fn();
    render(<NotesProvider userId="pk2"><SeededFamily onOpenPerson={onOpenPerson} /></NotesProvider>);
    // A person is read in the one sheet first, over the area's page (detail B); Edit on it hands off to the contact's own page.
    fireEvent.click(await screen.findByText("Mom"));
    expect(onOpenPerson).not.toHaveBeenCalled();
    expect(await screen.findByRole("dialog")).toHaveTextContent("Mom");
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Edit" }));
    expect(onOpenPerson).toHaveBeenCalled();
  });

  // SPEC MOVED (V2 anatomy, approved 2026-08-15): a future event shows its
  // DAY as the right-side label; the clock time appears only day-of, when it
  // is what matters. The old day-and-time eyebrow was the repeated-prose
  // pattern Dave rejected.
  it("Coming Up shows a future event with its day, time reserved for day-of", async () => {
    render(<NotesProvider userId="pk4"><SeededFamily /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Coming Up")).toBeInTheDocument());
    expect(screen.getByText("Sunday Dinner")).toBeInTheDocument();
    expect(screen.queryByText(/6:00 PM/)).not.toBeInTheDocument();
  });

  it("an empty people list is not drawn", async () => {
    function SeededEmpty() {
      const cats = useCategories();
      const [cid, setCid] = useState("");
      useEffect(() => { (async () => setCid((await cats.create("Friends", "green"))!))(); }, [cats]);
      return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} onOpenContacts={() => {}} /> : null;
    }
    render(<NotesProvider userId="pk3"><SeededEmpty /></NotesProvider>);
    await screen.findByText("Add to Friends");
    expect(screen.queryByText("Your People")).toBeNull();
  });
});

// BRAIN-F-07 (2026-09-05): Coming Up compared an event's anchor date to
// today, so a weekly practice anchored three weeks ago was never coming up.
// It now walks the days ahead through occursOn, the same as the Schedule.
import { addDays as addCalDays } from "../schedule/calendar";
import { todayISO as brainToday } from "../tasks/grouping";

function SeededRepeating() {
  const cats = useCategories();
  const schedule = useSchedule();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Bridge", "blue");
      // Anchored three weeks back, so it repeats onto today's weekday.
      await schedule.createEvent("Practice", { date: addCalDays(brainToday(), -21), start: "17:00", category: id!, recurrence: "weekly" });
      setCid(id!);
    })();
  }, [cats, schedule]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail Coming Up (BRAIN-F-07)", () => {
  it("shows a weekly series anchored in the past, dated to its next run", async () => {
    render(<NotesProvider userId="cu1"><SeededRepeating /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Coming Up")).toBeInTheDocument());
    expect(screen.getByText("Practice")).toBeInTheDocument();
    // Once, not once per day it lands on inside the window.
    expect(screen.getAllByText("Practice")).toHaveLength(1);
  });
});

// BRAIN-F-09 (2026-09-05): the sheets on this page latch Save on the first
// tap (B12), and none of the page's three saves was guarded, so a failed
// write left the button reading "Saving" forever with no toast.
import { subscribeToast } from "../shared/toast";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";

let tasksRef: ReturnType<typeof useTasks> | null = null;
function SeededForSave() {
  const cats = useCategories();
  const tasks = useTasks();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => { tasksRef = tasks; setCid((await cats.create("Bridge", "blue"))!); })();
  }, [cats, tasks]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail save guard (BRAIN-F-09)", () => {
  it("a failed Add Task says so and gives the button back", async () => {
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    try {
      render(<NotesProvider userId="sg1"><SeededForSave /></NotesProvider>);
      // An area with nothing in it is one empty state with one Add, which opens the four things an area holds.
      fireEvent.click(await screen.findByText("Add"));
      fireEvent.click(await screen.findByText("Add Task"));
      fireEvent.change(await screen.findByPlaceholderText("What needs doing?"), { target: { value: "Call the club" } });
      tasksRef!.createTask = () => Promise.reject(new Error("offline"));
      fireEvent.click(screen.getByText("Save"));
      await waitFor(() => expect(seen).toContain(WRITE_FAILED_MESSAGE));
      // The sheet is still open on the typing, and Save is tappable again.
      expect(screen.getByDisplayValue("Call the club")).toBeInTheDocument();
      await waitFor(() => expect(screen.getByText("Save")).toBeInTheDocument());
      expect(screen.queryByText("Saving")).not.toBeInTheDocument();
    } finally {
      stop();
    }
  });
});

// BRAIN-F-12 (2026-09-05): the check on a task row wrote with no guard, so a
// failed one un-checked itself with nothing said at all.
function SeededOpenTask() {
  const cats = useCategories();
  const tasks = useTasks();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Bridge", "blue");
      await tasks.createTask("Email Sam", { category: id! });
      tasksRef = tasks;
      setCid(id!);
    })();
  }, [cats, tasks]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail check guard (BRAIN-F-12)", () => {
  it("a check that does not stick says so", async () => {
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    try {
      render(<NotesProvider userId="cg1"><SeededOpenTask /></NotesProvider>);
      await screen.findByText("Email Sam");
      // The completion verb an open task uses is completeTask since
      // 30 December 2026 (a SET, not a flip; Dave's six taps). Both verbs are
      // stubbed to fail: the guard under test is that a failed check says so,
      // whichever verb carries the write.
      tasksRef!.toggleDone = () => Promise.reject(new Error("offline"));
      tasksRef!.completeTask = () => Promise.reject(new Error("offline"));
      fireEvent.click(document.querySelector(".task-check-tap") as HTMLElement);
      await waitFor(() => expect(seen).toContain(WRITE_FAILED_MESSAGE));
      expect(screen.getByText("Email Sam")).toBeInTheDocument();
    } finally {
      stop();
    }
  });
});

// Org pages become health boards (2026-08-10, Dave: "improve the orgs page
// as well to make it more than just a list"). Rows carry the next action
// with its due date, overdue counts, stalled states, and the org's tagged
// people show with the same staying-in-touch machinery as Family.
import { useGoals } from "../data/NotesProvider";

function SeededOrg({ onOpenPerson }: { onOpenPerson?: (id: string) => void }) {
  const tasks = useTasks();
  const cats = useCategories();
  const projects = useProjects();
  const goals = useGoals();
  const people = usePeople();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Work", "blue"); // name suggests org
      const gid = await goals.create({ title: "Grow the league", state: "on_track" });
      const pid = await projects.create({ title: "Sponsor Push", category: id!, status: "active", goalId: gid! });
      await tasks.createTask("Email sponsors", { category: id!, projectId: pid!, due: "2020-01-01" }); // long overdue
      await projects.create({ title: "Empty Project", category: id!, status: "active" });
      await people.create({ name: "Coach Ray", group: "contacts", relationship: "League director", categoryIds: [id!] });
      setCid(id!);
    })();
  }, [tasks, cats, projects, goals, people]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} onOpenPerson={onOpenPerson} /> : null;
}

describe("CategoryDetail org health (2026-08-10)", () => {
  it("project rows carry the next action with its due and the overdue count on one line", async () => {
    render(<NotesProvider userId="org1"><SeededOrg /></NotesProvider>);
    // The project's name is the row, and the task under Up Next names it as
    // its parent line too (the shared task row), so it appears twice.
    await waitFor(() => expect(screen.getAllByText("Sponsor Push").length).toBeGreaterThan(0));
    // ONE GREY LINE (Dave 2026-09-02): the next move as the line, the
    // overdue count as a chip ahead of it; the goal it moves is the Goals
    // Here card, not a third line.
    // AMENDED 2026-09-26 (pass-off): the next move is the lens's NEXT form
    // on its own line, the step in Title Case; the chips sit on the line
    // under it, cased.
    // The next step is also the task under Up Next, so the text is on two rows: the project's NEXT line is the one asked.
    expect(screen.getAllByText("Email Sponsors").some((e) => e.classList.contains("r-next-v"))).toBe(true);
    // The late count is the key's red as plain text, never a filled chip (Dave 2026-10-05, D10).
    expect(screen.getByText("1 Late")).toHaveClass("fact", "red");
    expect(screen.getByText("1 Late")).not.toHaveClass("uchip");
    expect(screen.queryByText(/Next: /)).toBeNull();
    expect(screen.queryByText(/Moves Grow the league/)).toBeNull();
  });

  it("a project with no open task says Stalled out loud", async () => {
    render(<NotesProvider userId="org2"><SeededOrg /></NotesProvider>);
    // SPEC MOVED (V2): "Stalled" is a state span in the warning ink.
    // SPEC MOVED (2026-09-26): stalled means no next action, so the grey
    // "No next action" that followed only restated it; the row says it once.
    await waitFor(() => expect(screen.getByText(/Stalled/)).toBeInTheDocument());
    expect(screen.getByText(/Stalled/)).toHaveClass("r-stalled");
    expect(screen.queryByText(/No next action/)).toBeNull();
  });

  it("an org with tagged people gets the People section, tap-through included", async () => {
    const onOpenPerson = vi.fn();
    render(<NotesProvider userId="org3"><SeededOrg onOpenPerson={onOpenPerson} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("People")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Coach Ray"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Edit" }));
    expect(onOpenPerson).toHaveBeenCalled();
  });
});

// The Record (2026-08-10, Dave: "records and insight... tracking what
// someone has done is important"). The bare This Week count becomes named
// history: the actual completions with their days.

function SeededRecord() {
  const tasks = useTasks();
  const cats = useCategories();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Chores", "green");
      const tid = await tasks.createTask("Take out trash", { category: id! });
      await tasks.toggleDone(tid!); // writes the Time Sense sample
      setCid(id!);
    })();
  }, [tasks, cats]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail record (2026-08-10)", () => {
  // SPEC MOVED (V2 anatomy, approved 2026-08-15): the count is a tinted stat
  // tile, completions group under one day divider, and the section is This
  // Week. "1 thing done" prose is exactly what Dave rejected.
  it("shows the count as a stat tile and the completion under its day", async () => {
    render(<NotesProvider userId="rec1"><SeededRecord /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("This Week")).toBeInTheDocument());
    // The home page's quiet tile (Brain onto the rulings, 2026-09-02): a
    // number and a lowercase word, the word ALL CAPS only through CSS.
    expect(screen.getByText("done")).toHaveClass("st-w");
    // His own typed title is shown in Title Case (Dave 2026-09-26; stored as typed).
    expect(screen.getByText("Take Out Trash")).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
    // done, so it must not also sit in Up Next
    expect(screen.getAllByText("Take Out Trash")).toHaveLength(1);
  });
});

// S5-Q29 (2026-09-04): four of the dormant Health module's five one-tap
// loggers, grafted onto this same page (kind === "health") through the
// newly-registered HealthService. "Health" as a category name is enough to
// pick up kind === "health" with zero setup (categories/kinds.ts).
function SeededHealth() {
  const cats = useCategories();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => { setCid((await cats.create("Health", "blue"))!); })();
  }, [cats]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

// THE ROWS ARE NOUNS THAT SAY WHAT THEY DO (Dave 2026-09-10: "the log it
// names make no sense and there has to be a much cleaner way to do that.
// Right now I won't even attempt to use it"). The gesture names moved to the
// big button inside each screen, where a verb is what you are telling the app
// rather than what you are choosing between.
describe("CategoryDetail health loggers (S5-Q29)", () => {
  // ONE GRID (Dave 2026-09-10: "Daily logs should be combined with metrics in
  // the most efficient way possible"), and medication behind its own door
  // ("medication related stuff should all be its own page").
  // THE APPROVED DESIGN (2026-09-14): the week, the next workout, the
  // findings; the loggers are the rows of Log Something, never tiles.
  it("reads the week, then the next workout, then the findings, and keeps every logger behind Log Something", async () => {
    render(<NotesProvider userId="hl1"><SeededHealth /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    expect(screen.getAllByText("This Week").length).toBeGreaterThan(0); // the board's word for the week card (2026-10-16)
    // The week in words (the stack's form, the remodel, 19 Dec); one with nothing logged says so once, never a line of zeros each (25 December 2026).
    expect(screen.getByText("No Workouts in the Last 7 Days")).toBeInTheDocument();
    expect(screen.queryByText("Training Time")).toBeNull();
    // WORKOUT FIRST (Dave 2026-10-09): Start Workout leads, with or without a program.
    expect(screen.getByText("Ready to Train")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start Workout" })).toBeInTheDocument();
    expect(screen.queryByText("Set Up a Program")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Insights" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "All Data" })).toBeInTheDocument();
    // No logger is a tile or a row on the page itself.
    for (const gone of ["Bedtime", "Medication", "How Hard It Was", "Where It Hurts", "Lights Out", "Took It", "Call It", "Point at It", "Ate Before"]) {
      expect(screen.queryByText(gone), gone + " is not on the page itself").not.toBeInTheDocument();
    }
    fireEvent.click(screen.getByText("Log Something"));
    for (const label of ["Bedtime", "Meal", "Check In", "Session Effort", "Discomfort", "Medication", "Add a Metric"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText("Ate Before")).not.toBeInTheDocument();
  });

  it("Medication opens a page of its own, with the dose and the rest of it", async () => {
    render(<NotesProvider userId="hl5"><SeededHealth /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    fireEvent.click(screen.getByText("Log Something"));
    fireEvent.click(screen.getByText("Medication"));
    await waitFor(() => expect(screen.getByText("Log a Dose")).toBeInTheDocument());
    expect(screen.getByText("Refill Runway")).toBeInTheDocument();
    expect(screen.getByText("The Med Window")).toBeInTheDocument();
  });

  it("Bedtime logs through HealthService and All Data lists it", async () => {
    render(<NotesProvider userId="hl2"><SeededHealth /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    fireEvent.click(screen.getByText("Log Something"));
    fireEvent.click(screen.getByText("Bedtime"));
    await waitFor(() => expect(screen.getByText("One tap marks the night's end, and nothing is scored or compared.")).toBeInTheDocument());
    // Inside the screen the verb is the point: the button is what you press
    // when the night is over.
    fireEvent.click(screen.getByText("Lights Out", { selector: "button" }));
    await waitFor(() => expect(screen.getByText("Good night.")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Done"));
    // The record is on All Data, under today.
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("tab", { name: "All Data" }));
    await waitFor(() => expect(screen.getByText("Bedtime")).toBeInTheDocument());
    expect(screen.getByText("Today")).toBeInTheDocument();
  });

  // (The RPE rater and the body map moved into the gym on 2026-09-10 -- they
  // are facts about a session, so they are offered on the receipt and on any
  // logged session reopened from Recent or History. GymFlow's own tests cover
  // the rows; HealthService's cover the records.)
});

// BRAIN-F-02 (2026-09-05): "Moved to tomorrow" was a no-op east of UTC.
// snoozeTask serialised local midnight with toISOString(), which reads the
// UTC date; in Tokyo tomorrow's midnight is 15:00 UTC today, so the due
// date it wrote back was today. The real page, the real swipe button, a
// zone nine hours ahead of Greenwich.
import { todayISO as localToday } from "../tasks/grouping";

let snoozed: { svc: ReturnType<typeof useTasks>; id: string } | null = null;
function SeededDueToday() {
  const tasks = useTasks();
  const cats = useCategories();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Bridge", "blue");
      const tid = await tasks.createTask("Email Sam", { category: id!, due: localToday() });
      snoozed = { svc: tasks, id: tid! };
      setCid(id!);
    })();
  }, [tasks, cats]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

// The basic-actions sweep, 31 December 2026: a tick here took the line off the page and said nothing, and a coming event did nothing at all.
describe("CategoryDetail, what a tap can take back", () => {
  it("a tick says so and its Undo puts the task back", async () => {
    const seen: { message: string; onAction?: () => void }[] = [];
    const stop = subscribeToast((x) => { if (x) seen.push(x); });
    try {
      render(<NotesProvider userId="tick-undo"><SeededDueToday /></NotesProvider>);
      fireEvent.click(await screen.findByRole("checkbox", { name: "Mark done" }));
      await waitFor(() => expect(seen.at(-1)?.message).toBe("Task Completed"));
      expect((await snoozed!.svc.task(snoozed!.id))?.done).toBe(true);
      seen.at(-1)!.onAction!();
      await waitFor(async () => expect((await snoozed!.svc.task(snoozed!.id))?.done).toBe(false));
    } finally { stop(); }
  });

  it("a coming event opens its own sheet", async () => {
    render(<NotesProvider userId="ev-open"><SeededRepeating /></NotesProvider>);
    fireEvent.click(await screen.findByText("Practice"));
    const sheet = await screen.findByRole("dialog");
    expect(sheet).toHaveTextContent("Practice");
    expect(sheet).toHaveTextContent("Edit");
  });
});

describe("CategoryDetail snooze (BRAIN-F-02)", () => {
  it("Tomorrow lands on the next local day under Asia/Tokyo", async () => {
    const prevTz = process.env.TZ;
    process.env.TZ = "Asia/Tokyo";
    try {
      render(<NotesProvider userId="tz-brain-02"><SeededDueToday /></NotesProvider>);
      await waitFor(() => expect(screen.getByRole("button", { name: "Move to tomorrow" })).toBeInTheDocument());
      const today = localToday();
      const d = new Date(); d.setDate(d.getDate() + 1);
      const want = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      expect(want).not.toBe(today);
      fireEvent.click(screen.getByRole("button", { name: "Move to tomorrow" }));
      await waitFor(async () => {
        const t = await snoozed!.svc.task(snoozed!.id);
        expect(t?.due).toBe(want);
      });
    } finally {
      process.env.TZ = prevTz;
    }
  });
});

// BRAIN-F-15 (2026-09-05): the "Log deleted · Undo" toast fired outside
// metricWrite's success callback, so a failed delete showed both it and
// "Couldn't save that metric", and its Undo re-logged a value that had never
// been removed.
import { useMetrics } from "../data/NotesProvider";
import { newMetricDefData } from "../gym/metrics";

let metricsRef: ReturnType<typeof useMetrics> | null = null;
function SeededMetric() {
  const cats = useCategories();
  const metrics = useMetrics();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = (await cats.create("Health", "blue"))!;
      const defId = (await metrics.createDef(newMetricDefData("Sleep", "number", "h", undefined, localToday(), 0)))!;
      await metrics.logMetric(defId, localToday(), { value: 7 });
      metricsRef = metrics;
      setCid(id);
    })();
  }, [cats, metrics]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail metric goal (Dave's ask 2026-09-12: \"wherever you can enter data\")", () => {
  it("offers Set a Goal from the metric's own log sheet, and the saved goal shows up in Training Goals", async () => {
    render(<NotesProvider userId="mg1"><SeededMetric /></NotesProvider>);
    fireEvent.click(await screen.findByText("Log Something"));
    fireEvent.click(await screen.findByText("Sleep"));
    fireEvent.click(await screen.findByText("Set a Goal"));
    expect(screen.getByText("New Goal")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("e.g. Sleep Target"), { target: { value: "Sleep 8h" } });
    // The log sheet is still open underneath (a nested sheet, same shape
    // GymFlow's own goal sheet takes over Lift Detail), so both carry a Save
    // -- the goal sheet's is the one mounted last.
    const saves = screen.getAllByRole("button", { name: "Save" });
    fireEvent.click(saves[saves.length - 1]!);
    // The goal reads at a glance as a metric goal (goalKindChip), the same
    // way a lift goal reads LIFT -- not lumped in as an ordinary goal.
    expect(await screen.findByText("Sleep 8h")).toBeInTheDocument();
    expect(screen.getByText("Metric")).toBeInTheDocument();
  });

  it("shows the running state, not a bare Set a Goal, once a goal already exists", async () => {
    render(<NotesProvider userId="mg2"><SeededMetric /></NotesProvider>);
    fireEvent.click(await screen.findByText("Log Something"));
    fireEvent.click(await screen.findByText("Sleep"));
    fireEvent.click(await screen.findByText("Set a Goal"));
    fireEvent.change(screen.getByPlaceholderText("e.g. Sleep Target"), { target: { value: "Sleep 8h" } });
    const saves = screen.getAllByRole("button", { name: "Save" });
    fireEvent.click(saves[saves.length - 1]!);
    await screen.findByText("Sleep 8h");
    // Close and reopen the log sheet: the goal it just saved should answer
    // for itself instead of offering to set a new one over it.
    const cancels = screen.getAllByText("Cancel");
    fireEvent.click(cancels[cancels.length - 1]!);
    fireEvent.click(await screen.findByText("Log Something"));
    fireEvent.click(await screen.findByText("Sleep"));
    expect(await screen.findByText(/\u00b7 Edit Goal$/)).toBeInTheDocument();
    expect(screen.queryByText("Set a Goal")).toBeNull();
  });
});

describe("CategoryDetail metric log delete (BRAIN-F-15)", () => {
  it("says deleted only once the delete landed", async () => {
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    try {
      render(<NotesProvider userId="ml1"><SeededMetric /></NotesProvider>);
      fireEvent.click(await screen.findByText("Log Something"));
    fireEvent.click(await screen.findByText("Sleep"));
      const del = await screen.findByText("Delete");

      const real = metricsRef!.removeLog.bind(metricsRef);
      metricsRef!.removeLog = () => Promise.reject(new Error("offline"));
      fireEvent.click(del);
      await waitFor(() => expect(seen.some((m) => m.startsWith("Couldn't Save That Metric"))).toBe(true));
      // Casing sweep 2 (2026-09-27): Title Case by the whole rule (§H2); durations through shared/duration ("45 Min", "1h 30m").
      expect(seen).not.toContain("Log Deleted");

      // With the connection back, the same tap says it, once it is true.
      metricsRef!.removeLog = real;
      fireEvent.click(screen.getByText("Delete"));
      await waitFor(() => expect(seen).toContain("Log Deleted"));
    } finally {
      stop();
    }
  });
});

// BRAIN-F-10 (2026-09-05, fork option A): Undo of an area delete called
// create(), which mints a new id and takes three fields, so the area came back
// empty: every task, note and project that carried the old id stayed untagged
// and the org's kind and settings were gone. Option (c) rides along: the armed
// step says what the delete costs before the second tap.
function SeededArea({ onChanged }: { onChanged?: () => void }) {
  const cats = useCategories();
  const tasks = useTasks();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = (await cats.create("Bridge Club", "blue"))!;
      await cats.update(id, { kind: "org", season: "paused" });
      await tasks.createTask("Email Sam", { category: id });
      catsRef = cats;
      tasksRef = tasks;
      setCid(id);
    })();
  }, [cats, tasks]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} onChanged={onChanged} /> : null;
}

let catsRef: ReturnType<typeof useCategories> | null = null;

describe("CategoryDetail area delete (BRAIN-F-10)", () => {
  it("says what the delete untags, and Undo brings the area back with its tags and settings", async () => {
    const seen: { message: string; onAction?: () => void }[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t); });
    try {
      render(<NotesProvider userId="area-f10"><SeededArea /></NotesProvider>);
      await screen.findAllByText("Email Sam");
      const before = (await catsRef!.list())[0]!;

      fireEvent.click(screen.getByText("Edit"));
      fireEvent.click(await screen.findByText("Delete Area"));
      // The armed step names the cost, in real numbers, before the second tap.
      expect(await screen.findByText("Untags 1 Task")).toBeInTheDocument();
      fireEvent.click(screen.getByText("Tap Again to Delete"));
      await waitFor(async () => expect(await catsRef!.list()).toHaveLength(0));

      const toast = seen[seen.length - 1]!;
      expect(toast.message).toBe("Area Deleted");
      toast.onAction!();
      await waitFor(async () => expect(await catsRef!.list()).toHaveLength(1));

      const back = (await catsRef!.list())[0]!;
      // The same id, so the task that carried it is tagged with it still.
      expect(back.id).toBe(before.id);
      expect(back.data.kind).toBe("org");
      expect(back.data.season).toBe("paused");
      const t = (await tasksRef!.listTasks()).find((x) => x.data.text === "Email Sam")!;
      expect(t.data.category).toBe(back.id);
    } finally {
      stop();
    }
  });
});

// HMN-F-06 (2026-09-05), fork option A: S5-Q29 grafted four loggers onto this
// page and left the other seventeen health screens written, tested and
// unreachable. They open from the More row now, on the Student template, with
// the candidate props built from the real calendar.
import { useProfile } from "../data/NotesProvider";
import type { TemplateKey } from "../categories/defaults";
import { addDays } from "../schedule/calendar";
import { resetToasts } from "../shared/toast";

// Health Push D: a logger's Undo receipt is module-level toast state and
// blocks plain toasts for five seconds; each test starts clean.
beforeEach(() => resetToasts());

const seenToasts: string[] = [];
// UP-ATH-10 (2026-09-06): the action too, because an offer that makes a real
// thing has to be takeable back.
let lastToast: { message: string; actionLabel?: string } | null = null;
subscribeToast((t) => { if (t) { seenToasts.push(t.message); lastToast = t; } });

function SeededHealthMore({ template }: { template: TemplateKey }) {
  const cats = useCategories();
  const profile = useProfile();
  const schedule = useSchedule();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      await profile.save({ template });
      // An org area is a team or a program: that is what makes its events
      // sport sessions to the health screens.
      const org = await cats.create("Elite Squad", "red");
      await cats.update(org!, { kind: "org" });
      await schedule.createEvent("Practice", { date: localToday(), start: "16:00", end: "18:00", category: org! });
      // Tomorrow's fixed thing, which is what The Night Before anchors on.
      await schedule.createEvent("Bus Leaves", { date: addDays(localToday(), 1), start: "07:00", category: org! });
      setCid((await cats.create("Health", "blue"))!);
    })();
  }, [cats, profile, schedule, template]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail: the rest of the health module (HMN-F-06)", () => {
  afterEach(() => { seenToasts.length = 0; resetToasts(); });

  it("Student gets the screens that have a real source, behind the Settings door", async () => {
    render(<NotesProvider userId="hm1"><SeededHealthMore template="student" /></NotesProvider>);
    // Part 3 wave 4: the Student template's screens open from the Settings door.
    await waitFor(() => expect(screen.getByText("Customize")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Customize"));

    await waitFor(() => expect(screen.getByText("The Share Line")).toBeInTheDocument());
    expect(screen.getByText("What They See")).toBeInTheDocument();
    expect(screen.getByText("The Locker")).toBeInTheDocument();
    expect(screen.getByText("The Handoff")).toBeInTheDocument();
    // The Bag binds to a real event, and there is one on the calendar.
    expect(screen.getByText("The Bag")).toBeInTheDocument();
    // The three with nothing honest behind them are not offered.
    expect(screen.queryByText("Ate Before")).not.toBeInTheDocument();
    expect(screen.queryByText("The Age Rule")).not.toBeInTheDocument();
    expect(screen.queryByText("The Season Feed")).not.toBeInTheDocument();

    // The consent screen opens over the same HealthService the page uses.
    fireEvent.click(screen.getByText("The Share Line"));
    await waitFor(() => expect(screen.getByText("Areas")).toBeInTheDocument());
    expect(screen.getByText("Mood and Mind")).toBeInTheDocument();
  });

  it("Week Shape counts the real calendar, not a stand-in", async () => {
    render(<NotesProvider userId="hm2"><SeededHealthMore template="student" /></NotesProvider>);
    // Part 3 wave 4: the Student template's screens open from the Settings door.
    await waitFor(() => expect(screen.getByText("Customize")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Customize"));
    fireEvent.click(await screen.findByText("Week Shape"));
    // The 16:00 to 18:00 practice on the org area, read through the calendar.
    // Two facts on that day's row, the dot between them drawn by the
    // stylesheet (§AM R6), so the row is read as its two parts.
    await waitFor(() => expect(screen.getByText("2 Hours")).toBeInTheDocument());
    const day = screen.getByText("2 Hours").closest(".row-value") as HTMLElement;
    expect(within(day).getByText("1 Session")).toBeInTheDocument();
  });

  // UP-ATH-10 (2026-09-06): this case asserted the OLD behaviour, which
  // HMN-F-06 shipped as the honest half of a bigger fix: every offer, whatever
  // it was, landed as one untimed task on this area's list. Protecting an
  // hour tonight is not a to-do, so Add Wind Down writes a protected block on
  // the routine instead, the receipt says which thing it made, and it can be
  // taken back.
  it("Add Wind Down protects the hour on the routine, and says so only after the write", async () => {
    render(<NotesProvider userId="hm4"><SeededHealthMore template="student" /></NotesProvider>);
    // Part 3 wave 4: the Student template's screens open from the Settings door.
    await waitFor(() => expect(screen.getByText("Customize")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Customize"));
    fireEvent.click(await screen.findByText("The Night Before"));
    fireEvent.click(await screen.findByText("Add Wind Down"));
    await waitFor(() => expect(seenToasts.some((m) => m === "Wind Down added to your routine")).toBe(true));
    expect(lastToast!.actionLabel).toBe("Undo");
    // And it is NOT a row on the list any more: that was the flattening.
    // Part 3 wave 4: Back from the screen lands on Settings, where the door
    // lives; the pagebar's back word there is the area's name.
    fireEvent.click(screen.getByRole("button", { name: "Health Settings" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Health" })).toBeInTheDocument());
    expect(screen.getByText("The Night Before")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Health" }));
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    expect(screen.queryByText(/^Wind Down at /)).not.toBeInTheDocument();
  });

  // UP-ATH-01 (2026-09-06): Personal used to get no More row at all, so the
  // default template, which is the one the app is actually used on, could
  // open none of the fourteen screens. It gets the medication half, because
  // an adult on a monthly script has the same use for it as an athlete, and
  // none of the parent or season half, because those questions do not exist
  // on a Personal page.
  // The medication screens moved off More and onto their own page (Dave
  // 2026-09-10: "medication related stuff should all be its own page"), so
  // Personal reaches them through Medication and More holds the rest.
  it("Personal reaches the medication screens through Medication, and no parent or season ones anywhere", async () => {
    render(<NotesProvider userId="hm3"><SeededHealthMore template="personal" /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    fireEvent.click(screen.getByText("Log Something"));
    fireEvent.click(screen.getByText("Medication"));
    expect(await screen.findByText("Refill Runway")).toBeInTheDocument();
    expect(screen.getByText("The Med Window")).toBeInTheDocument();
    expect(screen.getByText("Take This to the Doctor")).toBeInTheDocument();
    expect(screen.queryByText("The Share Line")).not.toBeInTheDocument();
    expect(screen.queryByText("The Third Practice")).not.toBeInTheDocument();
    expect(screen.queryByText("The Handoff")).not.toBeInTheDocument();
  });
});

// ONE OF EACH SECTION, ONE OF EACH ADD (Dave 2026-09-10: "there's duplicate
// add buttons on the page"). HealthBody drew its own Goals Here and Up Next;
// the shared area block drew Projects, Goals Here, Coming Up and Up Next; the
// health page rendered both. The block is handed to HealthBody now, so there
// is exactly one definition of those sections in the app.
describe("CategoryDetail health page: no section is drawn twice (2026-09-10)", () => {
  // Dave, 23 December 2026, 12:41 AM: "Empty sections do not render at all". The page had three heads over nothing.
  it("draws no head over nothing, and one line that starts a task, an event, a project or a goal", async () => {
    render(<NotesProvider userId="hd1"><SeededHealth /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    for (const head of ["Projects", "Coming Up", "Up Next"]) expect(screen.queryByText(head), head).toBeNull();
    expect(screen.getAllByText(/^Add to /)).toHaveLength(1);
    expect(screen.queryByText("Training Goals"), "empty, and not a create").toBeNull();
    expect(document.querySelector(".h-adds"), "the old foot row is gone").toBeNull();
    expect(document.querySelector(".row-create"), "no create row inside any card").toBeNull();
    expect(screen.queryByText("Goals Here"), "the generic head is not used on a health area").toBeNull();
    // THE DOOR MOVED, THE LIST DID NOT (Dave 2026-09-12: "wherever you can
    // enter data would be a better idea"). Neither the generic Add Goal nor
    // the gym redirect stand on this page any more -- both were a second,
    // worse door to the sheet a lift or a metric's own screen already opens.
    expect(screen.queryByText("Add Goal")).toBeNull();
    expect(screen.queryByText("Set a Lift Goal in the Gym")).toBeNull();
    // And the note that said where a goal starts is gone with its section
    // (Dave 2026-09-13: "it looks stupid").
    expect(screen.queryByText("Set one from a lift or a metric where you log it")).toBeNull();
  });

  it("a non-health area with no goals draws no goals section", async () => {
    render(<NotesProvider userId="hd2"><SeededArea /></NotesProvider>);
    await screen.findByText(/^Add to /);
    expect(screen.queryByText("Goals Here")).toBeNull();
  });

  // THE TRAINING CARD IS A CHOICE (Dave 2026-09-10: "There's not even a header
  // above it. It should encourage the user to select a workout for the day or
  // begin one from scratch").
  //
  // WORKOUT FIRST (Dave 2026-10-09, items 1 and 2: "Most people don't have
  // programs. Stop assuming a Program on the Health screen"). With no program
  // the card no longer asks for one: Start Workout starts an empty workout.
  it("puts a head over the training card and offers a workout from scratch, with no program", async () => {
    render(<NotesProvider userId="hd2"><SeededHealth /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    expect(screen.getByText("Ready to Train")).toBeInTheDocument();
    expect(screen.queryByText("Set Up a Program")).toBeNull();
    expect(screen.getByRole("button", { name: "Start Workout" })).toBeInTheDocument();
    // CHANGE WORKOUT IS ON THE CARD WITH NO PROGRAM TOO (Dave's standard, Alfred's live pass 2026-10-18): the quiet utility under
    // Start Workout, opening the Change Workout sheet, which always holds an empty workout.
    const change = screen.getByRole("button", { name: "Change Workout" });
    expect(change).toHaveClass("core-door"); // the stack's quiet door (the remodel, 19 Dec)
    expect(change.closest(".h-hero-cta")).toContainElement(screen.getByRole("button", { name: "Start Workout" }));
    fireEvent.click(change);
    expect(await screen.findByText("Empty Workout")).toBeInTheDocument();
  });
});

// HEALTH PUSH C (H-12, H-48; 2026-09-12): the hero says Resume while a
// session is in flight, and today's entries collect under Log.
describe("CategoryDetail health page: Push C", () => {
  afterEach(() => { clearLive(); localStorage.clear(); });

  it("the hero says Resume while a session is live, with the next lift and what is logged", async () => {
    writeLive({
      programId: "p", dayId: "d", dayName: "Push Day", date: localToday(), startedAt: Date.now() - 600_000, lastActivityAt: Date.now(), idx: 0,
      exercises: [{ exerciseId: "e1", name: "Bench Press", kind: "weight_reps", unit: "lb", sets: [{ id: "s1", w: 135, r: 8 }] }],
    });
    render(<NotesProvider userId="hc1"><SeededHealth /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Workout in Progress")).toBeInTheDocument());
    expect(screen.getByText("Push Day")).toBeInTheDocument();
    expect(screen.getByText("Next: Bench Press")).toBeInTheDocument();
    expect(screen.getByText("1 Logged")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resume Workout" })).toBeInTheDocument();
    // No second start beside it: that is how a duplicate session happens.
    expect(screen.queryByText("Start Workout")).toBeNull();
  });

  it("All Data starts empty, Insights is a page, and a logged bedtime lands on All Data", async () => {
    render(<NotesProvider userId="hc2"><SeededHealth /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("tab", { name: "All Data" }));
    expect(screen.getByText("Nothing Recorded Yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Insights" }));
    expect(screen.getByText("See What Is Changing")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Strength" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Health" }));
    fireEvent.click(screen.getByText("Log Something"));
    fireEvent.click(screen.getByText("Bedtime"));
    await waitFor(() => expect(screen.getByText("One tap marks the night's end, and nothing is scored or compared.")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Lights Out", { selector: "button" }));
    await waitFor(() => expect(screen.getByText("Good night.")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Done"));
    await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("tab", { name: "All Data" }));
    await waitFor(() => expect(screen.getByText("Bedtime")).toBeInTheDocument());
    expect(screen.queryByText("Nothing Recorded Yet")).toBeNull();
  });
});

// ONE HEAD ACTION FORM PER SCREEN (sweep r2 #15/#34, 2026-09-26). The Health
// page's heads are red words on the head's own baseline: its Your Progress
// head says so in HealthBody ("the capsule made a section link look like a
// control"), and Done This Week sits on that same page, so its See All is the
// bare word too. The capsule stays on the plain area page's This Week head,
// where every home-page head action is one.
import { recordCompletion } from "../shared/timeSense";

function SeededThreeDays({ name }: { name: string }) {
  const tasks = useTasks();
  const cats = useCategories();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create(name, "green");
      // Three finished tasks on three different days, so the list has more
      // day groups than it shows and the head offers See All.
      for (const back of [1, 2, 3]) {
        const tid = await tasks.createTask(`Chore ${back}`, { category: id! });
        const when = new Date(); when.setDate(when.getDate() - back); when.setHours(12, 0, 0, 0);
        recordCompletion(id!, when, tid!);
      }
      setCid(id!);
    })();
  }, [tasks, cats, name]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

function headAction(title: string): HTMLElement {
  const t = [...document.querySelectorAll(".sh2 .t")].find((el) => el.textContent === title);
  const btn = t?.closest(".sh2")?.querySelector("button");
  if (!btn) throw new Error(`no head action on ${title}`);
  return btn as HTMLElement;
}

describe("CategoryDetail See All: one head action form per screen", () => {
  afterEach(() => { localStorage.clear(); });

  it("Health's Done This Week See All is the bare red word", async () => {
    render(<NotesProvider userId="sa1"><SeededThreeDays name="Health" /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Done This Week")).toBeInTheDocument());
    const seeAll = headAction("Done This Week");
    expect(seeAll).toHaveTextContent("See All");
    expect(seeAll).toHaveClass("see-all");
    expect(seeAll).not.toHaveClass("pill-action");
    // Your Progress carries Log Something, its own section-level action, on its head: the stack's quiet door (the remodel, 19 Dec).
    const progress = [...document.querySelectorAll(".core-secthead")].find((h) => h.querySelector(".core-h2")?.textContent === "Your Progress");
    expect(progress?.querySelector("button")).toHaveTextContent("Log Something");
    expect(progress?.querySelector("button")).toHaveClass("core-door");
  });

  it("a plain area page's This Week See All keeps the capsule", async () => {
    render(<NotesProvider userId="sa2"><SeededThreeDays name="Chores" /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("This Week")).toBeInTheDocument());
    const seeAll = headAction("This Week");
    expect(seeAll).toHaveTextContent("See All");
    expect(seeAll).toHaveClass("see-all", "pill-action");
  });
});

// A REPLY OWED WEARS THE WHOLE MAIL LADDER (sweep r2 #11, 2026-09-26). The
// ladder climbs on nudges as well as days (toneFor: one nudge sent is direct,
// two is firm), and the rail passes the count. The person row dropped it, so
// a 3-day wait chased twice was red on the rail and a grey small-caps time
// here. The Google session, the waiting derivation and the last-contact
// lookup are faked only for this block: every other test here renders with
// no session, which is what the real hook returns without a provider.
import { countNudge } from "../messages/escalate";
import type { WaitingRow } from "../messages/waiting";

const mailFake = vi.hoisted(() => ({
  google: null as null | { api: () => object },
  waiting: [] as WaitingRow[],
  lastMs: null as number | null,
}));
vi.mock("../connections/google/GoogleSession", async (orig) => ({
  ...(await orig<typeof import("../connections/google/GoogleSession")>()),
  useOptionalGoogle: () => mailFake.google,
}));
vi.mock("../messages/waiting", async (orig) => ({
  ...(await orig<typeof import("../messages/waiting")>()),
  findWaiting: async () => mailFake.waiting,
}));
vi.mock("../people/lastContact", async (orig) => ({
  ...(await orig<typeof import("../people/lastContact")>()),
  lastContactFor: async () => mailFake.lastMs,
}));

function SeededWaiting() {
  const cats = useCategories();
  const people = usePeople();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Family", "pink");
      await people.create({ name: "Sam", group: "contacts", relationship: "Client", email: "sam@example.com", categoryIds: [id!] });
      setCid(id!);
    })();
  }, [cats, people]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail person row: the wait age takes the nudge count", () => {
  // One stable session object: the page's effect depends on it, so a fresh
  // object per render would refetch forever.
  const session = { api: () => ({}) };
  beforeEach(() => {
    mailFake.google = session;
    mailFake.waiting = [{ threadId: "t-sam", to: "Sam", toEmail: "sam@example.com", subject: "Quote", waitingDays: 3, lastMsgId: "m1" }];
  });
  afterEach(() => { mailFake.google = null; mailFake.waiting = []; mailFake.lastMs = null; localStorage.clear(); });

  // SPEC MOVED (sweep r2 #5, 2026-09-26): "Waiting 3 days on their reply"
  // wrapped beside the Nudge pill at 390px; the pill says who owes the move.
  const waitLine = () => screen.findByText("Waiting 3 Days");

  it("a 3-day wait never chased is a neutral time in small caps", async () => {
    render(<NotesProvider userId="wn0"><SeededWaiting /></NotesProvider>);
    const line = await waitLine();
    expect(line).toHaveClass("fact", "date");
    expect(line).not.toHaveClass("warn");
    expect(line).not.toHaveClass("red");
  });

  it("chased once, the same wait is direct: amber", async () => {
    countNudge("t-sam");
    render(<NotesProvider userId="wn1"><SeededWaiting /></NotesProvider>);
    const line = await waitLine();
    expect(line).toHaveClass("fact", "warn");
    expect(line).not.toHaveClass("date");
  });

  it("chased twice, the same wait is firm: red, as the rail draws it", async () => {
    countNudge("t-sam");
    countNudge("t-sam");
    render(<NotesProvider userId="wn2"><SeededWaiting /></NotesProvider>);
    const line = await waitLine();
    expect(line).toHaveClass("fact", "red");
    expect(line).not.toHaveClass("date");
  });

  // CLEAN ROWS (Dave 2026-10-05, locked). A reply owed is a row whose moment has come, so Nudge is its swipe-left AND the
  // one quiet word on it, never a capsule; a person with nothing owed has neither, and the tap still opens the person.
  it("a reply owed has no capsule: Nudge is the swipe-left and the quiet word on the row", async () => {
    const { container } = render(<NotesProvider userId="wn6"><SeededWaiting /></NotesProvider>);
    await waitLine();
    const row = container.querySelector(".person-row-ruled")!;
    expect(row.querySelector(".pill-act, .row-act, .btn-sm, .quiet-action")).toBeNull();
    expect(row.querySelector(".row-ctx")!.textContent).toBe("Nudge");
    expect(container.querySelector(".notice-alt")!.textContent).toBe("Nudge");
    // The quiet word takes the chevron's place on a row that has its moment.
    expect(row.querySelector(".chev")).toBeNull();
  });

  it("a person with nothing owed is a clean door: no verb, no tray", async () => {
    mailFake.waiting = [];
    mailFake.lastMs = Date.now() - 3 * 86400000;
    const { container } = render(<NotesProvider userId="wn7"><SeededWaiting /></NotesProvider>);
    await screen.findByText("Last Talked 3 Days Ago");
    const row = container.querySelector(".person-row-ruled")!;
    expect(row.querySelector(".row-ctx")).toBeNull();
    expect(container.querySelector(".notice-alt")).toBeNull();
  });

  // A FACTS LINE NEVER CLIPS A WORD (sweep r2 #5): the short toned fact
  // leads and the free-text relationship comes last, the one that gives way.
  it("the state leads the line and the relationship follows it", async () => {
    render(<NotesProvider userId="wn3"><SeededWaiting /></NotesProvider>);
    const line = await waitLine();
    const facts = [...line.closest(".r-k")!.children].map((c) => c.textContent);
    expect(facts).toEqual(["Waiting 3 Days", "Client"]);
  });

  // Gone quiet is the key's amber on the last-talked words, the way the
  // person page says it, never a "Gone quiet:" prefix that pushes the line
  // past the pill.
  it("a line gone quiet is the last-talked age in amber, and a recent one is small caps", async () => {
    mailFake.waiting = [];
    mailFake.lastMs = Date.now() - 40 * 86400000;
    const { unmount } = render(<NotesProvider userId="wn4"><SeededWaiting /></NotesProvider>);
    const quiet = await screen.findByText("Last Talked 5 Weeks Ago");
    expect(quiet).toHaveClass("fact", "warn");
    expect(screen.queryByText(/Gone quiet/)).toBeNull();
    unmount();
    mailFake.lastMs = Date.now() - 3 * 86400000;
    render(<NotesProvider userId="wn5"><SeededWaiting /></NotesProvider>);
    const recent = await screen.findByText("Last Talked 3 Days Ago");
    expect(recent).toHaveClass("fact", "date");
    expect(recent).not.toHaveClass("warn");
  });
});

// 2026-10-04 (audit): the Learned Day card's hold menu offered More Like This,
// which wrote a "more" rule, toasted a success and changed nothing: only
// Today's own stream cards are weighted by it, and this card is not in the
// stream. Less and Never take effect (tuningAllows), so the card offers those.
import { act } from "@testing-library/react";

function SeededLearnedDay() {
  const tasks = useTasks();
  const cats = useCategories();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => {
      const id = await cats.create("Bridge", "blue");
      for (const t of ["Call plumber", "Fix gate", "Order paint"]) await tasks.createTask(t, { category: id! });
      // Five of eight completions on a Tuesday: a single clear winner, enough to call a pattern.
      const dows = [2, 2, 2, 2, 2, 1, 3, 4];
      localStorage.setItem("jarvis.timesense.v1", JSON.stringify(dows.map((dow, i) => ({ t: Date.now() - (i + 8) * 86400000, h: 10, dow, cat: id }))));
      setCid(id!);
    })();
  }, [tasks, cats]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail, the Learned Day card's hold menu", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

  it("offers Less of This and Never, and no More Like This that would change nothing", async () => {
    render(<NotesProvider userId="ld1"><SeededLearnedDay /></NotesProvider>);
    const card = (await screen.findByText("Tuesdays Get the Most Done")).closest(".notice-card")!;
    vi.useFakeTimers();
    fireEvent.touchStart(card, { touches: [{ clientX: 10, clientY: 10 }] });
    act(() => { vi.advanceTimersByTime(600); });
    expect(screen.getByText("Less of This")).toBeInTheDocument();
    expect(screen.getByText("Never")).toBeInTheDocument();
    expect(screen.queryByText("More Like This")).toBeNull();
  });
});

// 2026-10-04 (audit): the Health page computed a chronological log, a router
// for its rows and a shortcut-to-tile array, and rendered none of them. Dead
// computation reads as a live feature to the next person, so the page's source
// is held to what it draws.
describe("CategoryDetail carries no dead Health computation", () => {
  it("has no unrendered logger tiles, today's log or log router", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const src = readFileSync(join(__dirname, "CategoryDetail.tsx"), "utf8");
    for (const dead of ["healthLoggers", "HealthLoggerRow", "chronologicalLog", "const healthLog ", "const openLog "]) {
      expect(src, dead + " is built and read by nothing").not.toContain(dead);
    }
  });
});


// OPEN CONTACTS IS THE PEOPLE HEAD'S OWN LINK (Dave 2026-10-05, locked: nothing at the foot of a card). It was a row-act
// capsule at the foot of the people card; it is navigation out of the section, so it is the plain .see-all in the head.
describe("CategoryDetail people section: Open Contacts is in the head", () => {
  afterEach(() => { mailFake.google = null; mailFake.waiting = []; mailFake.lastMs = null; localStorage.clear(); });
  it("draws Open Contacts as the section head's text link and not as a capsule in the card", async () => {
    function Seeded({ onOpenContacts }: { onOpenContacts: () => void }) {
      const cats = useCategories();
      const people = usePeople();
      const [cid, setCid] = useState("");
      useEffect(() => { (async () => { const id = await cats.create("Family", "pink"); await people.create({ name: "Sam", group: "contacts", categoryIds: [id!] }); setCid(id!); })(); }, [cats, people]);
      return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} onOpenContacts={onOpenContacts} /> : null;
    }
    const onOpenContacts = vi.fn();
    render(<NotesProvider userId="oc1"><Seeded onOpenContacts={onOpenContacts} /></NotesProvider>);
    const btn = await screen.findByRole("button", { name: "Open Contacts" });
    expect(btn.closest(".sh2")).not.toBeNull();
    expect(btn).toHaveClass("see-all");
    expect(btn).not.toHaveClass("row-act");
    fireEvent.click(btn);
    expect(onOpenContacts).toHaveBeenCalled();
  });
});

// THE LOGGING STANDARD, rule 3 (2026-10-17): the area page's Add Task reads a
// clock time out of the words AND writes it (readsReminder plus
// draft.reminder in saveTask). Before this the door passed no readsReminder,
// so "3pm" stayed in the title here while TasksFlow read it.
describe("CategoryDetail: Add Task's words carry their reminder through to the task", () => {
  it("\"Call Nadia tomorrow 3pm\" lands as Call Nadia with a 3:00 PM reminder", async () => {
    localStorage.clear();
    render(<NotesProvider userId="cd-reminder-1"><SeededForSave /></NotesProvider>);
    fireEvent.click(await screen.findByText("Add"));
    fireEvent.click(await screen.findByText("Add Task"));
    fireEvent.change(await screen.findByPlaceholderText("What needs doing?"), { target: { value: "Call Nadia tomorrow 3pm" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => {
      const made = (await tasksRef!.listTasks()).find((t) => t.data.text === "Call Nadia");
      expect(made, "the title lost the words that were read").toBeDefined();
      expect(made!.data.reminder?.time).toBe("15:00");
    });
  });
});

// THE LOGGING STANDARD, rule 5 (2026-10-17): a log is never confirmed, and its
// receipt carries Undo. On this page Session Effort logged with a bare cheer or
// nothing, and Discomfort logged in silence; both now raise the same receipt
// HealthFlow raises for the same screens, and Undo removes the entry.
import { useHealth } from "../data/NotesProvider";
import type { HealthService } from "../health/HealthService";

let healthRef: HealthService | null = null;
function SeededHealthSvc() {
  const cats = useCategories();
  const health = useHealth();
  const [cid, setCid] = useState("");
  useEffect(() => {
    (async () => { healthRef = health; setCid((await cats.create("Health", "blue"))!); })();
  }, [cats, health]);
  return cid ? <CategoryDetail categoryId={cid} onBack={() => {}} /> : null;
}

describe("CategoryDetail health loggers: every one-tap log has an Undo on its receipt", () => {
  const toasts: { message: string; actionLabel?: string; onAction?: () => void }[] = [];
  beforeEach(() => { toasts.length = 0; });

  it("Session Effort: the tap logs, the receipt says Effort Logged with Undo, and Undo removes the entry", async () => {
    const off = subscribeToast((t) => { if (t) toasts.push(t); });
    try {
      render(<NotesProvider userId="hl-effort-undo"><SeededHealthSvc /></NotesProvider>);
      await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
      fireEvent.click(screen.getByText("Log Something"));
      fireEvent.click(screen.getByText("Session Effort"));
      fireEvent.click(await screen.findByRole("button", { name: "Effort 7 of 10" }));
      await waitFor(async () => expect(await healthRef!.listCallIt()).toHaveLength(1));
      const receipt = toasts.find((t) => t.actionLabel === "Undo");
      expect(receipt, "the receipt carries Undo").toBeDefined();
      expect(receipt!.message).toBe("Effort Logged");
      expect(screen.queryByText(/are you sure/i)).toBeNull();
      receipt!.onAction!();
      await waitFor(async () => expect(await healthRef!.listCallIt()).toHaveLength(0));
    } finally { off(); }
  });

  it("Discomfort: a region row logs, the receipt says Spot Logged with Undo, and Undo removes the entry", async () => {
    const off = subscribeToast((t) => { if (t) toasts.push(t); });
    try {
      render(<NotesProvider userId="hl-spot-undo"><SeededHealthSvc /></NotesProvider>);
      await waitFor(() => expect(screen.getByText(LOG_HEAD)).toBeInTheDocument());
      fireEvent.click(screen.getByText("Log Something"));
      fireEvent.click(screen.getByText("Discomfort"));
      fireEvent.click(await screen.findByRole("button", { name: "List" }));
      fireEvent.click(screen.getByText("Neck").closest(".row")!);
      await waitFor(async () => expect(await healthRef!.listPointAtIt()).toHaveLength(1));
      const receipt = toasts.find((t) => t.actionLabel === "Undo");
      expect(receipt, "the receipt carries Undo").toBeDefined();
      expect(receipt!.message).toBe("Spot Logged");
      receipt!.onAction!();
      await waitFor(async () => expect(await healthRef!.listPointAtIt()).toHaveLength(0));
    } finally { off(); }
  });
});
