import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseAdapter, isDuplicateKey } from "@core";
import { isNetworkError } from "../../../jarvis-core/src/core/store";
import { renewingFetch } from "../../../jarvis-core/src/core/supabaseAdapter";

// The app back from an hour in the background: its token is dead, and the first thing he sends must still land.
const sent = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map(([, i]) => new Headers((i as RequestInit).headers).get("Authorization"));
const wire = (...answers: Response[]) => vi.fn(async (_u: unknown, _i?: RequestInit) => answers.shift()!);
const no = () => new Response(JSON.stringify({ message: "JWT expired", code: "PGRST301" }), { status: 401 });
const init = { method: "POST", body: "{}", headers: { Authorization: "Bearer old" } };

afterEach(() => vi.unstubAllGlobals());

describe("a request turned away as expired", () => {
  it("goes once more with a fresh token, the same body and address", async () => {
    const f = wire(no(), new Response("ok", { status: 201 })), fresh = vi.fn(async () => "new");
    expect((await renewingFetch(f as unknown as typeof fetch, fresh)("https://x.test/a", init)).status).toBe(201);
    expect(sent(f)).toEqual(["Bearer old", "Bearer new"]);
    expect(f.mock.calls[1]![0]).toBe("https://x.test/a");
    expect(f.mock.calls[1]![1]).toMatchObject({ method: "POST", body: "{}" });
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it("goes twice and never three times", async () => {
    const f = wire(no(), no()), fresh = vi.fn(async () => "new");
    expect((await renewingFetch(f as unknown as typeof fetch, fresh)("https://x.test", init)).status).toBe(401);
    expect(f).toHaveBeenCalledTimes(2);
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it("a renewal that got no answer is the connection failing, so the store holds the write", async () => {
    for (const fresh of [async () => { throw new TypeError("The sign-in could not be renewed yet"); }, () => new Promise<string>(() => {})]) {
      const f = wire(no());
      const e = await renewingFetch(f as unknown as typeof fetch, fresh, 20)("https://x.test", init).catch((x: unknown) => x);
      expect(isNetworkError(e)).toBe(true);
      expect(f).toHaveBeenCalledTimes(1);
    }
  });

  it("is left refused when there is no fresh token or the same one", async () => {
    for (const fresh of [async () => null, async () => "old", async () => { throw new Error("refused"); }]) {
      const f = wire(no());
      expect((await renewingFetch(f as unknown as typeof fetch, fresh, 20)("https://x.test", init)).status).toBe(401);
      expect(f).toHaveBeenCalledTimes(1);
    }
  });

  it("no other answer, and no failure, is ever sent again", async () => {
    const fresh = vi.fn(async () => "new");
    for (const status of [200, 400, 403, 409, 429, 500, 503]) {
      const f = wire(new Response("", { status }));
      expect((await renewingFetch(f as unknown as typeof fetch, fresh)("https://x.test", init)).status).toBe(status);
      expect(f).toHaveBeenCalledTimes(1);
    }
    const down = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
    await expect(renewingFetch(down as unknown as typeof fetch, fresh)("https://x.test", init)).rejects.toThrow("Failed to fetch");
    expect(down).toHaveBeenCalledTimes(1);
    expect(fresh).not.toHaveBeenCalled();
  });

  it("through the real client: the row is written under the id it was first sent with", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const f = wire(no(), new Response(JSON.stringify({ id }), { status: 201, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", f);
    const a = createSupabaseAdapter("https://x.supabase.test", "anon", "old", async () => "new");
    expect(await a.create("me", "chat", { text: "hi" }, id)).toBe(id);
    expect(sent(f)).toEqual(["Bearer old", "Bearer new"]);
    expect(f.mock.calls.map(([, i]) => JSON.parse(String(i!.body)).id)).toEqual([id, id]);
  });
});

it("a second arrival of the same id is told apart from any other refusal", () => {
  expect(isDuplicateKey({ code: "23505", message: "duplicate key" })).toBe(true);
  for (const e of [{ code: "23503" }, new Error("23505"), null, "23505"]) expect(isDuplicateKey(e)).toBe(false);
});
