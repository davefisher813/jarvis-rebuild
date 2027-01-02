// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { BigNumbers, bringUp, Field, type NumKey } from "./LiveParts";
import { trackVisualViewport } from "../shared/viewport";

// THE PAD HID HIS NUMBER (1 January 2027, mid-workout on Incline Bench: the keys filled the screen and he could not see what he was typing).
const box = (top: number, bottom: number) => () => ({ top, bottom, height: bottom - top, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
const parts = [{ key: "w" as NumKey, label: "Set 1 Weight", unit: "lb" }, { key: "r" as NumKey, label: "Set 1 Reps" }];
afterEach(() => { cleanup(); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

describe("the number he is typing stays on the screen", () => {
  it("the phone is never given a field to type into, and a keyboard that is plugged in still types", () => {
    const keys: string[] = [], enter = vi.fn(), open = vi.fn();
    const Big = () => { const [on, setOn] = useState<NumKey | null>(null); return <BigNumbers parts={parts} values={{ w: "135", r: "8" }} on={on} onOpen={(k) => { setOn(k); open(k); }} onChange={() => {}} onKey={(k) => keys.push(k)} onEnter={enter} onLeave={() => {}} />; };
    render(<Big />);
    const w = screen.getByLabelText<HTMLInputElement>("Set 1 Weight");
    for (const f of [w, screen.getByLabelText<HTMLInputElement>("Set 1 Reps")]) { expect(f.readOnly).toBe(true); expect(f).toHaveAttribute("inputmode", "none"); }
    fireEvent.click(w);
    expect(w).toHaveFocus();
    expect(open).toHaveBeenCalledWith("w");
    for (const key of ["1", "4", ".", ",", "Backspace", "a", "Tab"]) fireEvent.keyDown(w, { key });
    fireEvent.keyDown(w, { key: "1", metaKey: true });
    expect(keys).toEqual(["1", "4", ".", ".", "del"]);
    fireEvent.keyDown(w, { key: "Enter" });
    expect(enter).toHaveBeenCalledOnce();
  });

  const page = (o: { nav: number; field: [number, number]; num: [number, number]; dock: number }) => {
    document.body.innerHTML = '<div class="app-scroll"><div class="wl-page"><div class="nav-bar"></div><section class="wl-field"><div class="wl-big"></div></section><div class="logbar"></div></div></div>';
    const q = (s: string) => document.querySelector<HTMLElement>(s)!;
    q(".nav-bar").getBoundingClientRect = box(0, o.nav); q(".wl-field").getBoundingClientRect = box(...o.field); q(".wl-big").getBoundingClientRect = box(...o.num); q(".logbar").getBoundingClientRect = box(o.dock, 932);
    bringUp(q(".wl-field"));
    return q(".app-scroll").scrollTop;
  };
  it("the whole set comes clear of the pad where it fits", () => {
    expect(page({ nav: 166, field: [457, 645], num: [515, 613], dock: 573 })).toBe(84);
    expect(page({ nav: 166, field: [300, 488], num: [358, 456], dock: 573 }), "nothing moves that is already clear").toBe(0);
  });
  it("where it does not fit, the number does", () => {
    const moved = page({ nav: 166, field: [381, 569], num: [439, 537], dock: 326 });
    expect(537 - moved).toBeLessThanOrEqual(326);
    expect(439 - moved).toBeGreaterThanOrEqual(166);
  });

  it("looked at again when the pad changes size, not only when it opens", () => {
    let fire = () => {};
    const seen: Element[] = [];
    vi.stubGlobal("ResizeObserver", class { constructor(f: () => void) { fire = f; } observe(e: Element) { seen.push(e); } disconnect() {} });
    const { container } = render(<div className="app-scroll"><div className="wl-page"><Field title="Set 6" state="Typing"><div className="wl-big" /></Field><div className="wl-foot" /><div className="logbar" /></div></div>);
    const q = (s: string) => container.querySelector<HTMLElement>(s)!;
    expect(seen).toEqual(expect.arrayContaining([q(".logbar"), q(".wl-foot")]));
    q(".wl-field").getBoundingClientRect = box(457, 645); q(".wl-big").getBoundingClientRect = box(515, 613); q(".logbar").getBoundingClientRect = box(573, 932);
    act(() => fire());
    expect(q(".app-scroll").scrollTop).toBe(84);
  });

  it("a keyboard that left without saying so does not lift the pad", () => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight - 335, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", vv); vi.stubGlobal("requestAnimationFrame", (f: () => void) => { f(); return 1; });
    document.body.innerHTML = '<input id="mine" readonly><input id="theirs">';
    const stop = trackVisualViewport();
    const at = (id: string) => { act(() => { document.getElementById(id)!.focus(); vv.dispatchEvent(new Event("resize")); }); return document.documentElement.style.getPropertyValue("--vv-h"); };
    expect(at("mine")).toBe(`${window.innerHeight}px`);
    expect(at("theirs")).toBe(`${window.innerHeight - 335}px`);
    stop();
  });

  it("the live page's numbers type through the pad's own keys, and the pad gives way when the phone's keys are up too", () => {
    expect(readFileSync("src/gym/SessionScreen.tsx", "utf8")).toContain("onKey={typeKey}");
    expect(readFileSync("src/styles/liveLog.css", "utf8")).toMatch(/html\.kb-up \.wl-keys button, html\.kb-up \.wl-pad \.wl-btn \{ min-height: 44px; \}/);
  });
});
