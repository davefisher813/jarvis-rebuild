// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import ToolPanel from "./ToolPanel";
import { ProposalStore } from "./tools/proposals";

afterEach(cleanup);

// W15 (Alfred, 2026-12-19, under Dave's "Anything you can decide on, do it"): "keep both rows, reworded as proposal rights only.
// His rule stands that any calendar change takes the approval card unless he orders it himself in plain words, so the card must not
// claim a freedom the rule denies."
describe("the permissions card's calendar row", () => {
  it("is a proposal right that waits for his approval, never a freedom", () => {
    render(<ToolPanel store={new ProposalStore()} history={() => {}} close={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /^Ask Me/ })); // the tier; My Task Inbox says Ask Me at its right too
    expect(screen.getByText(/Propose Calendar Changes/).closest(".hg-freedom-grp")?.className).toContain("hg-freedom-ask");
    const row = screen.getByText("Propose Calendar Changes");
    expect(row.closest(".hg-freedom-acct")?.textContent).toContain("Always the approval card");
    expect(document.body.textContent).not.toMatch(/Any Calendar Change/);
  });
});
