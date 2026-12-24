import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { limitedFetch } from "@core";

// Single auth client. Null when no credentials are set (sandbox / local dev with
// no backend); the UI handles that case. On device, set VITE_SUPABASE_URL and
// VITE_SUPABASE_ANON_KEY and this becomes a real, session-persisting client.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// NO REQUEST ON THIS CLIENT WAITS FOREVER EITHER (Dave, 23 December 2026: "I can't even send messages"). The Room, the Hub, email and sign-in all go through
// it, and one request that never answered kept Send off until the app was closed. A sign-in refresh that hangs holds every other request behind it, so it
// has the same limit. A file is given as long as it needs.
const quick = limitedFetch((...a) => fetch(...a), 15_000);
const timed: typeof fetch = (input, init) =>
  (String(input instanceof Request ? input.url : input).includes("/storage/") ? fetch(input, init) : quick(input, init));

export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { global: { fetch: timed } }) : null;
