import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { webPushStatus, reasonFor, switchLocked, urlBase64ToUint8Array, resubscribeIfNeeded, enableWebPush, sendTestAlert, testArrival, type WebPushEnv, type WebPushStatus } from "./webPush";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));

const base: WebPushEnv = { native: false, hasServiceWorker: true, standalone: true, hasPushManager: true, permission: "default", hasKey: null, subscribed: false };

describe("one state, one sentence", () => {
  const cases: [Partial<WebPushEnv>, WebPushStatus][] = [
    [{ native: true }, "native"],
    [{ hasServiceWorker: false }, "no-sw"],
    [{ standalone: false }, "not-standalone"],
    [{ hasPushManager: false }, "no-push"],
    [{ permission: "denied" }, "denied"],
    [{ hasKey: false }, "no-key"],
    [{}, "off"],
    [{ subscribed: true }, "on"],
    [{ subscribed: true, permission: "granted" }, "on"],
    // Order matters: a Safari tab is told to add to the Home Screen before it
    // is told anything about permission, because permission is moot there.
    [{ standalone: false, permission: "denied" }, "not-standalone"],
  ];
  for (const [patch, want] of cases) {
    it(`${JSON.stringify(patch)} is ${want}`, () => {
      expect(webPushStatus({ ...base, ...patch })).toBe(want);
    });
  }

  // AUDIT 2026-09-29: "Alerts on this phone" stayed off and said nothing.
  // Every state that locks the switch must have a reason to show on its row.
  it("every state that locks the switch has a reason, and the working ones have none", () => {
    for (const s of ["no-sw", "not-standalone", "no-push", "denied", "no-key"] as WebPushStatus[]) {
      expect(switchLocked(s), s).toBe(true);
      expect(reasonFor(s).length, s).toBeGreaterThan(10);
    }
    for (const s of ["off", "on", "native"] as WebPushStatus[]) expect(reasonFor(s), s).toBe("");
    expect(reasonFor("denied")).toContain("phone or browser settings");
  });

  it("only off and on can be tapped", () => {
    expect(switchLocked("off")).toBe(false);
    expect(switchLocked("on")).toBe(false);
    for (const s of ["no-sw", "not-standalone", "no-push", "denied", "no-key", "native"] as WebPushStatus[]) expect(switchLocked(s), s).toBe(true);
  });
});

describe("the key decoder", () => {
  it("turns a base64url VAPID public key into the 65 bytes PushManager wants", () => {
    const bytes = Uint8Array.from({ length: 65 }, (_, i) => (i * 37 + 4) % 256);
    const b64url = Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(b64url).toHaveLength(87);
    const out = urlBase64ToUint8Array(b64url);
    expect(out).toHaveLength(65);
    expect(Array.from(out)).toEqual(Array.from(bytes));
  });
});

// ---- the browser, faked -----------------------------------------------------

type Store = Record<string, string>;
function storage(init: Store = {}) {
  const s: Store = { ...init };
  return { getItem: (k: string) => (k in s ? s[k]! : null), setItem: (k: string, v: string) => { s[k] = v; }, removeItem: (k: string) => { delete s[k]; }, dump: () => s };
}

function fakeWindow(opts: { session?: Store; standalone?: boolean; permission?: string } = {}) {
  const session = storage(opts.session);
  const w = {
    navigator: { standalone: opts.standalone ?? true, serviceWorker: {} },
    matchMedia: () => ({ matches: opts.standalone ?? true }),
    sessionStorage: session,
    Notification: { permission: opts.permission ?? "granted" },
    PushManager: function PushManager() {},
  };
  return { w: w as unknown as Window, session };
}

