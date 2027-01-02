import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import { chromium, type Browser, type Page } from "playwright";
import { TV_GUIDE_SCROLL_KEY } from "../today/tvGuideOption";

// THE WHOLE DAY IS MEASURED IN A REAL BROWSER (Dave 2026-10-19, on his phone: "The schedule is broke").
//
// On 2026-10-18 the Whole Day rows gained an area chip on a second line. In the held-task rows (a task the planner put inside Deep Work, drawn in a
// two-column grid: ring, then title) the chip joined that grid with no column of its own, so auto-placement put it in the ring's column; that column is
// sized to its content, the chip made it the whole row, and every held title was left a one-letter strip down the right edge, 25px wide and 254px
// tall. Every test passed: they run in jsdom, which has no layout engine, and the laws that guard geometry here are source scans of the stylesheets.
// This is the one that LOOKS. It renders the real Today day card (YourDay, through the real stylesheets, in bench-whole-day.html) at 390px, the
// width of the phone, and measures what a person would see:
//   - every title in the card is laid out horizontally, on at most three lines, and the held ones have real width;
//   - the ring's column is a ring wide, never the row;
//   - the area chip sits in the title's column, under the title, inside the card.
// Run against the broken stylesheet it fails on the first held row (title 25px wide, 254px tall). It needs a browser: CI installs Chromium, and
// CHROMIUM_PATH points at one anywhere else.

const PHONE = { width: 390, height: 844 };
let server: ViteDevServer;
let browser: Browser;
let page: Page;
let cacheDir = "", base = "";

function chromiumPath(): string | undefined {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  return ["/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"].find((p) => existsSync(p));
}

