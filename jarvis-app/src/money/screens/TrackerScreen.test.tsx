// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useEffect, useState } from "react";
import { render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useLedger, useTracker } from "../../data/NotesProvider";
import type { LedgerService } from "../ledger/LedgerService";
import { TrackerService } from "../TrackerService";
import { todayISO } from "../../tasks/grouping";
import { subscribeToast, resetToasts, type ToastState } from "../../shared/toast";
import { DEFAULT_BUDGET_CATEGORIES } from "../ledger/types";
import { monthLabel, thisMonth, type TrackerTxData } from "../tracker";
import TrackerScreen from "./TrackerScreen";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

const MONTH = thisMonth();
const day = (d: number) => `${MONTH}-${String(d).padStart(2, "0")}`;
const TODAY = day(15);
interface Handles { ledger: LedgerService; tracker: TrackerService }
const tx = (over: Partial<TrackerTxData>): TrackerTxData => ({
  date: day(8), month: MONTH, merchant: "Stop & Shop", name: "STOP & SHOP #123", amountCents: 4712, category: "Groceries", account: "", ...over,
});

const toasts: ToastState[] = [];
let off: () => void;
beforeEach(() => { localStorage.clear(); resetToasts(); toasts.length = 0; off = subscribeToast((t) => { if (t) toasts.push(t); }); });
afterEach(() => off());

/** Seeds through the services first, then mounts the screen, which reads once on mount. */
function Harness({ into, seed }: { into: { current?: Handles }; seed?: (h: Handles) => Promise<void> }) {
  const ledger = useLedger();
  const tracker = useTracker();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    into.current = { ledger, tracker };
    void (async () => { await seed?.({ ledger, tracker }); setReady(true); })();
  }, [ledger, tracker, into, seed]);
  return ready ? <TrackerScreen onBack={() => {}} /> : null;
}
const mount = (id: string, seed?: (h: Handles) => Promise<void>) => {
  const h: { current?: Handles } = {};
  render(<NotesProvider userId={id}><Harness into={h} seed={seed} /></NotesProvider>);
  return h;
};
const tab = async (name: string) => fireEvent.click(await screen.findByRole("tab", { name }, { timeout: 4000 }));

const seedPair = async (h: Handles) => {
  const txId = (await h.tracker.saveTx(null, tx({})))!;
  const r = await h.ledger.addReceipt({ vendor: "Stop & Shop", amount: "47.12", transactionDate: day(8), category: "Groceries" }, "manual", TODAY);
  if (!r.ok) throw new Error("seed");
  const a = await h.ledger.approveReceiptMatch(r.id, txId);
  if (!a.ok) throw new Error("link");
  return { txId, receiptId: r.id };
};

