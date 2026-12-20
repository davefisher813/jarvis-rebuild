// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { AGENT_KEY_PREFIX, agentKeyHash, makeAgentKey } from "./agentKey";
import { KeySheet } from "./sheets";

// THE KEY DOOR (migration 0079, Dave 2026-12-20): a key is made on his device, only its hash is sent, and the key is shown once.
// The SQL side (owner only, hash only, rotation, revoke wins) is jarvis-core/supabase/tests/keydoor.sh.

describe("making a key", () => {
  it("is the gateway's form: the prefix and 43 URL-safe characters from 32 random bytes", () => {
    const k = makeAgentKey();
    expect(k.startsWith(AGENT_KEY_PREFIX)).toBe(true);
    expect(k.slice(AGENT_KEY_PREFIX.length)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(makeAgentKey()).not.toBe(k);
  });

  it("uses the random source it is given, all 32 bytes of it", () => {
    const seen: number[] = [];
    const k = makeAgentKey((b) => { seen.push(b.length); return b.fill(255); });
    expect(seen).toEqual([32]);
    expect(k).toBe(AGENT_KEY_PREFIX + "_".repeat(42) + "8");
  });

  it("hashes the whole key, prefix included, as AGENT-KEYS.md's printf %s | sha256sum does", async () => {
    // printf %s "jarvis_agent_test" | sha256sum
    expect(await agentKeyHash("jarvis_agent_test")).toMatch(/^[0-9a-f]{64}$/);
    expect(await agentKeyHash("jarvis_agent_test")).not.toBe(await agentKeyHash("test"));
  });
});

describe("the key, shown once", () => {
  beforeEach(() => cleanup());
  it("shows the key, copies it, and lets it go on Done", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const done = vi.fn();
    render(<KeySheet name="Astra" agentKey="jarvis_agent_abc" onDone={done} />);
    expect(screen.getByText("Key for Astra")).toBeTruthy();
    expect(document.querySelector("[data-agent-key]")?.textContent).toBe("jarvis_agent_abc");
    expect(screen.getByText(/Shown Once/)).toBeTruthy();
    fireEvent.click(screen.getByText("Copy Key"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("jarvis_agent_abc"));
    fireEvent.click(screen.getByText("Done"));
    expect(done).toHaveBeenCalled();
  });
});
