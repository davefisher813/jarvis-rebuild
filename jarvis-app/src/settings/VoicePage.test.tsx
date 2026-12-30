// @vitest-environment jsdom
// KEEP THE MIC READY ON VOICE AND SPEAKING (speech, 26 December 2026). The one power in the speech build is each person's own switch: one line,
// off until they turn it on, for their account on this phone, with what it costs said under it. It stood on AI Control for a day; Dave's W18
// ruling (adopted the same day) makes Voice and Speaking the fifth of Settings' five and takes AI Control out of Settings, so it stands here.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";

const env = vi.hoisted(() => ({ user: "u1" as string | null, mic: true }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => (env.user ? { access_token: "t", user: { id: env.user } } : null) }));
vi.mock("../data/store", async (orig) => ({ ...(await orig<typeof import("../data/store")>()), backendConfigured: true }));
vi.mock("../speech/mic", () => ({ micSupported: () => env.mic, holdMic: () => () => {} }));
vi.mock("../messages/readAloud", () => ({ canSpeak: () => true }));

import { NotesProvider } from "../data/NotesProvider";
import { readMicReady, writeMicReady } from "../speech/micReady";
import VoicePage from "./VoicePage";

const page = () => render(<NotesProvider userId="u1"><VoicePage onBack={() => {}} /></NotesProvider>);
beforeEach(() => { localStorage.clear(); env.user = "u1"; env.mic = true; });
afterEach(() => { cleanup(); });

describe("Keep the Mic Ready", () => {
  it("is one line under Your First Word, off, with its icon and what it costs", () => {
    page();
    const sw = screen.getByRole("switch", { name: "Keep the Mic Ready" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    const row = sw.closest(".row")!;
    expect(row.querySelector("svg")).not.toBeNull();
    expect(row).toHaveTextContent("Catches Your First Word");
    expect(screen.getByText("Your First Word")).toBeInTheDocument();
    expect(screen.getByText(/The mic stays open while the chat is up, so music may sound thinner, and nothing is kept until you tap/)).toBeInTheDocument();
  });

  it("their tap turns it on for their account on this phone, and off again", () => {
    page();
    fireEvent.click(screen.getByRole("switch", { name: "Keep the Mic Ready" }));
    expect(screen.getByRole("switch", { name: "Keep the Mic Ready" })).toHaveAttribute("aria-checked", "true");
    expect(readMicReady("u1")).toBe(true);
    expect(readMicReady("u2")).toBe(false);
    fireEvent.click(screen.getByRole("switch", { name: "Keep the Mic Ready" }));
    expect(readMicReady("u1")).toBe(false);
  });

  it("shows what was turned on from the chat's own offer without leaving the page", () => {
    page();
    act(() => writeMicReady("u1", true));
    expect(screen.getByRole("switch", { name: "Keep the Mic Ready" })).toHaveAttribute("aria-checked", "true");
  });

  it("is not drawn where it could do nothing: nobody signed in, or a phone that cannot record", () => {
    env.user = null;
    page();
    expect(screen.queryByRole("switch", { name: "Keep the Mic Ready" })).toBeNull();
    expect(screen.queryByText("Your First Word")).toBeNull();
    cleanup();
    env.user = "u1"; env.mic = false;
    page();
    expect(screen.queryByRole("switch", { name: "Keep the Mic Ready" })).toBeNull();
  });
});

// The two facts above the switch are what the phone reports. The page asks the phone nothing new, so opening it raises no microphone question.
describe("Voice and Speaking: what this phone can do", () => {
  it("says a phone that cannot record cannot, and never opens the microphone to find out", async () => {
    const ask = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: ask } });
    env.mic = false;
    page();
    expect(screen.getByText("Talking to HAiGEN").closest(".row")).toHaveTextContent("Not on This Phone");
    expect(screen.getByText("Reading Answers Aloud").closest(".row")).toHaveTextContent("From Any Answer");
    cleanup();
    env.mic = true;
    page();
    expect(await screen.findByText("Asks at Your First Tap")).toBeInTheDocument();
    expect(ask).not.toHaveBeenCalled();
  });
});
