// @vitest-environment jsdom
// NO SIGNAL IS NOT GONE (30 December 2026): one record read with no network is the phone's own copy, and never null unless the server says so.
import { beforeEach, expect, it } from "vitest";
import { InMemoryAdapter } from "@core";
import { CachedAdapter } from "./CachedAdapter";

class Cut extends InMemoryAdapter { fail: Error | null = null; override read(...a: Parameters<InMemoryAdapter["read"]>) { return this.fail ? Promise.reject(this.fail) : super.read(...a); } }
beforeEach(() => localStorage.clear());
const made = async () => { const inner = new Cut(), c = new CachedAdapter(inner), id = await c.create("cut-off", "task", { text: "Call the plumber" }); await c.listForUser("cut-off", "task"); return { inner, c, id }; };

it("answers from the phone's copy when the network is down, and from the server when it is not", async () => {
  const { inner, c, id } = await made();
  await inner.apply("cut-off", id, { text: "Call the plumber back" });
  expect((await c.read("cut-off", id))!.data.text).toBe("Call the plumber back");
  inner.fail = new TypeError("Failed to fetch");
  expect((await c.read("cut-off", id))!.data.text).toBe("Call the plumber");
});
it("what it holds no copy of is an error, and what the server refused is its answer", async () => {
  const { inner, c, id } = await made();
  inner.fail = new TypeError("Failed to fetch");
  await expect(c.read("cut-off", "nobody")).rejects.toThrow("Failed to fetch");
  inner.fail = Object.assign(new Error("permission denied"), { code: "42501" });
  await expect(c.read("cut-off", id)).rejects.toThrow("permission denied");
});
it("a record the server says is not there is null", async () => { const { c } = await made(); expect(await c.read("cut-off", "nobody")).toBeNull(); });
