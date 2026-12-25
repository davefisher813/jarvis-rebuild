import { describe, it, expect } from "vitest";
import { SupabaseAdapter, withStatus } from "../src/core/supabaseAdapter.js";
import { Store, isNetworkError } from "../src/core/store.js";

// THE SERVER STOPPED ANSWERING FOR SEVEN MINUTES (24 December 2026, 8:39 PM). The Store has held a write that met a 5xx since PLUMB-F-09, but the client's
// error never carried its status, so what Dave said in those minutes came back as Couldn't Save.
const answers = (list: { error: unknown; status: number }[]) => {
  const tries: string[] = [];
  const db = { from: () => ({ insert: (row: { id: string }) => ({ select: () => ({ single: async () => { tries.push(row.id); const a = list.shift(); return a ? { data: null, ...a } : { data: { id: row.id }, error: null, status: 201 }; } }) }) }) };
  return { adapter: new SupabaseAdapter(db as never), tries };
};

describe("a server that cannot take any write right now", () => {
  it("holds what he said and saves it when it is back, once, under the same id", async () => {
    const { adapter, tries } = answers([{ error: { code: "PGRST003", message: "Timed out acquiring connection from connection pool." }, status: 504 }]);
    const store = new Store(adapter);
    const id = await store.create("U", "chat", { text: "Move practice to six" });
    expect(store.queueLen()).toBe(1);
    await store.reconnect();
    expect(store.queueLen()).toBe(0);
    expect(tries).toEqual([id, id]);
  });

  it("reads a gateway's own page the same way", () => {
    expect(isNetworkError(withStatus({ message: "<html>Bad Gateway</html>" }, 502))).toBe(true);
    expect(isNetworkError(withStatus({ code: "57P03", message: "the database system is starting up" }, 503))).toBe(true);
  });

  it("a refusal is still a refusal, and a write the database itself fell over is never held at the head of the queue", async () => {
    for (const [error, status] of [[{ code: "42501", message: "row-level security" }, 403], [{ code: "XX000", message: "internal error" }, 500], [{ code: "57014", message: "statement timeout" }, 500], [{ code: "23505", message: "duplicate key" }, 409], [{ message: "Too Many" }, 429]] as const) {
      expect(isNetworkError(withStatus(error, status))).toBe(false);
    }
    const { adapter } = answers([{ error: { code: "42501", message: "row-level security" }, status: 403 }]);
    const store = new Store(adapter);
    await expect(store.create("U", "chat", { text: "no" })).rejects.toMatchObject({ code: "42501" });
    expect(store.queueLen()).toBe(0);
  });
});
