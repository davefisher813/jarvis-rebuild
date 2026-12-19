// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import WorkSection, { WORK_WORDS } from "./WorkSection";
import type { ContinuityOverview, WorkItem } from "./hubClient";

// THE AGENTS' SCOREBOARD ON THE AI HUB (Phase 1 of the agent layer, 2026-12-19). Dave's balance rule: the scoreboard, never the
// playbook. Astra's addition: an uncertainty is never buried.

const item = (over: Partial<WorkItem>): WorkItem => ({
  id: "w1", title: "apply the approved appearance", goal: "Apply the approved appearance across the app.", status: "in_progress",
  next_owner: "Alfred", waiting_on: null, due_at: null, safe_next: null, held: false, blocked_by: [], uncertain: null, updated_at: "2026-12-19T12:00:00Z",
  ...over,
});
const board = (over: Partial<ContinuityOverview> = {}): ContinuityOverview => ({ items: [], holds: [], rulings: [], ...over });

describe("the scoreboard", () => {
  it("draws nothing when there is nothing to say, or no records to read", () => {
    const { container, rerender } = render(<WorkSection work={null} />);
    expect(container.innerHTML).toBe("");
    rerender(<WorkSection work={board()} />);
    expect(container.innerHTML).toBe("");
  });

  it("puts what waits on Dave first, by its actual question, and tags the rest by who owns the next step", () => {
    render(<WorkSection work={board({ items: [
      item({ id: "a", title: "colour tests", next_owner: "dave", status: "waiting", waiting_on: "which tests win when the catalog disagrees?" }),
      item({ id: "b", title: "apply the look", next_owner: "Alfred" }),
    ] })} />);
    const heads = [...document.querySelectorAll(".sh2 .t")].map((e) => e.textContent);
    expect(heads).toEqual([WORK_WORDS.yours, WORK_WORDS.inHand]);
    expect(screen.getByText("Which Tests Win When the Catalog Disagrees?")).toBeTruthy();
    expect(document.querySelector('[data-work="b"] .facts')?.textContent).toBe("Alfred");
  });

  it("never buries an uncertainty: its own words, in the key colour", () => {
    render(<WorkSection work={board({ items: [item({ uncertain: "three tests still require older colours" })] })} />);
    const line = screen.getByText("Three Tests Still Require Older Colours");
    expect(line.className).toContain("warn");
  });

  it("shows a hold and whose words a ruling is, and never the machinery", () => {
    render(<WorkSection work={board({
      holds: [{ id: "h", work_item_id: null, work_title: null, scope: "email", words: "no sends this week", source_kind: "relayed", relayed_by: "Alfred", placed_at: "2026-12-19T12:00:00Z" }],
      rulings: [
        { id: "r1", scope: "remodel", title: "approval governs AI changes", words: "x", source_kind: "direct", source_ref: null, relayed_by: null, ruled_at: "2026-12-19T12:00:00Z", status: "active" },
        { id: "r2", scope: "remodel", title: "schedule hand edits save directly", words: "x", source_kind: "relayed", source_ref: null, relayed_by: "alfred", ruled_at: "2026-12-19T12:00:00Z", status: "active" },
      ],
    })} />);
    expect(screen.getByText("No Sends This Week")).toBeTruthy();
    expect(screen.getByText(WORK_WORDS.yourWords)).toBeTruthy();
    expect(screen.getByText("Relayed by Alfred")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/checkpoint|cursor|artifact|lease|revision/i);
  });
});
