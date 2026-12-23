// @vitest-environment jsdom
// WHILE YOU WERE AWAY, AS PROOF (the agent layer, Phase 4). Dave's balance rule names this band the first of the four places the
// agents show up: proof, never machinery. A piece of work someone else checked is one row in the band (what it was, who checked it),
// it opens the AI Hub, and with it on the page the band no longer says it is empty.
import { describe, it, expect, afterEach } from "vitest";
import { render, fireEvent, cleanup } from "@testing-library/react";
import TodayPage from "./TodayPage";

afterEach(cleanup);
const base: any = {
  greeting: "Good Morning", dateLong: "Friday, December 18", summary: { total: 0, done: 0, eventCount: 0, overdue: 0, billsDue: 0 },
  todayEvents: [], now: 0, nowLabel: "", tomorrowEvents: [], tasks: [], today: "2026-12-18", onToggleTask: () => {}, onOpenTask: () => {},
};

describe("verified work in While You Were Away", () => {
  it("is one row under the band's head, says who checked it, and opens the Hub", () => {
    let opened = 0;
    const { container } = render(<TodayPage {...base} verifiedWork={[{ id: "w1", title: "The agenda page", facts: ["Verified by Alfred"] }]} onOpenAgents={() => { opened += 1; }} />);
    const band = container.querySelector("[data-proof]")!;
    expect(band).toBeTruthy();
    const html = container.innerHTML;
    expect(html.indexOf("While You Were Away")).toBeLessThan(html.indexOf("data-proof"));
    expect(band.textContent).toContain("The Agenda Page");
    expect(band.textContent).toContain("Verified by Alfred");
    expect(container.textContent).toContain("While You Were Away");
    fireEvent.click(band.querySelector("button, [role=button]") ?? band.querySelector(".row, [class*=row]")!);
    expect(opened).toBe(1);
  });

  it("draws nothing when nothing was checked", () => {
    const { container } = render(<TodayPage {...base} verifiedWork={[]} />);
    expect(container.querySelector("[data-proof]")).toBeNull();
    expect(container.textContent).not.toContain("While You Were Away"); // an empty section is not drawn (Dave, 23 December 2026, 12:41 AM)
  });
});