// THE FIRST LOAD FAILED (research standard, section 5 rule 18, 2026-10-19). A read that failed with nothing yet on screen drew an empty ledger (zeros) as if it were
// the person's. It says what could not be read and offers Retry, the one filled primary; the tabs are not drawn over it.
describe("Tracker: the first load failing", () => {
  it("draws Couldn't Load Your Tracker with Retry, and Retry brings the screen", async () => {
    vi.spyOn(TrackerService.prototype, "load").mockRejectedValueOnce(new Error("offline"));
    mount("tr-load-fail", async (s) => { await s.tracker.saveTx(null, tx({})); });
    expect(await screen.findByText("Couldn't Load Your Tracker")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Activity" })).toBeNull();
    expect(document.querySelector(".empty-state .btn-primary")).toHaveTextContent("Retry");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await tab("Activity");
    expect(screen.queryByText("Couldn't Load Your Tracker")).toBeNull();
    expect(await screen.findByText("Stop & Shop")).toBeInTheDocument();
  });
});

describe("Tracker transactions: added by hand, no bank", () => {
  it("says Add Transaction, never offers a bank connection", async () => {
    mount("tr-copy");
    await tab("Activity");
    expect(await screen.findByText("Add Transaction")).toBeInTheDocument();
    // No placeholder row under the head: its 0 says it (2026-10-05, the visual catalog gate).
    expect(screen.queryByText("Nothing Tracked Yet")).toBeNull();
    expect(document.body.textContent).not.toMatch(/connect (a )?bank|link (a )?bank|sync/i);
    expect(screen.queryByText("Add a Transaction")).toBeNull();
  });

  // The live audit of 2026-10-19: the new-transaction sheet opened on 10/15. In the month on screen that is this one, a new payment is today's.
  it("Add Transaction opens on today's date when the month on screen is this month", async () => {
    mount("tr-date-today", async (s) => { await s.tracker.saveTx(null, tx({ date: day(1) })); });
    await tab("Activity");
    fireEvent.click(await screen.findByText("Add Transaction"));
    await screen.findByText("New Transaction");
    expect((screen.getByLabelText("Date") as HTMLInputElement).value).toBe(todayISO());
  });

  // Research standard rule 5 (2026-10-18): a payment entered by hand can be taken back from the toast, with the sheet
  // already closed (a toast under an open sheet cannot be tapped).
  it("saving a new transaction raises Undo, and Undo removes it", async () => {
    const h = mount("tr-undo-new", async (s) => { await s.tracker.saveTx(null, tx({ date: day(1) })); });
    await tab("Activity");
    fireEvent.click(await screen.findByText("Add Transaction"));
    await screen.findByText("New Transaction");
    fireEvent.change(screen.getByLabelText("Merchant"), { target: { value: "Bodega" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "9.00" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => expect((await h.current!.tracker.load()).txs).toHaveLength(2));
    await waitFor(() => expect(screen.queryByText("New Transaction")).toBeNull());
    const done = toasts.find((t) => t.message === "Transaction Added")!;
    expect(done.actionLabel).toBe("Undo");
    done.onAction!();
    await waitFor(async () => expect((await h.current!.tracker.load()).txs).toHaveLength(1));
  });

  it("a new transaction opens on the category its merchant usually gets", async () => {
    const h = mount("tr-cat", async (s) => { await s.tracker.saveTx(null, tx({ date: day(1), category: "Household" })); });
    await tab("Activity");
    fireEvent.click(await screen.findByText("Add Transaction"));
    await screen.findByText("New Transaction");
    fireEvent.change(screen.getByLabelText("Merchant"), { target: { value: "stop & shop" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "20.00" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => expect((await h.current!.tracker.load()).txs).toHaveLength(2));
    const made = (await h.current!.tracker.load()).txs.find((t) => t.data.amountCents === 2000)!;
    expect(made.data.category).toBe("Household");
    expect(made.data.source).toBe("manual");
    expect(made.data.history![0]).toMatchObject({ action: "created", by: "user" });
  });

  it("editing a matched transaction keeps its links and appends a history line", async () => {
    const h = mount("tr-edit", async (s) => { await seedPair(s); });
    await tab("Activity");
    // the row says it is matched
    const row = (await screen.findByText("Stop & Shop")).closest(".task-row") as HTMLElement;
    expect(within(row).getByText("Matched")).toBeInTheDocument();
    fireEvent.click(row);
    await screen.findByText("Edit Transaction");
    // once as the sheet's Match row, once as the line the link wrote in its history
    expect(screen.getAllByText("Matched to a Receipt")).toHaveLength(2);
    expect(screen.getByText("Unmatch Receipt")).toBeInTheDocument();
    const before = (await h.current!.tracker.load()).txs[0]!.data;
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "60.00" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => expect((await h.current!.tracker.load()).txs[0]!.data.amountCents).toBe(6000));
    const after = (await h.current!.tracker.load()).txs[0]!.data;
    expect(after.matchedReceiptId).toBe(before.matchedReceiptId);
    expect(after.currency).toBe(before.currency);
    expect(after.source).toBe("manual");
    expect(after.history!.map((x) => x.action)).toEqual(["created", "matched to a receipt", "corrected"]);
    expect(after.history![2]!.changes).toEqual({ amountCents: { from: 4712, to: 6000 } });
  });

  it("the sheet shows the history, and Unmatch frees the receipt with an Undo", async () => {
    const h = mount("tr-unmatch", async (s) => { await seedPair(s); });
    await tab("Activity");
    fireEvent.click((await screen.findByText("Stop & Shop")).closest(".task-row")!);
    await screen.findByText("Edit Transaction");
    expect(screen.getByText("History")).toBeInTheDocument();
    expect(screen.getAllByText("Matched to a Receipt").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("Unmatch Receipt"));
    await waitFor(async () => expect((await h.current!.tracker.load()).txs[0]!.data.matchedReceiptId).toBeUndefined());
    const [r] = await h.current!.ledger.listReceipts();
    expect(r!.data.linkedTransactionId).toBeUndefined();
    const done = toasts.find((t) => t.message === "Unmatched");
    expect(done?.actionLabel).toBe("Undo");
    done!.onAction!();
    await waitFor(async () => expect((await h.current!.ledger.listReceipts())[0]!.data.linkedTransactionId).toBeTruthy());
  });

  it("deleting a matched payment frees its receipt, and Undo puts both back", async () => {
    const h = mount("tr-delete", async (s) => { await seedPair(s); });
    await tab("Activity");
    fireEvent.click((await screen.findByText("Stop & Shop")).closest(".task-row")!);
    fireEvent.click(await screen.findByText("Delete Transaction"));
    fireEvent.click(document.querySelector(":is(.action-sheet, .sheet-actions-pair) .destructive")!); // M050: the one confirm
    await waitFor(async () => expect((await h.current!.tracker.load()).txs).toHaveLength(0));
    expect((await h.current!.ledger.listReceipts())[0]!.data.linkedTransactionId).toBeUndefined();
    const done = toasts.find((t) => t.message === "Transaction Deleted")!;
    done.onAction!();
    await waitFor(async () => expect((await h.current!.tracker.load()).txs).toHaveLength(1));
    await waitFor(async () => expect((await h.current!.ledger.listReceipts())[0]!.data.linkedTransactionId).toBe((await h.current!.tracker.load()).txs[0]!.id));
  });

  it("proposals sit above the transactions, and Link updates the rows", async () => {
    const h = mount("tr-matches", async (s) => {
      await s.tracker.saveTx(null, tx({}));
      await s.ledger.addReceipt({ vendor: "Stop & Shop", amount: "47.12", transactionDate: day(8) }, "manual", TODAY);
    });
    await tab("Activity");
    expect(await screen.findByText("Matches")).toBeInTheDocument();
    const rowText = await screen.findByText(/Looks Like Your/);
    // above the Transactions head in document order
    const head = screen.getByText("Transactions", { selector: ".sh2 .t" });
    expect(rowText.compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Link / }));
    await waitFor(async () => expect((await h.current!.tracker.load()).txs[0]!.data.matchedReceiptId).toBeTruthy());
    expect(await screen.findByText("Matched")).toBeInTheDocument();
  });
});

describe("Dashboard counts what the Budget counts (Dave 2026-10-03)", () => {
  it("Out and Spending by Category include a standalone receipt, and match the Budget total", async () => {
    mount("dash-receipt", async (h) => {
      await h.tracker.saveTx(null, tx({ date: day(2), merchant: "Cafe", name: "CAFE", amountCents: 1000, category: "Dining" }));
      const r = await h.ledger.addReceipt({ vendor: "Hardware", amount: "25.00", transactionDate: day(5), category: "Home" }, "manual", TODAY);
      if (!r.ok) throw new Error("seed");
    });
    // The dashboard is the first tab.
    expect(await screen.findByText("$35.00", undefined, { timeout: 4000 })).toBeInTheDocument();   // Out
    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText("$25.00")).toBeInTheDocument();
    await tab("Budgets");
    expect((await screen.findAllByText("$35.00")).length).toBeGreaterThan(0);                       // Spent
  });

  it("a receipt linked to a payment is one amount on the Dashboard", async () => {
    mount("dash-pair", async (h) => { await seedPair(h); });
    expect(await screen.findAllByText("$47.12", undefined, { timeout: 4000 })).not.toHaveLength(0);
    expect(screen.queryByText("$94.24")).toBeNull();
  });
});

// QUIET ROWS (Punch 11, Dave 2026-10-31): a category's name and limit are on its own sheet, reached by tapping its row.
async function limitOf(name: string): Promise<string> {
  fireEvent.click(await screen.findByRole("button", { name: "Edit " + name }));
  const v = (await screen.findByLabelText(name + " limit") as HTMLInputElement).value;
  fireEvent.click(screen.getByText("Cancel"));
  await waitFor(() => expect(screen.queryByLabelText(name + " limit")).toBeNull());
  return v;
}
async function setOnSheet(name: string, next: { name?: string; limit?: string }) {
  fireEvent.click(await screen.findByRole("button", { name: "Edit " + name }));
  if (next.limit !== undefined) fireEvent.change(await screen.findByLabelText(name + " limit"), { target: { value: next.limit } });
  if (next.name !== undefined) fireEvent.change(screen.getByLabelText(name + " name"), { target: { value: next.name } });
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByLabelText(name + " limit")).toBeNull());
}

