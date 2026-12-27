// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { LiveAnswer } from "./LiveAnswer";
import { setLivePace } from "./livePace";

// THE LINE AN ANSWER IS WRITTEN ON (line 19 of his list of 26 December 2026). It is handed judged sentences and only paces their words
// onto the page: these hold the pace, that Reduce Motion has none, and that the line looks like the saved answer it gives place to.

let frames: FrameRequestCallback[] = [];
/** Run the frame the page is waiting for. */
const frame = () => act(async () => { const run = frames; frames = []; run.forEach((f) => f(0)); });
const drawn = () => document.querySelector(".chat-text")?.textContent ?? "";

beforeEach(() => {
  frames = [];
  setLivePace(true);
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", (n: number) => { delete frames[n - 1]; });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); document.documentElement.removeAttribute("data-motion"); });

describe("the words of a released sentence", () => {
  it("come a word at a time, a frame apart, the first at once, and end as the whole sentence", async () => {
    render(<LiveAnswer text="The plumber is booked." />);
    expect(drawn()).toBe("The");
    const seen = [drawn()];
    for (let i = 0; i < 6 && drawn() !== "The plumber is booked."; i++) { await frame(); seen.push(drawn()); }
    expect(seen).toEqual(["The", "The plumber", "The plumber is", "The plumber is booked."]);
    // Each state starts with the one before it: words are only ever added.
    for (let i = 1; i < seen.length; i++) expect(seen[i]!.startsWith(seen[i - 1]!)).toBe(true);
  });

  it("a long wait is caught up quickly: more words to a frame when more are waiting", async () => {
    const long = Array.from({ length: 200 }, (_, i) => "word" + i).join(" ") + ".";
    render(<LiveAnswer text={long} />);
    await frame();
    expect(drawn().split(" ").length).toBeGreaterThan(5);
    let n = 0;
    while (drawn() !== long && n++ < 200) await frame();
    expect(drawn()).toBe(long);
    expect(n).toBeLessThan(90);
  });

  it("the next sentence carries on from the words already there", async () => {
    const page = render(<LiveAnswer text="He is busy." />);
    while (drawn() !== "He is busy.") await frame();
    page.rerender(<LiveAnswer text="He is busy. He will call." />);
    expect(drawn()).toBe("He is busy.");
    await frame();
    expect(drawn()).toBe("He is busy. He");
  });

  it("words taken back go at once, and nothing is drawn for no words", async () => {
    const page = render(<LiveAnswer text="Let me check." />);
    await frame();
    page.rerender(<LiveAnswer text="" />);
    expect(document.querySelector(".chat-row")).toBeNull();
  });

  it("never stops inside a pair of bold marks, so the stars are never read", async () => {
    render(<LiveAnswer text="The **next step** is his." />);
    const seen = [drawn()];
    for (let i = 0; i < 8 && drawn() !== "The next step is his."; i++) { await frame(); seen.push(drawn()); }
    for (const s of seen) expect(s).not.toContain("*");
    expect(seen.at(-1)).toBe("The next step is his.");
    expect(document.querySelector(".chat-text strong")?.textContent).toBe("next step");
  });
});

describe("Reduce Motion", () => {
  it("words still arrive, a sentence at a time, with no pacing", async () => {
    document.documentElement.setAttribute("data-motion", "reduce");
    const page = render(<LiveAnswer text="The plumber is booked." />);
    expect(drawn()).toBe("The plumber is booked.");
    expect(frames.filter(Boolean)).toHaveLength(0);
    page.rerender(<LiveAnswer text="The plumber is booked. He comes Friday." />);
    expect(drawn()).toBe("The plumber is booked. He comes Friday.");
  });
});

describe("the line itself", () => {
  it("wears the saved answer's own classes, so the swap moves nothing, and says it is still being written", () => {
    setLivePace(false);
    render(<LiveAnswer text="The plumber is booked." />);
    const row = document.querySelector(".chat-row")!;
    expect(row.className).toBe("chat-row chat-row-jarvis");
    expect(row.getAttribute("aria-busy")).toBe("true");
    expect(row.querySelector(".chat-bubble.chat-jarvis > .chat-text")).not.toBeNull();
  });

  it("an answer that outgrows most of the page is no longer followed down: its first line stays where he is reading", () => {
    setLivePace(false);
    const foot = { current: true };
    const page = render(<div className="app-scroll"><LiveAnswer text="Short." foot={foot} /></div>);
    const scroll = document.querySelector<HTMLElement>(".app-scroll")!;
    Object.defineProperty(scroll, "clientHeight", { configurable: true, get: () => 600 });
    let tall = 200;
    const was = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get() { return (this as HTMLElement).classList.contains("chat-row") ? tall : 0; } });
    try {
      page.rerender(<div className="app-scroll"><LiveAnswer text="Short. Still short." foot={foot} /></div>);
      expect(foot.current).toBe(true);
      tall = 500;
      page.rerender(<div className="app-scroll"><LiveAnswer text="Short. Still short. Now long." foot={foot} /></div>);
      expect(foot.current).toBe(false);
    } finally {
      if (was) Object.defineProperty(HTMLElement.prototype, "offsetHeight", was);
    }
  });
});
