// @vitest-environment jsdom
// CHAT, THE CATALOG ON WHAT IS DRAWN (Alfred 2026-10-04, the perfect bar 2026-10-05).
//
//   - an empty chat is one page, the main one or a new one: the box's own words and three whole questions just above it
//     (24 December 2026; it replaces the glyph, title and four stacked starters of 2026-10-05, D9);
//   - the composer's attach button is the quiet tonal circle and Send is the one red circle;
//   - "9 Tasks Due", not "9 Tasks due", in the day's count;
//   - one grey per bubble: a records answer draws no "From your records" second line (it said nothing the answer did
//     not), an AI answer keeps its one provenance line, an action receipt keeps its green "Done".
import { plainBreaks } from "./pastedWords";
import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useChat, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import type { ChatService } from "./ChatService";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
vi.mock("../ai/useAI", () => ({ useAI: () => ({ available: false } as unknown as AIService) }));
vi.mock("../shared/toast", () => ({ showToast: vi.fn() }));

let chatRef: ChatService | null = null;
let tasksRef: ReturnType<typeof useTasks> | null = null;
function Grab() {
  chatRef = useChat();
  tasksRef = useTasks();
  return null;
}
afterEach(() => { chatRef = null; tasksRef = null; });

async function openChat(seed: { role: "user" | "jarvis"; text: string; provenance?: { kind: "records" | "ai" | "action" } }[]) {
  const user = "u-chat-catalog-" + Math.random().toString(36).slice(2);
  const view = render(<NotesProvider userId={user}><Grab /></NotesProvider>);
  await waitFor(() => expect(chatRef && tasksRef).toBeTruthy());
  for (const s of seed) await chatRef!.append(s);
  view.rerender(<NotesProvider userId={user}><Grab /><ChatFlow /></NotesProvider>);
  await waitFor(() => expect(document.querySelectorAll(".chat-text")).toHaveLength(seed.length));
}

