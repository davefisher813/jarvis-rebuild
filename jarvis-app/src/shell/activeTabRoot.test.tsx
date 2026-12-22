// @vitest-environment jsdom
//
// TAPPING THE TAB YOU ARE ON (click-through audit 2026-09-29). "Five taps on
// the Brain tab did not navigate": Health is a screen inside the Brain tab, so
// from Health the Brain tab was already the active one and a tap on it did
// nothing until the app was reloaded. A second tap on the open tab now goes
// back to that tab's root, the way a native tab bar does.
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AppShell from "./AppShell";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};

// Remodel stage 7 (Alfred's audit item 26: "the tab bar goes"): the stack's menu sheet is the map, the return pill the way home.
const visit = async (label: string) => {
  fireEvent.click(await screen.findByRole("button", { name: "Menu" }, { timeout: 8000 }));
  const row = await waitFor(() => {
    const el = [...document.querySelectorAll(".sheet-scrim .row .conn-name")].find((n) => n.textContent === label) as HTMLElement | undefined;
    if (!el) throw new Error("no menu row " + label);
    return el;
  }, { timeout: 8000 });
  fireEvent.click(row);
};
const pill = () => document.querySelector(".return-pill") as HTMLElement | null;

describe("the way home is a new root", () => {
  it("from a screen inside Brain, the pill goes home, and Brain opens at its root again", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-active-tab-root"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    await visit("Brain");
    const door = await screen.findByText("What HAiGEN Knows", { selector: ".core-line-title" }, { timeout: 8000 });
    fireEvent.click(door);
    await waitFor(() => expect(screen.queryByText("What HAiGEN Knows", { selector: ".core-line-title" })).toBeNull(), { timeout: 8000 });
    // The jump came from the stack, and the stack is Home, every time (Alfred's live check, 2026-12-19).
    expect(pill()?.textContent).toBe("Home");
    fireEvent.click(pill()!);
    await visit("Brain");
    await screen.findByText("What HAiGEN Knows", { selector: ".core-line-title" }, { timeout: 8000 });
  }, 40_000);

  it("where nothing jumped you, the pill says Home and goes back to the stack", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-home-pill"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    fireEvent.click(await screen.findByText("See full day", undefined, { timeout: 8000 }));
    await waitFor(() => expect(pill()?.textContent).toBe("Home"), { timeout: 8000 });
    fireEvent.click(pill()!);
    expect(await screen.findByRole("button", { name: "Menu" }, { timeout: 8000 })).toBeInTheDocument();
    expect(pill()).toBeNull();
  }, 40_000);

  // Alfred, 22 December 2026: "Add a Tasks entry to the main menu, with its own small icon like the others, opening the same All Tasks view."
  it("Tasks is on the menu with its icon and opens Full Day", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-menu-tasks"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Menu" }, { timeout: 8000 }));
    const rows = await waitFor(() => { const r = [...document.querySelectorAll(".sheet-scrim .row")]; expect(r.length).toBeGreaterThan(6); return r; }, { timeout: 8000 });
    expect(rows[0]!.querySelector(".conn-name")).toHaveTextContent("Tasks");
    for (const r of rows) expect(r.querySelector(".core-line-glyph svg"), r.textContent ?? "").not.toBeNull();
    fireEvent.click(rows[0]!.querySelector(".conn-name")!);
    expect(await screen.findByRole("heading", { level: 1, name: "Full Day" }, { timeout: 8000 })).toBeInTheDocument();
  }, 40_000);
});
