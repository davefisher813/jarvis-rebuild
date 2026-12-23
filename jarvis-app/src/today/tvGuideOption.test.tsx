// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import YourDay from "./YourDay";
import AppearancePage from "../settings/AppearancePage";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { TV_GUIDE_SCROLL_KEY, readTvGuideScroll, writeTvGuideScroll } from "./tvGuideOption";
import type { EventItem } from "../schedule/types";

// THE TV GUIDE SCROLL IS AN OPTION (Dave 2026-12-17: "I want the option to have a tv guide scroll"). Off is the default since 23 December 2026, 12:41 AM:
// "Your Day is plain lines in time order, no white card, no auto-scroll, nothing moving on its own." On is the frozen guide untouched.
const ev = (id: string, start: string): EventItem => ({ id, data: { title: "Practice", date: "2026-05-20", start, category: "orgB" } });
const day = () => render(<YourDay events={[ev("a", "09:00")]} now="08:00" nowLabel="8:00" onSeeAll={() => {}} />);

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => 0 });
});
afterEach(() => localStorage.clear());

describe("TV Guide Scroll, the option", () => {
  it("a phone that never chose gets plain lines in time order: no card, nothing moving, no control for moving it", () => {
    expect(readTvGuideScroll()).toBe(false);
    const { container } = day();
    expect(container.querySelector(".day-lines")!.textContent).toContain("Practice");
    expect(container.querySelector(".sched-ticker, .ticker-toggle, .ticker-hint")).toBeNull();
  });

  it("on: the frozen guide comes back, moving, with its pause control and its hint", () => {
    writeTvGuideScroll(true);
    const { container } = day();
    expect(container.querySelector(".sched-ticker")!.className).not.toContain("ticker-still");
    expect(container.querySelector(".ticker-toggle")!.getAttribute("aria-label")).toBe("Pause auto-scroll");
    expect(container.querySelector(".ticker-hint")).not.toBeNull();
  });

  it("a touch on the moving card pauses it for the visit and never writes the option (the 2026-09-22 lesson)", () => {
    writeTvGuideScroll(true);
    const { container } = day();
    fireEvent.click(container.querySelector(".ticker-toggle") as HTMLElement);
    expect(container.querySelector(".sched-ticker")!.className).toContain("ticker-still");
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY)).toBe("on");
  });

  it("Settings, Appearance, Today carries the switch, and it writes the device's choice", () => {
    render(<AppearanceProvider><AppearancePage onBack={() => {}} /></AppearanceProvider>);
    const sw = screen.getByRole("switch", { name: "TV Guide Scroll" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    fireEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "true");
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY)).toBe("on");
    fireEvent.click(sw);
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY), "off is the absence of the key").toBeNull();
  });
});
