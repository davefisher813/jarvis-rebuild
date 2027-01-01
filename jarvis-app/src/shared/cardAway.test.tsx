// @vitest-environment jsdom
import "@testing-library/jest-dom";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cardAway } from "./cardAway";
import ToastHost from "./ToastHost";
import { hideToast } from "./toast";
import { goQuiet, isQuiet, localQuietStore } from "./quietFor";
import { markOffered, OFFERED_KEY } from "../tasks/autoSweep";

const DAY = "2026-12-31", KEY = "test.cards", store = localQuietStore(KEY);
const undo = () => fireEvent.click(screen.getByRole("button", { name: "Undo" }));

describe("a card waved off by a slip comes back", () => {
  beforeEach(() => { localStorage.clear(); render(<ToastHost />); });
  afterEach(() => { act(() => hideToast()); cleanup(); });

  it("says it once, and Undo puts back the memory and the screen", () => {
    const back = vi.fn();
    act(() => cardAway(KEY, () => goQuiet("a", DAY, store), back));
    expect(screen.getByText("Dismissed")).toBeInTheDocument();
    expect(isQuiet("a", DAY, store)).toBe(true);
    undo();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(back).toHaveBeenCalledTimes(1);
  });
  it("leaves alone another card waved off since, and an older day of its own comes back as it was", () => {
    goQuiet("a", "2026-12-20", store);
    act(() => cardAway(KEY, () => goQuiet("a", DAY, store), () => {}));
    goQuiet("b", DAY, store);
    undo();
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ a: "2026-12-20", b: DAY });
  });
  it("the same for a card kept in a list", () => {
    markOffered("old", DAY);
    act(() => cardAway(OFFERED_KEY, () => markOffered("a", DAY), () => {}));
    markOffered("b", DAY);
    undo();
    expect(JSON.parse(localStorage.getItem(OFFERED_KEY)!)).toEqual([{ id: "old", day: DAY }, { id: "b", day: DAY }]);
  });
  it("one plain word written since is newer than the slip, and stands", () => {
    act(() => cardAway(KEY, () => localStorage.setItem(KEY, "2026-12"), () => {}));
    localStorage.setItem(KEY, "2027-01");
    undo();
    expect(localStorage.getItem(KEY)).toBe("2027-01");
  });
  it("a card away for this visit only writes nothing", () => {
    const back = vi.fn();
    act(() => cardAway(null, () => {}, back));
    undo();
    expect(back).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(0);
  });
});
