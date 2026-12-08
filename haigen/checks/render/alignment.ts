// CATALOG H, THE ALIGNMENT GRID, MEASURED IN A REAL BROWSER.
//
// jsdom has no layout, so every JARVIS law that guards geometry reads the
// stylesheets, and catalog H was left to an eye. This looks, the way
// jarvis-app/src/laws/wholeDayRender.test.ts looks at the Whole Day card: the
// real app (a seeded demo build of jarvis-app, the same build
// tools/visual-audit.mjs measures), Chromium at 390 wide, both themes. It
// opens every tab and every page in More and measures, from what a person can
// see (measure.js):
//   H1      one text edge per card
//   H3      one trailing edge per card
//   H6      a section head flush with the card under it
//   margin  a card at the screen margin, both sides
// Not measured, and said so: dividers inset to the text edge (H2), stepper
// widths (H5), tabular figures (H4, held by a JARVIS law in CSS).

import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { chromium, type Browser, type Page } from "playwright";

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = join(HERE, "../../..");
const APP = join(REPO, "jarvis-app");

export interface Finding {
  law: "H1" | "H3" | "H6" | "margin";
  card: string;
  row: string;
  detail: string;
  box: { x: number; y: number; width: number; height: number };
  at: number;
  expect: number;
}
export interface ScreenResult {
  theme: "light" | "dark";
  screen: string;
  cards: number;
  rows: number;
  findings: Finding[];
  picture?: string;
}

/** Builds the seeded demo of jarvis-app (DEMO=1), the build the visual audit measures. */
export function buildDemo(outDir: string): string {
  execFileSync("npx", ["vite", "build", "--outDir", outDir, "--emptyOutDir"], { cwd: APP, env: { ...process.env, DEMO: "1" }, stdio: "pipe" });
  if (!existsSync(join(outDir, "DEMO_BUILD"))) throw new Error("the build has no DEMO_BUILD marker: it would measure empty states");
  return outDir;
}

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };

/** A static server for the build, with the app's own fallback to index.html. */
export function serve(dir: string): Promise<{ url: string; server: Server }> {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/")).replace(/^(\.\.[/\\])+/, "");
    let file = join(dir, path);
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(dir, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => {
    const a = server.address();
    ok({ url: `http://127.0.0.1:${typeof a === "object" && a ? a.port : 0}/`, server });
  }));
}

const CLOCK = `(() => {
  const R = Date, fixed = new R(2026, 11, 8, 11, 30, 0, 0).getTime(), off = fixed - R.now();
  function F(...a) { if (!new.target) return new R(R.now() + off).toString(); return a.length ? new R(...a) : new R(R.now() + off); }
  F.prototype = R.prototype; F.now = () => R.now() + off; F.parse = R.parse; F.UTC = R.UTC;
  window.Date = F;
})();`;

const MEASURE = readFileSync(join(HERE, "measure.js"), "utf8").replace(/^\/\/.*$/gm, "").trim();

async function measure(page: Page): Promise<{ cards: number; rows: number; findings: Finding[] }> {
  return page.evaluate(`(${MEASURE})({})`) as Promise<{ cards: number; rows: number; findings: Finding[] }>;
}

/** Draws each finding on the page (a red outline on the row, a line where the edge should be) and saves the picture. */
async function picture(page: Page, findings: Finding[], file: string): Promise<void> {
  await page.evaluate((fs: Finding[]) => {
    for (const f of fs) {
      const box = document.createElement("div");
      box.className = "haigen-mark";
      Object.assign(box.style, { position: "fixed", left: `${f.box.x}px`, top: `${f.box.y}px`, width: `${f.box.width}px`, height: `${f.box.height}px`, outline: "2px solid #FF2B3C", zIndex: "99999", pointerEvents: "none" });
      const line = document.createElement("div");
      line.className = "haigen-mark";
      Object.assign(line.style, { position: "fixed", left: `${f.expect}px`, top: `${f.box.y - 6}px`, width: "0", height: `${f.box.height + 12}px`, borderLeft: "2px dashed #0A84FF", zIndex: "99999", pointerEvents: "none" });
      const tag = document.createElement("div");
      tag.className = "haigen-mark";
      tag.textContent = `${f.law}: ${f.detail}`;
      Object.assign(tag.style, { position: "fixed", left: "4px", top: `${Math.max(0, f.box.y - 18)}px`, font: "11px -apple-system, sans-serif", background: "rgba(255,43,60,0.85)", color: "#fff", padding: "1px 4px", zIndex: "99999", pointerEvents: "none", maxWidth: "380px", whiteSpace: "nowrap", overflow: "hidden" });
      document.body.append(box, line, tag);
    }
  }, findings);
  const top = Math.max(0, Math.min(...findings.map((f) => f.box.y)) - 40);
  const bottom = Math.max(...findings.map((f) => f.box.y + f.box.height)) + 40;
  await page.screenshot({ path: file, clip: { x: 0, y: top, width: 390, height: Math.min(bottom - top, 2400) } });
  await page.evaluate(() => document.querySelectorAll(".haigen-mark").forEach((e) => e.remove()));
}

