// @vitest-environment jsdom
// A LINE WITH A FINISH SWIPES RIGHT (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense."). The
// wrap-any-line row carries the same right swipe a task row has, for a line that names its finish, and stays as it was for one that does not.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import GymSwipeRow from "./GymSwipeRow";

afterEach(() => { cleanup(); vi.useRealTimers(); });
const swipe = (el: Element, dx: number, dy = 0) => {
  fireEvent.touchStart(el, { touches: [{ clientX: 120, clientY: 120 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: 120 + dx, clientY: 120 + dy }] });
  fireEvent.touchEnd(el);
};
const mover = () => document.querySelector(".swipe-row") as HTMLElement;

describe("GymSwipeRow with a finish", () => {
  it("a swipe right past half fires the finish once and the row is back where it was", () => {
    const run = vi.fn();
    render(<GymSwipeRow name="The Signed Form" complete={{ label: "Handled", run }}><button type="button">The Signed Form</button></GymSwipeRow>);
    expect(document.querySelector(".task-done-rail")).toHaveTextContent("Handled");
    expect(document.querySelector(".task-done-rail")).toHaveAttribute("aria-hidden", "true");
    swipe(mover(), 70);
    expect(run).toHaveBeenCalledTimes(1);
    expect(mover().style.transform).toBe("");
  });

  it("a short swipe, a swipe left and a scroll down do nothing", () => {
    const run = vi.fn();
    render(<GymSwipeRow name="The Signed Form" complete={{ label: "Handled", run }}><span>x</span></GymSwipeRow>);
    swipe(mover(), 30);
    swipe(mover(), -80);
    swipe(mover(), 20, 90);
    expect(run).not.toHaveBeenCalled();
    expect(mover().style.transform).toBe("");
  });

  it("a hold lists the same finish, so the swipe is never the only way", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    render(<GymSwipeRow name="The Signed Form" complete={{ label: "Handled", run }} menu={[{ label: "Open", onPick: () => {} }, { label: "Mark Handled", onPick: run }]}><span>x</span></GymSwipeRow>);
    fireEvent.mouseDown(mover());
    act(() => { vi.advanceTimersByTime(700); });
    fireEvent.click(screen.getByRole("button", { name: "Mark Handled" }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("a row that names no finish has no rail and cannot move right, as before", () => {
    const onDelete = vi.fn();
    render(<GymSwipeRow name="Leg Day" onDelete={onDelete}><span>x</span></GymSwipeRow>);
    expect(document.querySelector(".task-done-rail")).toBeNull();
    swipe(mover(), 80);
    expect(mover().style.transform).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Delete Leg Day" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
