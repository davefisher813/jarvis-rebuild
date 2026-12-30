import { describe, it, expect } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { TrackerService } from "./TrackerService";
import { SAMPLE_ACCOUNTS, SAMPLE_SUBS, SAMPLE_TX_COUNT, sampleTxs } from "./trackerSeed";
import seedSource from "./trackerSeed.ts?raw";
import serviceSource from "./TrackerService.ts?raw";
import { findDuplicate } from "./ledger/fingerprint";
import {
  ENTITY_MONEY_TX, byCategory, categoryColor, dollarsToCents, fmtCents, fmtDay, inMonth, incomeCents,
  knownCategories, monthLabel, monthlyCents, monthlySubTotal, monthOf, shiftMonth,
  spentCents, topMerchants, type TrackerSub, type TrackerTx, type TrackerTxData,
} from "./tracker";

const tx = (over: Partial<TrackerTxData>): TrackerTx => ({
  id: "t" + Math.random().toString(36).slice(2),
  data: {
    date: "2026-09-08", month: "2026-09", merchant: "Somewhere", name: "Somewhere",
    amountCents: 1000, category: "Other", account: "Checking", ...over,
  },
});

describe("tracker money and dates", () => {
  it("a ledger amount always carries its cents, unlike a self-entered balance", () => {
    // types.ts's formatMoney drops ".00"; a column of amounts must not, or
    // the rows stop lining up against each other.
    expect(fmtCents(10500)).toBe("$105.00");
    expect(fmtCents(12669)).toBe("$126.69");
    expect(fmtCents(2651241)).toBe("$26,512.41");
    expect(fmtCents(-4500)).toBe("\u2212$45.00");
    expect(fmtCents(0)).toBe("$0.00");
  });

  it("a typed amount reads as cents, and junk reads as nothing rather than NaN", () => {
    expect(dollarsToCents("49.99")).toBe(4999);
    expect(dollarsToCents("$1,295.27")).toBe(129527);
    expect(dollarsToCents("")).toBe(0);
    expect(dollarsToCents("abc")).toBe(0);
  });

  it("the month comes from the date, and stepping months carries the year", () => {
    expect(monthOf("2026-09-14")).toBe("2026-09");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-09", -3)).toBe("2026-06");
    expect(monthLabel("2026-09")).toBe("September 2026");
    expect(fmtDay("2026-09-14")).toBe("Sep 14");
  });
});

describe("what a month did", () => {
  const txs = [
    tx({ merchant: "Blue Note", amountCents: 7991, category: "Restaurants" }),
    tx({ merchant: "Amazon", amountCents: 4996, category: "Digital Purchase" }),
    tx({ merchant: "Amazon", amountCents: 4243, category: "Digital Purchase" }),
    tx({ merchant: "Paycheck", amountCents: -250000, category: "Income" }),
    tx({ merchant: "Old One", amountCents: 500, category: "Golf", date: "2026-08-02", month: "2026-08" }),
  ];

  it("spent counts only money out, and income only money in", () => {
    const sep = inMonth(txs, "2026-09");
    expect(sep).toHaveLength(4);
    expect(spentCents(sep)).toBe(7991 + 4996 + 4243);
    expect(incomeCents(sep)).toBe(250000);
  });

  it("a category total is spending alone: income is not a negative expense", () => {
    const cats = byCategory(inMonth(txs, "2026-09"));
    expect(cats).toEqual([["Digital Purchase", 9239], ["Restaurants", 7991]]);
    expect(cats.some(([c]) => c === "Income")).toBe(false);
  });

  it("merchants add up across their own rows, biggest first", () => {
    expect(topMerchants(inMonth(txs, "2026-09"))).toEqual([
      ["Amazon", 9239],
      ["Blue Note", 7991],
    ]);
  });

  it("a month with nothing in it totals zero rather than breaking", () => {
    expect(spentCents([])).toBe(0);
    expect(byCategory([])).toEqual([]);
    expect(topMerchants([])).toEqual([]);
  });
});