export interface WalkOptions {
  url: string;
  themes?: ("light" | "dark")[];
  pictures?: string;
  /** Tall enough that a whole screen is in view at once, so nothing below the fold goes unmeasured. */
  height?: number;
  browser?: Browser;
}

export async function walk(o: WalkOptions): Promise<{ screens: ScreenResult[]; gaps: string[] }> {
  const browser = o.browser ?? (await chromium.launch());
  const screens: ScreenResult[] = [];
  const gaps: string[] = [];
  const height = o.height ?? 6000;
  try {
    for (const theme of o.themes ?? ["light", "dark"]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height }, deviceScaleFactor: 2 });
      // One fixed moment (Dec 8 2026, 11:30 AM local), as the visual audit fixes a late morning, so the seed draws the
      // same day on every run. A string, not a function: a transpiler's helpers do not exist in the page.
      await ctx.addInitScript(CLOCK);
      const page = await ctx.newPage();
      const reset = async () => {
        await page.goto(o.url, { waitUntil: "networkidle" });
        try { await page.click('text="Skip for now"', { timeout: 4000 }); } catch { /* past onboarding */ }
        await page.waitForTimeout(1500);
        await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
        await page.waitForTimeout(400);
      };
      const record = async (screen: string) => {
        await page.waitForTimeout(600);
        const m = await measure(page);
        const r: ScreenResult = { theme, screen, ...m };
        if (o.pictures && m.findings.length) {
          mkdirSync(o.pictures, { recursive: true });
          r.picture = join(o.pictures, `${theme}-${screen.replace(/[^A-Za-z0-9]+/g, "-")}.png`);
          await picture(page, m.findings, r.picture);
        }
        screens.push(r);
      };
      await reset();
      const tabs = await page.evaluate(() => [...document.querySelectorAll(".tab-bar .tab")].map((e) => (e.textContent ?? "").trim()));
      const openTab = (i: number) => page.locator(".tab-bar .tab").nth(i).click({ timeout: 3000 });
      for (const [i, t] of tabs.entries()) {
        if (t === "More") continue;
        try { await openTab(i); } catch { await reset(); try { await openTab(i); } catch { gaps.push(`${theme}: tab ${t} could not be opened`); continue; } }
        await record(`Tab ${t}`);
      }
      const more = tabs.indexOf("More");
      if (more < 0) { gaps.push(`${theme}: no More tab`); await ctx.close(); continue; }
      await openTab(more);
      await page.waitForTimeout(600);
      await record("More");
      const rows = await page.evaluate(() => [...document.querySelectorAll(".lib-row .lib-name")].map((e) => (e.textContent ?? "").trim()));
      for (const [ri, name] of rows.entries()) {
        try {
          await reset(); await openTab(more); await page.waitForTimeout(500);
          await page.locator(".lib-row").nth(ri).click({ timeout: 2500 });
        } catch { gaps.push(`${theme}: More > ${name} could not be opened`); continue; }
        await record(`More > ${name}`);
      }
      await ctx.close();
    }
  } finally {
    if (!o.browser) await browser.close();
  }
  return { screens, gaps };
}

/** The kind of row a finding is on: its tag and classes, without the words and without state (past, proposed, ...). */
const STATE = /^(past|now|active|done|selected|open|sched-proposed|is-.*|has-.*)$/;
export const kindOf = (row: string) => {
  const m = row.match(/^([a-z0-9]+)\.([^ "]*)/);
  return m ? [m[1], ...(m[2] ?? "").split(".").filter((c) => c && !STATE.test(c))].join(".") : row;
};
/** A finding's stable key, for the known-debt list: theme, screen, law, and the kind of row. A new law broken, a new
 *  screen, or a new kind of row fails; the same kind of row on the same screen is the same debt. */
export const keyOf = (s: ScreenResult, f: Finding) => `${s.theme} | ${s.screen} | ${f.law} | ${kindOf(f.row)}`;

// npx tsx checks/render/alignment.ts <out dir>: builds, walks, writes report.json and the pictures.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = process.argv[2] ?? join(REPO, "haigen/checks/render/out");
  mkdirSync(out, { recursive: true });
  const dist = buildDemo(join(out, "dist"));
  const { url, server } = await serve(dist);
  const r = await walk({ url, pictures: join(out, "pictures") });
  server.close();
  writeFileSync(join(out, "report.json"), JSON.stringify(r, null, 2));
  const n = r.screens.reduce((a, s) => a + s.findings.length, 0);
  console.log(`${r.screens.length} screens, ${r.screens.reduce((a, s) => a + s.cards, 0)} cards, ${r.screens.reduce((a, s) => a + s.rows, 0)} rows, ${n} findings, ${r.gaps.length} gaps`);
  for (const s of r.screens) for (const f of s.findings) console.log(`  ${keyOf(s, f)}: ${f.detail}`);
  for (const g of r.gaps) console.log(`  GAP ${g}`);
}
