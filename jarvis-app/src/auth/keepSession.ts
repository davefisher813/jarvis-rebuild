import type { Session, SupabaseClient } from "@supabase/supabase-js";

// HE SIGNS IN ONCE (Dave, 25 December 2026: "I don't want to need to sign in though").
//
// A sign-in is renewed about once an hour, so the first thing nearly every opening of the app does is renew it. When that renewal
// failed or took too long, the client library kept the sign-in on the phone and still told the app there was none, and the app drew the
// Sign In page over a sign-in that was perfectly good. The rules here:
//   1. Only the sign-in server saying, in its own words, that this sign-in is over ends it (`isRefusal`).
//   2. Anything else (no signal, a stall, a busy server, a hotel's Wi-Fi page) is "not yet": the sign-in stays and is renewed again.
//   3. While it waits, the app opens on the sign-in this phone remembers.

// The answers that really do end a sign-in.
const REFUSALS = new Set([
  "refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_not_found", "user_banned",
]);

export function isRefusal(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const b = body as { code?: unknown; error_code?: unknown; error?: unknown };
  return [b.code, b.error_code].some((c) => typeof c === "string" && REFUSALS.has(c)) || b.error === "invalid_grant";
}

const isRenewal = (url: string) => url.includes("/auth/v1/token") && url.includes("grant_type=refresh_token");

// The library drops the sign-in on any answer it cannot read as "try again": a 429 for too many requests, a Wi-Fi sign-in page sent
// back with a 200. So an answer that is neither a new sign-in nor a real refusal reaches it as the connection failing.
export function renewalFetch(inner: typeof fetch): typeof fetch {
  return (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const res = await inner(input, init);
    if (!isRenewal(String(input instanceof Request ? input.url : input)) || res.status >= 500) return res;
    const body: unknown = await res.clone().json().catch(() => null);
    const renewed = res.ok && typeof (body as { access_token?: unknown } | null)?.access_token === "string";
    if (renewed || (!res.ok && isRefusal(body))) return res;
    throw new TypeError("The sign-in could not be renewed yet");
  }) as typeof fetch;
}

const keyOf = (client: SupabaseClient | null): string | null => {
  const key = (client?.auth as unknown as { storageKey?: unknown } | undefined)?.storageKey;
  return typeof key === "string" ? key : null;
};

// The sign-in this phone holds, whether or not it has been renewed yet. The library removes it itself when the server refuses it.
export function rememberedSession(client: SupabaseClient | null): Session | null {
  const key = keyOf(client);
  if (!key) return null;
  try {
    const s = JSON.parse(localStorage.getItem(key) ?? "null") as Session | null;
    return s?.access_token && s.refresh_token && s.user?.id ? s : null;
  } catch { return null; }
}

// Signing out on purpose works with no signal too: the library leaves the sign-in where it is when it cannot reach the server.
export function forgetSession(client: SupabaseClient | null): void {
  const key = keyOf(client);
  if (key) { try { localStorage.removeItem(key); } catch { /* storage is off */ } }
}

// Asks the phone not to clear this app's storage to make room. Only from the Home Screen, where nothing is shown for it.
export function keepStorage(): void {
  try {
    const standalone = (navigator as { standalone?: boolean }).standalone === true || window.matchMedia?.("(display-mode: standalone)").matches;
    if (standalone) void navigator.storage?.persist?.().catch(() => false);
  } catch { /* an older browser */ }
}
