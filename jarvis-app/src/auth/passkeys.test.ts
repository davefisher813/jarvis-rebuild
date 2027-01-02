// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { deviceName, passkeyWords, passkeysOn, phoneCan, saysOff, usedHere, type PasskeyAuth } from "./passkeys";

// PASSKEYS (his pick fine:49: "Passkey plus email fallback"). The rule these hold: nothing about a passkey is offered, drawn or claimed
// until the sign-in server itself says passkeys are switched on, and a refusal is said as what to do, never as the server's words.
// Every name and id here is made up.

const off = { code: "passkey_disabled", status: 400, name: "AuthApiError", message: "Passkeys are disabled" };
const made = (over: Partial<{ id: string; friendly_name: string; created_at: string; last_used_at: string }> = {}) =>
  ({ id: "pk-1", created_at: new Date(Date.now() - 86_400_000).toISOString(), ...over });

function lib(over: Partial<{ signIn: unknown; register: unknown; start: unknown; list: unknown; update: unknown; del: unknown }> = {}) {
  const auth = {
    signInWithPasskey: vi.fn(async () => over.signIn ?? { data: { session: {}, user: {} }, error: null }),
    registerPasskey: vi.fn(async () => over.register ?? { data: made(), error: null }),
    passkey: {
      startAuthentication: vi.fn(async () => over.start ?? { data: { challenge_id: "c-1" }, error: null }),
      list: vi.fn(async () => over.list ?? { data: [], error: null }),
      update: vi.fn(async (p: { passkeyId: string; friendlyName: string }) => over.update ?? { data: made({ id: p.passkeyId, friendly_name: p.friendlyName }), error: null }),
      delete: vi.fn(async () => over.del ?? { data: null, error: null }),
    },
  };
  return auth as unknown as PasskeyAuth & typeof auth;
}

beforeEach(() => { localStorage.clear(); });

describe("what has to be true before a passkey is offered", () => {
  it("a build with no backend offers nothing and asks nobody", async () => {
    const p = passkeysOn(null, () => true);
    expect(p.can()).toBe(false);
    expect(await p.offered()).toBe("off");
    expect(await p.list()).toEqual({ state: "off" });
    expect(await p.signIn()).toEqual({ ok: false, why: "failed" });
  });

  it("a phone that cannot hold one is never offered one, and the server is not asked", async () => {
    const auth = lib();
    const p = passkeysOn(auth, () => false);
    expect(await p.offered()).toBe("off");
    expect(auth.passkey.startAuthentication).not.toHaveBeenCalled();
  });

  it("the server's yes is the only thing that turns it on, asked once per page load", async () => {
    const auth = lib();
    const p = passkeysOn(auth, () => true);
    expect(await p.offered()).toBe("on");
    expect(await p.offered()).toBe("on");
    expect(auth.passkey.startAuthentication).toHaveBeenCalledTimes(1);
  });

  it("the server saying passkeys are disabled is off, and so is a server too old to know the route", async () => {
    expect(await passkeysOn(lib({ start: { data: null, error: off } }), () => true).offered()).toBe("off");
    expect(await passkeysOn(lib({ start: { data: null, error: { status: 404 } } }), () => true).offered()).toBe("off");
    expect(saysOff(off)).toBe(true);
    expect(saysOff({ status: 500 })).toBe(false);
    expect(saysOff(null)).toBe(false);
  });

  it("no answer is unknown, never on: a failed call and a thrown one", async () => {
    expect(await passkeysOn(lib({ start: { data: null, error: { status: 500 } } }), () => true).offered()).toBe("unknown");
    const auth = lib();
    auth.passkey.startAuthentication.mockRejectedValueOnce(new TypeError("offline"));
    expect(await passkeysOn(auth, () => true).offered()).toBe("unknown");
  });

  it("the native app and a browser with no WebAuthn cannot hold one", () => {
    const w = window as unknown as { PublicKeyCredential?: unknown; Capacitor?: unknown };
    const had = Object.getOwnPropertyDescriptor(navigator, "credentials");
    try {
      delete w.PublicKeyCredential;
      expect(phoneCan()).toBe(false);
      w.PublicKeyCredential = function PublicKeyCredential() {};
      Object.defineProperty(navigator, "credentials", { configurable: true, value: { get: () => {}, create: () => {} } });
      expect(phoneCan()).toBe(true);
      w.Capacitor = { isNativePlatform: () => true };
      expect(phoneCan()).toBe(false);
      // The bundle carries the core on the web too: its presence says nothing, asking it does.
      w.Capacitor = { isNativePlatform: () => false };
      expect(phoneCan()).toBe(true);
    } finally {
      delete w.PublicKeyCredential; delete w.Capacitor;
      if (had) Object.defineProperty(navigator, "credentials", had); else delete (navigator as unknown as { credentials?: unknown }).credentials;
    }
  });
});

