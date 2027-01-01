// @vitest-environment jsdom
// THE BASICS ON FINANCES ARE WHERE A PERSON LOOKS (Dave, 28 December 2026: "Everything should be EASY for users."). No basic action
// waits on other content being there first, none is named in the code's words, and what was marked done has its way back. Each case
// renders the real page and fails against the code as it stood that morning.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useCategories, useGoals, useLedger, useMoney, useProfile, useTasks, useTracker } from "../data/NotesProvider";
import MoneyFlow from "./MoneyFlow";
import type { MoneyService } from "./MoneyService";
import type { TrackerService } from "./TrackerService";
import type { LedgerService } from "./ledger/LedgerService";
import { TasksService } from "../tasks/TasksService";
import type { GoalService } from "../life/GoalService";
import type { ProfileService } from "../profile/ProfileService";
import type { BillInfo, Recurrence } from "../notes/types";
import { todayISO } from "../tasks/grouping";
import { addDays } from "../schedule/calendar";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

const T = todayISO();
const day = (n: number) => addDays(T, n);

const toasts: ToastState[] = [];
let off: () => void;
beforeEach(() => { localStorage.clear(); resetToasts(); toasts.length = 0; off = subscribeToast((t) => { if (t) toasts.push(t); }); });
afterEach(() => { off(); cleanup(); vi.restoreAllMocks(); });

interface Svc { cats: ReturnType<typeof useCategories>; ledger: LedgerService; tasks: TasksService; goals: GoalService; profile: ProfileService; money: MoneyService; tracker: TrackerService }
function Seed({ into, seed, children }: { into: { current?: Svc }; seed?: (s: Svc) => Promise<void>; children: ReactNode }) {
  const cats = useCategories();
  const ledger = useLedger();
  const tasks = useTasks();
  const goals = useGoals();
  const profile = useProfile();
  const money = useMoney();
  const tracker = useTracker();
  const started = useRef(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const s = { cats, ledger, tasks, goals, profile, money, tracker };
    into.current = s;
    void (async () => { await seed?.(s); setReady(true); })();
  }, [cats, ledger, tasks, goals, profile, money, tracker, into, seed]);
  return ready ? <>{children}</> : null;
}
const mount = (user: string, seed?: (s: Svc) => Promise<void>) => {
  const h: { current?: Svc } = {};
  const r = render(<NotesProvider userId={user}><Seed into={h} seed={seed}><MoneyFlow /></Seed></NotesProvider>);
  return { h, ...r };
};

const addBill = async (l: LedgerService, i: Parameters<LedgerService["addBill"]>[0]) => {
  const r = await l.addBill(i);
  if (!r.ok) throw new Error(r.errors.join());
  return r.id;
};
// A bill from before the Money ledger is a task with data.bill; createTask refuses one now, so a test makes it the way Undo restores it.
const legacyBill = (t: TasksService, text: string, o: { due?: string; recurrence?: Recurrence; bill: BillInfo }) =>
  t.recreateFrom({ text, category: "", done: false, ...o });
const rowOf = (name: string) => screen.getByText(name, { selector: ".task-name" }).closest(".task-row") as HTMLElement;
const billsHead = () => screen.getByText("Bills", { selector: ".t" }).closest(".sh2") as HTMLElement;
const PAYDAY = { amount: 3000, next: day(5), freq: "biweekly" as const };

