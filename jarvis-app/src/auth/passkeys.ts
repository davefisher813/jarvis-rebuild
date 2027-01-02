import { supabase } from "./supabaseClient";

// PASSKEYS (his pick fine:49: "Passkey plus email fallback"). A passkey is a key the phone keeps and unlocks with its own lock; nothing
// is typed and nothing is mailed. Email stays the way in for everyone, always: a passkey is never the only door.
//
// WHAT HAS TO BE TRUE BEFORE A PASSKEY IS OFFERED, and nothing here guesses any of it:
//   1. The phone's browser can hold one (`phoneCan`). The installed native iPhone app cannot yet: it needs an Associated Domains
//      entitlement and the site's own apple-app-site-association file, which are a native build's.
//   2. The sign-in server has passkeys switched on. That is a setting in the Supabase dashboard (Authentication, Passkeys), not code, and
//      the server says so itself: its answer is read from the call (`passkey_disabled`, or no such route on an older server) and never
//      from a flag compiled into the app. Until it is on, no passkey line is drawn anywhere and the app is exactly as it was.
// The key itself never reaches this code: the library hands the browser the server's challenge and hands the server the browser's answer.

export type Passkey = { id: string; name: string; /** ISO, when it was added. */ made: string; /** ISO, when it last signed in, if ever. */ used?: string };
export type PasskeyWhy =
  /** He closed the phone's own sheet, or the phone had no passkey for this site. The phone does not say which. */
  | "cancelled"
  /** The server has passkeys switched off. */
  | "off"
  /** This phone already holds a passkey for this account. */
  | "already"
  /** Anything else: no signal, a server fault. */
  | "failed";
export type PasskeyResult = { ok: true } | { ok: false; why: PasskeyWhy };
export type PasskeyList = { state: "on"; keys: Passkey[] } | { state: "off" } | { state: "unread" };

/** What the server said, narrowed to what the library hands back. */
type Failure = { code?: unknown; status?: unknown; name?: unknown; message?: unknown } | null | undefined;
type Listed = { id: string; friendly_name?: string; created_at: string; last_used_at?: string };
/** The part of the sign-in library this module uses, so a test can stand in for it. */
export type PasskeyAuth = {
  signInWithPasskey(): Promise<{ data: unknown; error: Failure }>;
  registerPasskey(): Promise<{ data: { id: string; friendly_name?: string; created_at: string } | null; error: Failure }>;
  passkey: {
    startAuthentication(): Promise<{ data: unknown; error: Failure }>;
    list(): Promise<{ data: Listed[] | null; error: Failure }>;
    update(p: { passkeyId: string; friendlyName: string }): Promise<{ data: Listed | null; error: Failure }>;
    delete(p: { passkeyId: string }): Promise<{ data: null; error: Failure }>;
  };
};

