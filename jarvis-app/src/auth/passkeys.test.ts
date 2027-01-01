import { expect, it, vi } from "vitest";
import { passkeysAvailable, tryPasskey } from "./passkeys";

it("requires a configured project, secure origin and passkey support", () => {
  expect(passkeysAvailable(true, true, true)).toBe(true);
  for (const flags of [[false,true,true],[true,false,true],[true,true,false]] as const)
    expect(passkeysAvailable(flags[0], flags[1], flags[2])).toBe(false);
});
it("never reports a cancelled registration or a missing session as success", async () => {
  const auth = { registerPasskey: vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue({ data: {}, error: null }),
    signInWithPasskey: vi.fn().mockResolvedValueOnce({ data: {}, error: null }).mockResolvedValue({ data: { session: {} }, error: null }) };
  expect(await tryPasskey("register", auth)).toBe(false);
  expect(await tryPasskey("register", auth)).toBe(true);
  expect(await tryPasskey("signIn", auth)).toBe(false);
  expect(await tryPasskey("signIn", auth)).toBe(true);
});