describe("subscriptions cost the same month either way they bill", () => {
  const sub = (over: Partial<TrackerSub["data"]>): TrackerSub => ({
    id: "s" + Math.random().toString(36).slice(2),
    data: { merchantName: "Thing", amountCents: 1000, frequency: "Monthly", status: "active", ...over },
  });

  it("a yearly plan is twelfths and a weekly one is not four weeks", () => {
    expect(monthlyCents({ merchantName: "x", amountCents: 12000, frequency: "Yearly", status: "active" })).toBe(1000);
    // 52 weeks over 12 months, not 4 weeks a month: the difference is a
    // month's worth of the charge every year.
    expect(monthlyCents({ merchantName: "x", amountCents: 1000, frequency: "Weekly", status: "active" })).toBe(4333);
  });

  it("a cancelled subscription costs nothing and still shows in the list", () => {
    const subs = [sub({ amountCents: 1499 }), sub({ amountCents: 3189, status: "cancelled" })];
    expect(monthlySubTotal(subs)).toBe(1499);
  });
});

describe("category colours", () => {
  it("a named category keeps its colour, and an unknown one keeps its own", () => {
    expect(categoryColor("Restaurants")).toBe("#4da3ff");
    expect(categoryColor("Overdraft")).toBe("#ff3b30");
    // Stable between renders: the same name is the same colour every time.
    expect(categoryColor("Dog Grooming", 2)).toBe(categoryColor("Dog Grooming", 2));
  });

  // ROUND 2 (2026-10-05): "Spending by Category is an 11-colour rainbow with near-duplicate hues", two reds beside the brand red
  // and three of amber, orange and yellow. Those hues are the Colour Key's (late, due soon), so a category never wears one:
  // Overdraft is the one red, and every other named category and every fallback sits clear of red, orange, amber and yellow.
  it("keeps teal out of the chart, reserves warm hues for Overdraft and distinguishes each named category", () => {
    const hue = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (d < 0.08) return -1; // a grey has no hue
      const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (h * 60 + 360) % 360;
    };
    const warm = (h: number) => h >= 0 && (h <= 70 || h >= 345);
    const teal = (h: number) => h >= 155 && h <= 195;
    const named = ["Restaurants", "Fast Food", "Supermarkets and Groceries", "Food and Beverage Store", "Golf", "Sporting Goods",
      "Digital Purchase", "Subscription", "Service", "Charities and Non-Profits", "Overdraft", "Income", "Other"];
    for (const n of named) {
      expect(teal(hue(categoryColor(n))), n).toBe(false);
      if (n === "Overdraft") { expect(warm(hue(categoryColor(n)))).toBe(true); continue; }
      expect(warm(hue(categoryColor(n))), n + " is warm: " + categoryColor(n)).toBe(false);
    }
    expect(new Set(named.map((n) => categoryColor(n))).size).toBe(named.length);
    // Walk every fallback by holding the category fixed while the index changes.
    for (let i = 0; i < 40; i++) {
      const h = hue(categoryColor("Unlisted", i));
      expect(warm(h)).toBe(false);
      expect(teal(h)).toBe(false);
    }
  });

  it("Other is always offered, so a new transaction has somewhere to go", () => {
    expect(knownCategories([])).toContain("Other");
    expect(knownCategories([tx({ category: "Golf" })])).toEqual(["Golf", "Other"]);
  });
});

