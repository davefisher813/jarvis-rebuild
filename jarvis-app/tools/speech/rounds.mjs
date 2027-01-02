// THE RESET-QUEUE ROUNDS (2 January 2027). The real app at phone width, signed in to a stand-in account:
// Your Subscription says what counts toward the allowance, counted from the Activity record the stand-in server hands over.
// (A label he fixes is NOT walked here: the capture box hands every line to the conversation, so its receipt is not reached in the shell.)
// Chromium, not his iPhone; the database and the allowance are stand-ins and nothing real is reached.
//   node rounds.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, saw) => checks.push({ name, ok: !!ok, ...(ok ? {} : { saw }) });

const port = 4800 + Math.floor(Math.random() * 90);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
await standInBackend(context);
const DAY = 86_400_000, now = Date.now(), at = () => new Date().toISOString();
const since = new Date(now - 10 * DAY).toISOString();
const feed = (id, kind, state = "confirmed", ago = DAY) => ({ receipt_id: `r-${id}`, action_id: `a-${id}`, sequence: 1, state, exact_verb: "Added a Task", occurred_at: new Date(now - ago).toISOString(),
  actor_kind: "agent", actor_display: "Assistant", assurance: "verified_jarvis", error_code: null, erased: false, reversal_action_id: null, kind, surface: "project", destination_id: null, undoable: false });
// Three acts (two actions, one copied brief), and four lines that are not acts: a read, a draft, a failure, and one from before the period.
const FEED = [feed(1, "task_create"), feed(2, "task_update"), feed(3, "export_context"), feed(4, "read_context"), feed(5, "draft"), feed(6, "task_create", "failed"), feed(7, "task_create", "confirmed", 12 * DAY)];
const rows = await itemTable(context, USER);
// After the item table, so these two answer before its catch-all does.
await context.route("https://standin.supabase.co/rest/v1/rpc/activity_feed", (route) => route.request().method() === "OPTIONS" ? route.fallback()
  : route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ rows: FEED, email_review_count: 0, scope: "global" }) }));
await context.route("**/api/ai-usage", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ budget: { limitMicrousd: 5_000_000, spentMicrousd: 1_250_000, heldMicrousd: 0, remainingMicrousd: 3_750_000, period: "since_start", periodStart: since, version: 1, paused: false } }) }));
const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
put("profile", { name: "Stand In", onboarded: true });
const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const shot = (n) => page.screenshot({ path: `${OUT}/rounds-${scheme}-${width}-${n}.png` });
const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
try {
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }

  // 1. WHAT COUNTS TOWARD THE ALLOWANCE
  await page.locator('.shell-bar [aria-label^="Menu"]').click();
  const side = page.getByRole("dialog"); await side.waitFor();
  await side.locator('[aria-label="Settings"]').click();
  await page.waitForTimeout(1200);
  await page.getByText("Your Subscription", { exact: true }).first().click();
  await page.getByText("What Counts Toward It").waitFor({ timeout: 8000 });
  const sub = await page.locator(".screen").last().innerText();
  check("the card says the number of acts since the allowance started", /3 Acts/.test(sub), sub.slice(0, 600));
  check("it splits them into AI Actions and Copied Briefs", /AI Actions\s*2/.test(sub) && /Copied Briefs\s*1/.test(sub), sub.slice(0, 600));
  check("it says what counts, and that the dollar limit is still what pauses", /Only what is filed in Activity counts/.test(sub) && /dollar limit above is still what pauses/.test(sub), sub.slice(0, 900));
  check("the dollar allowance is still drawn above it", /\$3\.75 Remaining of \$5/.test(sub), sub.slice(0, 300));
  check("nothing runs off the side of the page", (await sideways()) <= 0, await sideways());
  const door = page.getByText("Count Them Yourself", { exact: true });
  await door.scrollIntoViewIfNeeded(); await shot("1-what-counts");
  const box = await door.evaluate((el) => { const r = el.closest(".row")?.getBoundingClientRect(); return r ? { height: r.height, width: r.width } : null; });
  check("Count Them Yourself is a full line to tap (48 or more)", box && box.height >= 48, box);
  await door.click(); await page.waitForTimeout(1500);
  const hub = await page.locator("body").innerText();
  check("it opens the AI Hub", /Assistants|AI Hub|Activity/.test(hub), hub.slice(0, 300));
  await shot("2-hub");

  check("no page error", errors.length === 0, errors);
} catch (e) { check("the walk ran to its end", false, String(e).slice(0, 400)); await shot("x-stopped").catch(() => {}); }
await browser.close(); srv.close();
const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ scheme, width, passed: checks.length - failed.length, of: checks.length, failed }, null, 1));
process.exit(failed.length ? 1 : 0);
