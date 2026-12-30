// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { ROOM_LIVE_TABLES, useRoomRefresh } from "./useRoomRefresh";
import type { AgentHub, RpcClient } from "./hubClient";

// BUILD 1 (the free-reign list, 21 December 2026): the card lands on Dave's phone in under a second. The open Room listens to the four
// tables 0081 publishes and reads the hub again the moment one changes; closing the Room closes the channel.

afterEach(() => { cleanup(); vi.useRealTimers(); });

function liveClient() {
  let status: (s: string) => void = () => {};
  const handlers: { table: string; fn: () => void }[] = [];
  const reads: string[] = [];
  let removed = 0;
  const client = {
    rpc: async (fn: string) => { reads.push(fn); return { data: { agents: [], room: [] }, error: null }; },
    channel: () => {
      const ch = {
        on: (_e: string, f: { table: string }, fn: () => void) => { handlers.push({ table: f.table, fn }); return ch; },
        subscribe: (cb: (s: string) => void) => { status = cb; return ch; },
      };
      return ch;
    },
    removeChannel: () => { removed++; },
  };
  return { client: client as unknown as RpcClient, handlers, reads, status: (s: string) => status(s), removed: () => removed };
}

function Room({ client, open }: { client: RpcClient; open: boolean }) {
  useRoomRefresh(client, open, false, (_h: AgentHub) => undefined);
  return null;
}

describe("the Room, live (0081)", () => {
  it("listens to the four Room tables while open and reads the hub again the moment one changes", async () => {
    const live = liveClient();
    const page = render(<Room client={live.client} open />);
    expect(live.handlers.map((h) => h.table).sort()).toEqual([...ROOM_LIVE_TABLES].sort());
    live.handlers.find((h) => h.table === "agent_room_message")!.fn();
    await waitFor(() => expect(live.reads).toEqual(["agent_hub_overview"]));
    page.rerender(<Room client={live.client} open={false} />);
    expect(live.removed()).toBe(1);
  });

  it("catches up on each join, including the first, and makes no periodic reads even when disconnected", async () => {
    vi.useFakeTimers();
    const live = liveClient();
    const page = render(<Room client={live.client} open />);
    await act(async () => { live.status("SUBSCRIBED"); await vi.advanceTimersByTimeAsync(120_000); });
    expect(live.reads).toEqual(["agent_hub_overview"]);
    await act(async () => { live.status("CHANNEL_ERROR"); await vi.advanceTimersByTimeAsync(120_000); });
    expect(live.reads).toHaveLength(1);
    await act(async () => { live.status("SUBSCRIBED"); });
    expect(live.reads).toHaveLength(2);
    page.unmount();
    live.status("SUBSCRIBED");
    live.handlers[0]!.fn();
    expect(live.reads).toHaveLength(2);
  });

  it("opens no channel while the Room is closed", () => {
    const live = liveClient();
    render(<Room client={live.client} open={false} />);
    expect(live.handlers).toEqual([]);
  });
});
