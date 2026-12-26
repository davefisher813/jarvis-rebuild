// A FAILED AI TURN CARRIES ITS FIX (Dave, 26 December 2026: "Just don't give me problems without solutions all day."): the real app at
// 430, signed in to a stand-in account, with /api/ai answering in the proxy's own words (ai/providerFailure.ts) when the provider account is out of credit. The thread
// must say so, carry Hand It to the Team and no Try Again, and the tap must post the problem's own words to the Room once. Then a busy
// provider: Try Again, and nothing to hand over. Chromium, not his iPhone; the model and the Room are stand-ins and nothing real is reached.
//   node chatHandOff.mjs   (build: $SPEECH_LAB/dist-new)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const port = 4800 + Math.floor(Math.random() * 100);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW });
await standInBackend(context);
await itemTable(context, USER);
const at = () => new Date().toISOString();
const room = [];
let mode = "credit";
await context.route("https://standin.supabase.co/rest/v1/rpc/**", async (route) => {
  const fn = new URL(route.request().url()).pathname.split("/").pop();
  let b = {}; try { b = JSON.parse(route.request().postData() || "{}"); } catch {}
  const send = (o) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
  if (route.request().method() === "OPTIONS") return route.fallback();
  if (fn === "room_state") return send({ at: at(), seats: [], flags: [], watchdog: { last_tick_at: at(), overdue: false } });
  if (fn === "room_post_once" || fn === "room_post") { room.push(b); return send({ id: crypto.randomUUID(), from: "Stand In", from_kind: "user", from_connection: null, to: "everyone", to_connection: null, to_name: null, purpose: "note", body: b.p_body ?? "", at: at(), reply_to: null }); }
  return route.fallback();
});
const asks = [];
await context.route("**/api/**", async (route) => {
  const req = route.request();
  if (new URL(req.url()).pathname !== "/api/ai" || req.method() !== "POST") return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  asks.push(mode);
  const send = (o, status) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(o) });
  if (mode === "credit") return send({ error: "The AI provider account is out of credit · Add credit, then ask again", code: "AI_PROVIDER_CREDIT", retryable: false, detail: null }, 502);
  return send({ error: "The AI provider isn't answering right now · Try again in a moment", code: "AI_PROVIDER_BUSY", retryable: true, detail: null }, 502);
});
const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
const box = page.locator("#chat-dock-host textarea");
await box.waitFor({ timeout: 20000 });
const shot = (n) => page.screenshot({ path: `${OUT}/hand-${n}.png` });
const say = async (t) => { await box.fill(t); await page.getByRole("button", { name: "Send", exact: true }).click(); };
const chip = (name) => page.locator(".chat-refs button", { hasText: name });
const res = {};
try {
  await say("Why is the sky blue at noon and red at dusk?");
  await page.getByText(/out of credit/).last().waitFor({ timeout: 60000 });
  await chip("Hand It to the Team").waitFor({ timeout: 10000 });
  res.credit = { line: await page.getByText(/out of credit/).last().innerText(), handOff: await chip("Hand It to the Team").count(), tryAgain: await chip("Try Again").count() };
  const b = await chip("Hand It to the Team").boundingBox();
  res.credit.tap = b ? { w: Math.round(b.width), h: Math.round(b.height) } : null;
  await shot("1-credit");
  await chip("Hand It to the Team").click();
  await chip("Hand It to the Team").waitFor({ state: "detached", timeout: 10000 });
  await page.waitForTimeout(400);
  await shot("2-handed");
  res.handed = { posts: room.length, body: room[0]?.p_body ?? null, key: room[0]?.p_key ?? null, carriesHisWords: /sky|dusk/i.test(room[0]?.p_body ?? ""), chipGone: (await chip("Hand It to the Team").count()) === 0 };
  mode = "busy";
  await say("And why is grass green in the spring?");
  await page.getByText(/isn't answering right now/).last().waitFor({ timeout: 90000 });
  await chip("Try Again").waitFor({ timeout: 10000 });
  res.busy = { tryAgain: await chip("Try Again").count(), handOff: await chip("Hand It to the Team").count(), posts: room.length };
  await shot("3-busy");
} catch (e) { res.error = String(e).slice(0, 400); await shot("fail"); res.tail = (await page.locator("#root").first().innerText()).slice(-900); }
res.asks = asks; res.errors = errors;
res.sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
console.log(JSON.stringify(res, null, 1));
await browser.close(); srv.close();
