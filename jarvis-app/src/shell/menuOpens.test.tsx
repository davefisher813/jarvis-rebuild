// @vitest-environment jsdom
//
// EVERY LINE OF THE MAIN MENU OPENS ITS PAGE, AND THE MENU SAYS WHERE HE IS (Alfred's walk of the wide layout, 24 December 2026: "Training
// in the far-left rail doesn't open Training"). It did open, and the menu beside it went on lighting Brain, so it read as if the tap had
// done nothing. On a wide screen the menu stays beside the page, so this walks it line by line: the page's own name is on the screen, and
// the one line lit is the one he pressed.
import { describe, it, expect, afterAll, beforeAll, beforeEach } from "vitest";
import { render, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AppShell from "./AppShell";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};
const was = window.matchMedia;
beforeAll(() => { window.matchMedia = ((q: string) => ({ matches: /min-width: ?768/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null })) as never; });
afterAll(() => { window.matchMedia = was; });

/** The line, and what the page says when it is open: its own name, or the words only that page has. */
const PLACES: [string, RegExp][] = [
  ["Needs You", /^Needs You$/], ["Schedule", /^Schedule$/], ["Communications", /^Email$/], ["Finances", /^Finances$/],
  ["Reminders", /^Reminders$/], ["Training", /^(Training|No Program Yet)$/], ["AI Coach Chat", /Ask About Your Training/], ["Brain", /^Brain$/], ["Assistants", /^Assistants$/],
  ["The Room", /One Conversation|Connect an Agent/], ["Full Day and Tasks", /^Full Day$/], ["All Tasks", /^All Tasks$/], ["Waiting On", /^All Tasks$/], ["All Areas", /^(Areas|All Areas|Life)$/], ["Goals", /^Goals$/], ["Projects", /^Projects$/],
  ["Notes", /^Notes$/], ["Contacts", /^Contacts$/], ["Decisions", /^Decisions$/], ["What HAiGEN Knows", /What HAiGEN Knows/], ["Your Routine", /Your Routine/],
  ["Insights", /Insights/], ["Life Philosophy", /Life Philosophy/], ["How You Write", /How You Write/], ["Values", /Values/],
];
const line = (label: string) => [...document.querySelectorAll<HTMLElement>(".side-line")].find((l) => l.querySelector(".side-words")?.textContent === label);
const lit = () => [...document.querySelectorAll(".side-line[aria-current=page] .side-words")].map((n) => n.textContent);
/** The words of the page itself, never the menu's own. */
const page = () => [...document.querySelectorAll<HTMLElement>(".app-shell *")].filter((n) => !n.children.length && !n.closest(".side, .side-line, nav[aria-label='Menu']")).map((n) => n.textContent?.trim() ?? "");

// Every fold of the menu stands open, as if he left it so.
beforeEach(() => localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })));

describe("the main menu", () => {
  it("opens every page it names, and lights that line and no other", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-menu-opens"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    await waitFor(() => expect(line("Training"), "the menu has its areas, and Training with them").toBeTruthy(), { timeout: 8000 });
    for (const [label, says] of PLACES) {
      const l = line(label);
      expect(l, `${label} is in the menu`).toBeTruthy();
      fireEvent.click(l!);
      await waitFor(() => {
        expect(lit(), `${label} is the one line lit`).toEqual([label]);
        expect(page().some((t) => says.test(t)), `${label} opened its page: ${page().filter(Boolean).slice(0, 12).join(" | ")}`).toBe(true);
      }, { timeout: 8000 });
    }
  }, 120_000);

  // The standard list, item 4 (Duet, 23 December 2026): the page he is on, tapped again in the menu, goes to its top.
  it("the line of the page he is on sends that page to its top, and a line that opens another page does not", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-menu-top"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    await waitFor(() => expect(line("Schedule")).toBeTruthy(), { timeout: 8000 });
    const tops: unknown[] = [];
    const scroller = document.querySelector<HTMLElement>(".app-scroll")!;
    scroller.scrollTo = ((o: unknown) => { tops.push(o); }) as never;
    fireEvent.click(line("Schedule")!);
    await waitFor(() => expect(lit()).toEqual(["Schedule"]), { timeout: 8000 });
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const before = tops.filter((o) => (o as { top?: number })?.top === 0 && Object.keys(o as object).length === 1).length;
    fireEvent.click(line("Schedule")!);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
    expect(tops.filter((o) => (o as { top?: number })?.top === 0 && Object.keys(o as object).length === 1).length).toBe(before + 1);
  }, 60_000);

  // 25 December 2026, the visual critique: Contacts said Brain, Reminders said Full Day, Training said Health. He came from the menu.
  it("a page inside another place goes back to the conversation, and says so", async () => {
    render(<AppearanceProvider><AuthProvider><NotesProvider userId="u-menu-back"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
    await waitFor(() => expect(line("Training")).toBeTruthy(), { timeout: 8000 });
    const back = () => [...document.querySelectorAll(".shell-back .nav-back")].pop();
    for (const label of ["Contacts", "Decisions", "Reminders", "Training"]) {
      fireEvent.click(line(label)!);
      await waitFor(() => { expect(lit()).toEqual([label]); expect(back()?.textContent).toBe("Conversation"); }, { timeout: 8000 });
      fireEvent.click(back()!);
      await waitFor(() => expect(lit()).toEqual([]), { timeout: 8000 });
    }
  }, 60_000);
});