/** The server saying passkeys are not switched on: its own code, or a server too old to have the route at all. */
export function saysOff(e: Failure): boolean {
  if (!e) return false;
  return e.code === "passkey_disabled" || e.status === 404;
}
/** He closed the phone's sheet, or it timed out, or the phone had nothing to offer. */
function saysCancelled(e: Failure): boolean {
  if (!e) return false;
  const name = typeof e.name === "string" ? e.name : "", code = typeof e.code === "string" ? e.code : "";
  return name === "NotAllowedError" || name === "AbortError" || code === "ERROR_CEREMONY_ABORTED";
}
const saysAlready = (e: Failure): boolean => !!e && (e.name === "InvalidStateError" || e.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED");
const whyOf = (e: Failure): PasskeyWhy => (saysOff(e) ? "off" : saysAlready(e) ? "already" : saysCancelled(e) ? "cancelled" : "failed");

/** This phone's browser can hold a passkey. Never true in the native app: see the note at the top. */
export function phoneCan(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const win = window as Window & { Capacitor?: { isNativePlatform?: () => boolean }; PublicKeyCredential?: unknown };
  if (win.Capacitor?.isNativePlatform?.() === true) return false;
  return typeof win.PublicKeyCredential === "function" && typeof navigator.credentials?.get === "function" && typeof navigator.credentials?.create === "function";
}

// THIS PHONE HAS USED ONE. A fact about the phone, not about anybody: no name, no account, no words. It only decides which button on
// the sign-in page is the filled one, so a phone that signs in by passkey leads with it and a new phone leads with email.
const HERE_KEY = "haigen.passkey.here.v1";
export function usedHere(): boolean { try { return localStorage.getItem(HERE_KEY) === "1"; } catch { return false; } }
function markHere(on: boolean): void { try { if (on) localStorage.setItem(HERE_KEY, "1"); else localStorage.removeItem(HERE_KEY); } catch { /* private mode: the button just stays second */ } }

// THE SERVER HAS SAID YES BEFORE, TO THIS PHONE. Only then may a read that fails be called a failure ("Passkeys Could Not Be Read");
// on a server that never said yes, a refusal this code does not recognise is "not offered", like every provider the app waits on. A
// line about passkeys is never drawn on a guess, in either direction.
const SERVER_KEY = "haigen.passkey.server.v1";
function saidYes(): boolean { try { return localStorage.getItem(SERVER_KEY) === "on"; } catch { return false; } }
function markServer(on: boolean): void { try { if (on) localStorage.setItem(SERVER_KEY, "on"); else localStorage.removeItem(SERVER_KEY); } catch { /* private mode */ } }

/** What to call a passkey made on this phone, from what the browser says it is. Never a person's name. */
export function deviceName(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): string {
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "Android Phone" : "Android Tablet";
  if (/Macintosh|Mac OS X/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows PC";
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Linux/.test(ua)) return "Linux Computer";
  return "This Device";
}

const face = (k: Listed): Passkey => ({ id: k.id, name: (k.friendly_name ?? "").trim() || "Passkey", made: k.created_at, ...(k.last_used_at ? { used: k.last_used_at } : {}) });

export type Passkeys = ReturnType<typeof passkeysOn>;

/** The passkey doors over one sign-in client. `auth` null is a build with no backend: nothing is offered. */
export function passkeysOn(auth: PasskeyAuth | null, can: () => boolean = phoneCan) {
  let asked: Promise<"on" | "off" | "unknown"> | null = null;
  return {
    /** This phone can hold one. */
    can: (): boolean => !!auth && can(),
    usedHere,
    /**
     * Whether the sign-in page may offer a passkey: the server's own answer, asked once per page load and only on a phone that can
     * hold one. It asks for a sign-in challenge and uses nothing in it; a refusal that is not "switched off" is unknown, never on.
     */
    offered(): Promise<"on" | "off" | "unknown"> {
      if (!auth || !can()) return Promise.resolve("off");
      if (!asked) {
        asked = auth.passkey.startAuthentication().then(
          (r) => {
            if (!r.error) { markServer(true); return "on"; }
            if (saysOff(r.error)) { markServer(false); return "off"; }
            return "unknown";
          },
          () => "unknown" as const,
        );
      }
      return asked;
    },
    /** Sign in with a passkey this phone holds. The session arrives through the client's own sign-in event, like every other way in. */
    async signIn(): Promise<PasskeyResult> {
      if (!auth || !can()) return { ok: false, why: "failed" };
      try {
        const r = await auth.signInWithPasskey();
        if (r.error) {
          const why = whyOf(r.error);
          if (why === "off") { asked = Promise.resolve("off"); markHere(false); markServer(false); }
          return { ok: false, why: why === "already" ? "failed" : why };
        }
        markHere(true);
        return { ok: true };
      } catch (e) {
        return { ok: false, why: whyOf(e as Failure) === "cancelled" ? "cancelled" : "failed" };
      }
    },
    /**
     * The signed-in account's passkeys, newest first. "on" is only a list the server handed back. "off" is the server saying so, or any
     * refusal from a server that has never said yes to this phone. "unread" is a read that failed on a server that has: never an
     * empty list, and never said about a server that may not have passkeys at all.
     */
    async list(): Promise<PasskeyList> {
      if (!auth) return { state: "off" };
      const failed = (): PasskeyList => (saidYes() ? { state: "unread" } : { state: "off" });
      try {
        const r = await auth.passkey.list();
        if (r.error) { if (saysOff(r.error)) { markServer(false); return { state: "off" }; } return failed(); }
        if (!Array.isArray(r.data)) return failed();
        markServer(true);
        const keys = r.data.map(face).sort((a, b) => (a.made < b.made ? 1 : a.made > b.made ? -1 : 0));
        return { state: "on", keys };
      } catch { return failed(); }
    },
    /** Make a passkey on this phone for the signed-in account, and name it after the phone when the server gave it no name. */
    async add(): Promise<PasskeyResult & { passkey?: Passkey }> {
      if (!auth || !can()) return { ok: false, why: "failed" };
      try {
        const r = await auth.registerPasskey();
        if (r.error || !r.data) return { ok: false, why: whyOf(r.error) };
        markHere(true);
        let made: Listed = r.data;
        if (!(made.friendly_name ?? "").trim()) {
          // The name is a convenience: a passkey that could not be named is still a passkey.
          const named = await auth.passkey.update({ passkeyId: made.id, friendlyName: deviceName() }).catch(() => null);
          made = named?.data ?? { ...made, friendly_name: named && !named.error ? deviceName() : "" };
        }
        return { ok: true, passkey: face(made) };
      } catch (e) {
        return { ok: false, why: whyOf(e as Failure) };
      }
    },
    /** Take one off the account. The key left on a phone is then refused by the server; it cannot be put back, only made again. */
    async remove(id: string): Promise<boolean> {
      if (!auth) return false;
      try { return !(await auth.passkey.delete({ passkeyId: id })).error; } catch { return false; }
    },
  };
}

/** The app's own: the one sign-in client, or nothing in a build with no backend. */
export const passkeys = passkeysOn(supabase ? (supabase.auth as unknown as PasskeyAuth) : null);

/** What a refused passkey says: the cause, then what to do, never the server's own words. Nothing is said for a door that is simply shut. */
export function passkeyWords(why: PasskeyWhy, doing: "signin" | "add"): string {
  if (doing === "signin") {
    if (why === "cancelled") return "No Passkey Was Used \u00b7 Try Again or Continue With Email";
    if (why === "off") return "Passkeys Are Not Switched On Yet \u00b7 Continue With Email";
    return "Couldn't Sign In With a Passkey \u00b7 Continue With Email";
  }
  if (why === "cancelled") return "No Passkey Was Added \u00b7 Try Again When You're Ready";
  if (why === "already") return "This Phone Already Has a Passkey for This Account";
  if (why === "off") return "Passkeys Are Not Switched On Yet \u00b7 Email Still Signs You In";
  return "Couldn't Add a Passkey \u00b7 Try Again";
}
