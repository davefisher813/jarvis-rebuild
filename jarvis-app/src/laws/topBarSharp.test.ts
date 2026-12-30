import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import { chromium, type Browser, type Page } from "playwright";
// @ts-expect-error a plain module, run by the build as it is
import { BAND, BAR_COMPONENTS, refuseBar } from "../../tools/bar-gate.mjs";

// THE TOP BAR IS SHARP, FOR GOOD (Dave, 23 December 2026, off his phone: "I want this fixed forever."). iOS blurs the top of the page itself, above
// everything the app paints. Three builds tried to switch that off and none did, so on an iPhone the bar stands below it. The gate refuses a
// build that puts a blur on the bar or moves the bar back up (tools/bar-gate.mjs, run by `npm run build`); here each way back in is planted, and
// the real app is opened at his phone's size, clock inset and all, and measured. No browser here can draw iOS's own blur: this proves where the
// bar is and that nothing of ours touches it, not what a phone paints.

const at = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const real = () => ({
  html: at("index.html"),
  sheets: readdirSync("src/styles").filter((n) => n.endsWith(".css")).map((n) => ({ name: n, css: at("src/styles/" + n) })),
  code: (BAR_COMPONENTS as string[]).map((name) => ({ name, code: at(name) })),
});
type Src = ReturnType<typeof real>;
const off = (change: (s: Src) => void) => { const s = real(); change(s); return (refuseBar(s) as { what: string }[]).map((b) => b.what); };
const plant = (css: string) => off((s) => { s.sheets.push({ name: "new.css", css }); });
const swap = (from: string, to: string) => off((s) => { let hit = false; for (const f of s.sheets) if (f.css.includes(from)) { f.css = f.css.replace(from, to); hit = true; } expect(hit, from).toBe(true); });

