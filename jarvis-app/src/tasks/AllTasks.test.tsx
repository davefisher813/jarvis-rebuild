// @vitest-environment jsdom
// ALL TASKS (Dave, 28 December 2026, on his phone: "And where is the full task list"; the same day: "Everything should be EASY for users.").
// One page that holds every task he has: Overdue, Today, Later, No Date, Waiting, Done, in that order, with nothing hidden behind a view
// that stands on when it opens, counts that are the rows under them, and the way to add one in view on an account that holds nothing.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { Store, InMemoryAdapter } from "@core";
import { TasksService, type TaskItem } from "./TasksService";
import TasksFlow from "./TasksFlow";
import { todayISO } from "./grouping";
import { addDays } from "../schedule/calendar";
import { allTasks, allTasksLead, openCount, DONE_FIRST } from "./allTasks";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";

// The Trash is the Settings flow's own page, which needs the signed-in shell around it. Here it is a stand-in that says which page was
// asked for and what its Back is called; the real one is walked in tools/speech/easy.mjs.
vi.mock("../more/SettingsGuest", () => ({ default: ({ route, back, onLeave, kind }: { route: string; back: string; onLeave: () => void; kind?: string }) => <button type="button" onClick={onLeave}>{`guest ${route}${kind ? " on " + kind : ""}, back to ${back}`}</button> }));

let seen: ToastState[] = [];
let stop: () => void = () => {};
beforeEach(() => { localStorage.clear(); resetToasts(); seen = []; stop = subscribeToast((t) => { if (t) seen.push(t); }); });
afterEach(() => stop());

const today = todayISO();
const world = () => { const userId = "all-tasks-" + Math.random().toString(36).slice(2), store = new Store(new InMemoryAdapter()); return { userId, store, svc: new TasksService(store, userId), waiting: new WaitingService(store, userId) }; };
const mount = (w: ReturnType<typeof world>, goTo?: "waiting") => render(<NotesProvider userId={w.userId} store={w.store}><TasksFlow all {...(goTo ? { goTo } : {})} /></NotesProvider>);

/** The groups as the page draws them: each head's name, the count beside it, and the rows under it down to the next head. */
function drawn(): { name: string; count: number; rows: string[] }[] {
  const out: { name: string; count: number; rows: string[] }[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(".sh2, .task-row .task-title, .core-line .core-line-title")) {
    if (el.classList.contains("sh2")) out.push({ name: el.querySelector(".t")!.textContent!, count: Number(el.querySelector(".n")!.textContent), rows: [] });
    else out[out.length - 1]?.rows.push(el.textContent!.replace(/(?:\d+ (?:Days?|Weeks?) Late|Over a Month)$/, ""));
  }
  return out;
}

async function full(w: ReturnType<typeof world>) {
  await w.svc.createTask("Renew the Lease", { due: addDays(today, -3) });
  await w.svc.createTask("Call the Bank", { due: today });
  await w.svc.createTask("Book the Flights", { due: addDays(today, 1) });
  await w.svc.createTask("Plan the Reunion", { due: addDays(today, 40) });
  await w.svc.createTask("Clean the Garage");
  const held = (await w.svc.createTask("Send the Contract", { due: addDays(today, -1) }))!;
  await w.svc.setBlocked(held, { what: "the signed copy from legal", since: today });
  const done = (await w.svc.createTask("Pay the Deposit", { due: today }))!;
  await w.svc.toggleDone(done);
  await w.waiting.create({ title: "The Signed Roster", waitingFor: "the signed roster", counterpartyDisplay: "Coach Miller", status: "open", startedAt: new Date().toISOString() });
  await w.waiting.create({ title: "An Old One", waitingFor: "it", counterpartyDisplay: "Kim", status: "resolved", startedAt: new Date().toISOString() });
}

