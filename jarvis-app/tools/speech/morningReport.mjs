// THE MORNING REPORT (0114, his picks K1 to K5). The real app at phone width, signed in to a stand-in account whose server
// hands over one report: three changes, two more behind them, one question waiting, new work paused. Needs You draws it as one line at
// the head of While You Were Away; opening it is the acknowledgment. Chromium, not his iPhone; the database is a stand-in.
//   node morningReport.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk)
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
const now = Date.now(), at = () => new Date().toISOString();
const ago = (min) => new Date(now - min * 60_000).toISOString();
const day = new Date(now - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const change = (seq, summary, min) => ({ seq, kind: "checkpoint", summary, who: "Assistant", at: ago(min), work_id: "w-" + seq, work_title: "garage clear-out" });
let acked = 0;
const report = () => ({ id: "d-1", day, due_at: ago(120), state: "built", acknowledged_at: acked ? at() : null, paused: !acked, count: 5, more: 2,
  changes: [change(5, "Sorted the boxes into three piles", 200), change(4, "Booked the skip for Friday", 260), change(3, "Priced two removal firms", 320)],
  issues: [{ is: "question", id: "q-1", title: "Which firm should take the piano?" }] });
const rows = await itemTable(context, USER);
const json = (route, body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const rpc = (name, answer) => context.route("https://standin.supabase.co/rest/v1/rpc/" + name, (route) => route.request().method() === "OPTIONS" ? route.fallback() : json(route, answer()));
await rpc("digest_today", () => ({ ok: true, rule: { on: true, at: "07:00", tz: "America/New_York", live: true, push: true }, report: report(), paused: !acked }));
await rpc("digest_ack", () => { acked++; return { ok: true }; });
const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
put("profile", { name: "Stand In", onboarded: true });
const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const shot = (n) => page.screenshot({ path: `${OUT}/morning-${scheme}-${width}-${n}.png` });
const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
try {
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
  await page.locator('.shell-bar [aria-label^="Menu"]').click();
  const side = page.getByRole("dialog"); await side.waitFor();
  await side.getByText("Needs You", { exact: true }).first().click();
  const line = page.locator("[data-digest]");
  await line.waitFor({ timeout: 8000 });
  await line.scrollIntoViewIfNeeded();
  const shut = await line.innerText();
  check("the report is one line, by name", /Your Morning Report/.test(shut), shut);
  check("it says how many changes and that new work is paused", /5 Changes/.test(shut) && /New Work Is Paused Until You Open This/.test(shut), shut);
  const box = await line.boundingBox();
  check("the line is a full tap (48 or more) on the margin", box && box.height >= 48 && Math.round(box.x) <= 22, box);
  await shot("1-shut");
  await line.click(); await page.waitForTimeout(900);
  const open = await page.locator(".screen").last().innerText();
  check("opening it told the server once", acked === 1, acked);
  check("the three newest changes are under it, each with who and the job", /Sorted the boxes into three piles/.test(open) && /Booked the skip for Friday/.test(open) && /Priced two removal firms/.test(open) && /Garage Clear-Out/.test(open), open.slice(0, 900));
  check("the rest are one door that says how many more", /All Changes on Assistants/.test(open) && /2 More/.test(open), open.slice(0, 900));
  check("what is unresolved is named, with Open", /Which firm should take the piano\?/.test(open) && (await page.locator("[data-digest-issue]").count()) === 1, open.slice(0, 900));
  check("the pause word has left the line once it was opened", !/New Work Is Paused/.test(await line.innerText()), await line.innerText());
  check("nothing runs off the side of the page", (await sideways()) <= 0, await sideways());
  await line.scrollIntoViewIfNeeded(); await shot("2-open");
  await line.click(); await page.waitForTimeout(500);
  check("a second tap folds it, and tells the server nothing more", (await page.locator("[data-digest-issue]").count()) === 0 && acked === 1, acked);
  // Its switch and its time are on Needs You's own This Page, never in Settings.
  const set = page.locator("#this-page .hg-line", { hasText: "Morning Report" });
  check("its setting is a line on this page, saying On and the time", /On\s*7:00 AM/.test(await page.locator(".screen").last().innerText()), (await page.locator(".screen").last().innerText()).slice(-700));
  await set.first().scrollIntoViewIfNeeded(); await set.first().click(); await page.waitForTimeout(700);
  const sheet = page.locator(".sheet-scrim").last();
  check("the sheet has the switch, the time and a Done", /Send a Morning Report/.test(await sheet.innerText()) && (await sheet.locator('input[type="time"]').count()) === 1 && (await sheet.getByRole("button", { name: "Done" }).count()) === 1, await sheet.innerText());
  await shot("3-setting");
  await sheet.getByRole("button", { name: "Done" }).click(); await page.waitForTimeout(400);
  check("no page error", errors.length === 0, errors);
} catch (e) { check("the walk ran to its end", false, String(e).slice(0, 400)); await shot("x-stopped").catch(() => {}); }
await browser.close(); srv.close();
const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ scheme, width, passed: checks.length - failed.length, of: checks.length, failed }, null, 1));
process.exit(failed.length ? 1 : 0);
