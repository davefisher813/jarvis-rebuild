// @vitest-environment jsdom
import "@testing-library/jest-dom";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SwipeAway from "./SwipeAway";
import { isAway, noticesOver, putAway } from "./noticeAway";
import ToastHost from "./ToastHost";
import { hideToast, showToast } from "./toast";

// Dave, 22 December 2026: "Users should be able to swipe notifications away."
const swipe = (el: Element, by: number) => {
  fireEvent.touchStart(el, { touches: [{ clientX: 200, clientY: 100 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: 200 + by / 2, clientY: 101 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: 200 + by, clientY: 101 }] });
  fireEvent.touchEnd(el);
  act(() => { vi.advanceTimersByTime(400); });
};
const Banner = ({ sign = "one", onAct = () => {} }: { sign?: string; onAct?: () => void }) =>
  <SwipeAway id="test.mail" sign={sign} label="Mail Not Updating" role="alert"><button onClick={onAct}>Reconnect</button></SwipeAway>;

describe("a notice swipes away, and stays away", () => {
  beforeEach(() => { vi.useFakeTimers(); noticesOver(() => true); });

  it.each([-120, 120])("goes on a swipe of %i, and is still gone on another page and another visit to this one", (by) => {
    const acted = vi.fn();
    const first = render(<Banner onAct={acted} />);
    swipe(screen.getByRole("alert"), by);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(acted, "a swipe is never a yes").not.toHaveBeenCalled();
    first.rerender(<Banner />);
    first.unmount();
    render(<Banner />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("a short drag or a scroll leaves it where it was", () => {
    render(<Banner />);
    swipe(screen.getByRole("alert"), -40);
    expect(screen.getByRole("alert").style.transform).toBe("");
  });
  it("comes back when its condition changes, and when the trouble cleared and happened again", () => {
    const r = render(<Banner />);
    swipe(screen.getByRole("alert"), -120);
    r.rerender(<Banner sign="two" />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    swipe(screen.getByRole("alert"), -120);
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => noticesOver((id) => id === "test.mail"));
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
  it("goes from the keyboard and from the held menu too", () => {
    render(<Banner />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => noticesOver(() => true));
    fireEvent.contextMenu(screen.getByRole("alert"));
    fireEvent.click(document.querySelector(".xs-row") ?? screen.getAllByRole("button", { name: "Dismiss" }).at(-1)!);
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("a day later, with the trouble still there, it says so again", () => {
    render(<Banner />);
    swipe(screen.getByRole("alert"), -120);
    act(() => { vi.advanceTimersByTime(25 * 60 * 60_000); });
    cleanup();
    render(<Banner />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
  it.each(["swipe", "button"])("a slip is taken back: Undo puts the notice where it was (%s)", (how) => {
    render(<><Banner /><ToastHost /></>);
    if (how === "swipe") swipe(screen.getByRole("alert"), -120);
    else { fireEvent.click(screen.getByRole("button", { name: "Dismiss" })); act(() => { vi.advanceTimersByTime(400); }); }
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Notice Dismissed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    act(() => hideToast());
  });
  it("Undo knows only its own notice: another one put away since stays away", () => {
    putAway("test.other", "x");
    const back = putAway("test.mail", "one");
    putAway("test.third", "y");
    back();
    expect([isAway("test.mail", "one"), isAway("test.other", "x"), isAway("test.third", "y")]).toEqual([false, true, true]);
  });
  it("a notice with its own store gets Undo only when it can be set back", () => {
    const back = vi.fn();
    const r = render(<><SwipeAway id="own" label="Own" role="alert" onAway={() => {}} onBack={back}>Own</SwipeAway><ToastHost /></>);
    swipe(screen.getByRole("alert"), -120);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(back).toHaveBeenCalledTimes(1);
    r.rerender(<><SwipeAway id="own2" label="Own" role="alert" onAway={() => {}}>Own</SwipeAway><ToastHost /></>);
    swipe(screen.getByRole("alert"), -120);
    expect(screen.queryByText("Notice Dismissed")).toBeNull();
    act(() => hideToast());
  });
  it("a toast swipes away without running its Undo", () => {
    const undo = vi.fn();
    render(<ToastHost />);
    act(() => showToast({ message: "Task Deleted", actionLabel: "Undo", onAction: undo }));
    swipe(screen.getByRole("status"), 120);
    expect(screen.queryByText("Task Deleted")).toBeNull();
    expect(undo).not.toHaveBeenCalled();
    act(() => hideToast());
  });
});
