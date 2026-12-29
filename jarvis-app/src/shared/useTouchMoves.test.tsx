// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FormSheet } from "./FormSheet";
import { PULLED, useTouchMoves } from "./useTouchMoves";

const App = ({ children }: { children?: React.ReactNode }) => { useTouchMoves(true); return <>{children}</>; };
const drag = (el: Element, from: [number, number], to: [number, number]) => {
  const at = ([clientX, clientY]: [number, number]) => ({ clientX, clientY });
  fireEvent.touchStart(el, { touches: [at(from)] });
  fireEvent.touchMove(el, { touches: [at(to)], changedTouches: [at(to)] });
  fireEvent.touchEnd(el, { touches: [], changedTouches: [at(to)] });
};
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("a sheet is pulled down by its top", () => {
  const open = () => {
    const gone = vi.fn();
    render(<App><FormSheet title="New Task" onCancel={gone} onSave={() => {}}><input aria-label="Title" /></FormSheet></App>);
    return { gone, handle: document.querySelector(".sheet-handle")! };
  };
  it("closes on a real pull", () => { const { gone, handle } = open(); drag(handle, [190, 100], [190, 260]); expect(gone).toHaveBeenCalledTimes(1); });
  it("keeps a sheet that holds unsaved words", () => {
    const { gone, handle } = open();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Call Marco" } });
    drag(handle, [190, 100], [190, 400]);
    expect(gone).not.toHaveBeenCalled();
  });
  it("leaves the sheet's own scrolling alone", () => { const { gone } = open(); drag(screen.getByLabelText("Title"), [190, 300], [190, 600]); expect(gone).not.toHaveBeenCalled(); });
});

it("the menu is pushed back to the left, and scrolling it does not close it", () => {
  const close = vi.fn();
  render(<App><div className="side-scrim" onClick={close}><div onClick={(e) => e.stopPropagation()}>Notes</div></div></App>);
  drag(screen.getByText("Notes"), [200, 300], [190, 80]);
  expect(close).not.toHaveBeenCalled();
  drag(screen.getByText("Notes"), [200, 300], [60, 310]);
  expect(close).toHaveBeenCalledTimes(1);
});

describe("a swipe in from the left edge", () => {
  const boxes = () => vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  it("never sends an editing gesture Home, even from the first pixel", () => {
    boxes();
    const home = vi.fn();
    render(<App><header className="shell-bar"><div className="shell-back"><button onClick={home}>Home</button></div></header>
      <div className="chat-bar"><textarea aria-label="Draft" /><button>Send</button></div></App>);
    for (const el of [screen.getByLabelText("Draft"), screen.getByText("Send")]) drag(el, [1, 300], [230, 300]);
    expect(home).not.toHaveBeenCalled();
  });
  const page = (nested: boolean) => {
    const home = vi.fn(), back = vi.fn();
    render(<App><header className="shell-bar"><div className="shell-back"><button onClick={home}>Conversation</button></div></header><main className="app-scroll">{nested && <button className="nav-back" onClick={back}>Settings</button>}<p>Words</p></main></App>);
    return { home, back };
  };
  it("takes the page's own back first", () => { boxes(); const { home, back } = page(true); drag(screen.getByText("Words"), [6, 300], [160, 310]); expect(back).toHaveBeenCalledTimes(1); expect(home).not.toHaveBeenCalled(); });
  it("goes home where the page has no back", () => { boxes(); const { home } = page(false); drag(screen.getByText("Words"), [6, 300], [160, 310]); expect(home).toHaveBeenCalledTimes(1); });
  it("is not a scroll, a short nudge, or a swipe that starts on the page", () => {
    boxes(); const { home } = page(false); const p = screen.getByText("Words");
    drag(p, [6, 300], [90, 500]); drag(p, [6, 300], [40, 300]); drag(p, [120, 300], [300, 300]);
    expect(home).not.toHaveBeenCalled();
  });
});

describe("a page pulled down from its top", () => {
  const page = (extra?: React.ReactNode) => {
    const read = vi.fn();
    window.addEventListener(PULLED, read);
    render(<App>{extra}<main className="app-scroll"><p>Words</p></main></App>);
    return { read, words: screen.getByText("Words"), done: () => window.removeEventListener(PULLED, read) };
  };
  it("reads his things again, and says so", () => {
    const { read, words, done } = page();
    drag(words, [190, 200], [195, 340]);
    expect(read).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".pull-mark")!.textContent).toBe("Refreshing");
    done();
  });
  it("a short pull, a sideways one, a page part way down and Email's own do nothing", () => {
    const { read, words, done } = page();
    drag(words, [190, 200], [190, 250]); drag(words, [190, 200], [330, 320]);
    document.querySelector(".app-scroll")!.scrollTop = 40;
    drag(words, [190, 200], [190, 340]);
    document.querySelector(".app-scroll")!.scrollTop = 0;
    document.body.insertAdjacentHTML("beforeend", '<div class="email-pull"></div>');
    drag(words, [190, 200], [190, 340]);
    document.querySelector(".email-pull")!.remove();
    expect(read).not.toHaveBeenCalled();
    done();
  });
});
