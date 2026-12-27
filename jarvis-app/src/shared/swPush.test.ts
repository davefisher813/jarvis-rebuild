import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// public/sw.js is a classic worker script, not a module, so it is loaded the
// way the browser loads it: as text, with a fake `self`. What is proven: a
// push with a payload shows that payload; a push with garbage still shows a
// generic alert (Clemenza, condition 5: a dropped push is the quietest failure
// and iOS revokes the subscription after a few of them); a tap opens the app.

function loadWorker() {
  const src = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
  const listeners = new Map<string, (e: unknown) => void>();
  const showNotification = vi.fn(async () => {});
  const openWindow = vi.fn(async () => null);
  const clients: { matchAll: ReturnType<typeof vi.fn>; openWindow: typeof openWindow; claim: () => Promise<void> } = {
    matchAll: vi.fn(async () => []),
    openWindow,
    claim: async () => {},
  };
  const self = {
    addEventListener: (name: string, fn: (e: unknown) => void) => { listeners.set(name, fn); },
    registration: { showNotification },
    clients,
    skipWaiting: async () => {},
    location: { origin: "https://app.example" },
  };
  /** What the worker put in each cache it opened, by cache name and key. */
  const kept = new Map<string, Response>();
  let cachesBroken = false;
  const caches = { open: async (name: string) => { if (cachesBroken) throw new Error("no storage"); return { addAll: async () => {}, match: async () => undefined, put: async (key: string, res: Response) => { kept.set(name + " " + key, res); }, keys: async () => [] }; }, keys: async () => [], delete: async () => true, match: async () => undefined };
  const fetched = vi.fn(async (_u: string, _i?: unknown) => new Response(""));
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  new Function("self", "caches", "fetch", "Response", "URL", "setTimeout", src)(self, caches, fetched, Response, URL, setTimeout);
  return { listeners, showNotification, clients, fetched, kept, breakCaches: () => { cachesBroken = true; } };
}

function pushEvent(payload: unknown, parseable = true) {
  const waits: Promise<unknown>[] = [];
  return {
    e: {
      data: { json: () => { if (!parseable) throw new SyntaxError("garbage"); return payload; } },
      waitUntil: (p: Promise<unknown>) => { waits.push(p); },
    },
    settle: () => Promise.all(waits),
  };
}

describe("the worker shows every push", () => {
  it("registers push and notificationclick handlers", () => {
    const { listeners } = loadWorker();
    expect(listeners.has("push")).toBe(true);
    expect(listeners.has("notificationclick")).toBe(true);
  });

  it("shows the server's payload as sent", async () => {
    const { listeners, showNotification } = loadWorker();
    const { e, settle } = pushEvent({ title: "Morning Brief", body: "Three things today", tag: "brief", url: "/today", icon: "/icon-192.png", badge: "/icon-192.png", actions: [] });
    listeners.get("push")!(e);
    await settle();
    expect(showNotification).toHaveBeenCalledTimes(1);
    const [title, opts] = showNotification.mock.calls[0] as unknown as [string, { body: string; tag: string; data: { url: string } }];
    expect(title).toBe("Morning Brief");
    expect(opts.body).toBe("Three things today");
    expect(opts.tag).toBe("brief");
    expect(opts.data.url).toBe("/today");
  });

  it("shows a generic alert for a payload it cannot parse, never nothing", async () => {
    const { listeners, showNotification } = loadWorker();
    const { e, settle } = pushEvent(null, false);
    listeners.get("push")!(e);
    await settle();
    expect(showNotification).toHaveBeenCalledTimes(1);
    const [title, opts] = showNotification.mock.calls[0] as unknown as [string, { body: string; data: { url: string } }];
    expect(title).toBe("HAiGEN");
    expect(opts.body.length).toBeGreaterThan(0);
    expect(opts.data.url).toBe("/");
  });

  it("shows a generic alert for a push with no data at all", async () => {
    const { listeners, showNotification } = loadWorker();
    const waits: Promise<unknown>[] = [];
    listeners.get("push")!({ data: null, waitUntil: (p: Promise<unknown>) => { waits.push(p); } });
    await Promise.all(waits);
    expect(showNotification).toHaveBeenCalledTimes(1);
    expect((showNotification.mock.calls[0] as unknown as [string])[0]).toBe("HAiGEN");
  });

  it("a tap opens the app at the payload's url when no window is open", async () => {
    const { listeners, clients } = loadWorker();
    const waits: Promise<unknown>[] = [];
    listeners.get("notificationclick")!({ notification: { close: () => {}, data: { url: "/today" } }, waitUntil: (p: Promise<unknown>) => { waits.push(p); } });
    await Promise.all(waits);
    expect(clients.openWindow).toHaveBeenCalledWith("/today");
  });

  it("a tap focuses an open window and tells it where to go", async () => {
    const { listeners, clients } = loadWorker();
    const focus = vi.fn(async () => {});
    const postMessage = vi.fn();
    clients.matchAll.mockResolvedValue([{ focus, postMessage }]);
    const waits: Promise<unknown>[] = [];
    listeners.get("notificationclick")!({ notification: { close: () => {}, data: { url: "/today" } }, waitUntil: (p: Promise<unknown>) => { waits.push(p); } });
    await Promise.all(waits);
    expect(postMessage).toHaveBeenCalledWith({ type: "jarvis:open", url: "/today", at: expect.any(Number) });
    expect(focus).toHaveBeenCalled();
    expect(clients.openWindow).not.toHaveBeenCalled();
  });
});

