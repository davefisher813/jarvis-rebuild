// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, act, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import NoticeCard from "./NoticeCard";
import { Facts } from "../messages/factsLine";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// THE DELETE SLOT (2026-08-26). Dave, off a real screenshot of a mail
// notice's swipe reveal: "I should be able to delete from here." Dismiss
// already lived on the swipe and only ever hid the CARD; the mail stayed in
// the inbox. onDelete is a third, genuinely destructive action, and unlike
// Dismiss/alt (which were always at most two, with one hardcoded
// "beside-dismiss" offset covering that one pairing) a mail notice can now
// carry all three at once. These tests prove the offsets are computed
// correctly for every combination, not just the one that shipped first.

const base = {
  icon: <span />,
  title: "A notice",
};

describe("NoticeCard: the delete slot", () => {
  it("renders no reveal buttons when nothing is passed", () => {
    const { container } = render(<NoticeCard {...base} />);
    expect(container.querySelector(".notice-delete")).toBeNull();
    expect(container.querySelector(".notice-dismiss")).toBeNull();
    expect(container.querySelector(".notice-alt")).toBeNull();
  });

  it("Delete alone sits flush at the edge (right: 0, via the CSS default)", () => {
    const { container } = render(<NoticeCard {...base} onDelete={() => {}} />);
    const del = container.querySelector(".notice-delete") as HTMLElement;
    expect(del).not.toBeNull();
    expect(del.style.right).toBe("");
  });

  it("Delete stays outermost (right: 0) even with Dismiss and alt both present", () => {
    const { container } = render(
      <NoticeCard
        {...base}
        onDelete={() => {}}
        onDismiss={() => {}}
        alt={{ label: "Snooze", onClick: () => {} }}
      />,
    );
    const del = container.querySelector(".notice-delete") as HTMLElement;
    const dismiss = container.querySelector(".notice-dismiss") as HTMLElement;
    const alt = container.querySelector(".notice-alt") as HTMLElement;
    expect([del, dismiss, alt].every(Boolean)).toBe(true);
    // Delete is checked first in the slot order, so it always claims 0
    // regardless of what else is present -- the one the MailSwipe reveal
    // itself uses for Delete, so a swipe reads the same everywhere.
    expect(del.style.right).toBe("");
    // Dismiss and alt take the next two 88px slots, in that order, and must
    // not collide with Delete or each other.
    const dismissRight = Number(dismiss.style.right.replace("px", ""));
    const altRight = Number(alt.style.right.replace("px", ""));
    expect(dismissRight).toBe(88);
    expect(altRight).toBe(176);
  });

  it("Dismiss and alt still find distinct slots with no Delete present (the old two-button case)", () => {
    const { container } = render(
      <NoticeCard {...base} onDismiss={() => {}} alt={{ label: "Snooze", onClick: () => {} }} />,
    );
    const dismiss = container.querySelector(".notice-dismiss") as HTMLElement;
    const alt = container.querySelector(".notice-alt") as HTMLElement;
    expect(dismiss.style.right).toBe("");
    expect(Number(alt.style.right.replace("px", ""))).toBe(88);
  });

  it("clicking Delete fires onDelete", () => {
    let fired = false;
    const { getByText } = render(<NoticeCard {...base} onDelete={() => { fired = true; }} />);
    getByText("Delete").click();
    expect(fired).toBe(true);
  });
});

// TODAY-F-23 (2026-09-05): every secondary action on Today lived behind a
// touch-only gesture, so on the web, with a mouse, or with a keyboard,
// Dismiss and Delete could not be reached at all.
// AMENDED (Dave 2026-10-05, locked: "Long press: the context menu (RowActionSheet), never the only way to anything"):
// the hold and the context-menu event used to slide the tray open (the controller's toggle). They open the row's MENU now,
// listing the same actions as the tray and the sheet, so a mouse or keyboard user still reaches every one of them, and the
// tray stays where the swipe and focus put it. The assertion is as strong as before: each door must reach Dismiss and Delete.
import { vi, afterEach } from "vitest";
import { fireEvent } from "@testing-library/react";

const rail = (container: HTMLElement) => (container.querySelector(".notice-card") as HTMLElement).style.transform;
const menu = () => Array.from(document.querySelectorAll(".action-sheet button, .sheet-actions-pair button")).map((b) => b.textContent);

