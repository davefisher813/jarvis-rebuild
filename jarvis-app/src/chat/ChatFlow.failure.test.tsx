// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useChat } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { AIProviderError } from "../ai/providerFailure";
import { AIBudgetError } from "../ai/aiBudget";
import { AIUnavailableError } from "../ai/aiGate";
import { setHandOffDoor } from "../shared/handOff";

// THE THREAD SAYS WHAT IS ACTUALLY WRONG (Dave 2026-10-24). Every way the AI lane could fail used to produce one line,
// "Couldn't reach the AI · Try again". This drives a real question through the real ChatFlow with the AI call failing in each way
// and reads the thread: the cause, in words, and what happens to his line next.

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
// Drive the same provider responses through both AIService entry points.
const ai = vi.hoisted(() => {
  const complete = vi.fn();
  return { available: true, complete, completeTurn: async (...args: unknown[]) => ({
    text: await complete(...args), toolCalls: [], stop: "end_turn",
  }) };
});
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
vi.mock("../shared/toast", () => ({ showToast: () => {} }));

// A question no records can answer, so it reaches the AI lane.
const Q = "What is the capital of France?";
const OLD_LINE = "Couldn't reach the AI · Try again";

let chatRef: ReturnType<typeof useChat> | null = null;
function Capture() { chatRef = useChat(); return null; }

function renderChat(userId: string) {
  render(<NotesProvider userId={userId}><Capture /><ChatFlow /></NotesProvider>);
}
async function ask(text: string) {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
}
// NOTHING ENDS IN "TRY AGAIN" (Dave, 26 December 2026: "the message holds, retries, and completes when the connection returns. No 'try again' dead
// ends."). The cause is still said in its own words. What follows it is that his line is being held, goes by itself, and can go now if he says so.
const HELD = /Holding this · It goes (?:again|through) by itself/;
const tryNow = () => screen.queryByRole("button", { name: "Try Now" });
const line = async (cause: RegExp) => { const el = await screen.findByText(cause); expect(el).toHaveTextContent(HELD); expect(el).not.toHaveTextContent(/try again|ask again/i); return el; };

beforeEach(() => { ai.complete.mockReset(); chatRef = null; setHandOffDoor(null); });

