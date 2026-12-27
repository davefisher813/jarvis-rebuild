import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import { chromium, type Browser, type Page } from "playwright";

// THE LATEST PILL NEVER SITS OVER A TOAST (27 December 2026). Scrolled up in a long conversation, the pill that takes him back to the newest
// message hangs one step above the box, which is where a toast lands, and it was drawn over the toast: over its words, and over its Undo. jsdom
// has no layout, so this opens the real app in Chromium on the sample data, makes a conversation longer than two screens, scrolls it up,
// raises the app's own toast and measures both boxes: at 430 and at 320 wide, in light and in dark, for a short toast and for the tallest one
// (a failure that wraps and carries two actions). Chromium is not his iPhone.

interface Box { top: number; bottom: number; left: number; right: number; width: number; height: number }
interface Seen { pill: Box | null; toast: Box | null; dock: Box; bar: Box; hit: string; clear: string; toastZ: string }

describe("the Latest pill and a toast, in the real app", () => {
  let server: ViteDevServer, browser: Browser, page: Page, cacheDir = "";
  const was = process.env.DEMO;

  beforeAll(async () => {
    process.env.DEMO = "1"; // the sample data, so the app opens without an account
    cacheDir = mkdtempSync(join(tmpdir(), "haigen-latest-pill-"));
    server = await createServer({ root: process.cwd(), logLevel: "silent", cacheDir, server: { host: "127.0.0.1", port: 0 } });
    await server.listen();
    const exe = [process.env.CHROMIUM_PATH, "/opt/pw-browsers/chromium"].find((p) => p && existsSync(p));
    browser = await chromium.launch(exe ? { executablePath: exe } : {});
    const context = await browser.newContext({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true });
    page = await context.newPage();
    await page.goto(server.resolvedUrls!.local[0]!, { waitUntil: "domcontentloaded" });
    await page.locator(".shell-bar .front-switch, :text('Skip for now')").first().waitFor({ timeout: 120_000 });
    if (await page.getByText("Skip for now").count()) await page.getByText("Skip for now").click();
    await page.locator("#chat-dock-host textarea").waitFor({ timeout: 60_000 });
    // A conversation longer than two screens: plain lines of his own, each saved with its receipt, as the app does it.
    const box = page.locator("#chat-dock-host textarea");
    for (let n = 1; n <= 14; n++) {
      await box.fill(`Note to self, line ${n} of a long conversation that has to run well past two screens`);
      await page.locator("#chat-dock-host .chat-send").click();
      await page.waitForFunction((want) => document.querySelectorAll(".chat-thread [data-mid]").length >= want, n, { timeout: 30_000 });
    }
  }, 300_000);

  afterAll(async () => {
    if (was === undefined) delete process.env.DEMO; else process.env.DEMO = was;
    await browser?.close(); await server?.close();
    if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
  });

  /** The app's own toast, raised through the module the app itself holds. Sent as text: the test runner rewrites an `import()` it can see. */
  const toast = (t: { message: string; error?: boolean; undo?: boolean } | null) => page.evaluate(`(async (say) => {
    const m = await import(location.origin + "/src/shared/toast.ts");
    if (!say) { m.hideToast(); return; }
    m.showToast({ message: say.message, ...(say.error ? { error: true } : {}), ...(say.undo ? { actionLabel: "Undo", onAction: () => {} } : {}) });
  })(${JSON.stringify(t)})`);

  const look = (): Promise<Seen> => page.evaluate(() => {
    const box = (e: Element | null) => { if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
    const pill = document.querySelector(".chat-jump > .chip"), card = document.querySelector(".toast"), p = pill?.getBoundingClientRect();
    const at = p ? document.elementFromPoint(p.left + p.width / 2, p.top + p.height / 2) : null;
    return { pill: box(pill), toast: box(card), dock: box(document.querySelector("#chat-dock-host"))!, bar: box(document.querySelector(".shell-bar"))!,
      hit: at ? (at.closest(".chat-jump") ? "pill" : at.closest(".toast") ? "toast" : at.className || at.tagName) : "",
      clear: document.documentElement.style.getPropertyValue("--toast-clear"), toastZ: card ? getComputedStyle(card.parentElement!).zIndex : "" };
  });

  /** Scrolled up far enough that the pill is offered. */
  const up = async () => {
    await page.evaluate(() => { const s = document.querySelector(".app-scroll")!; s.scrollTop = 0; s.dispatchEvent(new Event("scroll")); });
    await page.locator(".chat-jump > .chip").waitFor({ timeout: 10_000 });
  };
  const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  const TOASTS = [
    { name: "a short toast with Undo", say: { message: "Message Deleted", undo: true } },
    { name: "the tallest toast: a failure that wraps, with two actions", say: { message: "Couldn't Save Your Note Because the Server Did Not Answer in Time · Your Words Are Kept on This Phone", error: true } },
  ];
  const CASES = [430, 320].flatMap((width) => (["light", "dark"] as const).flatMap((theme) => TOASTS.map((t) => ({ width, theme, ...t }))));

  it.each(CASES)("$width wide, $theme: the pill stands clear above $name", async ({ width, theme, say }) => {
    await toast(null);
    await page.locator(".toast").waitFor({ state: "detached" });
    await page.setViewportSize({ width, height: width === 430 ? 932 : 568 });
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    await up();
    const alone = await look();
    // With no toast it is where it always was: one step (8) above the box.
    expect(alone.toast).toBeNull();
    expect(Math.round(alone.dock.top - alone.pill!.bottom)).toBe(8);
    expect(alone.clear).toBe("");

    await toast(say);
    await page.locator(".toast").waitFor();
    // Past the toast's own arrival (it rises 8 into place).
    await page.waitForTimeout(400);
    const v = await look();
    if (process.env.PILL_SHOTS) await page.screenshot({ path: join(process.env.PILL_SHOTS, `pill-${width}-${theme}-${say.error ? "tall" : "short"}.png`) });
    expect(v.pill && v.toast, "both are on the screen").toBeTruthy();
    expect(overlap(v.pill!, v.toast!), `pill ${JSON.stringify(v.pill)} toast ${JSON.stringify(v.toast)}`).toBe(false);
    // One step above the toast, as it was one step above the box, and never up in the bar.
    expect(Math.round(v.toast!.top - v.pill!.bottom)).toBe(8);
    expect(v.pill!.top).toBeGreaterThan(v.bar.bottom);
    expect(v.pill!.height).toBeGreaterThanOrEqual(44);
    // A tap on the pill reaches the pill, and the toast is whole and inside the screen.
    expect(v.hit).toBe("pill");
    expect(v.toast!.left).toBeGreaterThanOrEqual(0);
    expect(v.toast!.right).toBeLessThanOrEqual(width);
    expect(v.toast!.bottom).toBeLessThanOrEqual(v.dock.top);
    // The dock's layer is the pinned number: the pill moved, not the toast.
    expect(v.toastZ).toBe("2");

    // The toast goes and the pill comes back down to its step above the box.
    await toast(null);
    await page.locator(".toast").waitFor({ state: "detached" });
    const after = await look();
    expect(Math.round(after.dock.top - after.pill!.bottom)).toBe(8);
    expect(after.clear).toBe("");
  }, 60_000);

  it("the pill still takes him to the newest message with a toast up", async () => {
    await toast(null);
    await page.locator(".toast").waitFor({ state: "detached" });
    await page.setViewportSize({ width: 430, height: 932 });
    await up();
    await toast({ message: "Message Deleted", undo: true });
    await page.locator(".toast").waitFor();
    await page.waitForTimeout(400);
    await page.locator(".chat-jump > .chip").tap();
    await page.waitForFunction(() => { const s = document.querySelector(".app-scroll")!; return s.scrollHeight - s.scrollTop - s.clientHeight < 80; }, null, { timeout: 10_000 });
    await page.locator(".chat-jump").waitFor({ state: "detached" });
    expect(await page.locator(".toast").count()).toBe(1);
    await toast(null);
  }, 60_000);
});
