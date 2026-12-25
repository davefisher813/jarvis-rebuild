// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import ProposedRow, { HeldProposalRow } from "./ProposedRow";
import { RowChipWordsContext } from "./rowChip";
import type { PlanBlock } from "../planDay";

// THE WHOLE DAY SHOWS WHERE A ROW LIVES (Dave 2026-10-18, "Unfreeze"): a proposed task on Home's day card says its area above the
// title and its project under it, as an event row does; one held in a block keeps the chip on its own line. No area marked, neither.
const block = (category: string): PlanBlock => ({ taskId: "t1", text: "Create Calder Invoice", category, start: "11:55", end: "12:40" });
const words = { event: () => null, task: (id: string) => (id === "t1" ? "Rebuild Calder App" : null) };

describe("proposed and held rows on the Whole Day", () => {
  it("a proposed task: its area above the title, its project under it", () => {
    const { container } = render(
      <RowChipWordsContext.Provider value={words}>
        <ProposedRow plain block={block("work")} open={false} onToggle={() => {}} onDuration={() => {}} onDrop={() => {}} />
      </RowChipWordsContext.Provider>,
    );
    expect(container.querySelector(".sched-body > .hg-edge-label")).toHaveTextContent("Work");
    expect(container.querySelector(".sched-body > .r-k .r-goal-t")).toHaveTextContent("Rebuild Calder App");
    expect(container.querySelector(".sched-cat")).toBeNull();
  });
  it("a task held in a block: the same line under its title", () => {
    const { container } = render(
      <RowChipWordsContext.Provider value={words}>
        <HeldProposalRow plain block={block("work")} onOpen={() => {}} />
      </RowChipWordsContext.Provider>,
    );
    expect(container.querySelector(".block-held-col .r-k .cat-chip")).toHaveTextContent("Work");
  });
  it("no area marked: no chip and no second line", () => {
    const { container } = render(<ProposedRow plain block={block("")} open={false} onToggle={() => {}} onDuration={() => {}} onDrop={() => {}} />);
    expect(container.querySelector(".r-k")).toBeNull();
  });
});
