// @vitest-environment jsdom
// fine:88, finished (Dave, 28 December 2026): with Hide Amounts on, what mail says a bill or a receipt came to is hidden with every
// other amount. One tap on the card shows that one amount, for that look at the page, and it is kept nowhere. Nothing is saved with
// its amount out of sight.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import CandidateCards from "./CandidateCards";
import type { Candidate } from "./candidates";
import type { RpcClient } from "../substrate/commands/errors";
import { HIDDEN_AMOUNT, setAmountsHidden } from "../money/amountView";

const NOW = new Date();
const iso = (days: number) => { const d = new Date(NOW); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const calls: string[] = [];
const client: RpcClient = { rpc: async (name: string) => { calls.push(name); return { data: { error: "NOT_FOUND" }, error: null }; } };
const noop = () => {};

const cand = (id: string, payload: Record<string, unknown>, o: Record<string, unknown> = {}): Candidate => ({
  id, message_id: "m1", account_id: "a", kind: payload.kind, origin: "rule", agent_name: null, status: "proposed", revision: 1, payload, payload_hash: "h",
  provenance_by_field: {}, missing_fields: [], fingerprint: "f", source_hash: "s", message_source_hash: "s", destination_id: null, action_id: null, proposal_id: null,
  extractor_version: "v", created_at: NOW.toISOString(), updated_at: NOW.toISOString(), saved_sibling: null, ...o,
}) as unknown as Candidate;
const BILL = { kind: "bill", issuer: "Sample Power Co", amount: { minor_units: 14230, currency: "USD" }, due_date: iso(9), no_due_date_confirmed: false };
const RECEIPT = { kind: "receipt", merchant: "Sample Hardware", amount: { minor_units: 28410, currency: "USD" }, purchase_date: iso(-2), transaction_type: "purchase" };
const TASK = { kind: "task", title: "Review the Sample Summary", due_date: null, notes: "" };

function cards(candidates: Candidate[], extra: Partial<Parameters<typeof CandidateCards>[0]> = {}) {
  return render(
    <CandidateCards client={client} candidates={candidates} row={{ id: "m1", thread_id: "t", account: "me@example.test", source_hash: "s" }}
      ctx={{ now: () => NOW.toISOString(), today: iso(0), zone: "America/New_York", threadId: "t", account: "me@example.test" }}
      ready={() => true} readyLine={() => ""} offline={false} showDismissed={false} now={() => NOW} onChanged={noop} onDetails={noop} onReview={noop} onReceipt={noop} {...extra} />,
  );
}
const value = (root: ParentNode, id: string) => root.querySelector(`[data-candidate="${id}"] .email-card-value`)?.textContent;
const reveal = (root: ParentNode, id: string) => root.querySelector<HTMLButtonElement>(`[data-candidate="${id}"] [data-show-amount]`);

afterEach(() => { cleanup(); setAmountsHidden(false); calls.length = 0; });

describe("a bill or a receipt found in mail, while amounts are hidden", () => {
  it("shows its amount as it always did while the switch is off, and offers no Show Amount", () => {
    const { container } = cards([cand("b1", BILL), cand("r1", RECEIPT)]);
    expect(value(container, "b1")).toBe("$142.30");
    expect(value(container, "r1")).toBe("$284.10");
    expect(container.querySelector("[data-show-amount]")).toBeNull();
  });

  it("hides the amount everywhere on the card with the switch on: the headline and the name of its dismiss", () => {
    setAmountsHidden(true);
    const { container } = cards([cand("b1", BILL), cand("r1", RECEIPT)]);
    expect(value(container, "b1")).toBe(HIDDEN_AMOUNT);
    expect(value(container, "r1")).toBe(HIDDEN_AMOUNT);
    expect(container.textContent).not.toContain("142.30");
    expect(container.textContent).not.toContain("284.10");
    for (const b of container.querySelectorAll("[aria-label]")) expect(b.getAttribute("aria-label")).not.toMatch(/142\.30|284\.10/);
    // Who it is from and when it is due are not amounts: they stay.
    expect(container.querySelector('[data-candidate="b1"]')).toHaveTextContent("Sample Power Co");
  });

  it("one tap shows that card's amount and no other's, and puts Save back", () => {
    setAmountsHidden(true);
    const { container } = cards([cand("b1", BILL), cand("r1", RECEIPT)]);
    const b = reveal(container, "b1")!;
    expect(b).toHaveTextContent("Show Amount");
    fireEvent.click(b);
    expect(value(container, "b1")).toBe("$142.30");
    expect(value(container, "r1")).toBe(HIDDEN_AMOUNT);
    expect(reveal(container, "b1")).toBeNull();
    expect(container.querySelector('[data-candidate="b1"] .pill-act')).toHaveTextContent("Save Bill");
  });

  it("nothing is saved with the amount out of sight: the capsule is Show Amount until he has seen it", () => {
    setAmountsHidden(true);
    const { container } = cards([cand("b1", BILL)]);
    const capsule = container.querySelector<HTMLButtonElement>('[data-candidate="b1"] .pill-act')!;
    expect(capsule).toHaveTextContent("Show Amount");
    fireEvent.click(capsule);
    expect(calls).toEqual([]);
  });

  it("the look is kept nowhere: the next time the cards are drawn the amount is hidden again", () => {
    setAmountsHidden(true);
    const before = { ...localStorage };
    const first = cards([cand("b1", BILL)]);
    fireEvent.click(reveal(first.container, "b1")!);
    expect(value(first.container, "b1")).toBe("$142.30");
    expect({ ...localStorage }).toEqual(before);
    first.unmount();
    const again = cards([cand("b1", BILL)]);
    expect(value(again.container, "b1")).toBe(HIDDEN_AMOUNT);
  });

  it("a saved one's line and a dismissed one hide it too, each with its own Show Amount", () => {
    setAmountsHidden(true);
    const { container } = cards([cand("s1", BILL, { status: "saved" }), cand("d1", RECEIPT, { status: "dismissed" })], { showDismissed: true });
    expect(container.textContent).not.toContain("142.30");
    expect(container.textContent).not.toContain("284.10");
    fireEvent.click(reveal(container, "s1")!);
    expect(container.querySelector('[data-candidate="s1"]')).toHaveTextContent("$142.30");
    expect(container.textContent).not.toContain("284.10");
    fireEvent.click(reveal(container, "d1")!);
    expect(value(container, "d1")).toBe("$284.10");
  });

  it("a card that still needs its details keeps its own capsule and gets Show Amount as words beside it", () => {
    setAmountsHidden(true);
    const { container } = cards([cand("n1", { ...BILL, issuer: "" }, { status: "needs_details", missing_fields: ["issuer"] })]);
    expect(container.querySelector('[data-candidate="n1"] .pill-act')).toHaveTextContent("Save Bill");
    expect(reveal(container, "n1")).toHaveClass("quiet-action");
  });

  it("a card with no amount on it, and a card that is not money, are left alone", () => {
    setAmountsHidden(true);
    const { container } = cards([cand("z1", { ...BILL, amount: { minor_units: 0, currency: "USD" } }), cand("t1", TASK)]);
    expect(value(container, "z1")).toBe("Amount Needed");
    expect(value(container, "t1")).toBe("Review the Sample Summary");
    expect(container.querySelector("[data-show-amount]")).toBeNull();
  });
});