describe("a failed AI turn names its cause, and his line is held", () => {
  it("an account out of credit says so, and waits for the AI to be back", async () => {
    ai.complete.mockRejectedValue(new AIProviderError("AI_PROVIDER_CREDIT"));
    renderChat("u-fail-credit");
    await ask(Q);
    expect(await line(/^The AI provider account is out of credit · Add credit/)).toHaveTextContent("when the AI is back");
    expect(screen.queryByText(OLD_LINE)).toBeNull();
    expect(screen.queryByText("Try Again")).toBeNull();
  });

  it("the spending limit speaks in its own words", async () => {
    ai.complete.mockRejectedValue(new AIBudgetError({ code: "AI_BUDGET_REACHED", limitMicrousd: 5_000_000, remainingMicrousd: 0 }));
    renderChat("u-fail-budget");
    await ask(Q);
    await line(/^AI paused\. You reached your \$5 limit\./);
  });

  it("AI turned off says so, and that records and commands still work", async () => {
    ai.complete.mockRejectedValue(new AIUnavailableError("AI_OFF", "AI is turned off in AI Control."));
    renderChat("u-fail-off");
    await ask(Q);
    expect(await line(/^AI is turned off in AI Control · I can still answer from your records and run commands/)).toHaveTextContent("when the AI is on");
  });

  it("a dropped connection is a connection problem, and he can send it now himself", async () => {
    ai.complete.mockRejectedValue(new TypeError("Failed to fetch"));
    renderChat("u-fail-net");
    await ask(Q);
    await line(/^Couldn't reach HAiGEN/);
    expect(tryNow()).not.toBeNull();
    // A question is nothing to file as a task or a note.
    expect(screen.queryByText("Save as Task")).toBeNull();
  });

  it("the failure is stored as a line that is waiting, not as something HAiGEN said", async () => {
    ai.complete.mockRejectedValue(new AIProviderError("AI_PROVIDER_CREDIT"));
    renderChat("u-fail-kind");
    await ask(Q);
    await screen.findByText(/out of credit/);
    const stored = await chatRef!.list();
    expect(stored.map((m) => [m.data.role, m.data.provenance?.later?.text ?? null])).toEqual([["user", null], ["jarvis", Q]]);
  });
});

describe("Try Now", () => {
  it("answers the same words in the very line that was holding them, with no second copy of anything", async () => {
    ai.complete.mockRejectedValueOnce(new AIProviderError("AI_PROVIDER_BUSY")).mockResolvedValueOnce("Paris.");
    renderChat("u-retry-ok");
    await ask(Q);
    await line(/^The AI provider isn't answering right now/);
    fireEvent.click(tryNow()!);
    expect(await screen.findByText("Paris.")).toBeInTheDocument();
    expect(screen.getAllByText(Q)).toHaveLength(1);
    expect(screen.queryByText(HELD)).toBeNull();
    expect(tryNow()).toBeNull();
    expect(ai.complete).toHaveBeenCalledTimes(2);
    expect((await chatRef!.list()).map((m) => m.data.role)).toEqual(["user", "jarvis"]);
  });

  it("never sends the failure back to the model as part of the conversation", async () => {
    ai.complete.mockRejectedValueOnce(new AIProviderError("AI_PROVIDER_BUSY")).mockResolvedValueOnce("Paris.");
    renderChat("u-retry-ctx");
    await ask(Q);
    await screen.findByText(/isn't answering/);
    fireEvent.click(tryNow()!);
    await screen.findByText("Paris.");
    for (const call of ai.complete.mock.calls) {
      // What the app knows stands in front of his words, in the same message (26 December 2026).
      const sent = call[0] as { role: string; content: unknown }[];
      expect(sent.map((m) => m.role)).toEqual(["user"]);
      expect(JSON.stringify(sent[0]!.content)).toContain(Q);
      expect(JSON.stringify(sent[0]!.content)).not.toMatch(/isn't answering|Holding this/);
    }
  });

  it("a second failure keeps the one line, with its cause and its way to go now", async () => {
    ai.complete.mockRejectedValue(new AIProviderError("AI_PROVIDER_BUSY"));
    renderChat("u-retry-twice");
    await ask(Q);
    await screen.findByText(/isn't answering/);
    fireEvent.click(tryNow()!);
    await waitFor(() => expect(ai.complete).toHaveBeenCalledTimes(2));
    await line(/^The AI provider isn't answering right now/);
    expect(tryNow()).not.toBeNull();
    expect(await chatRef!.list()).toHaveLength(2);
  });

  it("a new message in the box is answered, and the one being held still waits its turn", async () => {
    ai.complete.mockRejectedValueOnce(new AIProviderError("AI_PROVIDER_BUSY")).mockResolvedValueOnce("Madrid.").mockResolvedValueOnce("Paris.");
    renderChat("u-retry-new");
    await ask(Q);
    await screen.findByText(/isn't answering/);
    await ask("What is the capital of Spain?");
    await screen.findByText("Madrid.");
    fireEvent.click(tryNow()!);
    await screen.findByText("Paris.");
    expect(screen.queryByText(HELD)).toBeNull();
  });
});

// EVERY PROBLEM CARRIES ITS FIX (Dave, 26 December 2026: "Just don't give me problems without solutions all day."). A failure a second
// try can fix goes again by itself. One only the people who keep the app running can fix carries Hand It to the Team. His own limit and his
// own switch carry neither: their words say where he moves them.
describe("a failure only the team can mend is handed to them", () => {
  const hand = () => screen.queryByText("Hand It to the Team");

  it("an account out of credit carries Hand It to the Team, and the tap sends the problem's own words once", async () => {
    const posted: string[] = [];
    setHandOffDoor(async (body) => { posted.push(body); return true; }, "abc1234");
    ai.complete.mockRejectedValue(new AIProviderError("AI_PROVIDER_CREDIT"));
    renderChat("u-hand-credit");
    await ask(Q);
    await screen.findByText(/out of credit/);
    fireEvent.click(hand()!);
    await waitFor(() => expect(hand()).toBeNull());
    expect(posted).toHaveLength(1);
    expect(posted[0]).toContain("Problem: The AI provider account is out of credit · Add credit, then ask again");
    expect(posted[0]).toContain("Shown on: The Conversation");
    // Nothing of what he asked rides with it.
    expect(posted[0]).not.toContain("France");
  });

  it("a hand-over that did not land keeps the button", async () => {
    setHandOffDoor(async () => false);
    ai.complete.mockRejectedValue(new AIProviderError("AI_PROVIDER_AUTH"));
    renderChat("u-hand-miss");
    await ask(Q);
    await waitFor(() => expect(hand()).not.toBeNull());
    fireEvent.click(hand()!);
    await new Promise((r) => setTimeout(r, 20));
    expect(hand()).not.toBeNull();
  });

  it("with no team to hand it to, no button is drawn", async () => {
    ai.complete.mockRejectedValue(new AIProviderError("AI_PROVIDER_CREDIT"));
    renderChat("u-hand-nodoor");
    await ask(Q);
    await screen.findByText(/out of credit/);
    expect(hand()).toBeNull();
  });

  it("his own limit, his own switch and a failure a second try can fix are never handed over", async () => {
    setHandOffDoor(async () => true);
    ai.complete.mockRejectedValueOnce(new AIBudgetError({ code: "AI_BUDGET_REACHED", limitMicrousd: 5_000_000, remainingMicrousd: 0 }));
    renderChat("u-hand-his");
    await ask(Q);
    await screen.findByText(/^AI paused\. You reached your \$5 limit\./);
    expect(hand()).toBeNull();
    ai.complete.mockRejectedValueOnce(new AIUnavailableError("AI_OFF", "AI is turned off in AI Control."));
    await ask("What is the capital of Spain?");
    await screen.findByText(/AI is turned off in AI Control/);
    expect(hand()).toBeNull();
    ai.complete.mockRejectedValueOnce(new AIProviderError("AI_PROVIDER_BUSY"));
    await ask("What is the capital of Italy?");
    await screen.findByText(/isn't answering/);
    expect(hand()).toBeNull();
  });

  it("his next line retires the button", async () => {
    setHandOffDoor(async () => true);
    ai.complete.mockRejectedValueOnce(new AIProviderError("AI_PROVIDER_CREDIT")).mockResolvedValueOnce("Madrid.");
    renderChat("u-hand-next");
    await ask(Q);
    await waitFor(() => expect(hand()).not.toBeNull());
    await ask("What is the capital of Spain?");
    await screen.findByText("Madrid.");
    expect(hand()).toBeNull();
  });
});