describe("the build refuses a blurred top bar", () => {
  it("passes the app as it is", () => expect(off(() => {})).toEqual([]));

  it.each([
    [".shell-bar { backdrop-filter: blur(20px); }"], [".shell-bar { -webkit-backdrop-filter:blur(8px) }"], [".shell-bar .front-switch .seg { filter: blur(1px); }"],
    [".pagebar.on, .pagebar.solid { backdrop-filter: blur(22px) saturate(160%); }"], [".nav-bar { -webkit-backdrop-filter: blur(20px); }"],
    [".nav-bar:has(+ .core-hero) { backdrop-filter: blur(22px); }"], [".pagebar-title { filter: blur(1px); }"], [".nav-bar:active { backdrop-filter: blur(4px); }"], [".pagebar { background-color: transparent; }"],
    [".nav-bar { background: var(--bar-solid); background-color: rgba(0,0,0,0.6); }"], [".shell-bar:active { filter: blur(2px); }"],
    [".shell-bar > .shell-btn { opacity: 0.8; }"], [".shell-brand { transform: scale(0.98); }"], ["html[data-theme] :is(.btn, .back-pill) { -webkit-backdrop-filter: blur(4px); }"],
    [".app-shell { filter: blur(2px); }"], ["body { opacity: .9; }"], ["@media (max-width: 430px) { .shell-bar { mask-image: linear-gradient(#000, transparent); } }"],
    [".shell-bar { background: rgba(255,255,255,0.7); }"], [".shell-bar { background-color: transparent; }"], [".shell-bar::before { backdrop-filter: blur(9px); }"],
  ])("refuses %s", (css) => expect(plant(css).length).toBeGreaterThan(0));

  it("refuses the bar moved back up into the band iOS blurs", () => {
    expect(swap("env(safe-area-inset-top, 0px) + 46px", "env(safe-area-inset-top, 0px) + 20px")).toHaveLength(1);
    expect(plant("html.ios-top { --top-clear: env(safe-area-inset-top, 0px); } html.ios-top.x { --top-clear: 0px; }")).toHaveLength(1);
    expect(swap("--safe-top: var(--top-clear)", "--safe-top: 0px")).toHaveLength(1);
    expect(swap("padding: var(--safe-top) var(--s-3) 0;", "padding: 0 var(--s-3) 0;")).toHaveLength(1);
    expect(plant(".new-page { padding-top: env(safe-area-inset-top); }")).toHaveLength(1);
    expect(off((s) => { s.html = s.html.replace('classList.add("ios-top")', 'classList.add("x")'); })).toHaveLength(1);
    expect(off((s) => { s.html = s.html.replace('style" content="default"', 'style" content="black-translucent"'); })).toHaveLength(1);
    expect(off((s) => { s.code[0]!.code += '<header style={{ backdropFilter: "blur(9px)" }} />'; })).toHaveLength(1);
  });

  it.each([[".sheet-scrim { backdrop-filter: blur(6px); }"], ["html[data-theme=\"dark\"] .sheet-scrim { -webkit-backdrop-filter: blur(6px) saturate(120%); }"]])("refuses a sheet that blurs the page and the bar behind it: %s", (css) => expect(plant(css)).toHaveLength(1));

  it("leaves what is not the bar alone", () => expect(plant(".sheet-scrim { background: var(--scrim); } .sheet-scrim > .card { filter: none; } .shell-bar ~ .app-scroll .x { opacity: 0.5; } .back-pill:active { opacity: 0.85; }")).toEqual([]));

  it("checks inline filters on the shared page header too", () => {
    expect(off((s) => { s.code.find((c) => c.name === "src/shared/PageHeader.tsx")!.code += '<header style={{ WebkitBackdropFilter: "blur(9px)" }} />'; })).toHaveLength(1);
  });

  it("is part of the build", () => {
    expect(at("tools/catalog-gate.mjs")).toMatch(/bad\.push\(\.\.\.refuseBar\(/);
    expect(JSON.parse(at("package.json")).scripts.build).toMatch(/^node tools\/catalog-gate\.mjs && /);
  });
});

describe("the real app on an iPhone's screen, 430 wide", () => {
  const CLOCK = 59; // his phone's inset, read off his screenshot
  let server: ViteDevServer, browser: Browser, page: Page, cacheDir = "";
  const was = process.env.DEMO;

  beforeAll(async () => {
    process.env.DEMO = "1"; // the sample data, so the app opens without an account
    cacheDir = mkdtempSync(join(tmpdir(), "haigen-top-bar-"));
    server = await createServer({ root: process.cwd(), logLevel: "silent", cacheDir, server: { host: "127.0.0.1", port: 0 } });
    await server.listen();
    const exe = [process.env.CHROMIUM_PATH, "/opt/pw-browsers/chromium"].find((p) => p && existsSync(p));
    browser = await chromium.launch(exe ? { executablePath: exe } : {});
    const context = await browser.newContext({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148" });
    page = await context.newPage();
    // The clock's inset, as an iPhone reports it.
    await (await context.newCDPSession(page)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top: CLOCK, topMax: CLOCK, bottom: 34, bottomMax: 34 } });
    await page.goto(server.resolvedUrls!.local[0]!, { waitUntil: "domcontentloaded" });
    await page.locator(".shell-bar .front-switch, :text('Skip for now')").first().waitFor({ timeout: 120_000 });
    if (await page.getByText("Skip for now").count()) await page.getByText("Skip for now").click();
    await page.locator(".shell-bar .front-switch").waitFor({ timeout: 60_000 });
  }, 240_000);

  afterAll(async () => {
    if (was === undefined) delete process.env.DEMO; else process.env.DEMO = was;
    await browser?.close(); await server?.close();
    if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
  });

  /** Everything drawn in the bar: how high it starts, and whether anything softens it or a parent of it. */
  const look = () => page.evaluate(() => {
    const bar = document.querySelector(".shell-bar")!, inside = [...bar.querySelectorAll("*")], over: Element[] = [];
    for (let n: Element | null = bar; n; n = n.parentElement) over.push(n);
    const soft = [...inside, ...over].flatMap((e) => [null, "::before", "::after"].flatMap((p) => {
      const c = getComputedStyle(e, p) as CSSStyleDeclaration & { scale: string };
      return p && (c.content === "none" || c.display === "none") ? [] : [["filter", c.filter], ["frost", c.backdropFilter], ["mask", c.maskImage], ["transform", c.transform], ["scale", c.scale], ["blend", c.mixBlendMode], ["shadow", c.textShadow]]
        .filter(([, v]) => v && v !== "none" && v !== "normal").map(([k, v]) => `${e.className} ${k} ${v}`).concat(Number(c.opacity) < 1 ? [`${e.className}${p ?? ""} faded`] : []);
    }));
    return { pinned: getComputedStyle(bar).position, ground: getComputedStyle(bar).backgroundColor, bar: bar.getBoundingClientRect().toJSON() as DOMRect, soft,
      top: Math.min(...inside.map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => r.top)) };
  });

  it("starts everything in the bar below the band iOS blurs, on a solid page colour, with nothing softening it", async () => {
    const v = await look();
    expect(v.top).toBeGreaterThanOrEqual(CLOCK + BAND);
    expect([v.bar.left, v.bar.top, v.bar.width, v.pinned]).toEqual([0, 0, 430, "fixed"]);
    expect(v.ground).toMatch(/^rgb\(/); // rgba( would be see-through
    expect(v.soft).toEqual([]);
  });

  it("keeps each page bar solid outside the shell too, before scrolling and after", async () => {
    const bars = await page.evaluate(() => ["nav-bar", "pagebar", "pagebar solid", "pagebar solid on"].map((name) => {
      const el = document.createElement("div");
      el.className = name;
      document.body.append(el);
      const css = getComputedStyle(el);
      const result = { name, ground: css.backgroundColor, filter: css.filter, backdrop: css.backdropFilter };
      el.remove();
      return result;
    }));
    const { ground } = await look();
    for (const bar of bars) expect(bar, bar.name).toMatchObject({ ground, filter: "none", backdrop: "none" });
  });

  // Dave's recording, 23 December 2026: with the keyboard up iOS slid the whole app up, the bar left the screen and his messages ran under the
  // clock into the blur. The keys are played here by the visual viewport an iPhone reports: 510 points showing, slid 310 down.
  it("keeps the bar and the whole box in what shows above the keyboard, and gives the room back after", async () => {
    const box = page.locator("#chat-dock-host textarea");
    await box.focus();
    const keys = (up: boolean) => page.evaluate((on) => {
      const vv = window.visualViewport!;
      for (const [k, v] of [["height", on ? 510 : window.innerHeight], ["offsetTop", on ? 310 : 0]] as const) Object.defineProperty(vv, k, { configurable: true, get: () => v });
      vv.dispatchEvent(new Event("resize"));
    }, up);
    const where = () => page.evaluate(() => { const r = (q: string) => document.querySelector(q)!.getBoundingClientRect(); return { bar: r(".shell-bar").top, box: r("#chat-dock-host").bottom, thread: r(".app-scroll").top }; });
    await keys(true);
    await page.waitForFunction(() => document.documentElement.classList.contains("kb-up"));
    const up = await where();
    expect(up.bar).toBe(310);
    expect((await look()).top - 310).toBeGreaterThanOrEqual(CLOCK + BAND);
    expect(up.box).toBeLessThanOrEqual(820);
    expect(up.thread).toBeGreaterThanOrEqual(310 + CLOCK + BAND);
    await keys(false);
    await box.blur();
    await page.waitForFunction(() => !document.documentElement.classList.contains("kb-up"));
    expect((await where()).bar).toBe(0);
  });

  it("holds on a place opened from the sidebar, and in the sidebar itself", async () => {
    await page.locator('.shell-bar [aria-label^="Menu"]').click();
    const side = page.getByRole("dialog");
    await side.waitFor();
    const first = await side.locator("button, input").evaluateAll((all) => Math.min(...all.map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.bottom > 0).map((r) => r.top)));
    expect(first).toBeGreaterThanOrEqual(CLOCK + BAND);
    // My Day stands open the first time since 28 December 2026 ("Everything should be EASY for users."), so its lines need no press.
    await side.locator("button", { hasText: "Schedule" }).first().click();
    await page.locator(".shell-bar .shell-back").waitFor();
    const v = await look();
    expect(v.top).toBeGreaterThanOrEqual(CLOCK + BAND);
    expect(v.soft).toEqual([]);
  });
});
