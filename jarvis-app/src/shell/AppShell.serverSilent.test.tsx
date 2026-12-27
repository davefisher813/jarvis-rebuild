// @vitest-environment jsdom
//
// THE SHELL OPENS WHETHER OR NOT THE SERVER ANSWERS (27 December 2026). Live, signed in as Dave, the server stopped answering for about ten
// minutes and a reload showed the splash and then a blank white page for thirty seconds and more. Everything the boot reads was on the
// phone except the two account settings, asked of the server one after the other with fifteen seconds each, and nothing was drawn until
// both gave up. These hold the three halves of the mend: silent settings do not hold the shell, a boot that hangs on any read still opens
// inside its limit, and the account's copy is still taken when it lands late. The walk of the real app is tools/speech/serverDown.mjs.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { NotesProvider } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import { SettingsService, SETTING_APPEARANCE } from "../data/SettingsService";
import { ProfileService } from "../profile/ProfileService";
import AppShell, { BOOT_LIMIT_MS, SETTINGS_WAIT_MS } from "./AppShell";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); document.documentElement.removeAttribute("data-palette"); });

const never = <T,>() => new Promise<T>(() => { /* the server never answers */ });
const mount = (user: string) => render(<AppearanceProvider><AuthProvider><NotesProvider userId={user}><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
/** The shell is up: the box he types in is on the page. */
const up = () => document.querySelector("textarea") !== null;

describe("a server that does not answer", () => {
  it("settings that never come back do not hold the shell", async () => {
    vi.spyOn(SettingsService.prototype, "pull").mockImplementation(() => never());
    const t0 = Date.now();
    mount("u-silent-settings");
    await waitFor(() => expect(up(), "the conversation is on the page").toBe(true), { timeout: SETTINGS_WAIT_MS + 2500 });
    expect(Date.now() - t0, "well inside the ten seconds the splash stands for").toBeLessThan(BOOT_LIMIT_MS);
  }, 15_000);

  it("a boot that hangs on its first read still opens inside the limit", async () => {
    vi.spyOn(ProfileService.prototype, "get").mockImplementation(() => never());
    const t0 = Date.now();
    mount("u-silent-profile");
    await waitFor(() => expect(up()).toBe(true), { timeout: BOOT_LIMIT_MS + 3000 });
    expect(Date.now() - t0).toBeLessThan(BOOT_LIMIT_MS + 3000);
    expect(BOOT_LIMIT_MS, "the splash lifts itself at ten seconds; the shell is up well before").toBeLessThanOrEqual(5000);
  }, 20_000);

  it("the account's look is still taken when it lands after the shell is up", async () => {
    let land: (v: unknown) => void = () => {};
    vi.spyOn(SettingsService.prototype, "pull").mockImplementation(((key: string) =>
      key === SETTING_APPEARANCE ? new Promise((yes) => { land = yes; }) : never()) as never);
    mount("u-late-look");
    await waitFor(() => expect(up()).toBe(true), { timeout: SETTINGS_WAIT_MS + 2500 });
    expect(document.documentElement.dataset.palette).not.toBe("sage");
    land({ palette: "sage" });
    await waitFor(() => expect(document.documentElement.dataset.palette, "taken late").toBe("sage"), { timeout: 3000 });
  }, 15_000);
});
