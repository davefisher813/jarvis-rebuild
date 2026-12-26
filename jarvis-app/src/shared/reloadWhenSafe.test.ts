// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetReload, holdReload, reloadWhenSafe } from "./reloadWhenSafe";

describe("a new build waits for him", () => {
  beforeEach(() => { vi.useFakeTimers(); document.body.innerHTML = ""; forgetReload(); });
  afterEach(() => { forgetReload(); vi.useRealTimers(); document.body.innerHTML = ""; });

  it("reloads at once when nothing would be lost", () => {
    const reload = vi.fn();
    reloadWhenSafe(reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  const cases: [string, () => () => void][] = [
    ["words in the box", () => { document.body.innerHTML = "<textarea></textarea>"; const b = document.querySelector("textarea")!; b.value = "wait for Al"; return () => { b.value = ""; }; }],
    ["a box he has tapped into", () => { document.body.innerHTML = "<input type='text'>"; const b = document.querySelector("input")!; b.focus(); return () => b.blur(); }],
    ["a workout on the screen", () => { document.body.innerHTML = "<div class='screen screen-session'></div>"; return () => { document.body.innerHTML = ""; }; }],
    ["a sheet open", () => { document.body.innerHTML = "<div class='sheet-scrim'></div>"; return () => { document.body.innerHTML = ""; }; }],
    ["an answer on the way", () => { holdReload("chat", true); return () => holdReload("chat", false); }],
  ];
  it.each(cases)("waits for %s, then reloads once", (_name, start) => {
    const finish = start();
    const reload = vi.fn();
    reloadWhenSafe(reload); reloadWhenSafe(reload);
    vi.advanceTimersByTime(60 * 60_000);
    expect(reload).not.toHaveBeenCalled();
    finish();
    vi.advanceTimersByTime(60_000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("the Compose button on the mail list is not a letter being written", () => {
    document.body.innerHTML = "<button class='email-compose'></button>";
    const reload = vi.fn();
    reloadWhenSafe(reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("both of the app's own update reloads go through it", () => {
    const main = readFileSync("src/main.tsx", "utf8");
    expect(main.match(/reloadWhenSafe\(/g)?.length).toBe(2);
    // 26 December 2026: both use one maker, so the start note can say which it was. It holds the page's only reload, and nothing calls it bare.
    expect(main.match(/location\.reload\(\)/g)?.length).toBe(1);
    expect(main.match(/reloadWhenSafe\(reloadFor\("(worker|deploy)"\)\)/g)?.length).toBe(2);
    expect(main.match(/reloadFor\(/g)?.length).toBe(2);
  });
});
