// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import YourDay from "./YourDay";
import AppearancePage from "../settings/AppearancePage";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { TV_GUIDE_SCROLL_KEY, readTvGuideScroll, writeTvGuideScroll } from "./tvGuideOption";
import type { EventItem } from "../schedule/types";

// THE TV GUIDE SCROLL IS AN OPTION (Dave 2026-12-17, his write-in on the P1 wrap-up page, in his exact words: "I want the option to
// have a tv guide scroll"). On is the default and is the frozen guide untouched; off starts the same card still. Read above the
// frozen region, so laws/tvGuide.test.ts still holds the same hash. These pin the option itself.
const ev = (id: string, start: string): EventItem => ({ id, data: { title: id, date: "2026-05-20", start, category: "orgB" } });
const day = () => render(<YourDay events={[ev("a", "09:00")]} now="08:00" nowLabel="8:00" onSeeAll={() => {}} />);

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => 0 });
});
afterEach(() => localStorage.clear());

describe("TV Guide Scroll, the option", () => {
  it("is on for a phone that never chose: the guide moves, with its pause control and its hint", () => {
    expect(readTvGuideScroll()).toBe(true);
    const { container } = day();
    expect(container.querySelector(".sched-ticker")!.className).not.toContain("ticker-still");
    expect(container.querySelector(".ticker-toggle")!.getAttribute("aria-label")).toBe("Pause auto-scroll");
    expect(container.querySelector(".ticker-hint")).not.toBeNull();
  });

  it("off: the same card starts still, and its play button starts it for the visit only", () => {
    writeTvGuideScroll(false);
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY)).toBe("off");
    const { container } = day();
    expect(container.querySelector(".sched-ticker")!.className).toContain("ticker-still");
    expect(container.querySelector(".ticker-hint"), "a still card has no hint").toBeNull();
    const toggle = container.querySelector(".ticker-toggle") as HTMLElement;
    expect(toggle.getAttribute("aria-label")).toBe("Resume auto-scroll");
    fireEvent.click(toggle);
    expect(container.querySelector(".sched-ticker")!.className, "play starts it").not.toContain("ticker-still");
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY), "and writes nothing: the choice is the switch's alone").toBe("off");
  });

  it("a touch on the moving card pauses it for the visit and never writes the option (the 2026-09-22 lesson)", () => {
    const { container } = day();
    fireEvent.click(container.querySelector(".ticker-toggle") as HTMLElement);
    expect(container.querySelector(".sched-ticker")!.className).toContain("ticker-still");
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY)).toBeNull();
    expect(readTvGuideScroll()).toBe(true);
  });

  it("turning it back on removes the key, so the default is the absence of one", () => {
    writeTvGuideScroll(false);
    writeTvGuideScroll(true);
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY)).toBeNull();
    expect(readTvGuideScroll()).toBe(true);
  });

  it("Settings, Appearance, Today carries the switch, and it writes the device's choice", () => {
    render(<AppearanceProvider><AppearancePage onBack={() => {}} /></AppearanceProvider>);
    const sw = screen.getByRole("switch", { name: "TV Guide Scroll" });
    expect(sw).toHaveAttribute("aria-checked", "true");
    fireEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY)).toBe("off");
    fireEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "true");
    expect(localStorage.getItem(TV_GUIDE_SCROLL_KEY)).toBeNull();
  });
});
