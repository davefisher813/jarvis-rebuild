import { expect, it, vi } from "vitest";
import { postWhole, ROOM_MAX, TRY_MS } from "./outbox";
import type { RpcClient } from "../hub/hubClient";

it("a lost named seat cannot turn a private handoff into a connection-wide post", async () => {
  const rpc = vi.fn(async () => ({ data: { error: "NOT_FOUND" }, error: null }));
  const client = { rpc } as unknown as RpcClient;
  expect(await postWhole(client, "hello", "shared", "key", "agent")).toBeNull();
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledWith("room_say", expect.objectContaining({ p_seat: "agent", p_to: "shared" }));
  expect(await postWhole(client, "hello", null, "key", "agent")).toBeNull();
  expect(rpc).toHaveBeenCalledTimes(1);
});

it("a lost reply to a named post never triggers a second route", async () => {
  vi.useFakeTimers();
  try {
    const rpc = vi.fn(() => new Promise<never>(() => {}));
    const result = postWhole({ rpc }, "hello", "shared", "key", "P1");
    await vi.advanceTimersByTimeAsync(TRY_MS);
    expect(await result).toBeNull();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("room_say", expect.objectContaining({ p_seat: "P1" }));
  } finally { vi.useRealTimers(); }
});

it("every part of a long handoff keeps the name and its own key", async () => {
  const rpc = vi.fn(async (_fn: string, args?: Record<string, unknown>) => ({
    data: String(args?.p_body).length > ROOM_MAX ? { error: "INVALID_PAYLOAD" } : { id: args?.p_key },
    error: null,
  }));
  const sent = await postWhole({ rpc }, "x".repeat(ROOM_MAX + 1), "shared", "key", "P1");
  expect(sent?.id).toBe("key:1");
  expect(rpc.mock.calls.map(([fn, args]) => [fn, args?.p_seat, args?.p_to, args?.p_key])).toEqual([
    ["room_say", "P1", "shared", "key"],
    ["room_say", "P1", "shared", "key:0"],
    ["room_say", "P1", "shared", "key:1"],
  ]);
});

it("an older Room gets one name, the same connection and the same key", async () => {
  const rpc = vi.fn(async (fn: string) => fn === "room_say"
    ? { data: null, error: { code: "42883" } }
    : { data: { id: "sent" }, error: null });
  const sent = await postWhole({ rpc }, "@p1 hello", "shared", "key", "P1");
  expect(sent?.id).toBe("sent");
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc).toHaveBeenNthCalledWith(2, "room_post_once", { p_body: "@p1 hello", p_to: "shared", p_key: "key" });
});
