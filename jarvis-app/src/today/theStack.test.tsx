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

  it("runs Needs You, then The Briefing, then While You Were Away", () => {
    const { heads: h } = heads();
    const i = ["Needs You", "The Briefing", "While You Were Away"].map((t) => h.indexOf(t));
    expect(i.every((n) => n >= 0), "all three bands are on the page: " + JSON.stringify(h)).toBe(true);
    expect(i[0]).toBeLessThan(i[1]!);
    expect(i[1]).toBeLessThan(i[2]!);
  });

  it("draws the TV guide between the first band and the last, so the strip runs through the Stack", () => {
    const { container } = heads();
    const html = container.innerHTML;
    const at = (needle: string) => html.indexOf(needle);
    expect(at("Needs You")).toBeLessThan(at("The Briefing"));
    expect(at("The Briefing")).toBeLessThan(at("While You Were Away"));
    // the guide's card (or its empty day) is the band's body, not a thing above Needs You
    const guide = container.querySelector(".sched-ticker, .empty-compact");
    expect(guide, "the day card is on the page").toBeTruthy();
    const pos = (el: Element) => html.indexOf(el.outerHTML.slice(0, 80));
    expect(pos(guide!)).toBeGreaterThan(at("The Briefing"));
    expect(pos(guide!)).toBeLessThan(at("While You Were Away"));
  });

  it("is not a chat page: the home holds no composer and no message list", () => {
    const { container } = heads();
    expect(container.querySelector("textarea, .msg-input, .chat-thread, .msg-list")).toBeNull();
  });

  it("says Nothing While You Were Away once, when nothing was handled", () => {
    const { container } = heads();
    expect(container.querySelectorAll(".away-empty")).toHaveLength(1);
    expect(container.querySelector(".away-empty")!.textContent).toBe("Nothing While You Were Away");
  });
});
