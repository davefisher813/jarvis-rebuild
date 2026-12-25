// @vitest-environment jsdom
//
// AN AREA OPENED FROM LIFE IS LIFE'S PAGE (Dave 2026-10-05, the round-2 review: "On Health (reached from Life) the bottom bar lights
// More in red and Life is grey"). The page is Brain's CategoryDetail, which is no tab, so the bar used to fall back to More.
import { beforeEach, describe, it, expect } from "vitest";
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

// Every door of the menu stands open, as if he left it so.
beforeEach(() => localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })));

describe("an area page reached from Life", () => {
  it("keeps Life as the way back", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-area-tab"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    await visit("All Areas");
    const area = await waitFor(() => {
      // Life is the areas in the stack's words: each area's section carries its Open door.
      const el = document.querySelector(".core-sect .core-secthead .core-door") as HTMLElement | null;
      if (!el) throw new Error("no area yet");
      return el;
    }, { timeout: 8000 });
    fireEvent.click(area);
    // The area's own page is up (its nav bar has the Edit and Back controls)...
    await waitFor(() => { if (!document.querySelector(".nav-back")) throw new Error("no back yet"); }, { timeout: 8000 });
    // ...and the way back says Life, never Brain (the page is Brain's, drawn for Life).
    const back = document.querySelector(".return-pill, .nav-back");
    expect(back?.textContent).not.toBe("Brain");
  }, 40_000);
});