// THE ACCEPTANCE NUMBERS. The passoff's own screenshot read "Spent $1,145.68
// across 31 transactions", with three identical Overdraft Fee rows on Sep 1.
// RE-PINNED 2026-10-17 to the bank's record, which Alfred pulled from Wells
// Fargo through Plaid for Dave: "The bank charged multiple DISTINCT $35
// overdraft fees, each with its own transaction ID and its own underlying
// purchase: four dated Sep 1, 2026 (underlying purchases: MTA $19.00, MTA
// $10.25, ShopRite $23.51, MTA $14.25, all posted 08/31), one dated Sep 2
// (Wienery $13.94 purchase on 09/01), and one dated Aug 26 (the Ally
// payment)." All SIX fees are in the seed (the follow-up order, 2026-10-17: the
// first pass kept the September statement's window and left Aug 26 out), so
// the seed is 34 rows. The Dashboard frames by month, so September stays at 33
// rows and $1,215.68 and August carries the one fee. These numbers are the
// check that the port neither lost nor doubled a row, and now that it carries
// the bank's count, not the handoff's.
// THE SAMPLE IS MADE UP (28 December 2026). This file once held one person's real statement and the app offered it to
// every account. What is here now is invented, says so in every name, and is dated back from the day it is added.
describe("the sample data", () => {
  const today = new Date();
  const rows = sampleTxs(today);

  it("every account, subscription and merchant says Sample in its own name, and every row is marked", () => {
    expect(rows).toHaveLength(SAMPLE_TX_COUNT);
    for (const a of SAMPLE_ACCOUNTS) { expect(a.name).toMatch(/^Sample /); expect(a.sample).toBe(true); }
    for (const x of SAMPLE_SUBS) { expect(x.merchantName).toMatch(/^Sample /); expect(x.sample).toBe(true); }
    for (const t of rows) {
      expect(t.merchant).toMatch(/^Sample /);
      expect(t.account).toMatch(/^Sample /);
      expect(t.sample).toBe(true);
    }
  });

  it("is dated back from today, files every row under its own month, and none is in the future", () => {
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    expect(rows[0]!.date).toBe(iso);
    for (const t of rows) { expect(t.month).toBe(monthOf(t.date)); expect(t.date <= iso).toBe(true); }
  });

  it("no account ending, no bank's name and no real town is in what ships", () => {
    for (const src of [seedSource, serviceSource]) {
      expect(src).not.toMatch(/\.\.\.\s?\d{4}/);
      expect(src).not.toMatch(/Wells Fargo|Plaid|Stamford|WAY2SAVE|EVERYDAY CHECKING|BUSINESS CHECKING|PLATINUM CARD|Overdraft Fee/i);
    }
  });
});

