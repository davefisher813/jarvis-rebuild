// THE TRACKER'S SAMPLE IS MADE UP (28 December 2026). The real app at phone width, signed in to a stand-in account with nothing in it:
// the Tracker offers sample data in those words, what it adds is named Sample on every line, the page says it is a sample while any is
// left, and Remove takes all of it back out. It also reads every file of the build for an account ending and the old offer's words.
// Chromium, not his iPhone; the database is a stand-in and nothing real is reached.
//   node sample.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, saw) => checks.push({ name, ok: !!ok, ...(ok ? {} : { saw }) });

// No account ending may be in any file a visitor is served, and the old offer's words are gone. This list once spelled out the real
// endings, merchants and town it was looking for, in a file anyone can read: a check never names what it guards (1 January 2027).
// The two endings allowed are the made-up ones in the mail registry's own examples.
const GONE = ["Import September"];
const MADE_UP_ENDINGS = new Set(["1234", "5678"]);
const files = [];
(function walk(dir) { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|html|css|json|txt|map)$/.test(f.name)) files.push(p); } })(`${S}/dist-new`);
const found = [];
for (const p of files) { const text = fs.readFileSync(p, "utf8"); for (const w of GONE) if (text.includes(w)) found.push(`${w} in ${path.basename(p)}`); for (const m of text.matchAll(/\.\.\.\s?(\d{4})(?!\d)/g)) if (!MADE_UP_ENDINGS.has(m[1])) found.push(`an account ending in ${path.basename(p)}`); }
check(`no account ending and none of the old offer is in the build's ${files.length} files`, found.length === 0, found.slice(0, 6));

const port = 4700 + Math.floor(Math.random() * 90);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
await standInBackend(context);
const rows = await itemTable(context, USER);
const at = () => new Date().toISOString();
const id0 = crypto.randomUUID(); rows.set(id0, { id: id0, owner_id: USER.id, entity_type: "profile", data: { name: "Stand In", onboarded: true }, updated_at: at(), created_at: at() });
const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const shot = (n) => page.screenshot({ path: `${OUT}/sample-${scheme}-${width}-${n}.png` });
const money = () => [...rows.values()].filter((r) => /^money_(tx|account|sub)/.test(r.entity_type) || ["money_transaction", "tracker_tx"].includes(r.entity_type));
try {
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
  await page.locator('.shell-bar [aria-label^="Menu"]').click();
  const side = page.getByRole("dialog"); await side.waitFor();
  await side.locator("button", { hasText: /^Finances/ }).first().click();
  await page.waitForTimeout(1200);
  await page.getByText("Tracker", { exact: true }).first().click();
  await page.waitForTimeout(1500);
  const offer = page.locator(".notice-card", { hasText: "Try It With Sample Data" });
  check("an empty Tracker offers sample data, and says it is made up", await offer.isVisible().catch(() => false) && /\d+ Made-Up Transactions/.test(await offer.innerText()), await page.locator(".screen").innerText().catch(() => ""));
  check("the old offer's words are gone", !(await page.getByText(/September Data/).count()));
  await shot("1-offer");
  const before = rows.size;
  await offer.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByText(/Sample Transactions Added/).waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(800);
  const toast = await page.getByText(/Sample Transactions Added/).first().innerText().catch(() => "");
  check("the receipt says how many sample transactions came in", /^\d+ Sample Transactions Added/.test(toast), toast);
  const added = [...rows.values()].filter((r) => r.data && r.data.sample === true);
  const names = added.map((r) => r.data.name ?? r.data.merchantName ?? r.data.merchant);
  check("every row written is marked a sample and named Sample", added.length === rows.size - before && added.length > 10 && names.every((n) => /^Sample /.test(n)), { added: added.length, grew: rows.size - before, names: names.filter((n) => !/^Sample /.test(n)) });
  const tiles = await page.locator(".mt-acct .mt-acct-name").allInnerTexts();
  check("each account tile is named Sample", tiles.length === 3 && tiles.every((t) => /^Sample /i.test(t)), tiles);
  const note = page.locator(".notice-card", { hasText: "This Is Sample Data" });
  check("the page says it is a sample while any of it is left", await note.isVisible().catch(() => false));
  check("nothing on the page runs past the screen's edge", (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  await shot("2-added");
  await note.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByText("Sample Data Removed").waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(800);
  const left = [...rows.values()].filter((r) => r.data && r.data.sample === true && !r.deleted_at);
  check("Remove takes every sample row back out", left.length === 0 && rows.size <= before + 0 || left.length === 0, { left: left.length, size: rows.size, before });
  check("the Tracker is empty again and offers the sample", await page.locator(".notice-card", { hasText: "Try It With Sample Data" }).isVisible().catch(() => false) && !(await page.locator(".mt-acct").count()));
  await shot("3-removed");
  check("no page error", errors.length === 0, errors);
} catch (e) { check("the walk ran to its end", false, String(e).slice(0, 300)); await shot("x-stopped").catch(() => {}); }
await browser.close(); srv.close();
const bad = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ scheme, width, passed: checks.length - bad.length, of: checks.length, failed: bad }, null, 1));
process.exit(bad.length ? 1 : 0);