describe("a new month's budget copies last month's limits (Dave 2026-10-03)", () => {
  it("opens with the previous budget's names and limits, says so, and stores nothing until Save", async () => {
    const prev = new Date(); prev.setDate(1); prev.setMonth(prev.getMonth() - 1);
    const prevMonth = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
    const h = mount("bg-copy", async (s) => {
      await s.tracker.saveBudget({ month: prevMonth, expectedIncomeCents: 500000, savingsTargetCents: 100000, allocations: { Golf: 20000, Restaurants: 45050 } });
    });
    await tab("Budgets");
    expect(await limitOf("Golf")).toBe("200.00");
    expect(await limitOf("Restaurants")).toBe("450.50");
    expect(screen.queryByRole("button", { name: "Edit Dining" })).toBeNull();   // not the nine proposed names
    expect(screen.getByText(`Limits Copied From ${monthLabel(prevMonth)}`)).toBeInTheDocument();
    // income and savings target are the person's to say again
    expect((screen.getByLabelText("Expected income") as HTMLInputElement).value).toBe("");
    // nothing stored for this month until Save
    expect((await h.current!.tracker.load()).budgets.filter((b) => b.data.month === MONTH)).toHaveLength(0);
    fireEvent.click(screen.getByText("Save This Month"));
    await waitFor(async () => {
      const saved = (await h.current!.tracker.load()).budgets.find((b) => b.data.month === MONTH);
      expect(saved?.data.allocations).toEqual({ Golf: 20000, Restaurants: 45050 });
    });
  });
});

