// @vitest-environment jsdom
// A TAP ON THE BAR'S OWN GROUND GOES TO THE TOP (the standard list, item 3). A tap on a control in the bar is that control's alone.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import TopBar from "./TopBar";

afterEach(cleanup);
const page = () => { const el = document.createElement("div"); el.className = "app-scroll"; el.scrollTo = vi.fn() as never; document.body.append(el); return el; };

describe("the top bar", () => {
  it("its blank ground sends the page to its top, on the conversation and on a place", () => {
    const el = page();
    const v = render(<TopBar waiting={0} onMenu={() => {}} onCapture={() => {}} onNew={() => {}} />);
    fireEvent.click(document.querySelector(".shell-bar")!);
    expect(el.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    v.unmount();
    render(<TopBar waiting={0} onMenu={() => {}} onCapture={() => {}} back={<button>Conversation</button>} title="Schedule" />);
    fireEvent.click(screen.getByText("Schedule"));
    expect(el.scrollTo).toHaveBeenCalledTimes(2);
    el.remove();
  });
  it("a tap on the menu, Quick Capture or the way back moves nothing", () => {
    const el = page(), menu = vi.fn();
    render(<TopBar waiting={2} onMenu={menu} onCapture={() => {}} back={<button>Conversation</button>} title="Schedule" />);
    fireEvent.click(screen.getByLabelText("Menu, 2 Waiting"));
    fireEvent.click(screen.getByLabelText("Quick Capture"));
    fireEvent.click(screen.getByText("Conversation"));
    expect(menu).toHaveBeenCalledTimes(1);
    expect(el.scrollTo).not.toHaveBeenCalled();
    el.remove();
  });
  it("a phone asked to keep still goes there without the glide", () => {
    const el = page(), was = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
    render(<TopBar waiting={0} onMenu={() => {}} onCapture={() => {}} onNew={() => {}} />);
    fireEvent.click(document.querySelector(".shell-bar")!);
    expect(el.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
    window.matchMedia = was; el.remove();
  });
});
