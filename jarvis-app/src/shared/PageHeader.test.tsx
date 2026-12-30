// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, act } from "@testing-library/react";
import PageHeader from "./PageHeader";

// SHARED-F-01 (2026-09-05). The scroll signal adds a hairline to the solid bar.
// The app scrolls .app-scroll inside .app-shell. Window.scrollY stays at zero,
// and a scroll event on an element does not bubble to window.
//
// jsdom has no layout, so scrollTop has to be planted the way useChipInView's
// test plants offsetWidth. What this holds is the WIRING, which is the whole
// bug: which box is listened to, and which box is read.

function Shell() {
  return (
    <div className="app-shell">
      <div className="app-scroll" style={{ overflowY: "auto" }}>
        <PageHeader title="Today" lead="What matters today." />
      </div>
    </div>
  );
}

const plant = (el: Element, top: number) =>
  Object.defineProperty(el, "scrollTop", { value: top, configurable: true });

describe("SHARED-F-01: the page bar hairline follows the box that actually scrolls", () => {
  it("adds the hairline when .app-scroll moves", () => {
    const { container } = render(<Shell />);
    const bar = container.querySelector(".pagebar")!;
    const scroller = container.querySelector(".app-scroll")!;
    expect(bar.className, "no hairline at rest").not.toMatch(/\bsolid\b/);

    plant(scroller, 120);
    act(() => { scroller.dispatchEvent(new Event("scroll")); });
    expect(bar.className, "hairline the moment the page moves").toMatch(/\bsolid\b/);
  });

  it("turns it back off when the page returns to the top", () => {
    const { container } = render(<Shell />);
    const bar = container.querySelector(".pagebar")!;
    const scroller = container.querySelector(".app-scroll")!;
    plant(scroller, 120);
    act(() => { scroller.dispatchEvent(new Event("scroll")); });
    expect(bar.className).toMatch(/\bsolid\b/);
    plant(scroller, 0);
    act(() => { scroller.dispatchEvent(new Event("scroll")); });
    expect(bar.className).not.toMatch(/\bsolid\b/);
  });

  // The bug, stated as a test: a window scroll event carries no information
  // about a box that scrolls itself, and this is what used to be listened for.
  it("a scroll on window alone does not add a hairline", () => {
    const { container } = render(<Shell />);
    const bar = container.querySelector(".pagebar")!;
    plant(container.querySelector(".app-scroll")!, 0);
    act(() => { window.dispatchEvent(new Event("scroll")); });
    expect(bar.className).not.toMatch(/\bsolid\b/);
  });

  // The fallback has to survive: a page whose document really is the scroller
  // (the preview harness, a test) still gets its hairline.
  it("falls back to window when nothing above the probe scrolls", () => {
    const { container } = render(<PageHeader title="Today" lead="What matters today." />);
    const bar = container.querySelector(".pagebar")!;
    const spy = Object.getOwnPropertyDescriptor(window, "scrollY");
    Object.defineProperty(window, "scrollY", { value: 200, configurable: true });
    act(() => { window.dispatchEvent(new Event("scroll")); });
    expect(bar.className).toMatch(/\bsolid\b/);
    if (spy) Object.defineProperty(window, "scrollY", spy);
  });
});