describe("TrackerService", () => {
  const svc = () => new TrackerService(new Store(new InMemoryAdapter()), "u");

  it("adds the sample once, and the second tap writes nothing", async () => {
    const s = svc();
    expect(await s.seedIfEmpty()).toBe(true);
    const first = await s.load();
    expect(first.txs).toHaveLength(SAMPLE_TX_COUNT);
    expect(first.accounts).toHaveLength(SAMPLE_ACCOUNTS.length);
    expect(first.subs).toHaveLength(SAMPLE_SUBS.length);
    // An added row says where it came from and carries a fingerprint, like a typed one (2026-10-17).
    expect(first.txs.every((t) => t.data.source === "import" && !!t.data.fingerprint && t.data.sample === true)).toBe(true);

    // The guard is the whole point: a double tap must not double the ledger.
    expect(await s.seedIfEmpty()).toBe(false);
    const second = await s.load();
    expect(second.txs).toHaveLength(SAMPLE_TX_COUNT);
    expect(second.accounts).toHaveLength(SAMPLE_ACCOUNTS.length);
  });

  it("subscriptions take the same guard as accounts: a run that stopped after them does not write them twice (2026-10-17)", async () => {
    const s = svc();
    // An earlier run got as far as the subscriptions and no further (no transaction landed).
    for (const sub of SAMPLE_SUBS) await s.saveSub(null, sub);
    expect(await s.seedIfEmpty()).toBe(true);
    const { subs } = await s.load();
    expect(subs).toHaveLength(SAMPLE_SUBS.length);
    expect(subs.filter((x) => x.data.merchantName === SAMPLE_SUBS[0]!.merchantName)).toHaveLength(1);
  });

  it("Remove Sample Data takes every sample row and nothing he added himself", async () => {
    const s = svc();
    expect(await s.seedIfEmpty()).toBe(true);
    // His own, added beside the sample.
    await s.saveAccount(null, { name: "My Checking", type: "checking", currentBalanceCents: 5000, availableBalanceCents: 5000 });
    await s.saveTx(null, { date: "2026-01-05", month: "2026-01", merchant: "Corner Shop", name: "Corner Shop", amountCents: 700, category: "Other", account: "My Checking" });
    await s.saveSub(null, { merchantName: "My Paper", amountCents: 900, frequency: "Monthly", status: "active" });
    expect(await s.sampleCount()).toBe(SAMPLE_TX_COUNT + SAMPLE_ACCOUNTS.length + SAMPLE_SUBS.length);
    const gone = await s.removeSample();
    expect(gone).toHaveLength(SAMPLE_TX_COUNT + SAMPLE_ACCOUNTS.length + SAMPLE_SUBS.length);
    const left = await s.load();
    expect(left.accounts.map((a) => a.data.name)).toEqual(["My Checking"]);
    expect(left.txs.map((t) => t.data.merchant)).toEqual(["Corner Shop"]);
    expect(left.subs.map((x) => x.data.merchantName)).toEqual(["My Paper"]);
    expect(await s.sampleCount()).toBe(0);
    // Nothing left to take, and nothing of his goes on a second run.
    expect(await s.removeSample()).toHaveLength(0);
    // Undo puts back exactly the rows that went, and they are still marked.
    await s.putBackSample(gone);
    expect(await s.sampleCount()).toBe(gone.length);
    expect(await s.removeSample()).toHaveLength(gone.length);
    expect((await s.load()).txs).toHaveLength(1);
  });

  it("refiles a transaction when its date moves to another month", async () => {
    const s = svc();
    const id = await s.saveTx(null, {
      date: "2026-09-20", month: "2026-09", merchant: "Uncorked", name: "",
      amountCents: 2319, category: "Restaurants", account: "EVERYDAY CHECKING ...1001",
    });
    expect(id).toBeTruthy();
    const made = (await s.load()).txs[0]!;
    // The name falls back to the merchant rather than saving empty.
    expect(made.data.name).toBe("Uncorked");

    await s.saveTx(made.id, { ...made.data, date: "2026-10-02" });
    const moved = (await s.load()).txs[0]!;
    expect(moved.data.month).toBe("2026-10");
    expect(inMonth((await s.load()).txs, "2026-09")).toHaveLength(0);
  });

  it("refuses a transaction with no merchant, no amount or no date", async () => {
    const s = svc();
    const base: TrackerTxData = {
      date: "2026-09-20", month: "2026-09", merchant: "Uncorked", name: "Uncorked",
      amountCents: 2319, category: "Restaurants", account: "",
    };
    expect(await s.saveTx(null, { ...base, merchant: "  " })).toBeNull();
    expect(await s.saveTx(null, { ...base, amountCents: 0 })).toBeNull();
    expect(await s.saveTx(null, { ...base, date: "" })).toBeNull();
    expect((await s.load()).txs).toHaveLength(0);
  });

  it("keeps one budget per month: saving again edits, never adds", async () => {
    const s = svc();
    await s.saveBudget({ month: "2026-09", expectedIncomeCents: 500000, savingsTargetCents: 100000, allocations: {} });
    await s.saveBudget({ month: "2026-09", expectedIncomeCents: 600000, savingsTargetCents: 120000, allocations: { Golf: 20000 } });
    await s.saveBudget({ month: "2026-10", expectedIncomeCents: 500000, savingsTargetCents: 0, allocations: {} });
    const { budgets } = await s.load();
    expect(budgets).toHaveLength(2);
    const sep = budgets.find((b) => b.data.month === "2026-09")!;
    expect(sep.data.expectedIncomeCents).toBe(600000);
    expect(sep.data.allocations).toEqual({ Golf: 20000 });
  });

  it("cancels a subscription without deleting it, and deleting it means gone", async () => {
    const s = svc();
    const id = (await s.saveSub(null, { merchantName: "Disney+", amountCents: 3189, frequency: "Monthly", status: "active" }))!;
    await s.saveSub(id, { merchantName: "Disney+", amountCents: 3189, frequency: "Monthly", status: "cancelled" });
    let subs = (await s.load()).subs;
    expect(subs).toHaveLength(1);
    expect(subs[0]!.data.status).toBe("cancelled");
    expect(monthlySubTotal(subs)).toBe(0);

    await s.removeSub(id);
    subs = (await s.load()).subs;
    expect(subs).toHaveLength(0);
  });

  it("the sample on top of a hand-made account of the same name does not duplicate it", async () => {
    const s = svc();
    await s.saveAccount(null, { name: SAMPLE_ACCOUNTS[2]!.name, type: "credit card", currentBalanceCents: 1, availableBalanceCents: 2 });
    expect(await s.seedIfEmpty()).toBe(true);
    const { accounts } = await s.load();
    expect(accounts.filter((a) => a.data.name === SAMPLE_ACCOUNTS[2]!.name)).toHaveLength(1);
    expect(accounts).toHaveLength(SAMPLE_ACCOUNTS.length);
  });
});

