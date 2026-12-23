// @vitest-environment jsdom
import "@testing-library/jest-dom";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SwipeAway from "./SwipeAway";
import { noticesOver } from "./noticeAway";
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
