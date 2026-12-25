import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import { chromium, type Browser, type Page } from "playwright";

// AN ALERT'S WORDS STAND BESIDE ITS ICON (Dave, 24 December 2026, his picture of "Mail Not Updating" with the icon at the left edge of his phone and the words
// at the right: "Can you please fix all of these alert visuals"). The row pushed its parts to its two edges, so an alert with no button split in two. jsdom has
// no layout, so every test passed. This opens every alert (bench-alerts.html, the app's own parts and sheets) in a browser and measures what he would see.
// It needs a browser: CI installs Chromium, and CHROMIUM_PATH points at one anywhere else.
const LONG = "recruiting.director@elitesquadexample.test";
const SHAPES = ["conn-strip", "conn-banner", "email-note", "catchup", "toast"];
let server: ViteDevServer, browser: Browser, page: Page, cacheDir = "", base = "";

beforeAll(async () => {
  cacheDir = mkdtempSync(join(tmpdir(), "haigen-alerts-"));
  server = await createServer({ root: process.cwd(), logLevel: "silent", cacheDir, optimizeDeps: { entries: ["bench-alerts.html"] }, server: { host: "127.0.0.1", port: 0 } });
  await server.listen();
  base = server.resolvedUrls!.local[0]!;
  const exe = [process.env.CHROMIUM_PATH, "/opt/pw-browsers/chromium"].find((p) => p && existsSync(p));
  browser = await chromium.launch(exe ? { executablePath: exe } : {});
  page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
  if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
});

const open = async (to: string) => {
  await page.goto(base + "bench-alerts.html?to=" + encodeURIComponent(to), { waitUntil: "networkidle" });
  await page.waitForSelector(".toast", { timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
};
const dress = (width: number, theme: string, scale: number) => page.setViewportSize({ width, height: 844 }).then(() => page.evaluate(([t, s]) => {
  document.documentElement.dataset.theme = t as string;
  document.documentElement.style.setProperty("--type-scale", String(s));
}, [theme, scale] as const));

/** What is wrong with each alert on the page, in words. Empty is right. */
const faults = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".swipe-away")].flatMap((el) => {
  const box = (e: Element) => e.getBoundingClientRect(), bad: string[] = [], name = el.className.split(" ")[0] + " \"" + (el.textContent ?? "").slice(0, 24) + "\"";
  const icon = el.querySelector(".core-line-glyph"), words: DOMRect[] = [];
  for (let w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.textContent!.trim() || n.parentElement!.closest("button, .alert-dot")) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    words.push(...[...r.getClientRects()].filter((q) => q.width > 1));
  }
  const left = Math.min(...words.map((r) => r.left)), top = Math.min(...words.map((r) => r.top)), first = words.find((r) => r.top < top + 4)!;
  if (icon) {
    const i = box(icon);
    if (Math.abs(i.left - 22) > 1) bad.push(`the icon starts at ${Math.round(i.left)}, not on the margin`);
    if (first.left - i.right > 14 || first.left < i.right) bad.push(`the words are ${Math.round(first.left - i.right)} from the icon`);
    if (Math.abs(i.top + i.height / 2 - first.top - first.height / 2) > 3) bad.push("the icon is off the first line");
  } else if (name.startsWith("toast") === false) bad.push("no icon");
  if (Math.max(...words.map((r) => r.right)) > innerWidth - 18) bad.push("the words run past the margin");
  if (words.some((r) => r.width < 24 && r.height > 10) && words.length > 8) bad.push("the words are a strip");
  const acts = [...el.querySelectorAll("button:not(.swipe-away-key)")];
  for (const b of acts) {
    const r = box(b);
    if (r.right > innerWidth - 18) bad.push(`"${b.textContent}" runs past the margin`);
    if (icon && r.height < 43.5) bad.push(`"${b.textContent}" is ${Math.round(r.height)} tall`);
  }
  // Under the words, an action starts on their edge.
  const low = acts.map(box).filter((r) => r.top + r.height / 2 > Math.max(...words.map((q) => q.bottom)));
  if (icon && low.length && Math.abs(Math.min(...low.map((r) => r.left)) - left) > 1) bad.push("the action is off the words' edge");
  return bad.map((b) => `${name}: ${b}`);
}));

describe("every alert, in a real browser", () => {
  it.each([["a short address", "dave@example.test"], ["a long one", LONG]])("reads as one line of thought at every phone width, light and dark, at both ends of the text size: %s", async (_n, to) => {
    await open(to);
    expect(await page.locator(".swipe-away").count()).toBeGreaterThanOrEqual(15);
    for (const theme of ["light", "dark"]) for (const width of [320, 390, 430]) for (const scale of [1, 1.4]) {
      await dress(width, theme, scale);
      expect(await faults(), `${width} wide, ${theme}, text at ${scale}`).toEqual([]);
    }
  }, 120_000);

  it("the fault he photographed is one this would catch", async () => {
    await open("dave@example.test");
    await dress(430, "light", 1);
    await page.addStyleTag({ content: "html[data-theme] .conn-strip.conn-strip.conn-strip { justify-content: space-between !important; } html .conn-strip.conn-strip .conn-strip-text { flex: 0 1 auto !important; }" });
    expect((await faults()).join("\n")).toMatch(/Mail Not Updating.*from the icon/);
  }, 60_000);
});

describe("a new alert wears the same shape", () => {
  it("every notice that swipes away is one of the shapes the one rule draws (styles/haigen-kit.css, ONE ALERT, ONE SHAPE)", () => {
    const SRC = join(process.cwd(), "src"), odd: string[] = [];
    for (const f of (readdirSync(SRC, { recursive: true }) as string[]).filter((n) => n.endsWith(".tsx") && !/\.test\.tsx$|^bench\b/.test(n)))
      for (const m of readFileSync(join(SRC, f), "utf8").matchAll(/<SwipeAway\b[\s\S]*?className=(?:"|\{")([\w-]+)/g)) if (!SHAPES.includes(m[1]!)) odd.push(`${f}: ${m[1]}`);
    expect(odd).toEqual([]);
    const kit = readFileSync(join(SRC, "styles/haigen-kit.css"), "utf8");
    for (const s of SHAPES) expect(kit, s).toContain("." + s);
  });
});
