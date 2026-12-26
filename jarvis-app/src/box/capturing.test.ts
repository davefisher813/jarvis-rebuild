import { describe, it, expect, beforeEach } from "vitest";
import { CAPTURE_TYPING_MS, captureLeft, endCapture, forgetCapture, isCapturing, noteCapture } from "./capturing";

// IS HE IN THE MIDDLE OF SAYING SOMETHING (Dave, 26 December 2026). The conversation holds its cards while this is true.
beforeEach(() => forgetCapture());

describe("capturing", () => {
  it("the microphone open holds for as long as it is open", () => {
    noteCapture("chat:a", { hearing: true, words: false });
    expect(captureLeft("chat:a", Date.now() + 10 * 60_000)).toBe(Infinity);
    expect(isCapturing("chat:a")).toBe(true);
  });
  it("words in the box hold for a while after the last key, and no longer", () => {
    noteCapture("chat:a", { hearing: false, words: true });
    const now = Date.now();
    expect(captureLeft("chat:a", now + 1000)).toBeGreaterThan(0);
    expect(captureLeft("chat:a", now + CAPTURE_TYPING_MS + 50)).toBe(0);
  });
  it("an empty box with the microphone closed holds nothing: what waited comes up the moment he sends", () => {
    noteCapture("chat:a", { hearing: true, words: true });
    noteCapture("chat:a", { hearing: false, words: false });
    expect(isCapturing("chat:a")).toBe(false);
  });
  it("one box does not hold another's cards, and a box that is gone holds nothing", () => {
    noteCapture("chat:a", { hearing: true, words: true });
    expect(isCapturing("chat:b")).toBe(false);
    endCapture("chat:a");
    expect(isCapturing("chat:a")).toBe(false);
    expect(isCapturing(null)).toBe(false);
  });
});