describe("Tracker budget: monthly, on actuals", () => {
  it("a month with no budget starts from the nine names with blank limits", async () => {
    mount("bg-seed");
    await tab("Budgets");
    await screen.findByRole("button", { name: "Edit " + DEFAULT_BUDGET_CATEGORIES[0] });
    for (const name of DEFAULT_BUDGET_CATEGORIES) expect(await limitOf(name)).toBe("");
    // Uncategorized is always at the foot
    expect(screen.getByText("Uncategorized")).toBeInTheDocument();
  });

  it("filling a limit and saving stores cents by name, with the month as its name", async () => {
    const h = mount("bg-save");
    await tab("Budgets");
    await setOnSheet("Groceries", { limit: "200" });
    await setOnSheet("Dining", { limit: "75.50" });
    fireEvent.click(screen.getByText("Save This Month"));
    await waitFor(async () => expect((await h.current!.tracker.load()).budgets).toHaveLength(1));
    const b = (await h.current!.tracker.load()).budgets[0]!.data;
    expect(b.allocations).toEqual({ Groceries: 20000, Dining: 7550 });
    expect(b.month).toBe(MONTH);
    expect(b.name).toBe(monthLabel(MONTH));
  });

  it("rename, add and remove are free text and save as written", async () => {
    const h = mount("bg-edit");
    await tab("Budgets");
    await setOnSheet("Groceries", { name: "Food", limit: "300" });
    fireEvent.click(await screen.findByRole("button", { name: "Edit Dining" }));
    fireEvent.click(screen.getByLabelText("Remove Dining"));
    fireEvent.click(screen.getByText("Add a Category"));
    fireEvent.change(screen.getByLabelText("New category name"), { target: { value: "Pets" } });
    fireEvent.change(screen.getByLabelText("New category limit"), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByText("Save This Month"));
    await waitFor(async () => expect((await h.current!.tracker.load()).budgets).toHaveLength(1));
    expect((await h.current!.tracker.load()).budgets[0]!.data.allocations).toEqual({ Food: 30000, Pets: 4000 });
  });

  it("an existing budget keeps working unchanged: its allocations, no proposed names", async () => {
    mount("bg-existing", async (s) => {
      await s.tracker.saveBudget({ month: MONTH, expectedIncomeCents: 500000, savingsTargetCents: 100000, allocations: { Golf: 20000, Restaurants: 45050 } });
    });
    await tab("Budgets");
    expect(await limitOf("Golf")).toBe("200.00");
    expect(await limitOf("Restaurants")).toBe("450.50");
    expect(screen.queryByRole("button", { name: "Edit Dining" })).toBeNull();
    expect((screen.getByLabelText("Expected income") as HTMLInputElement).value).toBe("5000.00");
  });

  it("shows limit, spent, remaining, the over line, and Uncategorized last", async () => {
    mount("bg-actuals", async (s) => {
      await s.tracker.saveBudget({ month: MONTH, expectedIncomeCents: 0, savingsTargetCents: 0, allocations: { Groceries: 10000, Dining: 5000 } });
      await s.tracker.saveTx(null, tx({ merchant: "Market", amountCents: 6000, category: "Groceries" }));
      await s.tracker.saveTx(null, tx({ merchant: "Cafe", amountCents: 9000, category: "Dining" }));
      await s.tracker.saveTx(null, tx({ merchant: "Mystery", amountCents: 1234, category: "" }));
    });
    await tab("Budgets");
    expect(await screen.findByText("$60.00 of $100.00")).toBeInTheDocument();
    // QUIET ROWS (Punch 11): over its limit the row's amount is the key's red, and the row says nothing else.
    const dining = screen.getByRole("button", { name: "Edit Dining" });
    expect(dining.querySelector(".mt-cat-amt")).toHaveClass("mt-over");
    expect(dining).toHaveTextContent("$90.00 of $50.00");
    const names = [...document.querySelectorAll(".mt-cats .mt-cat-name")].map((n) => n.textContent);
    expect(names[names.length - 1]).toBe("Uncategorized");
    expect(screen.getByText("$12.34")).toBeInTheDocument();
    // Remaining and the over line are on each category's own sheet.
    fireEvent.click(screen.getByRole("button", { name: "Edit Groceries" }));
    expect(await screen.findByText("$40.00")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
    fireEvent.click(screen.getByRole("button", { name: "Edit Dining" }));
    expect(await screen.findByText("$40.00 Over")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
  });

  it("a linked pair counts once at the payment, and a differing receipt is stated plainly", async () => {
    mount("bg-pair", async (s) => {
      await s.tracker.saveBudget({ month: MONTH, expectedIncomeCents: 0, savingsTargetCents: 0, allocations: { Groceries: 20000 } });
      const txId = (await s.tracker.saveTx(null, tx({ amountCents: 6000 })))!;
      const r = await s.ledger.addReceipt({ vendor: "Stop & Shop", amount: "47.12", transactionDate: day(8), category: "Groceries" }, "manual", TODAY);
      if (!r.ok) throw new Error("seed");
      await s.ledger.approveReceiptMatch(r.id, txId);
    });
    await tab("Budgets");
    expect(await screen.findByText("$60.00 of $200.00")).toBeInTheDocument();
    expect(screen.getByText("Receipt Says $47.12, Payment Says $60.00")).toBeInTheDocument();
    expect(screen.getByText("Counting the Payment")).toBeInTheDocument();
  });

  it("is monthly only and never forecasts", async () => {
    mount("bg-nopredict", async (s) => {
      await s.tracker.saveBudget({ month: MONTH, expectedIncomeCents: 0, savingsTargetCents: 0, allocations: { Groceries: 10000 } });
      await s.tracker.saveTx(null, tx({ amountCents: 6000 }));
    });
    await tab("Budgets");
    await screen.findByText("$60.00 of $100.00");
    expect(document.body.textContent).not.toMatch(/pace|project|forecast|on track|at this rate|will run|weekly|per week/i);
  });
});

// SAVE SAYS WHAT IS MISSING (2026-10-04, the dead-button sweep; 2026-10-05, the add is a sheet). Add on a new
// subscription returned without a word when the name or the amount was empty, so the row looked dead. The head's
// Add a Subscription opens the sheet, and a Save with something missing says so on the sheet and writes nothing.
describe("Tracker subscriptions: Save with something missing", () => {
  const tapSave = () => fireEvent.click(screen.getByText("Save"));
  const open = async (id: string) => {
    const h = mount(id);
    await tab("Subscriptions");
    fireEvent.click(await screen.findByRole("button", { name: "Add a Subscription" }));
    await screen.findByText("New Subscription");
    return h;
  };

  it("nothing typed: says a name and an amount, and writes nothing", async () => {
    const h = await open("sub-none");
    tapSave();
    // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins. fine:29, "Inline reason + how to fix": the reason sits under its own field.
    expect(await screen.findByText("Add the subscription's name")).toBeInTheDocument();
    expect(await screen.findByText("Add an amount above zero")).toBeInTheDocument();
    expect((await h.current!.tracker.load()).subs).toHaveLength(0);
  });

  it("a name and no amount: the sheet says so and stays open", async () => {
    const h = await open("sub-name");
    fireEvent.change(screen.getByLabelText("Subscription name"), { target: { value: "Netflix" } });
    tapSave();
    // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins. fine:29, "Inline reason + how to fix": the reason sits under its own field.
    expect(await screen.findByText("Add an amount above zero")).toBeInTheDocument();
    expect(screen.getByText("New Subscription")).toBeInTheDocument();
    expect((await h.current!.tracker.load()).subs).toHaveLength(0);
  });

  it("an amount and no name: the sheet says so and stays open", async () => {
    const h = await open("sub-amount");
    fireEvent.change(screen.getByLabelText("Subscription amount"), { target: { value: "15.99" } });
    tapSave();
    // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins. fine:29, "Inline reason + how to fix": the reason sits under its own field.
    expect(await screen.findByText("Add the subscription's name")).toBeInTheDocument();
    expect((await h.current!.tracker.load()).subs).toHaveLength(0);
  });

  it("a complete sheet saves, closes, and complains of nothing", async () => {
    const h = await open("sub-ok");
    fireEvent.change(screen.getByLabelText("Subscription name"), { target: { value: "Netflix" } });
    fireEvent.change(screen.getByLabelText("Subscription amount"), { target: { value: "15.99" } });
    tapSave();
    await waitFor(async () => expect((await h.current!.tracker.load()).subs).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText("New Subscription")).toBeNull());
    expect(screen.queryByText("A name and an amount")).toBeNull();
  });
});

// A BUDGET LIMIT WITH NO NAME IS NOT DROPPED UNDER "BUDGET SAVED" (2026-10-04).
// A blank row and a name with no limit are left out on purpose; a limit typed
// against no name is something he entered and used to vanish in silence.
describe("Tracker budgets: a limit with no name", () => {
  it("says to name it, puts the cursor on the name, and saves nothing", async () => {
    const h = mount("bg-unnamed");
    await tab("Budgets");
    fireEvent.click(await screen.findByText("Add a Category"));
    fireEvent.change(screen.getByLabelText("New category limit"), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByText("Save This Month"));
    expect(toasts.map((t) => t.message)).toContain("Name That Category First");
    // Its sheet opens again with the cursor on the name.
    await waitFor(() => expect(screen.getByLabelText("New category name")).toHaveFocus());
    expect((await h.current!.tracker.load()).budgets).toHaveLength(0);
    expect(toasts.map((t) => t.message)).not.toContain("Budget Saved");
  });

  // 2026-10-05: Uncategorized is left out of the allocations on purpose, so a
  // limit typed against that name vanished under "Budget Saved" too.
  it("a limit on a row named Uncategorized is refused with its own reason, and the cursor lands on the name", async () => {
    const h = mount("bg-uncat");
    await tab("Budgets");
    fireEvent.click(await screen.findByText("Add a Category"));
    fireEvent.change(screen.getByLabelText("New category limit"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("New category name"), { target: { value: "uncategorized" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByText("Save This Month"));
    expect(toasts.map((t) => t.message)).toContain("Uncategorized Has No Limit");
    expect(toasts.map((t) => t.message)).not.toContain("Name That Category First");
    await waitFor(() => expect(screen.getByLabelText("uncategorized name")).toHaveFocus());
    expect((await h.current!.tracker.load()).budgets).toHaveLength(0);
    expect(toasts.map((t) => t.message)).not.toContain("Budget Saved");
  });

  it("a blank row and a name with no limit are still left out, as before", async () => {
    const h = mount("bg-blank");
    await tab("Budgets");
    fireEvent.click(await screen.findByText("Add a Category"));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));   // the blank row, left blank
    await setOnSheet("Groceries", { limit: "200" });
    fireEvent.click(screen.getByText("Save This Month"));
    await waitFor(async () => expect((await h.current!.tracker.load()).budgets).toHaveLength(1));
    expect((await h.current!.tracker.load()).budgets[0]!.data.allocations).toEqual({ Groceries: 20000 });
    expect(toasts.map((t) => t.message)).not.toContain("Name That Category First");
  });
});

// THE LOGGING STANDARD (2026-10-17). Rule 7: repeat-last is one tap. Rule 4:
// Return saves. Rule 1: a new sheet opens on its first field.
describe("Tracker: a new transaction is one tap from the last one, and Return saves", () => {
  it("Same as Last Time fills the sheet from the most recent transaction, and Save writes a twin", async () => {
    const h = mount("tr-same", async (s) => {
      await s.tracker.saveTx(null, tx({ date: day(3), merchant: "Older Place", amountCents: 999, category: "Household" }));
      await s.tracker.saveTx(null, tx({ date: day(9), merchant: "Trader Joe's", amountCents: 3150, category: "Groceries" }));
    });
    await tab("Activity");
    fireEvent.click(await screen.findByText("Add Transaction"));
    await screen.findByText("New Transaction");
    expect(document.activeElement, "opens on the merchant").toBe(screen.getByLabelText("Merchant"));
    const row = screen.getByText("Same as Last Time").closest(".row") as HTMLElement;
    expect(within(row).getByText("Trader Joe's"), "the row's one grey is who was paid last").toBeInTheDocument();
    fireEvent.click(row);
    expect(screen.getByLabelText("Merchant")).toHaveValue("Trader Joe's");
    expect(screen.getByLabelText("Amount")).toHaveValue("31.50");
    expect(screen.getByLabelText("Category")).toHaveTextContent("Groceries");
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => expect((await h.current!.tracker.load()).txs).toHaveLength(3));
    const made = (await h.current!.tracker.load()).txs.filter((t) => t.data.merchant === "Trader Joe's");
    expect(made).toHaveLength(2);
    expect(made.every((t) => t.data.amountCents === 3150 && t.data.category === "Groceries")).toBe(true);
  });

  it("Return on the merchant moves to the amount, Return on the amount saves; an edit offers no Same as Last Time", async () => {
    const h = mount("tr-enter", async (s) => { await s.tracker.saveTx(null, tx({})); });
    await tab("Activity");
    fireEvent.click(await screen.findByText("Add Transaction"));
    await screen.findByText("New Transaction");
    const merchant = screen.getByLabelText("Merchant");
    fireEvent.change(merchant, { target: { value: "Bodega" } });
    fireEvent.keyDown(merchant, { key: "Enter" });
    expect(document.activeElement).toBe(screen.getByLabelText("Amount"));
    expect(screen.getByLabelText("Amount")).toHaveAttribute("inputmode", "decimal");
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "4.25" } });
    fireEvent.keyDown(screen.getByLabelText("Amount"), { key: "Enter" });
    await waitFor(async () => expect((await h.current!.tracker.load()).txs).toHaveLength(2));
    expect((await h.current!.tracker.load()).txs.some((t) => t.data.merchant === "Bodega" && t.data.amountCents === 425)).toBe(true);
    fireEvent.click(await screen.findByText("Bodega"));
    await screen.findByText("Edit Transaction");
    expect(screen.queryByText("Same as Last Time")).toBeNull();
  });
});