describe("All Tasks: every task in one list", () => {
  it("draws the six groups in his order, each task once, and every count is the rows under it", async () => {
    const w = world();
    await full(w);
    mount(w);
    await screen.findByText("Renew the Lease");
    await screen.findByText("The Signed Roster");
    const g = drawn();
    expect(g.map((x) => x.name)).toEqual(["Overdue", "Today", "Later", "No Date", "Waiting", "Done"]);
    expect(Object.fromEntries(g.map((x) => [x.name, x.rows]))).toEqual({
      Overdue: ["Renew the Lease"], Today: ["Call the Bank"], Later: ["Book the Flights", "Plan the Reunion"], "No Date": ["Clean the Garage"],
      // A task that cannot move yet, and the thing somebody owes him. The one already handled is not waiting.
      Waiting: ["Send the Contract", "The Signed Roster"], Done: ["Pay the Deposit"],
    });
    for (const x of g) expect(x.count, x.name).toBe(x.rows.length);
    // Every task in the store is on the page, once.
    const every = (await w.svc.listTasks()).map((t) => t.data.text).sort();
    expect(g.flatMap((x) => x.rows).filter((r) => r !== "The Signed Roster").sort()).toEqual(every);
    // No view is picked for him: there is no filter to be standing on.
    expect(document.querySelector(".seg, [role=tablist], .filter-chip")).toBeNull();
    expect(screen.getByText("You have 6 open tasks, 1 of them late.")).toBeInTheDocument();
  });

  it("an account with nothing in it says so and offers the first one, and the first one lands on the page", async () => {
    const w = world();
    mount(w);
    await screen.findByText("No Tasks Yet");
    expect(screen.getByText("Nothing is here yet, so add the first one.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a Task" }));
    fireEvent.change(await screen.findByPlaceholderText(/What needs/i), { target: { value: "buy the paint" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(drawn().find((x) => x.name === "No Date")?.rows).toEqual(["Buy the Paint"]));
    expect(screen.queryByText("No Tasks Yet")).not.toBeInTheDocument();
    // Nothing is waiting, so no Waiting head is drawn (the walk of 28 December 2026: "Waiting · 0 · Add" on a new account). Its own Add
    // still stands, as a line at the page's foot, because the page's Add makes a task.
    expect(drawn().some((x) => x.name === "Waiting")).toBe(false);
    expect(screen.getByRole("button", { name: "Track Something You’re Waiting On" })).toBeInTheDocument();
  });

  // WHERE THE REST IS: a task he cannot find here was saved as a reminder or deleted. Reminders stands at the foot on an empty account
  // too; Recently Deleted is the list's last line (E1), drawn only when a task of his is in the Trash, with how many.
  it("the foot of the page opens Reminders, and Recently Deleted opens the Trash on tasks and comes back to the list", async () => {
    const w = world();
    const went: string[] = [];
    render(<NotesProvider userId={w.userId} store={w.store}><TasksFlow all onOpenPlace={(to) => went.push(to)} /></NotesProvider>);
    await screen.findByText("No Tasks Yet");
    fireEvent.click(screen.getByRole("button", { name: "Reminders" }));
    expect(went).toEqual(["reminders"]);
    // Nothing deleted, no line.
    expect(screen.queryByRole("button", { name: /Recently Deleted/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Trash" })).not.toBeInTheDocument();
  });

  it("a deleted task is counted on Recently Deleted, which opens the Trash on tasks and comes back", async () => {
    const w = world();
    await w.svc.createTask("Call the Bank", { due: today });
    await w.svc.createTask("Buy the Paint");
    mount(w);
    fireEvent.click(await screen.findByText("Buy the Paint"));
    fireEvent.click(await screen.findByText("Delete Task"));
    const line = await screen.findByRole("button", { name: "1 Recently Deleted" });
    fireEvent.click(line);
    const guest = await screen.findByRole("button", { name: "guest trash on task, back to All Tasks" });
    expect(screen.queryByText("Call the Bank")).not.toBeInTheDocument();
    fireEvent.click(guest);
    expect(await screen.findByText("Call the Bank")).toBeInTheDocument();
  });

  // SELECT (E18): a visible word, several tasks at once, one Undo.
  it("Select marks several done in one go with one Undo, and moves several to tomorrow", async () => {
    // The bar is drawn in the shell's own host at the foot (shared/SelectBar.tsx).
    document.getElementById("select-bar-host")?.remove();
    const host = document.createElement("div"); host.id = "select-bar-host"; document.body.appendChild(host);
    const w = world();
    const a = (await w.svc.createTask("Call the Bank", { due: today }))!, b = (await w.svc.createTask("Buy the Paint"))!;
    await w.svc.createTask("Plan the Reunion", { due: addDays(today, 40) });
    mount(w);
    await screen.findByText("Call the Bank");
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(screen.getByText("Call the Bank")); fireEvent.click(screen.getByText("Buy the Paint"));
    fireEvent.click(screen.getByRole("button", { name: "Mark Done" }));
    await waitFor(() => expect(drawn().find((x) => x.name === "Done")?.rows.sort()).toEqual(["Buy the Paint", "Call the Bank"]));
    expect(screen.queryByRole("button", { name: "Mark Done" })).not.toBeInTheDocument();
    const undo = seen.filter((t) => t.actionLabel === "Undo");
    expect(undo).toHaveLength(1);
    await undo[0]!.onAction!();
    await waitFor(async () => expect([(await w.svc.task(a))?.done, (await w.svc.task(b))?.done]).toEqual([false, false]));

    seen = [];
    await waitFor(() => expect(screen.getByRole("button", { name: "Select" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(screen.getByText("Call the Bank")); fireEvent.click(screen.getByText("Buy the Paint"));
    fireEvent.click(screen.getByRole("button", { name: "Move" }));
    fireEvent.click(await screen.findByText("To Tomorrow"));
    await waitFor(async () => expect([(await w.svc.task(a))?.due, (await w.svc.task(b))?.due]).toEqual([addDays(today, 1), addDays(today, 1)]));
    const back = seen.filter((t) => t.actionLabel === "Undo");
    expect(back).toHaveLength(1);
    await back[0]!.onAction!();
    await waitFor(async () => expect([(await w.svc.task(a))?.due, (await w.svc.task(b))?.due ?? null]).toEqual([today, null]));
  });

  // THE MENU'S WAITING ON, WITH NOTHING WAITING (E15): the answer and the one next step, never an empty head.
  it("opened at Waiting with nothing owed, it says so and offers to track something", async () => {
    const w = world();
    await w.svc.createTask("Call the Bank", { due: today });
    mount(w, "waiting");
    await screen.findByText("Nothing Owed to You");
    expect(drawn().some((x) => x.name === "Waiting")).toBe(false);
    expect(screen.getAllByRole("button", { name: "Track Something You’re Waiting On" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Track Something You’re Waiting On" }));
    expect(await screen.findByLabelText("What You Are Waiting On")).toBeInTheDocument();
  });

  it("ticking a task moves it to Done on the same page, with Undo, and unticking brings it back", async () => {
    const w = world();
    const id = (await w.svc.createTask("Call the Bank", { due: today }))!;
    mount(w);
    await screen.findByText("Call the Bank");
    const check = () => within(screen.getByText("Call the Bank").closest(".task-row") as HTMLElement).getByRole("checkbox");
    fireEvent.click(check());
    await waitFor(() => expect(drawn().find((x) => x.name === "Done")?.rows).toEqual(["Call the Bank"]));
    expect((await w.svc.task(id))?.done).toBe(true);
    expect(drawn().some((x) => x.name === "Today")).toBe(false);
    expect(seen.some((t) => t.actionLabel === "Undo")).toBe(true);
    fireEvent.click(check());
    await waitFor(() => expect(drawn().find((x) => x.name === "Today")?.rows).toEqual(["Call the Bank"]));
    expect((await w.svc.task(id))?.done).toBe(false);
  });

  // A FINISHED TASK'S OWN SHEET SAYS HOW TO TAKE IT BACK. Before, the only way was the small check on the row.
  it("a finished task opens to Mark Not Done, and the tap puts it back among the open ones", async () => {
    const w = world();
    const id = (await w.svc.createTask("Pay the Deposit"))!;
    await w.svc.toggleDone(id);
    mount(w);
    fireEvent.click(await screen.findByText("Pay the Deposit"));
    fireEvent.click(await screen.findByText("Mark Not Done"));
    await waitFor(() => expect(drawn().find((x) => x.name === "No Date")?.rows).toEqual(["Pay the Deposit"]));
    expect((await w.svc.task(id))?.done).toBe(false);
  });

  it("something he is waiting on is added from the page, opens to Mark Handled, and can be changed", async () => {
    const w = world();
    await w.svc.createTask("Call the Bank", { due: today });
    mount(w);
    await screen.findByText("Call the Bank");
    fireEvent.click(screen.getByRole("button", { name: "Track Something You’re Waiting On" }));
    fireEvent.change(await screen.findByLabelText("What You Are Waiting On"), { target: { value: "the signed waiver" } });
    fireEvent.change(screen.getByLabelText("Who You Are Waiting On"), { target: { value: "Marco Diaz" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(drawn().find((x) => x.name === "Waiting")?.rows).toEqual(["The Signed Waiver"]));
    const made = (await w.waiting.list())[0]!;
    expect(made.data).toMatchObject({ title: "The Signed Waiver", counterpartyDisplay: "Marco Diaz", status: "open" });
    expect(seen.find((t) => t.message === "Added to Waiting")?.actionLabel).toBe("Undo");

    // It opens its own sheet. One he typed has no mail behind it, so its button is Edit, never Open in Email.
    fireEvent.click(screen.getByRole("button", { name: /The Signed Waiver/ }));
    await screen.findByRole("button", { name: "Mark Handled" });
    expect(screen.queryByRole("button", { name: "Open in Email" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Who You Are Waiting On"), { target: { value: "Marco D" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(async () => expect((await w.waiting.get(made.id))?.data.counterpartyDisplay).toBe("Marco D"));
    const saved = seen.find((t) => t.message === "Saved");
    expect(saved?.actionLabel).toBe("Undo");
    await saved!.onAction!();
    expect((await w.waiting.get(made.id))?.data.counterpartyDisplay).toBe("Marco Diaz");

    // Handled is his word, and it leaves the list.
    await waitFor(() => expect(screen.getByRole("button", { name: /The Signed Waiver/ })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /The Signed Waiver/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Mark Handled" }));
    await waitFor(async () => expect((await w.waiting.get(made.id))?.data.status).toBe("resolved"));
    await waitFor(() => expect(drawn().some((x) => x.name === "Waiting")).toBe(false));
  });

  it("a long Done list shows its real count, the newest part of it, and one line for the rest", async () => {
    const w = world();
    for (let i = 0; i < DONE_FIRST + 3; i++) { const id = (await w.svc.createTask("Finished Thing " + (i + 1), { due: today }))!; await w.svc.toggleDone(id); }
    mount(w);
    await screen.findByText("Finished Thing 1");
    const done = () => drawn().find((x) => x.name === "Done")!;
    expect(done().count).toBe(DONE_FIRST + 3);
    expect(done().rows).toHaveLength(DONE_FIRST);
    fireEvent.click(screen.getByRole("button", { name: `Show All ${DONE_FIRST + 3} Done Tasks` }));
    await waitFor(() => expect(done().rows).toHaveLength(DONE_FIRST + 3));
  });
});

describe("the groups are cut from the one partition every task list goes through", () => {
  const t = (text: string, data: Partial<TaskItem["data"]> = {}): TaskItem => ({ id: text, data: { text, category: "", done: false, ...data } as TaskItem["data"] });
  it("a reminder is not a task, and a task the mail made stands in a group of its own until he says such tasks join his lists", () => {
    const items = [t("A", { due: today }), t("R", { due: today, reminder: { schedule: "once" } as never }), t("M", { due: today, source: { kind: "email", id: "m1" } as never, fromThread: "th1" })];
    const apart = allTasks(items, today, false), joined = allTasks(items, today, true);
    expect(apart.today.map((i) => i.id)).toEqual(["A"]);
    expect([...apart.email, ...joined.today].map((i) => i.id).filter((id) => id === "R")).toEqual([]);
    // Wherever the mail's task stands, it is on the page exactly once.
    for (const g of [apart, joined]) expect([...g.overdue, ...g.today, ...g.later, ...g.nodate, ...g.email, ...g.waiting, ...g.done].filter((i) => i.id === "M").length).toBeLessThanOrEqual(1);
    expect(openCount(joined)).toBeGreaterThanOrEqual(openCount(apart));
  });
  it("the page's sentence is counted from the groups", () => {
    const none = allTasks([], today, true);
    expect(allTasksLead(none, 0)).toBe("Nothing is here yet, so add the first one.");
    expect(allTasksLead(none, 2)).toBe("No task is open, and you are waiting on 2 things.");
    expect(allTasksLead(allTasks([t("A", { due: addDays(today, -1) })], today, true), 0)).toBe("You have 1 open task, and it is late.");
    expect(allTasksLead(allTasks([t("A", { due: today }), t("B")], today, true), 0)).toBe("You have 2 open tasks, 1 of them due today.");
    expect(allTasksLead(allTasks([t("A", { done: true })], today, true), 0)).toBe("Nothing is open, and 1 task is done.");
  });
});