describe("Chat catalog", () => {
  it("an empty chat, the main one or a new one, asks the same way: the same words in the box and three whole questions above it", async () => {
    const seen: string[][] = [];
    for (const main of [true, false]) {
      const user = "u-chat-empty-" + Math.random().toString(36).slice(2);
      const view = render(<NotesProvider userId={user}><Grab /></NotesProvider>);
      await waitFor(() => expect(chatRef && tasksRef).toBeTruthy());
      await tasksRef!.createTask("Something He Has");
      view.rerender(<NotesProvider userId={user}><Grab /><ChatFlow main={main} /></NotesProvider>);
      await waitFor(() => expect(document.querySelectorAll(".draft-examples button")).toHaveLength(3));
      const box = screen.getByLabelText("Message HAiGEN") as HTMLTextAreaElement;
      seen.push([box.placeholder, ...[...document.querySelectorAll(".draft-examples button")].map((b) => b.textContent!)]);
      expect(document.querySelector(".chat-empty")).toBeNull();
      expect(document.body.textContent).not.toMatch(/Complete…|Move… to/);
      cleanup();
    }
    expect(seen[0]).toEqual(["Tell HAiGEN what you need…", "What’s on today?", "What’s late?", "Find a note"]);
    expect(seen[1]).toEqual(seen[0]);
  });

  it("tapping one fills the box and sends nothing, and the row sits just above the box", async () => {
    await openChat([]);
    fireEvent.click(await screen.findByText("Find a note"));
    expect((screen.getByLabelText("Message HAiGEN") as HTMLTextAreaElement).value).toBe("Find my notes about ");
    expect(document.querySelectorAll(".chat-text")).toHaveLength(0);
    expect(readFileSync(join(__dirname, "../styles/components.css"), "utf8")).toMatch(/\.chat-thread \.draft-examples \{ margin: auto 0 0;/);
  });

  it("the empty state goes once there is a message", async () => {
    await openChat([{ role: "jarvis", text: "Nothing on today", provenance: { kind: "records" } }]);
    expect(document.querySelector(".draft-examples")).toBeNull();
  });

  // Alfred, 22 December 2026: "Make it the same box as the talk bar, pinned at the bottom of the Chat screen."
  it("the box is the talk bar: attach is quiet, and one filled circle sends once there is something to send", async () => {
    await openChat([]);
    const attach = screen.getByRole("button", { name: "Attach a File" });
    expect(attach.closest(".quietHome.inputbar .compose")).not.toBeNull();
    expect(attach).toHaveClass("chat-attach");
    fireEvent.change(screen.getByLabelText("Message HAiGEN"), { target: { value: "hello" } });
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toHaveClass("chat-send");
    expect(send).not.toBeDisabled();
  });

  it("the box stands in the shell's footer when there is one, so it cannot scroll away", async () => {
    const host = document.body.appendChild(Object.assign(document.createElement("div"), { id: "chat-dock-host" }));
    try { await openChat([]); expect(host.querySelector("textarea.chat-box")).not.toBeNull(); expect(document.querySelector(".screen textarea.chat-box")).toBeNull(); }
    finally { cleanup(); host.remove(); }
  });

  it("on a phone Return is a new line and only the arrow sends; on a computer Enter sends", async () => {
    await openChat([]);
    const box = screen.getByLabelText("Message HAiGEN");
    const wide = window.innerWidth;
    fireEvent.change(box, { target: { value: "one" } });
    try { window.innerWidth = 390; expect(fireEvent.keyDown(box, { key: "Enter" })).toBe(true); } finally { window.innerWidth = wide; }
    expect(document.querySelector(".chat-text")).toBeNull();
    expect(fireEvent.keyDown(box, { key: "Enter" })).toBe(false);
  });

  it("pasted lines stay apart whatever mark breaks them", () => {
    for (const br of ["\n", "\r\n", "\r", "\u2028", "\u2029", "\v"]) expect(plainBreaks("Buy milk" + br + "Call Sam")).toBe("Buy milk\nCall Sam");
  });

  it("a records answer draws no provenance line: one grey, and the answer is the content", async () => {
    await openChat([{ role: "jarvis", text: "Nothing on today", provenance: { kind: "records" } }]);
    expect(document.querySelector(".chat-prov")).toBeNull();
    expect(screen.queryByText(/from your records/i)).toBeNull();
  });

  it("an AI answer keeps its one line, in Title Case", async () => {
    await openChat([{ role: "jarvis", text: "Two things today", provenance: { kind: "ai" } }]);
    expect(document.querySelectorAll(".chat-prov")).toHaveLength(1);
    expect(screen.getByText("From Your Data + AI")).toBeInTheDocument();
  });

  it("an action receipt keeps its green Done, unless its own words already open with it", async () => {
    await openChat([
      { role: "jarvis", text: "Saved Marco to the Gym", provenance: { kind: "action" } },
      { role: "jarvis", text: "Done: Call the plumber", provenance: { kind: "action" } },
    ]);
    const bubbles = Array.from(document.querySelectorAll(".chat-bubble"));
    expect(bubbles[0]!.querySelector(".chat-prov .fact.good")?.textContent).toBe("Done");
    // One "Done", not two: the text says it, so the line under it does not repeat it.
    expect(bubbles[1]!.querySelector(".chat-prov")).toBeNull();
  });

  it("the day's count reads 9 Tasks Due, not 9 Tasks due", async () => {
    await openChat([]);
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    for (let i = 0; i < 9; i++) await tasksRef!.createTask("Task " + i, { due: iso });
    fireEvent.change(screen.getByLabelText("Message HAiGEN"), { target: { value: "what's on today?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    // The count leads, in Title Case. Since 10/10 item 28 each task due is named on a line under it, so the count is the answer's first line.
    await waitFor(() => expect(screen.getByText(/^Today · Nothing Scheduled · 9 Tasks Due\b/)).toBeInTheDocument());
  });
});

// The stylesheet half of the composer (jsdom draws no CSS, so the rule is read as source).
describe("Chat composer circles, in the stylesheet", () => {
  const css = readFileSync(join(__dirname, "../styles/components.css"), "utf8");
  const rule = (sel: string) => (css.match(new RegExp(sel.replace(/[.[\]()]/g, "\\$&") + "\\s*\\{([^}]*)\\}")) ?? [])[1] ?? "";

  it("attach is quiet with a neutral glyph, never the filled one", () => {
    const r = rule(".chat-bar .compose .chat-attach");
    expect(r).toMatch(/background:\s*transparent/);
    expect(r).toMatch(/color:\s*var\(--tx-2\)/);
  });

  // 22 December 2026: the dots beside every message are "attached to the message or removed for long press". The newest answer has them
  // in its own line; elsewhere the button is out of sight, and comes into sight when a keyboard or VoiceOver is on it.
  it("the newest answer's actions stand in their own line, and every other message keeps a button that can be focused", () => {
    expect(css).toMatch(/\.chat-row-newest > \.chat-bubble \{ flex: 1 0 100%; \}/);
    expect(css).toMatch(/\.chat-row:not\(\.chat-row-newest\) > \.chat-row-menu:not\(:focus-within\)/);
    expect(css).not.toMatch(/\.chat-row-menu[^{]*\{[^}]*(display: none|visibility: hidden)/);
  });

  it("a disabled Send is the tonal circle at full strength, not a faded maroon", () => {
    const r = rule(".chat-inputbar .chat-send:disabled");
    expect(r).toMatch(/background-color:\s*var\(--press-3\)/);
    expect(r).toMatch(/opacity:\s*1/);
  });
});
