// @vitest-environment jsdom
// NO SIGNAL IS NEVER "GONE" (30 December 2026, Duet's stress test). A task is there and the signal drops: "I called the plumber" was answered "That task is
// gone · Nothing was changed", and when the signal came back nothing happened and nobody said so. The app's own layers are here as data/store.ts builds them,
// over a server that can be cut off: the phone's copy of each list in front, and the queue behind.
import { describe, expect, it } from "vitest";
import { act } from "@testing-library/react";
import { InMemoryAdapter, Store } from "@core";
import { CachedAdapter } from "../data/CachedAdapter";
import { open, s, say, tap, thumb, wait } from "./battery.test.kit";

const net = { down: false };
class Server extends InMemoryAdapter {
  private wrote = new Map<string, number>();
  private go<T>(f: () => Promise<T>): Promise<T> { return net.down ? Promise.reject(new TypeError("Failed to fetch")) : f(); }
  override create(...a: Parameters<InMemoryAdapter["create"]>) { return this.go(() => super.create(...a)); }
  override apply(...a: Parameters<InMemoryAdapter["apply"]>) { return this.go(async () => { const ok = await super.apply(...a); if (ok) this.wrote.set(a[1], Date.now()); return ok; }); }
  override del(...a: Parameters<InMemoryAdapter["del"]>) { return this.go(() => super.del(...a)); }
  override listForUser(...a: Parameters<InMemoryAdapter["listForUser"]>) { return this.go(() => super.listForUser(...a)); }
  // The real one says when a row was last written by the clock (updated_at).
  override read(...a: Parameters<InMemoryAdapter["read"]>) { return this.go(async () => { const r = await super.read(...a); return r && { ...r, serverTime: this.wrote.get(r.id) ?? 0 }; }); }
}
let server: Server;
const start = async () => { net.down = false; server = new Server(); await open("off", { seed: { plain: true }, store: new Store(new CachedAdapter(server)) }); };
const back = async () => { net.down = false; await act(async () => { await s.store!.reconnect(); window.dispatchEvent(new Event("online")); }); await wait(1_500); };
const task = async (text: string) => (await new Store(server).listForUser(ME(), "task")).find((t) => (t.data as { text?: string }).text === text);
const ME = () => (s.tasks as unknown as { ownerId: string }).ownerId;

describe("a change said with no signal is made, and goes up when there is one", () => {
  it("ticks one off", async () => {
    await start();
    net.down = true;
    expect(await say("I called the plumber")).not.toMatch(/gone/i);
    await back();
    expect((await task("Call the plumber"))?.data).toMatchObject({ done: true });
  }, 30_000);
  it("deletes one from a card drawn before the signal went", async () => {
    await start();
    await say("delete the milk task");
    net.down = true;
    await thumb();
    await tap(/^Delete/);
    expect(document.body.textContent).not.toMatch(/That task is gone/i);
    await back();
    expect(await task("Buy milk")).toBeUndefined();
  }, 30_000);
  it("takes back what was just added", async () => {
    await start();
    await say("add buy cones");
    net.down = true;
    await say("undo that");
    await back();
    expect(await task("Buy Cones")).toBeUndefined();
  }, 30_000);
  it("one deleted somewhere else is still said to be gone", async () => {
    await start();
    await say("delete the milk task");
    await server.del(ME(), (await task("Buy milk"))!.id);
    await thumb();
    await tap(/^Delete/);
    expect(document.body.textContent).toMatch(/That task is gone/i);
  }, 30_000);
});
