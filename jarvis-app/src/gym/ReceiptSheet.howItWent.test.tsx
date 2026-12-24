// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import ReceiptSheet from "./ReceiptSheet";
import type { Receipt } from "./prs";
import { capsulesInCards } from "../laws/catalogCheck";

// WORKOUT LOGGING BELONGS WITH THE WORKOUT (Dave 2026-09-10: "how hard it was,
// where it hurts, anything related to an actual workout should go where people
// are logging their workout data. It makes no sense for someone to open up a
// workout, log it in one section, and then log the intensity of it on the home
// page. That's not it").
//
// Both were tiles on the health home page, beside bedtime and bodyweight,
// which put a fact about ONE session in the place a person writes down facts
// about their day. The receipt is the moment they actually know the answer.

const receipt: Receipt = {
  minutes: 37, exercises: 7, volume: 12400, volumeUnit: "lb",
  otherSets: 0, prs: [], doneNames: [], goalHits: [],
};

describe("ReceiptSheet: How It Went", () => {
  it("offers the rater and the body map, and closes itself on the way to each", () => {
    const onDone = vi.fn();
    const onRateSession = vi.fn();
    const onLogSoreSpot = vi.fn();
    render(
      <ReceiptSheet dayName="Pull Day 1" receipt={receipt} workouts={[]}
        onDone={onDone} onRateSession={onRateSession} onLogSoreSpot={onLogSoreSpot} />,
    );
    expect(screen.getByText("How It Went")).toBeInTheDocument();
    // AMENDED 24 December 2026 (the workout redesign, Dave: "a new design"): each says that it saves on the way.
    fireEvent.click(screen.getByText("Save and Rate It"));
    // Each opens a full screen, so the sheet has to be out of the way first.
    expect(onDone).toHaveBeenCalled();
    expect(onRateSession).toHaveBeenCalled();
    fireEvent.click(screen.getByText("Save and Say What Hurts"));
    expect(onLogSoreSpot).toHaveBeenCalled();
  });

  it("says nothing about either when the caller has no health module to open", () => {
    render(<ReceiptSheet dayName="Pull Day 1" receipt={receipt} workouts={[]} onDone={() => {}} />);
    expect(screen.queryByText("How It Went")).not.toBeInTheDocument();
    expect(screen.queryByText("Save and Rate It")).not.toBeInTheDocument();
  });

  // CLEAN ROWS (Dave 2026-10-05, locked: no pill in a row). Rate It and Something Hurts were capsule rows, and the goal's
  // Mark Done a capsule on its row; they are rows now, doors with a chevron, and the goal's tap is its close-out.
  it("draws no capsule in any card: How It Went is two door rows, and a goal hit closes on the row's own tap", () => {
    const onAchieveGoal = vi.fn();
    const withGoal: Receipt = { ...receipt, goalHits: [{ id: "g1", title: "Bench 225", line: "Hit 225 lb" }] };
    render(
      <ReceiptSheet dayName="Pull Day 1" receipt={withGoal} workouts={[]} onDone={() => {}} onAchieveGoal={onAchieveGoal}
        onRateSession={() => {}} onLogSoreSpot={() => {}} />,
    );
    expect(capsulesInCards(document.body)).toEqual([]);
    expect(screen.getByRole("button", { name: /^Save and Rate It/ })).toHaveClass("core-line");
    const goal = screen.getByRole("button", { name: "Mark Done: Bench 225" });
    expect(goal.querySelector(".pill-act")).toBeNull();
    fireEvent.click(goal);
    expect(onAchieveGoal).toHaveBeenCalledWith("g1");
    // Once taken, the row says so quietly and is no longer a control.
    expect(screen.queryByRole("button", { name: "Mark Done: Bench 225" })).toBeNull();
  });
});
