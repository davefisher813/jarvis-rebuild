// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useBrowserBack } from "./useBrowserBack";
import { useSheetEscape } from "./useSheetEscape";
import { inBrowserTab } from "./viewport";

// jsdom gives no boxes, and "seen" asks for one.
const boxes = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
afterEach(() => { cleanup(); window.history.replaceState(null, ""); boxes.mockClear(); });

function App({ page, sheet, onPage, onSheet }: { page?: boolean; sheet?: boolean; onPage?: () => void; onSheet?: () => void }) {
  useBrowserBack(true); useSheetEscape();
  return <><div className="app-scroll">{page && <button className="nav-back" onClick={onPage}>Back</button>}</div>{sheet && <div className="sheet-scrim" onClick={onSheet}><div className="card">A Sheet</div></div>}<p>Here</p></>;
}
const back = () => { window.history.replaceState(null, ""); fireEvent.popState(window, { state: null }); };

describe("the browser's own Back", () => {
  it("lays one step at the first tap, never two", () => {
    render(<App />);
    const n = window.history.length;
    fireEvent.pointerDown(screen.getByText("Here"));
    fireEvent.pointerDown(screen.getByText("Here"));
    expect(window.history.length).toBe(n + 1);
  });
  it("goes back a page, and leaves a step for the next one", () => {
    const onPage = vi.fn();
    render(<App page onPage={onPage} />);
    back();
    expect(onPage).toHaveBeenCalledTimes(1);
    expect(window.history.state).toEqual({ haigen: "step" });
  });
  it("signed out, with no shell round the page, it is still the page's own back", () => {
    const onBack = vi.fn();
    function SignedOut() { useBrowserBack(true); return <div className="screen"><button className="nav-back" onClick={onBack}>Sign In</button></div>; }
    render(<SignedOut />);
    back();
    expect(onBack).toHaveBeenCalledTimes(1);
  });
  it("closes the sheet on top before it touches the page", () => {
    const onPage = vi.fn(), onSheet = vi.fn();
    render(<App page sheet onPage={onPage} onSheet={onSheet} />);
    back();
    expect(onSheet).toHaveBeenCalledTimes(1);
    expect(onPage).not.toHaveBeenCalled();
  });
  it("leaves from the conversation, where there is nothing to go back from", () => {
    const leave = vi.spyOn(window.history, "back").mockImplementation(() => {});
    render(<App />);
    back();
    expect(leave).toHaveBeenCalledTimes(1);
    leave.mockRestore();
  });
  it("is on in a tab even though the page carries window.Capacitor, and off in the native app", () => {
    const w = window as unknown as { Capacitor?: unknown };
    w.Capacitor = { isNativePlatform: () => false };
    expect(inBrowserTab()).toBe(true);
    w.Capacitor = { isNativePlatform: () => true };
    expect(inBrowserTab()).toBe(false);
    delete w.Capacitor;
  });
});
