// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { RoomMessage } from "./hubClient";
import { useAgentsUnread } from "./useAgentsUnread";

const msg = (id: string, at: string, extra: Partial<RoomMessage> = {}): RoomMessage => ({
  id, from: "Duet", from_kind: "agent", from_connection: "c", to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: "x", at, ...extra,
});
let room: RoomMessage[]; let land: () => void;
const client = {
  rpc: async () => ({ data: { agents: [], room }, error: null }),
  channel: () => ({ on: (_: string, __: unknown, cb: () => void) => { land = cb; }, subscribe: () => {} }),
  removeChannel: () => {},
} as never;

describe("what his agents said while he was away", () => {
  beforeEach(() => { localStorage.clear(); room = [msg("1", "2026-01-01T10:00:00Z")]; });

  it("starts at none, counts what lands for him, and not his own words or what they say to each other", async () => {
    const h = renderHook(({ open }) => useAgentsUnread(client, open), { initialProps: { open: false } });
    await waitFor(() => expect(localStorage.getItem("haigen.agents.seen.v1")).toBe("2026-01-01T10:00:00Z"));
    expect(h.result.current).toBe(0);
    room = [...room, msg("2", "2026-01-01T10:01:00Z"), msg("3", "2026-01-01T10:02:00Z", { to: "agent" }), msg("4", "2026-01-01T10:03:00Z", { from_kind: "user" }), msg("5", "2026-01-01T10:04:00Z", { to: "owner" })];
    await act(async () => { land(); });
    expect(h.result.current).toBe(2);
  });

  it("is none once he has looked, and stays none when he comes back", async () => {
    localStorage.setItem("haigen.agents.seen.v1", "2026-01-01T09:00:00Z");
    const h = renderHook(({ open }) => useAgentsUnread(client, open), { initialProps: { open: false } });
    await waitFor(() => expect(h.result.current).toBe(1));
    h.rerender({ open: true });
    expect(h.result.current).toBe(0);
    await waitFor(() => expect(localStorage.getItem("haigen.agents.seen.v1")).toBe("2026-01-01T10:00:00Z"));
    h.rerender({ open: false });
    await act(async () => {});
    expect(h.result.current).toBe(0);
  });
});