describe("silent re-subscribe tries once per session", () => {
  let getSubscription: ReturnType<typeof vi.fn>;
  let subscribe: ReturnType<typeof vi.fn>;
  const local = storage();
  beforeEach(() => {
    getSubscription = vi.fn();
    subscribe = vi.fn();
    vi.stubGlobal("localStorage", local);
    local.setItem("jarvis.webpush.v1", JSON.stringify({ on: true, endpoint: "https://push.example/old", token: "t" }));
    vi.stubGlobal("navigator", { serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription, subscribe } }) } });
    vi.stubGlobal("Notification", { permission: "granted", requestPermission: vi.fn() });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  // 24 December 2026: the app sends its own pings now, under its own key. A subscription is kept only when it was made under the key the
  // server sends with today; one made under an older key can never be sent to, so it is made again, quietly.
  it("keeps a subscription made under today's key: one look at the key, nothing else", async () => {
    local.setItem("jarvis.webpush.v1", JSON.stringify({ on: true, endpoint: "https://push.example/old", token: "t", key: "BKEY" }));
    getSubscription.mockResolvedValue({ endpoint: "https://push.example/old" });
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ publicKey: "BKEY" }) }));
    const { w } = fakeWindow();
    expect(await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, w)).toBe("kept");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("a subscription made under an older key is dropped and made again under today's, with no dialog", async () => {
    const unsubscribe = vi.fn(async () => true);
    getSubscription.mockResolvedValue({ endpoint: "https://push.example/old", unsubscribe });
    subscribe.mockResolvedValue({ endpoint: "https://push.example/new", toJSON: () => ({ endpoint: "https://push.example/new", keys: { p256dh: "p", auth: "a" } }) });
    const fetchImpl = vi.fn(async (_u: string, init?: { method?: string }) => ({ ok: true, json: async () => (init?.method === "POST" ? { token: "own" } : { publicKey: "BNEW" }) }));
    const { w } = fakeWindow();
    expect(await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, w)).toBe("resubscribed");
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect((Notification as unknown as { requestPermission: ReturnType<typeof vi.fn> }).requestPermission).not.toHaveBeenCalled();
    expect(JSON.parse(local.getItem("jarvis.webpush.v1")!)).toMatchObject({ on: true, endpoint: "https://push.example/new", key: "BNEW" });
  });

  it("the server not answering for its key leaves a working subscription alone", async () => {
    getSubscription.mockResolvedValue({ endpoint: "https://push.example/old" });
    const fetchImpl = vi.fn(async () => ({ ok: false, json: async () => ({}) }));
    const { w } = fakeWindow();
    expect(await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, w)).toBe("kept");
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("re-subscribes once when the browser lost the subscription, then stops for the session", async () => {
    getSubscription.mockResolvedValue(null);
    subscribe.mockResolvedValue({ endpoint: "https://push.example/new", toJSON: () => ({ endpoint: "https://push.example/new" }) });
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).endsWith("/api/push")) return { ok: true, json: async () => ({ publicKey: Buffer.alloc(65, 1).toString("base64url"), token: "tok" }) };
      return { ok: false, json: async () => ({}) };
    });
    const { w, session } = fakeWindow();
    const first = await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, w);
    expect(first).toBe("resubscribed");
    expect(session.getItem("jarvis.webpush.retry.v1")).toBe("1");
    // Same session, browser still says no subscription: no second attempt.
    getSubscription.mockResolvedValue(null);
    const calls = fetchImpl.mock.calls.length;
    expect(await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, w)).toBe("skipped");
    expect(fetchImpl.mock.calls.length).toBe(calls);
  });

  it("after a failure it does not try again this session", async () => {
    getSubscription.mockResolvedValue(null);
    subscribe.mockRejectedValue(new Error("push service said no"));
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ publicKey: Buffer.alloc(65, 1).toString("base64url") }) }));
    const { w, session } = fakeWindow();
    expect(await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, w)).toBe("failed");
    expect(session.getItem("jarvis.webpush.retry.v1")).toBe("1");
    const calls = fetchImpl.mock.calls.length;
    expect(await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, w)).toBe("skipped");
    expect(fetchImpl.mock.calls.length).toBe(calls);
  });

  it("does nothing when the switch was never on, or in a Safari tab", async () => {
    local.setItem("jarvis.webpush.v1", JSON.stringify({ on: false }));
    const fetchImpl = vi.fn();
    expect(await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, fakeWindow().w)).toBe("skipped");
    local.setItem("jarvis.webpush.v1", JSON.stringify({ on: true }));
    expect(await resubscribeIfNeeded({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch }, fakeWindow({ standalone: false }).w)).toBe("skipped");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("the tap asks first", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("calls Notification.requestPermission synchronously, before any await", async () => {
    const order: string[] = [];
    const requestPermission = vi.fn(() => { order.push("ask"); return Promise.resolve("denied" as NotificationPermission); });
    vi.stubGlobal("Notification", { permission: "default", requestPermission });
    vi.stubGlobal("localStorage", storage());
    const p = enableWebPush({ getToken: () => { order.push("token"); return "jwt"; } });
    // Synchronous part of the call has run: the ask came before anything else.
    expect(order[0]).toBe("ask");
    expect(await p).toBe("denied");
  });

  it("a dismissed dialog is not a denial", async () => {
    vi.stubGlobal("Notification", { permission: "default", requestPermission: vi.fn(async () => "default" as NotificationPermission) });
    vi.stubGlobal("localStorage", storage());
    expect(await enableWebPush({ getToken: () => "jwt" })).toBe("dismissed");
  });

  it("a server with no key stops before subscribing", async () => {
    vi.stubGlobal("Notification", { permission: "granted", requestPermission: vi.fn() });
    vi.stubGlobal("localStorage", storage());
    const subscribe = vi.fn();
    vi.stubGlobal("navigator", { serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription: vi.fn(async () => null), subscribe } }) } });
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ publicKey: null }) }));
    expect(await enableWebPush({ getToken: () => "jwt", fetchImpl: fetchImpl as unknown as typeof fetch })).toBe("no-key");
    expect(subscribe).not.toHaveBeenCalled();
  });
});

