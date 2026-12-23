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

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};
beforeEach(() => localStorage.clear());
afterEach(cleanup);

let chat: ReturnType<typeof useChat>;
function Grab() { chat = useChat(); return null; }
const open = (user: string) => render(<AppearanceProvider><AuthProvider><NotesProvider userId={user}><Grab /><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
const menu = async () => { fireEvent.click(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 })); return within(await screen.findByRole("dialog")); };

describe("the conversation is the app", () => {
  it("opens on it: the day is its first message, the box is there once, and there is nothing to go back to", async () => {
    open("u-form-1");
    expect(await screen.findByRole("heading", { name: "Needs You" }, { timeout: 8000 })).toBeInTheDocument();
    expect(document.querySelectorAll(".day-message")).toHaveLength(1);
    expect(document.querySelectorAll("#chat-dock-host textarea")).toHaveLength(1);
    expect(document.querySelector(".return-pill")).toBeNull();
    expect(screen.getByRole("button", { name: "New Chat" })).toBeInTheDocument();
  }, 40_000);

  it("every place, his areas, what is remembered and every setting are in the sidebar", async () => {
    open("u-form-2");
    const side = await menu();
    for (const l of ["Main Conversation", "New Chat", "Needs You", "Full Day and Tasks", "Schedule", "Email", "Money", "Reminders", "Brain", "Assistants", "The Room", "Quick Capture", "All Areas", "Goals", "Projects", "Waiting On", "Account", "Appearance", "Connections", "AI Control", "Design Picks", "System and Backup"]) {
      expect(side.getAllByText(l).length, l).toBeGreaterThan(0);
    }
  }, 40_000);

  it("a place opens over it with no box of its own, and the way back returns", async () => {
    open("u-form-3");
    const side = await menu();
    fireEvent.click(side.getByText("Schedule"));
    const back = await screen.findByRole("button", { name: "Conversation" }, { timeout: 8000 });
    expect(document.querySelector("#chat-dock-host"), "never over a page that is still loading").not.toBeVisible();
    await waitFor(() => expect(document.querySelector("#chat-dock-host textarea")).toBeNull(), { timeout: 8000 });
    fireEvent.click(back);
    expect(await screen.findByRole("heading", { name: "Needs You" }, { timeout: 8000 })).toBeInTheDocument();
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
    expect(side.getAllByText("Schedule")).toHaveLength(2);
    fireEvent.change(side.getByRole("textbox"), { target: { value: "email" } });
    expect(side.getByText("Email")).toBeInTheDocument();
  }, 40_000);

  it("a separate chat keeps its own words, and the day stays in the main one", async () => {
    open("u-form-5");
    await screen.findByRole("heading", { name: "Needs You" }, { timeout: 8000 });
    await chat.in("t1").append({ role: "user", text: "Plan the garage" });
    const side = await menu();
    fireEvent.click(await side.findByText("Plan the garage"));
    await waitFor(() => expect(document.querySelector(".day-message")).toBeNull(), { timeout: 8000 });
    expect(await screen.findByText("Plan the garage")).toBeInTheDocument();
    expect((await chat.in(null).list()).map((m) => m.data.text)).not.toContain("Plan the garage");
  }, 40_000);
});

describe("R1: deleting a chat keeps the record of what was done in it", () => {
  it("the words go, a plain receipt stays, and Undo material goes with the words", async () => {
    open("u-form-6");
    await screen.findByRole("heading", { name: "Needs You" }, { timeout: 8000 });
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
