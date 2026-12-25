// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import TodayPage from "./TodayPage";

// THE STACK (Dave 2026-12-18, relayed by Alfred): "build the chat-led home next ... the Stack: Needs You on top, then The Briefing,
// then While You Were Away, the Today TV guide strip running through it, and the conversation as the talk bar on every screen,
// not the whole page." He corrected the flattened chat-page reading on Nov 16 and again on Dec 18, so the home is NEVER a chat page.
// The three bands are the page's order; the guide is drawn between the first and the last.
const base: any = {
  greeting: "Good Morning", dateLong: "Friday, December 18", summary: { total: 0, done: 0, eventCount: 0, overdue: 0, billsDue: 0 },
  todayEvents: [], now: 0, nowLabel: "", tomorrowEvents: [], tasks: [], today: "2026-12-18", onToggleTask: () => {}, onOpenTask: () => {},
};

describe("the Stack: the home's order", () => {
  const heads = () => {
    const { container } = render(<TodayPage {...base} />);
    return { container, heads: [...container.querySelectorAll(".sh2 .t")].map((e) => e.textContent) };
  };

  // AMENDED (Dave, 23 December 2026, 12:41 AM: "Everything else lives in the side panel ... Empty sections do not render at all"). Full Day keeps what needs
  // him, his day and what was handled; The Briefing's goals, projects, health and money are on Needs You and nowhere twice.
  it("runs what is on his plate, then his day, and draws no empty band", () => {
    const { heads: h, container } = heads();
    expect(h.indexOf("On Your Plate")).toBeLessThan(h.indexOf("Your Day"));
    expect(h).toContain("Your Day");
    expect(h).not.toContain("The Briefing");
    expect(h).not.toContain("While You Were Away");
    expect(container.querySelector(".sched-ticker, .empty-compact"), "the day is on the page").toBeTruthy();
  });

  it("is not a chat page: the home holds no composer and no message list", () => {
    const { container } = heads();
    expect(container.querySelector("textarea, .msg-input, .chat-thread, .msg-list")).toBeNull();
  });
});
