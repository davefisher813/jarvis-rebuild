import { describe, expect, it } from "vitest";
import { isNetworkError } from "../../../jarvis-core/src/core/store";
import { limitedFetch } from "../../../jarvis-core/src/core/supabaseAdapter";

describe("a request that never comes back", () => {
  it("ends as the network failing, which the store holds and sends again", async () => {
    let aborted = false;
    const hung = ((_: unknown, init: RequestInit) => { init.signal!.addEventListener("abort", () => { aborted = true; }); return new Promise(() => {}); }) as unknown as typeof fetch;
    const e = await limitedFetch(hung, 20)("https://x.test").catch((x: unknown) => x);
    expect(isNetworkError(e)).toBe(true);
    // supabase-js hands the failure on as words only.
    expect(isNetworkError({ message: String(e), code: "" })).toBe(true);
    expect(aborted).toBe(true);
  });
  it("leaves one that does answer alone", async () => {
    const ok = (async () => new Response("hi")) as unknown as typeof fetch;
    expect(await (await limitedFetch(ok, 20)("https://x.test")).text()).toBe("hi");
  });
});