describe("signing in", () => {
  it("a passkey that signs in is remembered as a fact about this phone, and nothing about who", async () => {
    const p = passkeysOn(lib(), () => true);
    expect(usedHere()).toBe(false);
    expect(await p.signIn()).toEqual({ ok: true });
    expect(usedHere()).toBe(true);
    // Two facts about the phone and the server, and nothing about who.
    expect(Object.keys(localStorage).sort()).toEqual(["haigen.passkey.here.v1"]);
    expect(localStorage.getItem("haigen.passkey.here.v1")).toBe("1");
    await p.offered();
    expect(Object.keys(localStorage).sort()).toEqual(["haigen.passkey.here.v1", "haigen.passkey.server.v1"]);
    expect(localStorage.getItem("haigen.passkey.server.v1")).toBe("on");
  });

  it("closing the phone's sheet is said as cancelled, whether the library answers or throws", async () => {
    expect(await passkeysOn(lib({ signIn: { data: null, error: { name: "NotAllowedError", code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY" } } }), () => true).signIn()).toEqual({ ok: false, why: "cancelled" });
    expect(await passkeysOn(lib({ signIn: { data: null, error: { name: "WebAuthnError", code: "ERROR_CEREMONY_ABORTED" } } }), () => true).signIn()).toEqual({ ok: false, why: "cancelled" });
    const auth = lib();
    auth.signInWithPasskey.mockRejectedValueOnce(Object.assign(new Error("x"), { name: "AbortError" }));
    expect(await passkeysOn(auth, () => true).signIn()).toEqual({ ok: false, why: "cancelled" });
  });

  it("a server that switched passkeys off since the page opened is off from then on, and the phone stops leading with it", async () => {
    localStorage.setItem("haigen.passkey.here.v1", "1");
    const p = passkeysOn(lib({ signIn: { data: null, error: off } }), () => true);
    expect(await p.offered()).toBe("on");
    expect(await p.signIn()).toEqual({ ok: false, why: "off" });
    expect(await p.offered()).toBe("off");
    expect(usedHere()).toBe(false);
  });

  it("anything else is a failure, and a failure never marks the phone", async () => {
    expect(await passkeysOn(lib({ signIn: { data: null, error: { status: 500, message: "boom" } } }), () => true).signIn()).toEqual({ ok: false, why: "failed" });
    expect(usedHere()).toBe(false);
  });
});

describe("the account's own passkeys", () => {
  it("are listed newest first, by the name they were given", async () => {
    const older = new Date(Date.now() - 5 * 86_400_000).toISOString(), newer = new Date(Date.now() - 86_400_000).toISOString();
    const p = passkeysOn(lib({ list: { data: [made({ id: "a", friendly_name: "Mac", created_at: older, last_used_at: newer }), made({ id: "b", created_at: newer })], error: null } }), () => true);
    expect(await p.list()).toEqual({ state: "on", keys: [{ id: "b", name: "Passkey", made: newer }, { id: "a", name: "Mac", made: older, used: newer }] });
  });

  it("a server that never said yes is never called a failed read: any refusal it gives is simply not offered", async () => {
    expect(await passkeysOn(lib({ list: { data: null, error: off } }), () => true).list()).toEqual({ state: "off" });
    expect(await passkeysOn(lib({ list: { data: null, error: { status: 503 } } }), () => true).list()).toEqual({ state: "off" });
    expect(await passkeysOn(lib({ list: { data: null, error: { status: 400, code: "something_this_code_does_not_know" } } }), () => true).list()).toEqual({ state: "off" });
    expect(await passkeysOn(lib({ list: { data: {}, error: null } }), () => true).list()).toEqual({ state: "off" });
    const auth = lib();
    auth.passkey.list.mockRejectedValueOnce(new TypeError("offline"));
    expect(await passkeysOn(auth, () => true).list()).toEqual({ state: "off" });
  });

  it("once the server has said yes to this phone, a read that failed is unread, never an empty list and never gone", async () => {
    expect(await passkeysOn(lib(), () => true).list()).toEqual({ state: "on", keys: [] });
    expect(await passkeysOn(lib({ list: { data: null, error: { status: 503 } } }), () => true).list()).toEqual({ state: "unread" });
    const auth = lib();
    auth.passkey.list.mockRejectedValueOnce(new TypeError("offline"));
    expect(await passkeysOn(auth, () => true).list()).toEqual({ state: "unread" });
    // And the server saying it is off again is believed at once.
    expect(await passkeysOn(lib({ list: { data: null, error: off } }), () => true).list()).toEqual({ state: "off" });
    expect(await passkeysOn(lib({ list: { data: null, error: { status: 503 } } }), () => true).list()).toEqual({ state: "off" });
  });

  it("a new one is named after the phone when the server gave it no name", async () => {
    const auth = lib();
    const r = await passkeysOn(auth, () => true).add();
    expect(r.ok).toBe(true);
    expect(auth.passkey.update).toHaveBeenCalledWith({ passkeyId: "pk-1", friendlyName: deviceName() });
    expect(r.ok && r.passkey?.name).toBe(deviceName());
    expect(usedHere()).toBe(true);
  });

  it("a name the server gave is kept, and a name that could not be saved does not undo the passkey", async () => {
    const named = lib({ register: { data: made({ friendly_name: "Work Laptop" }), error: null } });
    const r = await passkeysOn(named, () => true).add();
    expect(named.passkey.update).not.toHaveBeenCalled();
    expect(r.ok && r.passkey?.name).toBe("Work Laptop");
    const auth = lib({ update: { data: null, error: { status: 500 } } });
    const r2 = await passkeysOn(auth, () => true).add();
    expect(r2.ok && r2.passkey?.name).toBe("Passkey");
  });

  it("a phone that already holds one for this account is told so", async () => {
    expect(await passkeysOn(lib({ register: { data: null, error: { name: "InvalidStateError", code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" } } }), () => true).add()).toEqual({ ok: false, why: "already" });
    expect(await passkeysOn(lib({ register: { data: null, error: off } }), () => true).add()).toEqual({ ok: false, why: "off" });
    expect(await passkeysOn(lib({ register: { data: null, error: { name: "NotAllowedError" } } }), () => true).add()).toEqual({ ok: false, why: "cancelled" });
  });

  it("remove asks the server for that one and says whether it went", async () => {
    const auth = lib();
    expect(await passkeysOn(auth, () => true).remove("pk-9")).toBe(true);
    expect(auth.passkey.delete).toHaveBeenCalledWith({ passkeyId: "pk-9" });
    expect(await passkeysOn(lib({ del: { data: null, error: { status: 500 } } }), () => true).remove("pk-9")).toBe(false);
  });
});

describe("the words", () => {
  it("every refusal says the cause and what to do, and never the server's own words", () => {
    for (const doing of ["signin", "add"] as const) {
      for (const why of ["cancelled", "off", "already", "failed"] as const) {
        const w = passkeyWords(why, doing);
        expect(w).not.toMatch(/passkey_disabled|WebAuthn|NotAllowed|\.\.\.|\u2014/);
        expect(w.length).toBeLessThan(70);
      }
    }
    expect(passkeyWords("off", "signin")).toBe("Passkeys Are Not Switched On Yet \u00b7 Continue With Email");
    expect(passkeyWords("cancelled", "signin")).toContain("Continue With Email");
  });

  it("a passkey is named after the kind of device, never a person", () => {
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("iPhone");
    expect(deviceName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe("Mac");
    expect(deviceName("Mozilla/5.0 (Linux; Android 15; Pixel) Mobile")).toBe("Android Phone");
    expect(deviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("Windows PC");
    expect(deviceName("")).toBe("This Device");
  });
});
