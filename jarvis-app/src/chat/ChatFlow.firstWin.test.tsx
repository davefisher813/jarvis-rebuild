// @vitest-environment jsdom
// 10/10 ITEM 28 (Astra): "Offer Tell me one thing you don't want to forget. Show where it went, how to correct it and how to find it
// tomorrow." Walked the way a new person does it, with the AI off: asked, tells one thing, is told where it is, finds it, changes it.
import { flagOn } from "../substrate/flags";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useEffect, useState } from "react";
import type React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { FIRST_WIN_ASK, FIRST_WIN_HINT } from "./firstWin";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
vi.mock("../ai/useAI", () => ({ useAI: () => ({ available: false } as unknown as AIService) }));
vi.mock("../shared/toast", () => ({ showToast: () => {}, takeLastUndo: () => null }));

const say = async (line: string) => {
  fireEvent.change(document.querySelector("#chat-dock-host textarea, textarea") as HTMLTextAreaElement, { target: { value: line } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  if (flagOn("chat_tools_v1")) { const ok = await screen.findByRole("button", { name: "Approve" }, { timeout: 1000 }).catch(() => null); if (ok) fireEvent.click(ok); }
};
function WithATask({ children }: { children: React.ReactNode }) {
  const tasks = useTasks();
  const [ready, setReady] = useState(false);
  useEffect(() => { void tasks.createTask("Something he already has").then(() => setReady(true)); }, [tasks]);
  return ready ? <>{children}</> : null;
}

beforeEach(() => localStorage.clear());

describe("Chat: the first win", () => {
  it("a new person is asked for one thing, told where it went and how to find it, once", async () => {
    render(<NotesProvider userId="u-first-1"><ChatFlow main /></NotesProvider>);
    expect(await screen.findByText(FIRST_WIN_ASK)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(FIRST_WIN_HINT)).toBeInTheDocument();
    expect(screen.queryByText("What’s late?")).toBeNull();

    await say("Call the dentist");
    await waitFor(() => expect(screen.getByText(/^Saved: /)).toBeInTheDocument());
    expect(await screen.findByText("It’s in All Tasks, in the menu · Say “change it to …” to fix it · Ask “what’s open?” to find it again")).toBeInTheDocument();
    expect(screen.queryByText(FIRST_WIN_ASK)).toBeNull();

    // The words it offered find the thing, with the AI off.
    await say("what’s open?");
    expect(await screen.findByText(/^1 Open/)).toBeInTheDocument();

    // The second thing he saves gets its receipt and no lesson.
    await say("Buy stamps");
    await waitFor(() => expect(screen.getAllByText(/^Saved: /)).toHaveLength(2));
    expect(screen.getAllByText(/It’s in All Tasks, in the menu/)).toHaveLength(1);
  });

  it("an account that already holds his things is never asked", async () => {
    render(<NotesProvider userId="u-first-2"><WithATask><ChatFlow main /></WithATask></NotesProvider>);
    expect(await screen.findByText("What’s late?")).toBeInTheDocument();
    expect(screen.queryByText(FIRST_WIN_ASK)).toBeNull();
    await say("Call the dentist");
    await waitFor(() => expect(screen.getByText(/^Saved: /)).toBeInTheDocument());
    expect(screen.queryByText(/It’s in All Tasks, in the menu/)).toBeNull();
  });
});
