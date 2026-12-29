import { expect, it, vi } from "vitest";
import { postWhole } from "./outbox";
import type { RpcClient } from "../hub/hubClient";
it("a lost named seat cannot turn a private handoff into a connection-wide post", async () => {
  const rpc = vi.fn(async () => ({ data: { ok: false, code: "NOT_FOUND" }, error: null }));
  const client = { rpc } as unknown as RpcClient;
  expect(await postWhole(client, "hello", "shared", "key", "agent")).toBeNull();
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledWith("room_say", expect.objectContaining({ p_seat: "agent", p_to: "shared" }));
  expect(await postWhole(client, "hello", null, "key", "agent")).toBeNull();
  expect(rpc).toHaveBeenCalledTimes(1);
});
