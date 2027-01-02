// @vitest-environment jsdom
//
// THE RETURN PILL NAMES THE SCREEN YOU CAME FROM (Dave 2026-10-05, the ship-blocker review: a project or goal opened from the
// Life tab wore a "Brain" pill). An area's page is Brain's screen drawn under a lit Life tab, so a jump made from it must carry
// the Life origin, never a Brain one.
import { beforeEach, describe, it, expect } from "vitest";
import { useEffect } from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useProjects, useCategories } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import { originPlace } from "./navOrigin";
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

describe("originPlace: where a jump returns to", () => {
  it("is the tab you are on", () => {
    expect(originPlace("today", false)).toBe("today");
    expect(originPlace("brain", false)).toBe("brain");
    expect(originPlace("life", false)).toBe("life");
  });
  it("is Life while Brain is only drawing an area page the Life tab opened", () => {
    expect(originPlace("brain", true)).toBe("life");
  });
  it("never rewrites another tab", () => {
    expect(originPlace("money", true)).toBe("money");
  });
});

// Files one project in the Work area, so the area page has a row to open.
function Seed() {
  const projects = useProjects();
  const cats = useCategories();
  useEffect(() => {
    let off = false;
    // The areas seed after first paint, so ask until Work is there, then file once.
    void (async () => {
      for (let i = 0; i < 60 && !off; i++) {
        const c = (await cats.list()).find((x) => x.data.name === "Work");
        if (c) { await projects.create({ title: "origin probe project", status: "active", category: c.id }); return; }
        await new Promise((r) => setTimeout(r, 100));
      }
    })();
    return () => { off = true; };
  }, [projects, cats]);
  return null;
}

describe("a project opened from an area reached from Life", () => {
  it("says Life on the return pill, never Brain", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-origin-label"><Seed /><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    await visit("All Areas");
    const area = await waitFor(() => {
      const sect = [...document.querySelectorAll(".core-sect")].find((a) => /Work/.test(a.querySelector(".core-h2")?.textContent ?? ""));
      const el = sect?.querySelector(".core-secthead .core-door") as HTMLElement | undefined;
      if (!el) throw new Error("no Work area yet");
      return el;
    }, { timeout: 8000 });
    fireEvent.click(area);
    await waitFor(() => { if (!document.querySelector(".nav-back")) throw new Error("no back yet"); }, { timeout: 8000 });
    const row = await waitFor(() => {
      const el = document.querySelector(".proj-row-ruled") as HTMLElement | null;
      if (!el) throw new Error("no project row yet");
      return el;
    }, { timeout: 8000 });
    fireEvent.click(row);
    const pill = await waitFor(() => {
      const el = document.querySelector(".nav-back");
      if (!el) throw new Error("no way back yet");
      return el;
    }, { timeout: 8000 });
    // The project's own back names the Life place, never Brain; the shell's bottom pill is the way Home (Alfred's live check,
    // 2026-12-19: "Every page gets the bottom back pill"). The place's word is the menu's, All Areas (E12, 28 December 2026).
    expect(pill.textContent).not.toBe("Brain");
    expect(pill.textContent).toBe("All Areas");
    expect(document.querySelector(".return-pill")?.textContent).toBe("Conversation");
  }, 40_000);
});
