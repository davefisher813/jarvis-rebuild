// @vitest-environment jsdom
// The second look at a line he was taken to comes a quarter of a second later, and he may have left the page by then. It looked all the same, and on GitHub it once looked after the
// test's own page was gone, which failed a run with every test green (2 January 2027).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { showFound } from "./foundLine";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ""; });
/** A page with one line on it, and how tall the line is now. */
function page(height = () => 40) {
  document.body.innerHTML = '<div class="app-scroll"><div data-mid="a">Practice</div></div>';
  const scroll = document.querySelector<HTMLElement>(".app-scroll")!, line = document.querySelector<HTMLElement>("[data-mid]")!;
  line.getBoundingClientRect = () => ({ top: 500, height: height() }) as DOMRect;
  scroll.getBoundingClientRect = () => ({ top: 0, height: 600 }) as DOMRect;
  return { scroll, find: vi.fn(() => document.querySelector<HTMLElement>("[data-mid]")), line };
}

describe("the second look", () => {
  it("is taken while he is on the page, and a line that grew is brought into sight again", () => {
    let tall = 40;
    const p = page(() => tall);
    showFound(p.find);
    expect(p.line.classList.contains("chat-row-found")).toBe(true);
    const at = p.scroll.scrollTop;
    tall = 200;
    vi.advanceTimersByTime(300);
    expect(p.scroll.scrollTop).toBeGreaterThan(at);
  });
  it("is not taken once he has left it", () => {
    const p = page();
    showFound(p.find);
    p.scroll.remove();
    vi.advanceTimersByTime(300);
    expect(p.find).toHaveBeenCalledTimes(1);
  });
});
