// THE SERVER STOPS ANSWERING, AND THE APP STILL OPENS (27 December 2026).
//
// Found live, signed in as Dave: the server stopped answering for about ten minutes, and a reload showed the splash and then a blank white
// page for thirty seconds and more. This walk is that night: a phone that has been used, a server that takes every request and answers
// none, a reload. The app has to be up on what the phone holds, the conversation has to be there, the box has to take words, and the Room
// has to say it could not be reached with Try Again, never bars that wait for ever. Then the server comes back and Try Again mends it.
//
//   SPEECH_LAB=<scratch> CHROMIUM_PATH=<chromium> node tools/speech/serverDown.mjs
//
// It exits 1 on a miss. Chromium with a stand-in server, never his iPhone and never the live site.
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";

const iso = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return d.toLocaleDateString("en-CA"); };
const port = 4874, srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const out = { runs: [] }, misses = [];
const miss = (m) => { misses.push(m); };

for (const scheme of ["light", "dark"]) {
  const context = await browser.newContext({ ...VIEW, colorScheme: scheme });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  const at = () => new Date().toISOString();
  const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); };
  put("profile", { name: "Stand In", onboarded: true, areasSeeded: true });
  for (let i = 0; i < 6; i++) put("task", { text: `Call the plumber ${i}`, done: false, due: iso(i ? 0 : 2) });
  for (let i = 0; i < 12; i++) put("chat_message", { role: i % 2 ? "jarvis" : "user", text: `saved line ${i}`, ts: new Date(Date.now() - 300_000 + i * 5000).toISOString() });
  await context.route(`http://127.0.0.1:${port}/api/**`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  // The Room's own read answers as the real one does when nobody is connected yet: a Room, with nobody in it.
  await context.route("https://standin.supabase.co/rest/v1/rpc/agent_hub_overview", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ agents: [], room: [] }) }));

  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  const asked = []; page.on("request", (r) => { const u = new URL(r.url()); if (u.host === "standin.supabase.co" || u.pathname.startsWith("/api/")) asked.push(r.method() + " " + u.pathname); });
  const run = { scheme };

  // 1. A phone that has been used: one ordinary open fills what it keeps.
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.locator("textarea").first().waitFor({ timeout: 20_000 });
  await page.getByText("saved line 11").first().waitFor({ timeout: 10_000 });
  await page.waitForTimeout(3000);

  // 2. At rest it asks the server for little: a page left open must never be what wears a server down.
  const rest0 = asked.length;
  await page.waitForTimeout(15_000);
  run.askedAtRestIn15s = asked.length - rest0;
  if (run.askedAtRestIn15s > 30) miss(`${scheme}: ${run.askedAtRestIn15s} requests in 15 s with nothing happening`);

  // 3. The server takes every request and answers none. He reloads.
  const hung = [];
  const hang = (route) => { hung.push(new URL(route.request().url()).pathname); /* never answered */ };
  await context.route("https://standin.supabase.co/**", hang);
  await context.route(`http://127.0.0.1:${port}/api/**`, hang);
  const t0 = Date.now();
  await page.reload({ waitUntil: "domcontentloaded" });
  const up = await page.locator("textarea").first().waitFor({ timeout: 9_000 }).then(() => true, () => false);
  run.upInMs = up ? Date.now() - t0 : null;
  if (!up) miss(`${scheme}: nothing to type in nine seconds after a reload with the server silent`);
  run.threadFromPhone = await page.getByText("saved line 11").first().isVisible().catch(() => false);
  if (!run.threadFromPhone) miss(`${scheme}: the conversation the phone holds was not drawn`);
  run.splashGone = await page.evaluate(() => { const e = document.getElementById("splash"); return !e || getComputedStyle(e).display === "none" || getComputedStyle(e).opacity === "0"; });
  await page.screenshot({ path: `${S}/walk/down-${scheme}-1-open.png` });

  // The box takes his words, and Send is not held.
  if (up) {
    await page.locator("textarea").first().fill("Milk");
    run.sendOn = await page.locator('button[aria-label="Send"]').first().isEnabled().catch(() => null);
    if (run.sendOn === false) miss(`${scheme}: Send is off with words in the box`);
    await page.locator("textarea").first().fill("");
  }

  // 4. The Room says it could not be reached, with the way to mend it. Never bars for ever.
  await page.getByRole("tab", { name: /The Room|Your Agents/ }).first().click({ timeout: 5000 }).catch((e) => miss(`${scheme}: no way to the Room: ${String(e).slice(0, 80)}`));
  const said = await page.getByRole("button", { name: "Try Again" }).first().waitFor({ timeout: 25_000 }).then(() => true, () => false);
  run.roomSaysSoInMs = said ? Date.now() - t0 : null;
  run.roomWords = await page.evaluate(() => (document.querySelector(".empty-state")?.textContent || "").replace(/\s+/g, " ").slice(0, 120));
  run.barsLeft = await page.locator(".skeleton-row, .skel-row, [class*=skeleton]").count();
  if (!said) miss(`${scheme}: the Room never said it could not be reached`);
  await page.screenshot({ path: `${S}/walk/down-${scheme}-2-room.png` });

  // 5. The server is back. His one tap mends it.
  await context.unroute("https://standin.supabase.co/**", hang);
  await context.unroute(`http://127.0.0.1:${port}/api/**`, hang);
  if (said) {
    await page.getByRole("button", { name: "Try Again" }).first().click();
    await page.waitForTimeout(4000);
    run.afterTryAgain = await page.evaluate(() => (document.querySelector(".app-scroll")?.textContent || "").replace(/\s+/g, " ").slice(0, 120));
    run.stillSaysTryAgain = await page.getByRole("button", { name: "Try Again" }).count();
    if (run.stillSaysTryAgain) miss(`${scheme}: Try Again did not mend the Room once the server was back`);
    await page.screenshot({ path: `${S}/walk/down-${scheme}-3-back.png` });
  }
  run.hungRequests = hung.length;
  run.hungMost = Object.entries(hung.reduce((a, k) => (a[k] = (a[k] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
  run.errors = errors;
  if (errors.length) miss(`${scheme}: page errors: ${errors[0]}`);
  out.runs.push(run);
  await context.close();
}
out.misses = misses;
console.log(JSON.stringify(out, null, 1));
await browser.close(); srv.close();
process.exit(misses.length ? 1 : 0);