describe("NoticeCard: the menu without a touchscreen", () => {
  afterEach(() => vi.useRealTimers());

  it("a right-click (or the iOS callout) opens the row's menu, not the tray", () => {
    const onDismiss = vi.fn();
    const { container } = render(<NoticeCard {...base} onDismiss={onDismiss} onDelete={() => {}} />);
    const card = container.querySelector(".notice-card")!;
    fireEvent.contextMenu(card);
    expect(menu()).toEqual(["Dismiss", "Delete", "Cancel"]);
    expect(document.querySelector(".action-sheet .destructive")!.textContent, "Delete is last and destructive").toBe("Delete");
    expect(rail(container), "the hold does not also slide the tray open").toBe("");
    fireEvent.click(screen.getByText("Dismiss", { selector: ".action-sheet button" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("a long press with the mouse opens it; a quick click does not", () => {
    vi.useFakeTimers();
    const { container } = render(<NoticeCard {...base} onDismiss={() => {}} />);
    const card = container.querySelector(".notice-card")!;
    fireEvent.mouseDown(card);
    fireEvent.mouseUp(card);
    act(() => { vi.advanceTimersByTime(600); });
    expect(document.querySelector(".sheet-scrim")).toBeNull();
    fireEvent.mouseDown(card);
    act(() => { vi.advanceTimersByTime(600); });
    // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins. M029, "Actions side by side": one act and Cancel share a line.
    expect(menu()).toEqual(["Cancel", "Dismiss"]);
    expect(rail(container)).toBe("");
  });

  it("a row's verbs lead its menu, in the tray's order, then Dismiss and Delete", () => {
    vi.useFakeTimers();
    const { container } = render(
      <NoticeCard {...base} form="row" action={{ label: "Plan", onClick: () => {} }} alt={{ label: "Later", onClick: () => {} }} onDismiss={() => {}} onDelete={() => {}} />,
    );
    fireEvent.touchStart(container.querySelector(".notice-card")!, { touches: [{ clientX: 10, clientY: 10 }] });
    act(() => { vi.advanceTimersByTime(600); });
    expect(menu()).toEqual(["Plan", "Later", "Dismiss", "Delete", "Cancel"]);
  });

  it("tabbing onto Dismiss opens the rail around it", () => {
    const { container, getByText } = render(<NoticeCard {...base} onDismiss={() => {}} />);
    fireEvent.focus(getByText("Dismiss"));
    expect(rail(container)).toBe("translateX(-88px)");
  });

  it("focus on the card's own action leaves the rail shut", () => {
    const { container, getByText } = render(
      <NoticeCard {...base} onDismiss={() => {}} action={{ label: "Plan", onClick: () => {} }} />,
    );
    fireEvent.focus(getByText("Plan"));
    expect(rail(container)).toBe("");
  });
});

// UP-CORE-14 (2026-09-05): hold an automated card and tune it. A card that
// does not name its producer is a thing the person did themselves and holds
// nothing; the write is the caller's, so this component still owns no
// services.
describe("holding an automated card (UP-CORE-14)", () => {
  const hold = (el: Element) => {
    fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: 10 }] });
    act(() => { vi.advanceTimersByTime(600); });
  };

  it("offers the three choices and hands the pick back", () => {
    vi.useFakeTimers();
    const onTune = vi.fn();
    render(<NoticeCard icon={<i />} title="Keep going" automation="momentum" onTune={onTune} />);
    hold(document.querySelector(".notice-card")!);
    expect(screen.getByText("More Like This")).toBeInTheDocument();
    expect(screen.getByText("Less of This")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Never"));
    expect(onTune).toHaveBeenCalledWith("never");
    vi.useRealTimers();
  });

  // 2026-10-04 (audit): the Learned Day card wrote a "more" rule nothing read.
  // A caller names the choices its producer can honour; the default is all
  // three, so Today's cards are unchanged.
  it("offers only the choices a card names, and all three by default", () => {
    vi.useFakeTimers();
    const onTune = vi.fn();
    const { unmount } = render(<NoticeCard icon={<i />} title="Tuesdays" automation="learned-day" onTune={onTune} tuneChoices={["less", "never"]} />);
    hold(document.querySelector(".notice-card")!);
    expect(screen.queryByText("More Like This")).toBeNull();
    expect(screen.getByText("Less of This")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Never"));
    expect(onTune).toHaveBeenCalledWith("never");
    unmount();
    render(<NoticeCard icon={<i />} title="Keep going" automation="momentum" onTune={onTune} />);
    hold(document.querySelector(".notice-card")!);
    expect(screen.getAllByRole("button").map((b) => b.textContent).filter((t) => ["More Like This", "Less of This", "Never"].includes(t ?? ""))).toEqual(["More Like This", "Less of This", "Never"]);
    vi.useRealTimers();
  });

  it("does nothing on a card that names no producer", () => {
    vi.useFakeTimers();
    render(<NoticeCard icon={<i />} title="Rent due" />);
    hold(document.querySelector(".notice-card")!);
    expect(screen.queryByText("Never")).toBeNull();
    vi.useRealTimers();
  });
});

// §AM (2026-09-26): a middle dot is drawn by .fact + .fact::before, never
// typed into a meta line, and each fact wears the key's ink for what it
// means. A string cannot say which of its parts is a count, a date or a due
// day, so NoticeCard does not guess by splitting one: a producer with more
// than one fact passes a <Facts> node with its tones, and a string renders
// whole as the line's one quiet run.
describe("the sub: one quiet run, or a facts line the producer tones (§AM)", () => {
  it("renders a string sub whole, as one run, never split into plain facts", () => {
    const { container } = render(<NoticeCard icon={<i />} title="A notice" sub="Left 5m ago" />);
    const meta = container.querySelector(".conn-meta")!;
    expect(meta.querySelector(".fact")).toBeNull();
    expect(meta.textContent).toBe("Left 5m ago");
  });

  it("renders a producer's <Facts> node as given, with the key's tones kept", () => {
    const { container } = render(
      <NoticeCard
        icon={<i />}
        title="A notice"
        sub={<Facts facts={[{ text: "Same category" }, { text: "15m", tone: "est" }]} />}
      />,
    );
    const meta = container.querySelector(".conn-meta")!;
    const facts = [...meta.querySelectorAll(".fact")].map((f) => [f.className, f.textContent]);
    expect(facts).toEqual([["fact", "Same category"], ["fact est", "15m"]]);
    expect(meta.textContent).not.toContain("·");
  });
});

// THE BRAIN SUGGESTION BANNER (audit 2026-09-29). Dismiss lived only on the
// swipe reveal, absolutely positioned UNDER the card at its right edge, which
// is where the capsule sits: the capsule's hit area covered it, so a tap
// (or a click by name) could never reach Dismiss. dismissButton puts a real
// 44px button in the row, beside the capsule, and drops the hidden duplicate.
describe("NoticeCard: dismissButton", () => {
  it("renders one visible Dismiss beside the action; each fires only its own handler", () => {
    let added = 0;
    let dismissed = 0;
    const { container } = render(
      <NoticeCard {...base} action={{ label: "Add", onClick: () => { added++; } }} onDismiss={() => { dismissed++; }} dismissButton />,
    );
    const x = screen.getByRole("button", { name: "Dismiss" });
    const add = screen.getByRole("button", { name: "Add" });
    // Siblings in one flex row: neither sits under the other.
    expect(x.parentElement).toBe(add.parentElement);
    expect(x.className).toContain("notice-x");
    // The hidden swipe-reveal duplicate is gone: exactly one Dismiss.
    expect(container.querySelector(".notice-dismiss")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Dismiss" })).toHaveLength(1);
    act(() => { x.click(); });
    expect([added, dismissed]).toEqual([0, 1]);
    act(() => { add.click(); });
    expect([added, dismissed]).toEqual([1, 1]);
  });

  it("without it, Dismiss stays the swipe reveal only (the Today stream is unchanged)", () => {
    const { container } = render(<NoticeCard {...base} action={{ label: "Add", onClick: () => {} }} onDismiss={() => {}} />);
    expect(container.querySelector(".notice-x")).toBeNull();
    expect(container.querySelector(".notice-dismiss")).not.toBeNull();
  });

  it("the stylesheet gives the visible Dismiss a 44px box of its own", () => {
    const css = readFileSync(resolve(__dirname, "../styles/components.css"), "utf8");
    const rule = css.match(/\.notice-x\s*\{[^}]*\}/)?.[0] ?? "";
    expect(rule).toMatch(/width:\s*var\(--tap-min\)/);
    expect(rule).toMatch(/height:\s*var\(--tap-min\)/);
    expect(rule).not.toMatch(/position:\s*absolute/);
  });
});

// THE TITLE AND ITS SUB READ AS TWO WORDS, NOT ONE (live audit, 2026-10-19): a Heads Up row whose title ends in a period and whose sub begins a new
// sentence read as "First Meaningful Line for the Preview check.Second Line of the Body." to anything that reads the markup as text (a screen reader,
// textContent, a copy). The two are flex items so the gap is drawn by CSS and the markup had no space between them.
describe("NoticeCard: the title and the sub are never glued", () => {
  for (const form of ["row", "card"] as const) {
    it(`${form} form: a space sits between the title and the sub`, () => {
      const { container } = render(<NoticeCard {...base} form={form} title="First Meaningful Line for the Preview check." sub="Second Line of the Body." />);
      const text = container.textContent ?? "";
      expect(text).toContain("check. Second Line");
      expect(text).not.toContain("check.Second");
    });
  }
  it("no sub, no stray space", () => {
    const { container } = render(<NoticeCard {...base} title="Only a title." />);
    expect(container.querySelector(".vrow-fact, .conn-name")?.parentElement?.textContent).toBe("Only a title.");
  });
});
