// @vitest-environment jsdom
// KEEP THE MIC READY ON AI CONTROL (speech, 26 December 2026). The one power in the speech build is each person's own switch: one line on a page
// that already exists, off until they turn it on, for their account on this phone, with what it costs said under it.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";

const env = vi.hoisted(() => ({ user: "u1" as string | null, mic: true }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => (env.user ? { access_token: "t", user: { id: env.user } } : null) }));
vi.mock("../data/store", async (orig) => ({ ...(await orig<typeof import("../data/store")>()), backendConfigured: true }));
vi.mock("../speech/mic", () => ({ micSupported: () => env.mic, holdMic: () => () => {} }));

import { NotesProvider } from "../data/NotesProvider";
import { readMicReady, writeMicReady } from "../speech/micReady";
import AIControlPage from "./AIControlPage";

const page = () => render(<NotesProvider userId="u1"><AIControlPage onBack={() => {}} /></NotesProvider>);
beforeEach(() => { localStorage.clear(); env.user = "u1"; env.mic = true; });
afterEach(() => { cleanup(); });

describe("Keep the Mic Ready", () => {
  it("is one line under Voice, off, with its icon and what it costs", () => {
    page();
    const sw = screen.getByRole("switch", { name: "Keep the Mic Ready" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    const row = sw.closest(".row")!;
    expect(row.querySelector("svg")).not.toBeNull();
    expect(row).toHaveTextContent("Catches Your First Word");
    expect(screen.getByText("Voice")).toBeInTheDocument();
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
    expect(screen.queryByText("Voice")).toBeNull();
    cleanup();
    env.user = "u1"; env.mic = false;
    page();
    expect(screen.queryByRole("switch", { name: "Keep the Mic Ready" })).toBeNull();
  });
});
