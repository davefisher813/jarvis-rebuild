// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import BrainPage, { type BrainCategory } from "./BrainPage";

const CATS: BrainCategory[] = [
  { id: "c1", name: "Work", color: "blue", icon: "briefcase" },
  { id: "c2", name: "Family", color: "pink", icon: "heart" },
  { id: "c3", name: "Health", color: "green", icon: "dumbbell" },
];

describe("BrainPage", () => {
  // SPEC MOVED (Catalog V4, 2026-08-18): Brain is a headerless nav list.
  // LIFE_AREAS_TAB_HANDOFF (2026-09-16) retired the "Your Areas" boundary and
  // its category rows entirely: browsing an area moved to Life's Areas tab,
  // so Brain's own list is the eight static rows and nothing else, whether
  // or not the account has categories.
  it("renders the flat nav list, with no areas section at all", () => {
    render(<BrainPage onOpen={() => {}} categories={CATS} />);
    ["Who You Know", "How You Think", "How You Live"].forEach((t) =>
      expect(screen.queryByText(t)).not.toBeInTheDocument(),
    );
    // Setup was removed 2026-08-03: its rows were Settings wearing a Brain
    // costume, and both dead-ended in "coming soon" screens.
    expect(screen.queryByText("Setup")).not.toBeInTheDocument();
    // The Inner Circle / Adversarial rows were cut the same day: a list only
    // earns a row when a feature acts on membership, and neither did.
    expect(screen.queryByText("Inner Circle")).not.toBeInTheDocument();
    expect(screen.queryByText("Adversarial")).not.toBeInTheDocument();
    expect(screen.getByText("Contacts")).toBeInTheDocument();
    expect(screen.getByText("Your Routine")).toBeInTheDocument();
    // Brain no longer shows an areas section (LIFE_AREAS_TAB_HANDOFF): no
    // boundary head, and no category ever renders as a row here, categories
    // passed in or not.
    expect(screen.queryByText("Your Areas")).not.toBeInTheDocument();
    expect(screen.queryByText("Work")).not.toBeInTheDocument();
    expect(screen.queryByText("Family")).not.toBeInTheDocument();
  });

  // SUPERSEDED (the remodel's finish, Alfred 2026-12-19, on Dave's walk: the inside pages were the old app repainted). The Brain's
  // icon table is plain lines in the stack's language: the one ink, no glyph tile, no tone per row, no inline size.
  it("every destination is one plain line with its kind’s small icon (D5 B, signed 22 December 2026); no category discs", () => {
    const { container } = render(<BrainPage onOpen={() => {}} categories={CATS} />);
    const lines = [...container.querySelectorAll(".core-line .core-line-title")] as HTMLElement[];
    expect(lines.length).toBe(9); // Notes joined (stage 4)
    expect(container.querySelector(".lib-ico, .lib-disc")).toBeNull();
    expect(container.querySelectorAll(".core-line .core-line-glyph").length).toBe(9);
    expect(container.querySelector(".core-line-title[class*='cat-fg-'], .core-line-title [class*='cat-fg-']")).toBeNull();
    expect(lines.every((n) => n.getAttribute("style") === null)).toBe(true);
  });

  it("has no dead-end Setup rows (Onboarding/Backup live in Settings)", () => {
    const { container } = render(<BrainPage onOpen={() => {}} categories={CATS} />);
    expect(container.querySelectorAll(".core-line-facts").length).toBe(0);
    expect(screen.queryByText("Onboarding")).not.toBeInTheDocument();
    expect(screen.queryByText("Backup")).not.toBeInTheDocument();
  });

  it("fires onOpen for a static row", () => {
    const onOpen = vi.fn();
    render(<BrainPage onOpen={onOpen} categories={CATS} />);
    fireEvent.click(screen.getByText("Contacts"));
    expect(onOpen).toHaveBeenCalledWith("contacts", "Contacts");
  });
});