// ---------------------------------------------------------------------------
// 1. Add an Expense
// ---------------------------------------------------------------------------
describe("Add an Expense is a line on Finances, and one tap opens the sheet", () => {
  it("a page with nothing on it has it, and it opens the Tracker on Activity with New Transaction already up, set to Money Out", async () => {
    const { h } = mount("easy-expense-empty");
    await screen.findByText("No Accounts Yet");
    fireEvent.click(await screen.findByRole("button", { name: "Add an Expense" }));
    expect(await screen.findByText("New Transaction")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute("aria-selected", "true");
    expect(within(document.querySelector(".form-sheet") as HTMLElement).getByText("Money Out")).toBeInTheDocument();
    // It is the same sheet the Activity tab opens: what is typed is saved as a payment out.
    fireEvent.change(screen.getByLabelText("Merchant"), { target: { value: "Bodega" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "9.00" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => expect((await h.current!.tracker.load()).txs.map((t) => [t.data.merchant, t.data.amountCents])).toEqual([["Bodega", 900]]));
  });

  it("a page with an account has it too, beside the Tracker line", async () => {
    mount("easy-expense-full", async ({ money }) => { await money.create({ name: "Checking", balance: 4800, kind: "cash" }); });
    await screen.findByText("As You Last Entered It");
    const line = screen.getByRole("button", { name: "Add an Expense" });
    expect(line.closest(".money-door")).not.toBeNull();
    expect(within(line.closest(".money-door") as HTMLElement).getByText("Tracker")).toBeInTheDocument();
    fireEvent.click(line);
    expect(await screen.findByText("New Transaction")).toBeInTheDocument();
  });

  it("the sheet waits for the Tracker's first read, so it opens on the account the Tracker holds", async () => {
    mount("easy-expense-acct", async ({ tracker }) => {
      await tracker.saveAccount(null, { name: "Everyday Checking", type: "checking", currentBalanceCents: 100, availableBalanceCents: 0 });
    });
    fireEvent.click(await screen.findByRole("button", { name: "Add an Expense" }));
    await screen.findByText("New Transaction");
    expect(within(document.querySelector(".form-sheet") as HTMLElement).getByText("Everyday Checking")).toBeInTheDocument();
  });

  it("it is owed once: closed, it does not come back when Activity is opened again", async () => {
    mount("easy-expense-once");
    fireEvent.click(await screen.findByRole("button", { name: "Add an Expense" }));
    await screen.findByText("New Transaction");
    fireEvent.click(screen.getByText("Cancel"));
    await waitFor(() => expect(screen.queryByText("New Transaction")).toBeNull());
    fireEvent.click(screen.getByRole("tab", { name: "Overview" }));
    fireEvent.click(screen.getByRole("tab", { name: "Activity" }));
    await screen.findByRole("button", { name: "Add Transaction" });
    expect(screen.queryByText("New Transaction")).toBeNull();
  });

  it("the plain Tracker line still opens on Overview with no sheet", async () => {
    mount("easy-expense-tracker");
    fireEvent.click(await screen.findByRole("button", { name: /^Tracker/ }));
    expect(await screen.findByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("New Transaction")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 2. Nothing waits on an account or a bill
// ---------------------------------------------------------------------------
describe("Saving Toward and the payday are drawn with no account and no bill", () => {
  it("a savings goal alone is shown under Saving Toward, not swallowed by No Accounts Yet", async () => {
    mount("easy-goal-alone", async ({ goals }) => { await goals.create({ title: "emergency fund", state: "on_track", moneyTarget: 1000 }); });
    expect(await screen.findByText("Saving Toward")).toBeInTheDocument();
    expect(screen.getByText("Emergency Fund", { selector: ".task-name" })).toBeInTheDocument();
    expect(screen.queryByText("No Accounts Yet")).toBeNull();
    // Every door the full page has is still there.
    expect(screen.getByRole("button", { name: "Add Account" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Bill" })).toBeInTheDocument();
  });

  it("a payday alone draws what is yours until it lands", async () => {
    mount("easy-payday-alone", async ({ profile }) => { await profile.save({ payday: PAYDAY }); });
    expect(await screen.findByText(/^Yours Until /)).toBeInTheDocument();
    expect(screen.getByText("Set Aside", { selector: ".t" })).toBeInTheDocument();
    expect(screen.queryByText("No Accounts Yet")).toBeNull();
  });

  it("a page with none of them is still the one that says No Accounts Yet", async () => {
    mount("easy-nothing");
    expect(await screen.findByText("No Accounts Yet")).toBeInTheDocument();
    expect(screen.getByText("Add an Account")).toBeInTheDocument();
    expect(screen.getByText("Add a Bill")).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// 3. Payday: set up with no bill, and edited with no bill
// ---------------------------------------------------------------------------
describe("Set Up Payday does not wait for a bill, and a payday with no bill can be opened again", () => {
  it("with an account and no bill it is the Bills head's capsule, and it opens the payday sheet", async () => {
    mount("easy-payday-nobill", async ({ money }) => { await money.create({ name: "Checking", balance: 4800, kind: "cash" }); });
    await screen.findByText("As You Last Entered It");
    const head = billsHead();
    fireEvent.click(within(head).getByRole("button", { name: "Set Up Payday" }));
    expect(await screen.findByText("Paycheck")).toBeInTheDocument();
    expect(head.querySelectorAll(".pill-action").length).toBeLessThanOrEqual(2);
  });

  it("on a page with nothing on it, it is a line, and saving it draws what is yours", async () => {
    mount("easy-payday-empty");
    await screen.findByText("No Accounts Yet");
    fireEvent.click(screen.getByRole("button", { name: "Set Up Payday" }));
    await screen.findByText("Paycheck");
    fireEvent.change(screen.getByLabelText("Paycheck in dollars"), { target: { value: "3000" } });
    fireEvent.change(screen.getByLabelText("Next payday"), { target: { value: day(5) } });
    fireEvent.click(screen.getByText("Save"));
    expect(await screen.findByText(/^Yours Until /)).toBeInTheDocument();
    // Once it is set the line is gone: one door, and it is the Bills head's now.
    expect(screen.queryByRole("button", { name: "Set Up Payday" })).toBeNull();
  });

  it("a payday set with no bill carries Edit Payday in the same seat, and it opens the sheet filled", async () => {
    mount("easy-payday-edit", async ({ profile }) => { await profile.save({ payday: PAYDAY }); });
    await screen.findByText(/^Yours Until /);
    const head = billsHead();
    expect(within(head).queryByRole("button", { name: "Set Up Payday" })).toBeNull();
    expect(head.querySelectorAll(".pill-action").length).toBeLessThanOrEqual(2);
    fireEvent.click(within(head).getByRole("button", { name: "Edit Payday" }));
    await screen.findByText("Paycheck");
    expect((screen.getByLabelText("Paycheck in dollars") as HTMLInputElement).value).toBe("3000");
    expect(screen.getByText("Remove Payday")).toBeInTheDocument();
  });

  it("a bill that leaves after payday draws no payday row either, so Edit Payday stands", async () => {
    mount("easy-payday-later", async ({ profile, ledger }) => {
      await profile.save({ payday: PAYDAY });
      await addBill(ledger, { vendor: "Rent", amount: 2200, dueDate: day(20) });
    });
    await screen.findByText("Rent", { selector: ".task-name" });
    expect(screen.queryByText(/^Between Now and/)).toBeNull();
    expect(within(billsHead()).getByRole("button", { name: "Edit Payday" })).toBeInTheDocument();
  });

  it("with a bill before payday the payday row is the door, and the head carries no second one", async () => {
    mount("easy-payday-row", async ({ profile, ledger }) => {
      await profile.save({ payday: PAYDAY });
      await addBill(ledger, { vendor: "Rent", amount: 2200, dueDate: day(2) });
    });
    await screen.findByText("Rent", { selector: ".task-name" });
    expect(within(billsHead()).queryByRole("button", { name: "Edit Payday" })).toBeNull();
    fireEvent.click(screen.getByText(/^Between Now and/));
    expect(await screen.findByText("Paycheck")).toBeInTheDocument();
  });

  it("Business has neither: irregular revenue is not a paycheck", async () => {
    mount("easy-payday-business", async ({ profile, money }) => {
      await profile.save({ template: "business", payday: PAYDAY });
      await money.create({ name: "Checking", balance: 4800, kind: "cash" });
    });
    await screen.findByText("As You Last Entered It");
    expect(screen.queryByRole("button", { name: "Set Up Payday" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Payday" })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 4. A bill from before the ledger: Mark Paid has its Undo
// ---------------------------------------------------------------------------
describe("a bill from before the ledger, marked paid, can be taken back", () => {
  it("a repeating bill rolls to its next date, says Marked Paid with Undo, and Undo puts its date and its receipt back", async () => {
    let id: string | null = null;
    const { h } = mount("easy-legacy-repeat", async ({ tasks }) => {
      id = await legacyBill(tasks, "Rent", { due: day(-1), recurrence: "monthly", bill: { amount: 1850 } });
    });
    await screen.findByText("Rent", { selector: ".task-name" });
    fireEvent.click(within(rowOf("Rent")).getByLabelText("Mark paid"));
    await waitFor(async () => expect((await h.current!.tasks.task(id!))!.lastDone).toBe(T));
    expect((await h.current!.tasks.task(id!))!.due).not.toBe(day(-1));
    const said = await waitFor(() => { const t = toasts.find((x) => x.message === "Marked Paid"); expect(t).toBeDefined(); return t!; });
    expect(said.actionLabel).toBe("Undo");
    await said.onAction!();
    const back = (await h.current!.tasks.task(id!))!;
    expect(back.due).toBe(day(-1));
    expect(back.lastDone).toBeUndefined();
    expect(back.done).toBe(false);
    // The row says it is owed again, not paid.
    await waitFor(() => expect(within(rowOf("Rent")).getByLabelText("Mark paid")).toHaveAttribute("aria-checked", "false"));
  });

  it("a one-time bill is the same: Marked Paid, and Undo opens it again", async () => {
    let id: string | null = null;
    const { h } = mount("easy-legacy-once", async ({ tasks }) => {
      id = await legacyBill(tasks, "Plumber", { due: day(1), bill: { amount: 240 } });
    });
    await screen.findByText("Plumber", { selector: ".task-name" });
    fireEvent.click(within(rowOf("Plumber")).getByLabelText("Mark paid"));
    await waitFor(async () => expect((await h.current!.tasks.task(id!))!.done).toBe(true));
    const said = await waitFor(() => { const t = toasts.find((x) => x.message === "Marked Paid"); expect(t).toBeDefined(); return t!; });
    await said.onAction!();
    const back = (await h.current!.tasks.task(id!))!;
    expect(back.done).toBe(false);
    expect(back.lastDone).toBeUndefined();
  });

  it("a write the store refused says nothing was marked", async () => {
    mount("easy-legacy-fail", async ({ tasks }) => { await legacyBill(tasks, "Rent", { due: day(1), bill: { amount: 1850 } }); });
    await screen.findByText("Rent", { selector: ".task-name" });
    vi.spyOn(TasksService.prototype, "toggleDone").mockResolvedValue(false);
    fireEvent.click(within(rowOf("Rent")).getByLabelText("Mark paid"));
    await waitFor(() => expect(toasts.length).toBeGreaterThan(0));
    expect(toasts.some((t) => t.message === "Marked Paid")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 5. Mark Unpaid
// ---------------------------------------------------------------------------
describe("the way back from paid is called Mark Unpaid", () => {
  it("the bill's page says Mark Unpaid, never Remove Paid State, and it carries its Undo", async () => {
    const { h } = mount("easy-unpaid", async ({ ledger }) => {
      const id = await addBill(ledger, { vendor: "Water", amount: 40, dueDate: day(-1) });
      await ledger.markBillPaidByUser(id, day(-1));
    });
    fireEvent.click(await screen.findByText("Water", { selector: ".task-name" }));
    expect(screen.queryByText("Remove Paid State")).toBeNull();
    fireEvent.click(await screen.findByText("Mark Unpaid"));
    await waitFor(async () => expect((await h.current!.ledger.listBills())[0]!.data.paidAt).toBeUndefined());
    const said = await waitFor(() => { const t = toasts.find((x) => x.message === "Marked Unpaid"); expect(t).toBeDefined(); return t!; });
    expect(said.actionLabel).toBe("Undo");
    said.onAction!();
    await waitFor(async () => expect((await h.current!.ledger.listBills())[0]!.data.paidAt).toBe(day(-1)));
  });
});

describe("the paid bill's own menu says the same words", () => {
  it("More Actions on a paid bill offers Mark Unpaid, and it takes the paid state off", async () => {
    const { h } = mount("easy-unpaid-menu", async ({ ledger }) => {
      const id = await addBill(ledger, { vendor: "Water", amount: 40, dueDate: day(-1) });
      await ledger.markBillPaidByUser(id, day(-1));
    });
    await screen.findByText("Water", { selector: ".task-name" });
    fireEvent.click(screen.getByRole("button", { name: "More Actions for Water" }));
    expect(screen.queryByText("Remove Paid State")).toBeNull();
    fireEvent.click(await screen.findByText("Mark Unpaid"));
    await waitFor(async () => expect((await h.current!.ledger.listBills())[0]!.data.paidAt).toBeUndefined());
  });
});

// ---------------------------------------------------------------------------
// 7. Add Savings has its Undo
// ---------------------------------------------------------------------------
describe("money added to a savings goal on Finances can be taken back", () => {
  it("the receipt carries Undo, and Undo puts the list back as it was", async () => {
    let id: string | null = null;
    const { h } = mount("easy-savings", async ({ goals }) => {
      id = await goals.create({ title: "emergency fund", state: "on_track", moneyTarget: 1000, saved: [{ d: day(-3), amount: 50 }] });
    });
    fireEvent.click(await screen.findByText("Emergency Fund", { selector: ".task-name" }));
    await screen.findByText("Add Savings");
    fireEvent.change(screen.getByLabelText("Amount in dollars"), { target: { value: "200" } });
    fireEvent.click(within(document.querySelector(".form-sheet") as HTMLElement).getByText("Add"));
    await waitFor(async () => expect((await h.current!.goals.get(id!))!.data.saved).toEqual([{ d: day(-3), amount: 50 }, { d: T, amount: 200 }]));
    const said = await waitFor(() => { const t = toasts.find((x) => x.actionLabel === "Undo"); expect(t).toBeDefined(); return t!; });
    expect(said.message).toMatch(/^\$200 toward /);
    expect(screen.queryByText("Add Savings")).toBeNull();
    said.onAction!();
    await waitFor(async () => expect((await h.current!.goals.get(id!))!.data.saved).toEqual([{ d: day(-3), amount: 50 }]));
  });
});

it("the Finances tick can undo a recurring task without rolling it another week", async () => {
  let id = "";
  const { h } = mount("easy-money-task", async ({ tasks, cats }) => {
    const category = await cats.create("Money", "yellow");
    id = (await tasks.createTask("Budget Review", { category: category!, due: T, recurrence: "weekly" }))!;
  });
  await screen.findByText("Budget Review");
  fireEvent.click(within(rowOf("Budget Review")).getByRole("checkbox", { name: "Mark done" }));
  await waitFor(() => expect(toasts.some(t => t.message === "Task Completed")).toBe(true));
  expect((await h.current!.tasks.task(id))?.due).toBe(day(7));
  const receipt = toasts.find(t => t.message === "Task Completed")!;
  expect(receipt.actionLabel).toBe("Undo");
  await receipt.onAction!();
  const restored = await h.current!.tasks.task(id);
  expect(restored?.due).toBe(T);
  expect(restored?.lastDone).toBeUndefined();
  expect(restored?.done).toBe(false);
});