// A DRAFT THAT SURVIVES THE APP (the Logging Standard, rule 8, 2026-10-17): a
// new transaction's merchant is kept per keystroke, restored on the next open,
// spent by the save that used it and by an explicit Cancel, and kept on a
// scrim tap. An edit of a stored row never reads or writes it.
describe("Tracker: a new transaction's merchant survives a remount", () => {
  const openNew = async () => {
    await tab("Activity");
    fireEvent.click(await screen.findByText("Add Transaction"));
    await screen.findByText("New Transaction");
    return screen.getByLabelText("Merchant") as HTMLInputElement;
  };

  // 24 December 2026 (10/10 item 29): a draft is kept under the account that typed it. These remounted as a DIFFERENT account each
  // time (to get a fresh store) and expected the words back, which is the leak. The same account remounts now; the store is still fresh.
  it("a half-typed merchant comes back after a remount, and the save spends it", async () => {
    mount("tr-draft-1", async (s) => { await s.tracker.saveTx(null, tx({})); });
    fireEvent.change(await openNew(), { target: { value: "Bodega" } });
    cleanup();
    const h = mount("tr-draft-1", async (s) => { await s.tracker.saveTx(null, tx({})); });
    const merchant = await openNew();
    expect(merchant.value).toBe("Bodega");
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "4.25" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => expect((await h.current!.tracker.load()).txs).toHaveLength(2));
    expect(localStorage.getItem("jarvis.tracker.tx.draft.v1::tr-draft-1")).toBeNull();
    cleanup();
    mount("tr-draft-1", async (s) => { await s.tracker.saveTx(null, tx({})); });
    expect((await openNew()).value).toBe("");
  });

  it("Cancel is the discard, the scrim keeps it, and an edit leaves it alone", async () => {
    mount("tr-draft-4", async (s) => { await s.tracker.saveTx(null, tx({})); });
    fireEvent.change(await openNew(), { target: { value: "Bodega" } });
    cleanup();
    mount("tr-draft-4", async (s) => { await s.tracker.saveTx(null, tx({})); });
    expect((await openNew()).value).toBe("Bodega");
    fireEvent.click(document.querySelector(".sheet-scrim") as HTMLElement);
    await waitFor(() => expect(screen.queryByText("New Transaction")).toBeNull());
    expect(localStorage.getItem("jarvis.tracker.tx.draft.v1::tr-draft-4")).toBe("Bodega");
    // An edit of the stored row shows that row, and typing there writes no draft.
    fireEvent.click(await screen.findByText("Stop & Shop"));
    await screen.findByText("Edit Transaction");
    expect(screen.getByLabelText("Merchant")).toHaveValue("Stop & Shop");
    fireEvent.change(screen.getByLabelText("Merchant"), { target: { value: "Stop & Shop Deli" } });
    expect(localStorage.getItem("jarvis.tracker.tx.draft.v1::tr-draft-4")).toBe("Bodega");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText("Edit Transaction")).toBeNull());
    fireEvent.click(await screen.findByText("Add Transaction"));
    await screen.findByText("New Transaction");
    expect(screen.getByLabelText("Merchant")).toHaveValue("Bodega");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText("New Transaction")).toBeNull());
    expect(localStorage.getItem("jarvis.tracker.tx.draft.v1::tr-draft-4")).toBeNull();
  });
});
