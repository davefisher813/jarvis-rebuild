// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import WorkSection, { WORK_WORDS } from "./WorkSection";
import QuestionSheet, { QUESTION_WORDS } from "./QuestionSheet";
import { answeredLine } from "./HubFlow";
import type { ContinuityOverview, WorkItem, WorkQuestion } from "./hubClient";

// A QUESTION ROUTED TO DAVE (Phase 2 of the agent layer, migration 0075). Astra: ask once, the exact alternatives and what each
// unblocks, the recommendation, the cost of waiting, the fallback; a deadline never answers. Dave's balance rule: the question
// is the payload; the routing is machinery and never shows.

const q = (over: Partial<WorkQuestion> = {}): WorkQuestion => ({
  id: "q1", work_item_id: "w1", asked_by: "claude", decision_maker: "dave", question: "which goes first on the sheet?",
  alternatives: [{ key: "rec", label: "recommendation first", unblocks: "the sheet and its tests" }, { key: "order", label: "as asked" }],
  recommendation: "rec", delay_cost: "the sheet waits", deadline: null, fallback: "ship with the recommendation first", blocked_work: ["w2"],
  status: "delivered", answer_key: null, overdue: false, ...over,
});
const item = (over: Partial<WorkItem>): WorkItem => ({
  id: "w1", title: "pick the order", goal: "Pick the order.", status: "waiting", next_owner: "dave", waiting_on: "which goes first on the sheet?",
  due_at: null, safe_next: null, held: false, blocked_by: [], uncertain: null, updated_at: "2026-12-19T12:00:00Z", ...over,
});
const board = (over: Partial<ContinuityOverview> = {}): ContinuityOverview => ({ items: [], holds: [], rulings: [], ...over });

describe("a question on the scoreboard", () => {
  it("leads Waiting on You, once: the item that waits on it is not drawn again", () => {
    render(<WorkSection work={board({ questions: [q()], items: [item({}), item({ id: "w2", title: "write the tests", waiting_on: "the order" }), item({ id: "w3", title: "sign the plan", status: "ready", waiting_on: null })] })} onOpenQuestion={() => {}} />);
    const rows = [...document.querySelectorAll(".row")].map((r) => r.querySelector(".conn-name")?.textContent);
    expect(rows).toEqual(["Which Goes First on the Sheet?", "Sign the Plan"]);
    expect(document.querySelector(".sh2 .n")?.textContent).toBe("2");
    expect(screen.getByText(WORK_WORDS.asked("claude"))).toBeTruthy();
  });

  it("a tap opens it", () => {
    const open = vi.fn();
    render(<WorkSection work={board({ questions: [q()] })} onOpenQuestion={open} />);
    fireEvent.click(document.querySelector('[data-question="q1"]')!);
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: "q1" }));
  });

  it("a passed deadline is said in the warn colour, and never answers it", () => {
    render(<WorkSection work={board({ questions: [q({ overdue: true, deadline: "2026-01-01T00:00:00Z" })] })} />);
    expect(screen.getByText(WORK_WORDS.overdue).className).toContain("warn");
  });

  it("never shows the machinery: no status, no routing words", () => {
    render(<WorkSection work={board({ questions: [q()] })} />);
    expect(document.body.textContent).not.toMatch(/delivered|queued|seen|decision maker|blocked_work|dedupe/i);
  });
});

describe("the question sheet", () => {
  it("shows the exact alternatives, the recommendation, what each unblocks, the cost of waiting and the fallback", () => {
    render(<QuestionSheet question={q()} onAnswer={() => {}} onCancel={() => {}} />);
    expect(screen.getByText("Recommendation First")).toBeTruthy();
    expect(screen.getByText("As Asked")).toBeTruthy();
    expect(screen.getByText(QUESTION_WORDS.recommended).className).toContain("good");
    expect(screen.getByText(QUESTION_WORDS.unblocks("the sheet and its tests"))).toBeTruthy();
    expect(screen.getByText(QUESTION_WORDS.waiting("the sheet waits"))).toBeTruthy();
    expect(screen.getByText(QUESTION_WORDS.fallback("ship with the recommendation first"))).toBeTruthy();
  });

  it("nothing is answered until one is picked; then Answer sends that key and his words", () => {
    const answer = vi.fn();
    render(<QuestionSheet question={q()} onAnswer={answer} onCancel={() => {}} />);
    const save = screen.getByRole("button", { name: QUESTION_WORDS.answer });
    // The sheet's Save dims while nothing is picked, and a tap on it answers nothing.
    expect(save.className).toContain("dim");
    fireEvent.click(save);
    expect(answer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("As Asked"));
    expect(screen.getByLabelText("Picked")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Your words with the answer"), { target: { value: "keep it simple" } });
    fireEvent.click(screen.getByRole("button", { name: QUESTION_WORDS.answer }));
    expect(answer).toHaveBeenCalledWith("order", "keep it simple");
  });

  it("the receipt says what the answer set moving", () => {
    expect(answeredLine(0)).toBe("Answered");
    expect(answeredLine(1)).toBe("Answered · 1 Item Ready");
    expect(answeredLine(2)).toBe("Answered · 2 Items Ready");
  });
});
