// @vitest-environment jsdom
// THE HANDOVER LINE (Alfred's order of 26 December 2026: "one short handover when Dave opens the conversation, the thing that needs him
// first, single pop-ups only for what cannot wait"). Every line of how it behaves in the thread.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

const h = vi.hoisted(() => ({ waiting: 3 }));
vi.mock("../shell/useWaiting", () => ({ useWaiting: () => h.waiting }));
vi.mock("../data/NotesProvider", () => ({ useUserId: () => "u-hand" }));

import HandoverLine from "./HandoverLine";
import { dismissHandover, handed, handoverOn, owedToday, setHandover, setHandoverOn, type Handing } from "../deliver/handover";
import { resetToasts, subscribeToast } from "../shared/toast";
import { todayISO } from "../tasks/grouping";

const LEAD: Handing = { about: "task:1", sign: "Pay the Electrician", kind: "task", title: "pay the electrician", why: "2 Days Late", lane: "handover" };
const CLOCK: Handing = { about: "question:9", sign: "123", kind: "decision", title: "Which Venue for Saturday", why: "Answer by Dec 27", lane: "interrupt" };
const line = () => document.querySelector("[data-handover]");
// His newest own line: one from an hour ago (the saved thread), and one he says now.
const OLD = () => new Date(Date.now() - 3_600_000).toISOString(), NOW = (n = 1) => new Date(Date.now() + n * 1000).toISOString();
const draw = (p: Partial<{ hold: boolean; said: string | undefined; open: () => void }> = {}) => render(<HandoverLine hold={p.hold ?? false} said={"said" in p ? p.said : OLD()} open={p.open ?? (() => {})} />);

beforeEach(() => { localStorage.clear(); h.waiting = 3; act(() => setHandover(null)); });
afterEach(() => { cleanup(); resetToasts(); act(() => setHandover(null)); });

