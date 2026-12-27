// @vitest-environment jsdom
// The launch screen hands over to a drawn screen (shared/splash.ts): it lifts when the first screen's code has arrived and had its frames,
// or at the limit, whichever is first, and never because that code failed to come.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissSplashAfter, FIRST_SCREEN_WAIT_MS } from "./splash";

const splash = () => document.getElementById("splash");
const lifted = () => splash()?.style.opacity === "0" || splash() === null;
beforeEach(() => { vi.useFakeTimers(); const el = document.createElement("div"); el.id = "splash"; document.body.appendChild(el); });
afterEach(() => { vi.useRealTimers(); splash()?.remove(); });

describe("the launch screen waits for the first screen", () => {
  it("stays while the first screen's code is still on its way", async () => {
    dismissSplashAfter(new Promise(() => { /* still downloading */ }));
    await vi.advanceTimersByTimeAsync(FIRST_SCREEN_WAIT_MS - 100);
    expect(lifted()).toBe(false);
  });

  it("lifts once that code is here and has had its frames", async () => {
    let here: () => void = () => {};
    dismissSplashAfter(new Promise<void>((yes) => { here = yes; }));
    await vi.advanceTimersByTimeAsync(300);
    expect(lifted()).toBe(false);
    here();
    await vi.advanceTimersByTimeAsync(100);
    expect(lifted()).toBe(true);
  });

  it("lifts at the limit when the code never comes, well inside the ten seconds", async () => {
    dismissSplashAfter(new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(FIRST_SCREEN_WAIT_MS + 10);
    expect(lifted()).toBe(true);
    expect(FIRST_SCREEN_WAIT_MS).toBeLessThanOrEqual(3000);
  });

  it("an effect torn down first lifts nothing", async () => {
    const undo = dismissSplashAfter(Promise.resolve());
    undo();
    await vi.advanceTimersByTimeAsync(FIRST_SCREEN_WAIT_MS + 500);
    expect(lifted()).toBe(false);
  });
});
