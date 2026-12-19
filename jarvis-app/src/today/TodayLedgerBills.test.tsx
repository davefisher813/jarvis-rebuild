// @vitest-environment jsdom
// Remodel 7A. Only timing reaches Home. Money owns details and payment.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useLedger } from "../data/NotesProvider";
import { GoogleSessionProvider } from "../connections/google/GoogleSession";
import { makeFakeGoogleApi } from "../connections/google/fakeApi";
import { todayISO, addDays } from "../schedule/calendar";
import type { LedgerService } from "../money/ledger/LedgerService";
import type { BillInput } from "../money/ledger/bill";
import type { AIService } from "../ai/AIService";
import TodayFlow from "./TodayFlow";

vi.mock("../shared/toast", () => ({ showToast: () => {}, hideToast: () => {} }));
vi.mock("../ai/useAI", () => ({ useAI: () => ({ available: false } as unknown as AIService) }));
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

const T = todayISO();
let ledgerRef: LedgerService | null = null;

function Seed({ bills, children }: { bills: BillInput[]; children: ReactNode }) {
  const ledger = useLedger();
  const started = useRef(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    ledgerRef = ledger;
    void (async () => { for (const b of bills) await ledger.addBill(b); })().then(() => setReady(true));
  }, [ledger, bills]);
  return ready ? <>{children}</> : null;
}

function mount(user: string, bills: BillInput[], onOpenEntity?: (k: string, id: string) => void) {
  return render(
    <NotesProvider userId={user}>
      <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
        <Seed bills={bills}>
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} onOpenEntity={onOpenEntity} />
        </Seed>
      </GoogleSessionProvider>
    </NotesProvider>,
  );
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("the Today bill card carries ledger bills", () => {
  it("omits overdue and outside-window details, even with another upcoming bill", async () => {
    mount("tl-over", [{ vendor:"ConEdison",amount:84.12,dueDate:addDays(T,-2) },
      {vendor:"Rent",amount:200,dueDate:addDays(T,7)}, {vendor:"Gym",amount:25,dueDate:addDays(T,6)}]);
    await screen.findByText("1 Bill Due");
    expect(screen.queryByText(/ConEdison|Rent|Gym|84.12/)).toBeNull();
  });

  it("shows the nearest date and full count without exposing vendors", async () => {
    mount("tl-soon", [{ vendor:"Water",amount:40,dueDate:addDays(T,1) }, {vendor:"Phone",amount:30,dueDate:T}]);
    await screen.findByText("2 Bills Due");
    expect(screen.getByText("Next Today")).toBeInTheDocument();
    expect(screen.queryByText(/Water|Phone|\$40/)).toBeNull();
  });

  it("a bill with no due date is never due and never late: no card at all", async () => {
    mount("tl-nodate", [{ vendor: "Ghost Bill", amount: 40 }]);
    await waitFor(() => expect(ledgerRef).not.toBeNull());
    await new Promise((r) => setTimeout(r, 60));
    expect(screen.queryByText("Ghost Bill")).toBeNull();
    expect(screen.queryByText(/Late/)).toBeNull();
  });

  it("a bill far out is not on the card", async () => {
    mount("tl-far", [{ vendor: "Far Off", amount: 40, dueDate: addDays(T, 30) }]);
    await waitFor(() => expect(ledgerRef).not.toBeNull());
    await new Promise((r) => setTimeout(r, 60));
    expect(screen.queryByText("Far Off")).toBeNull();
  });

  it("opens Money without using a bill id as an account id", async () => {
    const opened=vi.fn();
    mount("tl-open", [{ vendor:"ConEdison",amount:84.12,dueDate:T }],opened);
    fireEvent.click(await screen.findByText("1 Bill Due"));
    expect(opened).toHaveBeenCalledWith("bill","");
  });

  it("has no payment shortcut and does not mark a bill paid", async () => {
    mount("tl-pay", [{vendor:"ConEdison",amount:84.12,dueDate:T}]);
    const row=await screen.findByText("1 Bill Due");
    expect(row.closest(".notice-card")).not.toHaveTextContent("Paid");
    expect((await ledgerRef!.listBills())[0]!.data.paidAt).toBeUndefined();
  });

  it("an autopay ledger bill is on the card but offers no Paid button", async () => {
    mount("tl-auto", [{ vendor: "Rent", amount: 1850, dueDate: addDays(T, 1), autopay: true }]);
    await screen.findByText("1 Bill Due");
    expect(screen.queryByText("Rent")).toBeNull();
    expect(screen.queryByText("Paid")).toBeNull();
  });
});