describe("one line when he opens the conversation", () => {
  it("says how many and the one to start with, in the conversation's own voice, with the name as the door", () => {
    const open = vi.fn();
    draw({ open });
    act(() => setHandover(LEAD));
    expect(line()).toHaveTextContent("Three things need you. Start with Pay the Electrician, 2 Days Late.");
    expect(line()!.className).toMatch(/email-note quiet/); // the one alert shape, never a bubble
    expect(line()!.querySelector(".chat-bubble")).toBeNull();
    expect(document.querySelectorAll("[data-handover]")).toHaveLength(1);
    fireEvent.click(screen.getByText("Pay the Electrician"));
    expect(open).toHaveBeenCalledTimes(1);
    expect(line()).toBeNull();
    expect(owedToday("u-hand", LEAD, todayISO())).toBe(false);
  });
  it("what an assistant flagged is called that, and then what it holds, so the sentence is one", () => {
    draw(); act(() => setHandover({ about: "raised", sign: "What Dot Flagged", kind: "assistant", title: "What Dot Flagged", why: "Call Mom, Pay the Ref and 1 More", holds: true, lane: "handover" }));
    expect(line()).toHaveTextContent("Three things need you. Start with What Dot Flagged: Call Mom, Pay the Ref and 1 More.");
  });
  it("one thing is said as one thing, with no 'start with'", () => {
    h.waiting = 1; draw(); act(() => setHandover(LEAD));
    expect(line()).toHaveTextContent("One thing needs you. Pay the Electrician, 2 Days Late.");
  });
  it("with nothing that needs him, nothing is drawn: no greeting and no all-clear", () => {
    draw();
    expect(line()).toBeNull();
    expect(document.body.textContent).toBe("");
  });
  it("is never drawn while he is talking or typing or a card is up, and comes up when he has stopped", () => {
    const old = OLD();
    const v = draw({ hold: true, said: old });
    act(() => setHandover(LEAD));
    expect(line()).toBeNull();
    v.rerender(<HandoverLine hold={false} said={old} open={() => {}} />);
    expect(line()).not.toBeNull();
    // Once drawn it stays put while he types: a line that left would move the page.
    v.rerender(<HandoverLine hold={true} said={old} open={() => {}} />);
    expect(line()).not.toBeNull();
  });
  it("leaves when he sends, and is not said again that day; a different lead is said at the next open", () => {
    const v = draw();
    act(() => setHandover(LEAD));
    v.rerender(<HandoverLine hold={false} said={NOW()} open={() => {}} />);
    expect(line()).toBeNull();
    v.unmount();
    draw();
    expect(line()).toBeNull();
    cleanup();
    act(() => setHandover({ ...LEAD, about: "task:2", sign: "Call the Bank", title: "Call the Bank" }));
    draw();
    expect(line()).toHaveTextContent("Call the Bank");
  });
  it("he sent before the list had answered: the open is over and nothing arrives late under his words", () => {
    const v = draw();
    v.rerender(<HandoverLine hold={false} said={NOW()} open={() => {}} />);
    act(() => setHandover(LEAD));
    expect(line()).toBeNull();
    expect(owedToday("u-hand", LEAD, todayISO())).toBe(true);
  });
  it("his saved thread arriving is not him sending: the line is said after the thread loads, and stays through an answer and a line from his other phone", () => {
    // Alfred's check on Dave's account, 27 December 2026: three loads and no line. The thread went from nothing to its whole history.
    const v = draw({ said: undefined });
    v.rerender(<HandoverLine hold={false} said={OLD()} open={() => {}} />);
    act(() => setHandover(LEAD));
    expect(line()).toHaveTextContent("Start with Pay the Electrician");
    // The list answered first, then the thread: the line that is up stays up and is still owed.
    cleanup(); localStorage.clear();
    const w = draw({ said: undefined });
    act(() => setHandover(LEAD));
    expect(line()).not.toBeNull();
    w.rerender(<HandoverLine hold={false} said={OLD()} open={() => {}} />);
    expect(line()).not.toBeNull();
    expect(owedToday("u-hand", LEAD, todayISO())).toBe(true);
    // Only his own line, said now, ends it.
    w.rerender(<HandoverLine hold={false} said={NOW()} open={() => {}} />);
    expect(line()).toBeNull();
    expect(owedToday("u-hand", LEAD, todayISO())).toBe(false);
  });
  it("swiped away, it is gone for the day and the thing itself is untouched", () => {
    draw(); act(() => setHandover(LEAD));
    vi.useFakeTimers();
    fireEvent.click(screen.getByText("Dismiss"));
    act(() => { vi.advanceTimersByTime(400); });
    vi.useRealTimers();
    expect(line()).toBeNull();
    expect(owedToday("u-hand", LEAD, todayISO())).toBe(false);
  });
  it("Undo brings the notice back after typing, without opening or answering it", () => {
    const open = vi.fn(), said = OLD(), view = draw({ open, said });
    act(() => setHandover(LEAD));
    const actions: Array<() => void> = [];
    const stop = subscribeToast(t => { if (t?.actionLabel === "Undo" && t.onAction) actions.push(t.onAction); });
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByText("Dismiss"));
      act(() => { vi.advanceTimersByTime(400); });
      view.rerender(<HandoverLine hold said={said} open={open} />);
      act(() => actions.at(-1)!());
      expect(line()).toBeNull();
      view.rerender(<HandoverLine hold={false} said={said} open={open} />);
      expect(line()).toHaveTextContent("Pay the Electrician");
      expect(open).not.toHaveBeenCalled();
    } finally { stop(); vi.useRealTimers(); }
  });
  it("a later read on Needs You wins over an older dismissal receipt", () => {
    const undo = dismissHandover("u-hand", LEAD, todayISO());
    handed("u-hand", LEAD, todayISO());
    expect(undo()).toBe(false);
    expect(owedToday("u-hand", LEAD, todayISO())).toBe(false);
  });
  it("the thing done while the line is up: the line goes with it", () => {
    draw(); act(() => setHandover(LEAD));
    act(() => setHandover(null));
    expect(line()).toBeNull();
  });
});

describe("his switch, and what cannot wait", () => {
  it("off, an open says nothing", () => {
    setHandoverOn("u-hand", false);
    draw(); act(() => setHandover(LEAD));
    expect(line()).toBeNull();
    expect(handoverOn("u-hand")).toBe(false);
  });
  it("a thing with a clock time that cannot wait is said at once, mid-visit and with the switch off, once, and still never over his typing", () => {
    setHandoverOn("u-hand", false);
    const v = draw();
    const sent = NOW();
    v.rerender(<HandoverLine hold={true} said={sent} open={() => {}} />);
    act(() => setHandover(CLOCK));
    expect(line()).toBeNull();
    v.rerender(<HandoverLine hold={false} said={sent} open={() => {}} />);
    expect(line()).toHaveTextContent("Start with Which Venue for Saturday, Answer by Dec 27.");
    expect(line()!.getAttribute("data-lane")).toBe("interrupt");
    v.rerender(<HandoverLine hold={false} said={NOW(2)} open={() => {}} />);
    expect(line()).toBeNull();
    act(() => setHandover({ ...CLOCK }));
    expect(line()).toBeNull();
  });
});
