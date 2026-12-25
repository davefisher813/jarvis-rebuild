// @vitest-environment jsdom
//
// A TOAST BELONGS TO THE SCREEN IT WAS RAISED ON (Dave 2026-10-05, "he opens the app and finds nothing"). A receipt such as
// "Moved Rent to Tomorrow" rode along into the next tab and sat over a page it had nothing to do with, Undo included.
// The shell calls dismissForNavigation when the tab (or Search, or Quick Capture) changes.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AppShell from "./AppShell";
import { showToast, resetToasts, TOAST_NAV_GRACE_MS } from "../shared/toast";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};

// Dave, 2026-12-22: "Everything else, every page and list and setting, lives in the pop-out sidebar and opens from there." The sidebar is
// the map; the way back to the conversation is at the top left of every place.
const visit = async (label: string) => {
  fireEvent.click(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 }));
  const row = await waitFor(() => {
    const el = [...document.querySelectorAll(".side-line .side-words")].find((n) => n.textContent === label) as HTMLElement | undefined;
    if (!el) throw new Error("no menu row " + label);
    return el;
  }, { timeout: 8000 });
  fireEvent.click(row);
};
const pill = () => document.querySelector(".return-pill") as HTMLElement | null;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

afterEach(() => resetToasts());

// Every fold of the menu stands open, as if he left it so.
beforeEach(() => localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })));

describe("a toast does not survive a change of screen", () => {
  it("is gone after a change of screen, but not if it was raised with the change", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-toast-nav"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 });

    // A receipt from Today, seen for a while, then the person goes to Brain.
    act(() => showToast({ message: "Moved Rent to Tomorrow", actionLabel: "Undo", onAction: () => {} }));
    // The host hears the store in an effect, so on a slow machine it draws a beat after the bar does (GitHub's run, 24 December 2026).
    expect(await screen.findByText("Moved Rent to Tomorrow")).toBeInTheDocument();
    await act(async () => { await wait(TOAST_NAV_GRACE_MS + 100); });
    await visit("Brain");
    await waitFor(() => expect(screen.queryByText("Moved Rent to Tomorrow")).toBeNull());

    // A toast raised in the same gesture as the change belongs to the screen being opened.
    await screen.findByText("What HAiGEN Knows", { selector: ".core-line-title" }, { timeout: 8000 });
    act(() => showToast({ message: "Opened Today" }));
    fireEvent.click(pill()!);
    await act(async () => { await wait(50); });
    expect(screen.getByText("Opened Today")).toBeInTheDocument();
  }, 40_000);
});
