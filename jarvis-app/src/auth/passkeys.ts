import { supabase } from "./supabaseClient";

// Enable at deploy only after the project has the relying party and web origins.
export function passkeysAvailable(enabled = import.meta.env.VITE_HAIGEN_PASSKEYS === "true",
  secure = globalThis.isSecureContext, supported = typeof PublicKeyCredential !== "undefined") {
  return enabled && secure && supported;
}

type PasskeyAuth = {
  signInWithPasskey(): Promise<{ data: { session?: unknown } | null; error: unknown }>;
  registerPasskey(): Promise<{ data: unknown; error: unknown }>;
};

export async function tryPasskey(mode: "register" | "signIn", auth: PasskeyAuth | undefined = supabase?.auth): Promise<boolean> {
  if (!auth) return false;
  try {
    if (mode === "register") {
      const { data, error } = await auth.registerPasskey();
      return !error && !!data;
    }
    const { data, error } = await auth.signInWithPasskey();
    return !error && !!data?.session;
  } catch { return false; }
}