// 24 December 2026 (Dave: "The ping system has to be flawless"). A push service saying yes is only "sent". Arrival is this phone saying so.
describe("the worker tells the server a ping arrived", () => {
  const PING = { title: "Dot", body: "Practice moved", tag: "message:x", url: "/?open=room", ping: "11111111-1111-4111-8111-111111111111", k: "abcDEF_-0123" };
  it("posts the receipt after the alert is on the screen, with the ping's id and key and no words", async () => {
    const { listeners, showNotification, fetched } = loadWorker();
    const order: string[] = [];
    showNotification.mockImplementation(async () => { order.push("shown"); });
    fetched.mockImplementation(async () => { order.push("receipt"); return new Response(""); });
    const { e, settle } = pushEvent(PING);
    listeners.get("push")!(e);
    await settle();
    expect(order).toEqual(["shown", "receipt"]);
    const [url, init] = fetched.mock.calls[0] as unknown as [string, { method: string }];
    expect(url).toBe("/api/agent?got=11111111-1111-4111-8111-111111111111&k=abcDEF_-0123");
    expect(init.method).toBe("POST");
    expect(url).not.toContain("Practice");
  });
  it("a push with no ping id posts nothing, and still shows", async () => {
    const { listeners, showNotification, fetched } = loadWorker();
    const { e, settle } = pushEvent({ title: "Morning Brief", body: "Three things" });
    listeners.get("push")!(e);
    await settle();
    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(fetched).not.toHaveBeenCalled();
  });
  it("a receipt that cannot be posted never breaks the alert", async () => {
    const { listeners, showNotification, fetched } = loadWorker();
    fetched.mockImplementation(async () => { throw new Error("offline"); });
    const { e, settle } = pushEvent(PING);
    listeners.get("push")!(e);
    await expect(settle()).resolves.toBeTruthy();
    expect(showNotification).toHaveBeenCalledTimes(1);
  });
  it("a tap says it was opened", async () => {
    const { listeners, fetched } = loadWorker();
    const waits: Promise<unknown>[] = [];
    listeners.get("notificationclick")!({ notification: { close: () => {}, data: { url: "/?open=room", ping: PING.ping, k: PING.k } }, waitUntil: (p: Promise<unknown>) => { waits.push(p); } });
    await Promise.all(waits);
    expect((fetched.mock.calls[0] as unknown as [string])[0]).toBe("/api/agent?got=11111111-1111-4111-8111-111111111111&k=abcDEF_-0123&o=1");
  });
});

// 27 December 2026, line 27 of his list: a notification opens the exact thing. The address the server built names it by id, and the worker
// hands that address on untouched, three ways, so it lands whatever state the app is in.
describe("the worker carries the exact thing to the app", () => {
  const ID = "22222222-2222-4222-8222-222222222222";
  const URL_ = `/?open=room&what=message&id=${ID}`;
  const tap = (listeners: Map<string, (e: unknown) => void>, url: string | undefined = URL_) => {
    const waits: Promise<unknown>[] = [];
    listeners.get("notificationclick")!({ notification: { close: () => {}, data: url === undefined ? {} : { url } }, waitUntil: (p: Promise<unknown>) => { waits.push(p); } });
    return Promise.all(waits);
  };
  it("the address in the push is the address on the alert, id and all", async () => {
    const { listeners, showNotification } = loadWorker();
    const { e, settle } = pushEvent({ title: "Dot", body: "Practice moved", url: URL_ });
    listeners.get("push")!(e);
    await settle();
    expect((showNotification.mock.calls[0] as unknown as [string, { data: { url: string } }])[1].data.url).toBe(URL_);
  });
  it("app closed: the new window opens at that address", async () => {
    const { listeners, clients } = loadWorker();
    await tap(listeners);
    expect(clients.openWindow).toHaveBeenCalledWith(URL_);
  });
  it("app open, in front or behind: the window is told that address and brought forward", async () => {
    const { listeners, clients } = loadWorker();
    const focus = vi.fn(async () => {}), postMessage = vi.fn();
    clients.matchAll.mockResolvedValue([{ focus, postMessage }]);
    await tap(listeners);
    expect(postMessage).toHaveBeenCalledWith({ type: "jarvis:open", url: URL_, at: expect.any(Number) });
    expect(focus).toHaveBeenCalled();
  });
  it("either way a note of the tap is left for the app: the address and a time, stamped the same as the message, and no word", async () => {
    const { listeners, clients, kept } = loadWorker();
    const postMessage = vi.fn();
    clients.matchAll.mockResolvedValue([{ focus: async () => {}, postMessage }]);
    await tap(listeners);
    const note = (await kept.get("jarvis-tap-v1 /__tapped")!.json()) as { url: string; at: number };
    expect(Object.keys(note).sort()).toEqual(["at", "url"]);
    expect(note.url).toBe(URL_);
    expect(note.at).toBe((postMessage.mock.calls[0] as unknown as [{ at: number }])[0].at);
    const closed = loadWorker();
    await tap(closed.listeners);
    expect(closed.kept.has("jarvis-tap-v1 /__tapped")).toBe(true);
  });
  it("a phone that cannot keep the note still opens the app where the alert pointed", async () => {
    const { listeners, clients, breakCaches } = loadWorker();
    breakCaches();
    await expect(tap(listeners)).resolves.toBeTruthy();
    expect(clients.openWindow).toHaveBeenCalledWith(URL_);
  });
  it("the note outlives a new worker taking over: its cache is one the worker keeps", () => {
    const src = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
    expect(src).toMatch(/const KEEP = \[[^\]]*TAP_CACHE[^\]]*\]/);
  });
  it("the app and the worker call the note by the same names", () => {
    const hook = readFileSync(join(process.cwd(), "src", "push", "usePhonePings.ts"), "utf8");
    const sw = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
    for (const name of ['"jarvis-tap-v1"', '"/__tapped"']) { expect(hook).toContain(name); expect(sw).toContain(name); }
  });
});