// A FEE'S OWN LABEL (2026-10-17). A bank can charge several fees of one amount on one day, each for its own purchase.
// A row that carries what it was charged for (`about`) and a reference (`ref`) keeps both through an edit, and the
// reference is what tells two such rows apart.
describe("a labelled fee", () => {
  const make = () => {
    const store = new Store(new InMemoryAdapter());
    return { store, s: new TrackerService(store, "u") };
  };
  const FEE = {
    date: "2026-09-01", month: "2026-09", merchant: "Bank Fee", name: "Bank fee", amountCents: 3500, category: "Overdraft", account: "Checking",
    source: "import" as const,
  };

  it("an edit on the sheet keeps the label and the fingerprint keeps the reference", async () => {
    const { store, s } = make();
    await store.create("u", ENTITY_MONEY_TX, { ...FEE, about: { merchant: "Corner Shop", amountCents: 2351, date: "2026-08-31" }, ref: "ref-a" } as never);
    await store.create("u", ENTITY_MONEY_TX, { ...FEE, about: { merchant: "Bus Fare", amountCents: 1900, date: "2026-08-31" }, ref: "ref-b" } as never);
    const fee = (await s.load()).txs.find((t) => t.data.about?.merchant === "Corner Shop")!;
    // the sheet sends only the fields it owns, with the category changed
    await s.saveTx(fee.id, { date: fee.data.date, month: fee.data.month, merchant: fee.data.merchant, name: fee.data.name, amountCents: 3500, category: "Bank Fees", account: fee.data.account });
    const edited = (await s.load()).txs.find((t) => t.id === fee.id)!;
    expect(edited.data.category).toBe("Bank Fees");
    expect(edited.data.about).toEqual({ merchant: "Corner Shop", amountCents: 2351, date: "2026-08-31" });
    expect(edited.data.ref).toBe("ref-a");
    expect(edited.data.fingerprint).toBe("tx|bank fee|3500|2026-09-01|import|ref-a");
    // a stale copy carrying another label cannot overwrite it
    await s.saveTx(fee.id, { ...edited.data, about: { merchant: "Nope", amountCents: 1, date: "2026-01-01" }, ref: "forged" });
    const again = (await s.load()).txs.find((t) => t.id === fee.id)!;
    expect(again.data.about!.merchant).toBe("Corner Shop");
    expect(again.data.ref).toBe("ref-a");
    // and the fee beside it is still its own row
    expect((await s.load()).txs).toHaveLength(2);
  });
});

