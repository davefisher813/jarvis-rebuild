// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import TrainingHome from "./TrainingHome";
import TopBar from "../shell/TopBar";
import BackPill from "../shared/BackPill";

// A WORKOUT LEFT OPEN (31 December 2026, the walk of every workout page at 430 wide). Training went on offering Start with a workout paused,
// the way back to it was a small line, two backs stood one over the other, and the whole-workout page ended in a screen of nothing.
const src = (f: string) => readFileSync("src/gym/" + f, "utf8");

describe("a paused workout", () => {
  it("is the page's one filled button, and says what is in it", () => {
    const go = vi.fn();
    const { container } = render(<TrainingHome backLabel="Health" onBack={() => {}} title="Pull Day" lead="Four exercises." lifts={[]} more={[]} waiting="1 Set Logged" start={{ label: "Resume Pull Day", onStart: go }} />);
    expect([...container.querySelectorAll(".wl-btn.go")].map((b) => b.textContent)).toEqual(["Resume Pull Day"]);
    expect(container.querySelector(".gym-waiting")).toHaveTextContent("Paused1 Set Logged");
    fireEvent.click(screen.getByRole("button", { name: "Resume Pull Day" }));
    expect(go).toHaveBeenCalledOnce();
  });
  it("one back: a page drawn before the bar returns moves its own into it", () => {
    const App = ({ bar }: { bar: boolean }) => <><div>{bar && <TopBar waiting={0} onMenu={() => {}} onCapture={() => {}} back={<span />} />}</div><main><BackPill label="Health" onClick={() => {}} /></main></>;
    const { container, rerender } = render(<App bar={false} />);
    expect(container.querySelector("main .nav-back")).not.toBeNull();
    act(() => rerender(<App bar />));
    expect(container.querySelector("main .nav-back")).toBeNull();
    expect(container.querySelectorAll(".shell-back .nav-back")).toHaveLength(1);
    act(() => rerender(<App bar={false} />));
    expect(container.querySelectorAll("main .nav-back")).toHaveLength(1);
  });
  it("the bar at the foot is measured on the whole workout too, and every page counts for where the scroll is put back", () => {
    expect(src("SessionScreen.tsx")).toContain('useBarClearance("logbar", [planComplete, current.skipped, cond, whole])');
    expect(src("WholeWorkout.tsx")).toContain('<div className="logbar" ref={barRef}>');
    const flow = src("GymFlow.tsx"), depth = flow.slice(flow.indexOf("  usePushDepth("), flow.indexOf(");", flow.indexOf("  usePushDepth(")));
    for (const page of ["viewWorkout", "trainingSettings", "desk", "programOpen ? 1 : 0"]) expect(depth + flow.slice(flow.indexOf("const under ="), flow.indexOf("  usePushDepth(")), page).toContain(page);
  });
});