beforeAll(async () => {
  // A cache of its own, and the bench's dependencies named up front: a cold dev server otherwise discovers them as the page asks, optimises them
  // and RELOADS the page under the measurement (CI starts cold every time). With both, the page loads once, the same way on every machine.
  cacheDir = mkdtempSync(join(tmpdir(), "jarvis-whole-day-"));
  server = await createServer({
    root: process.cwd(), logLevel: "silent", cacheDir,
    optimizeDeps: { entries: ["bench-whole-day.html"] },
    server: { host: "127.0.0.1", port: 0, strictPort: false },
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("the bench server did not start");
  const exe = chromiumPath();
  browser = await chromium.launch(exe ? { executablePath: exe } : {});
  page = await (await browser.newContext({ viewport: PHONE, deviceScaleFactor: 1 })).newPage();
  base = url;
}, 180_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
  if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
});

interface Box { text: string; w: number; h: number; lines: number }

// BOTH FORMS OF THE DAY. His day is plain lines (Dave, 23 December 2026, 12:41 AM: "Your Day is plain lines in time order, no white card, no
// auto-scroll"); the frozen guide is what the option turns on. The same rows stand in each, so the same measurements hold in each.
describe.each([["his day as lines", ".day-lines", false], ["the guide", ".sched-ticker", true]] as const)("%s, rendered at 390px", (_name, DAY, guide) => {
  beforeAll(async () => {
    await page.goto(base + "bench-whole-day.html", { waitUntil: "networkidle" });
    await page.evaluate(([k, on]) => { if (on) localStorage.setItem(k as string, "on"); else localStorage.removeItem(k as string); }, [TV_GUIDE_SCROLL_KEY, guide] as const);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(`${DAY} .block-held-prop`, { timeout: 60_000 });
  }, 120_000);

  it("draws the real card with the rows the break lived in", async () => {
    const seen = await page.evaluate((DAY) => ({
      held: new Set([...document.querySelectorAll(`${DAY} .block-held-prop .block-held-t`)].map((e) => e.textContent)).size,
      chips: document.querySelectorAll(`${DAY} .block-held-prop .cat-chip`).length,
      rows: document.querySelectorAll(`${DAY} .sched-row`).length,
    }), DAY);
    expect(seen.held, "three held tasks").toBe(3);
    expect(seen.chips, "with their area chips").toBeGreaterThanOrEqual(2);
    expect(seen.rows, "beside the event and proposed rows").toBeGreaterThanOrEqual(3);
  });

  it("every title is horizontal text on at most three lines, never a strip", async () => {
    const titles = await page.evaluate<Box[], string>((DAY) =>
      [...document.querySelectorAll(`${DAY} .sched-t, ${DAY} .block-held-t`)].map((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
        return { text: el.textContent ?? "", w: r.width, h: r.height, lines: Math.round(r.height / lh), horizontal: cs.writingMode === "horizontal-tb" } as Box & { horizontal: boolean };
      }), DAY);
    expect(titles.length).toBeGreaterThan(6);
    for (const t of titles as (Box & { horizontal: boolean })[]) {
      expect(t.horizontal, `"${t.text}" is horizontal text`).toBe(true);
      expect(t.lines, `"${t.text}" is ${Math.round(t.h)}px tall: a title is at most three lines`).toBeLessThanOrEqual(3);
    }
  });

  it("every held title has real width: more than half the card, beside a ring-wide column", async () => {
    const rows = await page.evaluate((DAY) =>
      [...document.querySelectorAll(`${DAY} .block-held-prop`)].map((row) => {
        const t = row.querySelector(".block-held-t")!.getBoundingClientRect();
        const card = row.closest(`${DAY}`)!.getBoundingClientRect();
        const ring = getComputedStyle(row).gridTemplateColumns.split(" ")[0] ?? "";
        return { text: row.querySelector(".block-held-t")!.textContent ?? "", w: t.width, card: card.width, ring: parseFloat(ring) };
      }), DAY);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const r of rows) {
      expect(r.w, `"${r.text}" is ${Math.round(r.w)}px wide in a ${Math.round(r.card)}px card`).toBeGreaterThan(r.card * 0.5);
      expect(r.ring, `the ring's column is ${Math.round(r.ring)}px: a ring, not the row`).toBeLessThanOrEqual(48);
    }
  });

  it("the area chip sits under the title in the title's column, inside the card", async () => {
    const chips = await page.evaluate((DAY) =>
      [...document.querySelectorAll(`${DAY} .block-held-prop`)].filter((r) => r.querySelector(".r-k")).map((row) => {
        const t = row.querySelector(".block-held-t")!.getBoundingClientRect();
        const c = row.querySelector(".r-k")!.getBoundingClientRect();
        const card = row.closest(`${DAY}`)!.getBoundingClientRect();
        return { text: row.querySelector(".block-held-t")!.textContent ?? "", dx: Math.abs(c.left - t.left), below: c.top >= t.bottom - 1, inside: c.right <= card.right + 1 && c.left >= card.left };
      }), DAY);
    expect(chips.length).toBeGreaterThanOrEqual(2);
    for (const c of chips) {
      expect(c.dx, `"${c.text}": the chip's left edge is the title's`).toBeLessThanOrEqual(1);
      expect(c.below, `"${c.text}": the chip is under the title`).toBe(true);
      expect(c.inside, `"${c.text}": the chip is inside the card`).toBe(true);
    }
  });

  // PENDING ON THE DAY CARD'S ROWS (M096, fine:48; Dave, 28 December 2026). The bench holds a save for one row of every kind. The mark's first cut
  // stood at the row's end and this file's own measurements failed on it: the event's long title was left 159 of 346 and every task held in the
  // block 128. It is a line under the title now, and the measurements above run with the marks on the page.
  it("a row still on the phone says Pending under its title, at the title's edge, inside the card", async () => {
    const marks = await page.evaluate((DAY) =>
      [...document.querySelectorAll(`${DAY} .row-ctx`)].filter((b) => b.textContent === "Pending").map((b) => {
        const held = b.closest(".block-held-prop"), row = held ?? b.closest(".sched-row")!;
        // The title's line: a block's own line leads with its lock, so the line's edge is the one to hold, not the first word's.
        const t = (held ? held.querySelector(".block-held-t") : b.parentElement!.querySelector(".sched-title"))!.getBoundingClientRect();
        const m = b.getBoundingClientRect(), card = b.closest(`${DAY}`)!.getBoundingClientRect();
        const kind = held ? "held" : row.classList.contains("sched-locked") ? "block" : row.classList.contains("sched-proposed") ? "proposed" : "event";
        return { kind, name: b.getAttribute("aria-label") ?? "", below: m.top >= t.bottom - 1, edge: Math.abs(parseFloat(getComputedStyle(b).paddingLeft) + m.left - t.left), inside: m.left >= card.left && m.right <= card.right + 1, h: m.height };
      }), DAY);
    expect(new Set(marks.map((m) => m.kind)), "an event, a held task, a proposed row and the block").toEqual(new Set(["event", "held", "proposed", "block"]));
    for (const m of marks) {
      expect(m.name, "it says what a tap tries again").toMatch(/^Not Synced Yet, Try .+ Again$/);
      expect(m, m.name).toMatchObject({ below: true, inside: true });
      expect(m.edge, `${m.name}: the word starts at the edge of the title's line`).toBeLessThanOrEqual(1);
      // The guide is moving under the measurement: a box in mid-scroll reads a hair off its whole number.
      expect(Math.round(m.h), `${m.name}: a tap of 44`).toBeGreaterThanOrEqual(44);
    }
    // A row with nothing held draws no mark at all.
    const clean = await page.evaluate((DAY) => [...document.querySelectorAll(`${DAY} .sched-row`)].filter((r) => r.querySelector(".sched-t")?.textContent === "Gym").every((r) => !r.querySelector(".row-ctx")), DAY);
    expect(clean, "Gym is saved: no mark").toBe(true);
  });

  it("the event and proposed rows keep their own title room, the area above the title and beside its mark", async () => {
    const rows = await page.evaluate((DAY) =>
      [...document.querySelectorAll(`${DAY} .sched-row .sched-body`)].filter((b) => b.querySelector(".hg-edge-label")).map((body) => {
        const at = (q: string) => body.querySelector(q)!.getBoundingClientRect();
        const row = body.closest(".sched-row")!.getBoundingClientRect(), t = at(".sched-t"), l = at(".hg-edge-label"), m = at(".hg-edge"), k = body.querySelector(".r-k")?.getBoundingClientRect();
        return { text: body.querySelector(".sched-t")!.textContent ?? "", bodyW: body.getBoundingClientRect().width, rowW: row.width, above: l.bottom <= t.top + 1, beside: m.right < l.left && m.right < t.left, edge: Math.abs(l.left - t.left), below: !k || k.top >= t.bottom - 1 };
      }), DAY);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const r of rows) {
      expect(r.bodyW, `"${r.text}": the title's column is ${Math.round(r.bodyW)}px of a ${Math.round(r.rowW)}px row`).toBeGreaterThan(r.rowW * 0.5);
      expect(r, r.text).toMatchObject({ above: true, beside: true, below: true });
      expect(r.edge, `"${r.text}": the area and the title start at one edge`).toBeLessThanOrEqual(1);
    }
  });
});