// MONEY LEDGER (2026-10-03): an edit shows in the row's own history, and an
// edit never drops what the ledger linked to it.
describe("TrackerService: transaction history and links", () => {
  const NOW = () => "2026-10-03T10:00:00.000Z";
  const base: TrackerTxData = {
    date: "2026-09-08", month: "2026-09", merchant: "Stop & Shop", name: "Stop & Shop", amountCents: 4712, category: "Groceries", account: "CHK",
  };
  const make = () => {
    const store = new Store(new InMemoryAdapter());
    return { store, s: new TrackerService(store, "u", () => {}, NOW) };
  };

  it("a new row starts its history with 'created' and is typed by hand", async () => {
    const { s } = make();
    await s.saveTx(null, base);
    const t = (await s.load()).txs[0]!;
    expect(t.data.source).toBe("manual");
    expect(t.data.history).toEqual([{ at: NOW(), by: "user", action: "created" }]);
    expect(t.data.fingerprint).toBe("tx|stop shop|4712|2026-09-08|local");
  });

  it("an edit appends what changed, before and after, in the same write", async () => {
    const { s } = make();
    const id = (await s.saveTx(null, base))!;
    await s.saveTx(id, { ...base, amountCents: 6000, category: "Household" });
    const t = (await s.load()).txs[0]!;
    expect(t.data.amountCents).toBe(6000);
    expect(t.data.history).toHaveLength(2);
    expect(t.data.history![1]).toEqual({
      at: NOW(), by: "user", action: "corrected",
      changes: { amountCents: { from: 4712, to: 6000 }, category: { from: "Groceries", to: "Household" } },
    });
    // the fingerprint follows the money
    expect(t.data.fingerprint).toBe("tx|stop shop|6000|2026-09-08|local");
  });

  it("saving with nothing changed adds no history line", async () => {
    const { s } = make();
    const id = (await s.saveTx(null, base))!;
    await s.saveTx(id, { ...base });
    expect((await s.load()).txs[0]!.data.history).toHaveLength(1);
  });

  it("an edit keeps matchedReceiptId, paysBillId, fingerprint, history, currency and source", async () => {
    const { store, s } = make();
    const id = (await s.saveTx(null, base))!;
    // the ledger links and sets a currency, behind the sheet's back
    await store.update("u", id, { matchedReceiptId: "r1", paysBillId: "b1", currency: "CAD", history: [
      { at: NOW(), by: "user", action: "created" }, { at: NOW(), by: "user", action: "matched to a receipt" },
    ] } as never);
    // the sheet sends only the fields it owns (this is what TxSheet builds)
    await s.saveTx(id, { ...base, merchant: "Stop and Shop", amountCents: 5000 });
    const t = (await s.load()).txs[0]!;
    expect(t.data).toMatchObject({ matchedReceiptId: "r1", paysBillId: "b1", currency: "CAD", source: "manual", merchant: "Stop and Shop", amountCents: 5000 });
    expect(t.data.history!.map((h) => h.action)).toEqual(["created", "matched to a receipt", "corrected"]);
    expect(t.data.fingerprint).toBeTruthy();
  });

  it("an edit cannot overwrite a link with a stale copy from the caller", async () => {
    const { store, s } = make();
    const id = (await s.saveTx(null, base))!;
    const stale = (await s.load()).txs[0]!.data;
    await store.update("u", id, { matchedReceiptId: "r1" } as never);
    await s.saveTx(id, { ...stale, category: "Other" });
    expect((await s.load()).txs[0]!.data.matchedReceiptId).toBe("r1");
  });

  it("a restored row (Undo) comes back under its own id with its history and links", async () => {
    const { s } = make();
    const id = (await s.saveTx(null, base))!;
    const gone = (await s.load()).txs[0]!;
    await s.removeTx(id);
    expect((await s.load()).txs).toHaveLength(0);
    await s.restoreTx(gone);
    const back = (await s.load()).txs[0]!;
    expect(back.id).toBe(id);
    expect(back.data.history).toEqual(gone.data.history);
  });
});