describe("a test alert is proven by the phone's own receipt", () => {
  const noWait = async () => {};
  const server = (answers: unknown[]) => {
    let i = 0;
    return vi.fn(async (u: string, init?: { method?: string }) => {
      if (init?.method === "POST") return { ok: true, json: async () => ({ ok: true, id: "11111111-1111-4111-8111-111111111111" }) };
      expect(u).toContain("ping=11111111-1111-4111-8111-111111111111");
      const a = answers[Math.min(i++, answers.length - 1)];
      return { ok: true, json: async () => a };
    });
  };
  it("says arrived, with the time the server measured, the moment the receipt is in", async () => {
    const f = server([{ state: "due" }, { state: "sent" }, { state: "got", ms: 1240 }]);
    const deps = { getToken: () => "jwt", fetchImpl: f as unknown as typeof fetch };
    expect(await sendTestAlert(deps)).toBe("sent");
    expect(await testArrival(deps, 12_000, noWait)).toEqual({ state: "got", ms: 1240 });
    expect(f).toHaveBeenCalledTimes(4);
  });
  it("sent and never confirmed is said as that, never as arrived", async () => {
    const f = server([{ state: "sent" }]);
    const deps = { getToken: () => "jwt", fetchImpl: f as unknown as typeof fetch };
    await sendTestAlert(deps);
    expect(await testArrival(deps, 3000, noWait)).toEqual({ state: "sent", ms: null });
  });
  it("a ping the server could not send stops the wait at once", async () => {
    const f = server([{ state: "failed", code: "NOT_SET_UP" }]);
    const deps = { getToken: () => "jwt", fetchImpl: f as unknown as typeof fetch };
    await sendTestAlert(deps);
    expect(await testArrival(deps, 12_000, noWait)).toEqual({ state: "failed", ms: null });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("an older server that gives no id is unknown, and nothing is asked", async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }));
    const deps = { getToken: () => "jwt", fetchImpl: f as unknown as typeof fetch };
    await sendTestAlert(deps);
    expect(await testArrival(deps, 12_000, noWait)).toEqual({ state: "unknown", ms: null });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
