// @vitest-environment jsdom
//
// TAPPING THE TAB YOU ARE ON (click-through audit 2026-09-29). "Five taps on
// the Brain tab did not navigate": Health is a screen inside the Brain tab, so
// from Health the Brain tab was already the active one and a tap on it did
// nothing until the app was reloaded. A second tap on the open tab now goes
// back to that tab's root, the way a native tab bar does.
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AppShell from "./AppShell";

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

// Every fold of the menu stands open, as if he left it so.
beforeEach(() => localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })));

describe("the way home is a new root", () => {
  it("from a screen inside Brain, the pill goes home, and Brain opens at its root again", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-active-tab-root"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    await visit("Brain");
    const door = await screen.findByText("What HAiGEN Knows", { selector: ".core-line-title" }, { timeout: 8000 });
    fireEvent.click(door);
    await waitFor(() => expect(screen.queryByText("What HAiGEN Knows", { selector: ".core-line-title" })).toBeNull(), { timeout: 8000 });
    // The app opens on the conversation, so the way back is to it (2026-12-22).
    expect(pill()?.textContent).toBe("Conversation");
    fireEvent.click(pill()!);
    await visit("Brain");
    await screen.findByText("What HAiGEN Knows", { selector: ".core-line-title" }, { timeout: 8000 });
  }, 40_000);

  it("where nothing jumped you, the way back says Conversation and goes there", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-home-pill"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    fireEvent.click(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 }));
    fireEvent.click(await screen.findByText("Full Day and Tasks", { selector: ".side-words" }, { timeout: 8000 }));
    await waitFor(() => expect(pill()?.textContent).toBe("Conversation"), { timeout: 8000 });
    fireEvent.click(pill()!);
    expect(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 })).toBeInTheDocument();
    expect(pill()).toBeNull();
  }, 40_000);

  // Alfred, 22 December 2026: "Add a Tasks entry to the main menu, with its own small icon like the others, opening the same All Tasks view."
  it("Full Day and Tasks is in the sidebar with its icon and opens Full Day", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-menu-tasks"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    fireEvent.click(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 }));
    const words = await waitFor(() => { const w = [...document.querySelectorAll(".side-line .side-words")].find((n) => n.textContent === "Full Day and Tasks"); expect(w).toBeTruthy(); return w!; }, { timeout: 8000 });
    for (const r of document.querySelectorAll('[aria-label="Your Doors"] .side-line')) expect(r.querySelector("svg, .side-edge"), r.textContent ?? "").not.toBeNull();
    fireEvent.click(words);
    expect(await screen.findByRole("heading", { level: 1, name: "Full Day" }, { timeout: 8000 })).toBeInTheDocument();
  }, 40_000);
});
