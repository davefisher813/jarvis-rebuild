import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { limitedFetch } from "@core";
import { rememberedSession, renewalFetch } from "./keepSession";

// Single auth client. Null when no credentials are set (sandbox / local dev with
// no backend); the UI handles that case. On device, set VITE_SUPABASE_URL and
// VITE_SUPABASE_ANON_KEY and this becomes a real, session-persisting client.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// NO REQUEST ON THIS CLIENT WAITS FOREVER EITHER (Dave, 23 December 2026: "I can't even send messages"). The Room, the Hub, email and sign-in all go through
// it, and one request that never answered kept Send off until the app was closed. A sign-in refresh that hangs holds every other request behind it, so it
// has the same limit. A file is given as long as it needs.
const quick = renewalFetch(limitedFetch((...a) => fetch(...a), 15_000));
const timed: typeof fetch = (input, init) => {
  const to = String(input instanceof Request ? input.url : input);
  // While a sign-in waits to be renewed the library asks as nobody, and the server answers nobody with an empty list. Said as the
  // connection failing instead, so no page reads as empty when it is only waiting (25 December 2026).
  if (!to.includes("/auth/v1/") && new Headers(init?.headers).get("Authorization") === `Bearer ${anonKey}` && rememberedSession(supabase)) {
    return Promise.reject(new TypeError("The sign-in could not be renewed yet"));
  }
  return to.includes("/storage/") ? fetch(input, init) : quick(input, init);
};

// PASSKEYS (fine:49). The library keeps its passkey calls behind this switch and throws without it. It changes nothing else: no request
// is made and no door is offered until auth/passkeys.ts asks, and it asks only what the sign-in server says it has switched on.
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { global: { fetch: timed }, auth: { experimental: { passkey: true } } }) : null;
