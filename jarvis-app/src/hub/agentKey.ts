// THE KEY DOOR (migration 0079, Dave's order of 20 December 2026: "Set it up so they're all wired in"). A key for one of his
// assistants is made HERE, on his device, from the platform's secure random source. Only its SHA-256 hash is sent to the database
// (connection_key_set); the key itself is shown to him once, in the sheet, for him to paste into that assistant's own secret
// setting. It is never stored, logged, sent anywhere else, or readable again: lose it and he makes a new one.

import { sha256Hex } from "../substrate/canonical";

export const AGENT_KEY_PREFIX = "jarvis_agent_";

/** jarvis_agent_ and 43 URL-safe characters (32 random bytes): what the gateway accepts (prefix and at least 32 more). */
export function makeAgentKey(random: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  const bytes = random(new Uint8Array(32));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return AGENT_KEY_PREFIX + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The hash the gateway looks a key up by: SHA-256 of the whole key, prefix included, lowercase hex. */
export function agentKeyHash(key: string): Promise<string> {
  return sha256Hex(key);
}
