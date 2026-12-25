// @vitest-environment jsdom
//
// THE FORM (Dave, 2026-12-22: "conversation first, one screen. The app opens on one huge chat screen. That screen is the app. Everything else,
// every page and list and setting, lives in the pop-out sidebar and opens from there."). Held on the real shell.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useChat } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AppShell from "./AppShell";
import { recentSearches } from "../search/recent";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};
beforeEach(() => localStorage.clear());
afterEach(cleanup);

let chat: ReturnType<typeof useChat>;
function Grab() { chat = useChat(); return null; }
const open = (user: string) => render(<AppearanceProvider><AuthProvider><NotesProvider userId={user}><Grab /><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
const atChat = () => waitFor(() => expect(document.querySelector("#chat-dock-host textarea")).not.toBeNull(), { timeout: 8000 });
const menu = async () => { fireEvent.click(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 })); return within(await screen.findByRole("dialog")); };

describe("the conversation is the app", () => {
  it("opens on the conversation alone: nothing stacked on it, the box is there once, and there is nothing to go back to", async () => {
    open("u-form-1");
    await atChat();
    // Dave, 23 December 2026, 12:41 AM: "Nothing stacked on top of it. No greeting dashboard, no Needs You block, no Your Day, no Briefing, no
    // Goals/Projects/Health sections, no While You Were Away on the opening screen. The conversation starts at the top."
    expect(document.querySelectorAll(".app-scroll h1, .app-scroll h2, .app-scroll .sh2, .app-scroll .core-hero")).toHaveLength(0);
    expect(document.querySelectorAll("#chat-dock-host textarea")).toHaveLength(1);
    expect(document.querySelector(".return-pill")).toBeNull();
    expect(screen.getByRole("button", { name: "New Chat" })).toBeInTheDocument();
  }, 40_000);

  it("every place, his areas, what is remembered and every setting are in the sidebar", async () => {
    open("u-form-2");
    const side = await menu();
    // The order is Dave's (24 December 2026: "And the order matters."), Agents first.
    const places = [...document.querySelectorAll('[aria-label="Your Places"] .side-words')].map((n) => n.textContent);
    expect(places.filter((l) => l !== "Training")).toEqual(["Agents", "Needs You", "Full Day", "Email", "Money", "Chat"]);
    for (const l of ["Agents", "Full Day", "Chat", "What HAiGEN Knows"]) fireEvent.click(side.getByRole("button", { name: "Unfold " + l }));
    for (const l of ["Memory", "About You"]) fireEvent.click(side.getByText(l));
    for (const l of ["The Room", "Assistants", "Reminders", "Schedule", "New Chat", "Brain", "All Areas", "Goals", "Projects", "Waiting On", "Notes", "Contacts", "Decisions", "Your Routine", "Life Philosophy", "How You Write", "Values", "Insights"]) {
      expect(side.getAllByText(l), l).toHaveLength(1);
    }
    // One door to the settings, the gear by his name; the search still finds each by name, and Quick Capture with them.
    expect(side.getByRole("button", { name: "Settings" })).toBeInTheDocument();
    for (const l of ["Quick Capture", "Account", "Appearance", "Connections", "AI Control", "AI Permissions", "Arrange Needs You", "Design Picks", "System and Backup"]) {
      expect(side.queryByText(l), l).toBeNull();
      fireEvent.change(side.getByRole("textbox"), { target: { value: l } });
      expect(side.getByText(l), l).toBeInTheDocument();
      fireEvent.change(side.getByRole("textbox"), { target: { value: "" } });
    }
    expect(screen.getByRole("button", { name: "Quick Capture", hidden: true }).closest(".shell-bar"), "in the bar, over nothing he types").not.toBeNull();
  }, 40_000);

  it("a place opens over it with no box of its own, and the way back returns", async () => {
    open("u-form-3");
    const side = await menu();
    fireEvent.click(side.getByRole("button", { name: "Unfold Full Day" }));
    fireEvent.click(side.getByText("Schedule"));
    const back = await screen.findByRole("button", { name: "Conversation" }, { timeout: 8000 });
    expect(document.querySelector("#chat-dock-host"), "never over a page that is still loading").not.toBeVisible();
    await waitFor(() => expect(document.querySelector("#chat-dock-host textarea")).toBeNull(), { timeout: 8000 });
    fireEvent.click(back);
    await atChat();
  }, 40_000);

  it("a hidden line leaves the list, is still found by the search, and what needs him cannot be hidden", async () => {
    open("u-form-4");
    const side = await menu();
    fireEvent.click(side.getByText("Arrange the Sidebar"));
    expect(side.queryByRole("button", { name: "Needs You in the Sidebar" })).toBeNull();
    fireEvent.click(side.getByRole("button", { name: "Email in the Sidebar" }));
    fireEvent.click(side.getByRole("button", { name: "Schedule as the Shortcut" }));
    fireEvent.click(side.getByText("Done Arranging"));
    expect(side.queryByText("Email")).toBeNull();
    fireEvent.click(side.getByRole("button", { name: "Unfold Full Day" }));
    expect(side.getAllByText("Schedule")).toHaveLength(2);
    fireEvent.change(side.getByRole("textbox"), { target: { value: "email" } });
    expect(side.getByText("Email")).toBeInTheDocument();
  }, 40_000);

  // The fold is Duet's on Dave's "You decide", 24 December 2026 (PICK-LEDGER.md). A page opens in one tap, folded or not.
  it("a page with others inside opens on its name, and unfolds, and stays unfolded, on the mark at its end", async () => {
    open("u-form-fold");
    const side = await menu();
    for (const l of ["The Room", "Schedule", "Reminders", "Brain", "Notes"]) expect(side.queryByText(l), l).toBeNull();
    fireEvent.click(side.getByRole("button", { name: "Unfold Full Day" }));
    fireEvent.click(side.getByText("Schedule"));
    fireEvent.click(await screen.findByRole("button", { name: "Conversation" }, { timeout: 8000 }));
    const again = await menu();
    expect(again.getByRole("button", { name: "Fold Full Day" })).toHaveAttribute("aria-expanded", "true");
    expect(again.queryByText("Brain")).toBeNull();
    const say = (value: string) => fireEvent.change(again.getByRole("textbox"), { target: { value } });
    for (const [q, l] of [["brain", "Brain"], ["room", "The Room"], ["new ch", "New Chat"], ["mail", "Email"], ["tasks", "Full Day"], ["main", "Chat"]] as const) { say(q); expect(again.getByText(l), q).toBeInTheDocument(); }
    say("");
    fireEvent.click(again.getByText("Agents"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("tab", { name: "Your Agents" }), "one tap from the menu to the Room").toHaveAttribute("aria-selected", "true");
  }, 40_000);

  it("a line he hides does not take the ones inside it along", async () => {
    open("u-form-hide");
    const side = await menu();
    fireEvent.click(side.getByText("Arrange the Sidebar"));
    fireEvent.click(side.getByRole("button", { name: "Full Day in the Sidebar" }));
    fireEvent.click(side.getByText("Done Arranging"));
    expect(side.queryByText("Full Day")).toBeNull();
    expect(side.getByText("Schedule")).toBeInTheDocument();
  }, 40_000);

  it("a separate chat keeps its own words, and none of them land in the main one", async () => {
    open("u-form-5");
    await atChat();
    await chat.in("t1").append({ role: "user", text: "Plan the garage" });
    const side = await menu();
    fireEvent.click(await side.findByText("Plan the garage"));
    expect((await screen.findAllByText("Plan the garage")).length).toBeGreaterThan(0);
    expect((await chat.in(null).list()).map((m) => m.data.text)).not.toContain("Plan the garage");
  }, 40_000);
});

describe("recent searches (the standard audit, item 49)", () => {
  it("a search he opened is offered next time, one tap runs it again, and another account sees none of it", async () => {
    localStorage.removeItem("jarvis.recent-searches");
    open("u-form-7");
    let side = await menu();
    const box = () => side.getByLabelText("Search Everything");
    fireEvent.focus(box());
    expect(side.queryByText("Recent Searches"), "nothing searched yet").toBeNull();
    fireEvent.change(box(), { target: { value: "dentist" } });
    fireEvent.click(await side.findByText(/Ask HAiGEN About/));
    side = await menu();
    expect(side.queryByText("Recent Searches"), "never before he reaches for the box").toBeNull();
    fireEvent.focus(box());
    fireEvent.click(side.getByText("dentist"));
    expect(box()).toHaveValue("dentist");
    expect(recentSearches("someone-else")).toEqual([]);
  }, 40_000);
});

describe("R1: deleting a chat keeps the record of what was done in it", () => {
  it("the words go, a plain receipt stays, and Undo material goes with the words", async () => {
    open("u-form-6");
    await atChat();
    const t = chat.in("t2");
    await t.append({ role: "user", text: "secret words" });
    await t.append({ role: "jarvis", text: "Added: Call Henry", provenance: { kind: "action", operation: { id: "r9", tool: "create_task", state: "saved" } } });
    await chat.deleteThread("t2");
    expect(await t.list()).toEqual([]);
    const kept = await chat.receipts();
    expect(kept.map((m) => m.data.text)).toEqual(["Task Added"]);
    expect(JSON.stringify(kept)).not.toMatch(/secret words|Henry/);
  }, 40_000);
});
