// EVERY PROBLEM CARRIES ITS FIX (Dave, 26 December 2026, his Needs You page): the real app at 430, signed in to a stand-in account whose
// mailbox has not been read for two days and whose assistant flagged nine reminders. The page's count and the line's count must agree,
// every flagged row must name its reminder, and Reconnect on "Mail Not Updating" must mend it right there. A second pass: the mailbox
// still will not read, and the failure carries Hand It to the Team, which posts to the Room. Chromium, not his iPhone; the mail server,
// Google and the Room are stand-ins here and nothing real is reached.   node problems.mjs   (build: $SPEECH_LAB/dist-new)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const MAIL = "standin.mailbox@example.test";
const SCOPES = ["https://www.googleapis.com/auth/calendar.readonly", "https://www.googleapis.com/auth/gmail.modify", "https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/drive"].join(" ");
const REMINDERS = ["Call the dentist", "Renew passport", "Pay the water bill", "Order new gym towels", "Email the pickleball league", "Book the trainer meeting", "Send the front desk checklist", "Review the screening script", "Check the closing leads sheet"];
const results = {};
for (const pass of ["mends", "still-down"]) {
  const port = 4700 + Math.floor(Math.random() * 100);
  const srv = await serve(`${S}/dist-new`, port);
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ ...VIEW });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  const at = () => new Date().toISOString();
  const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
  put("profile", { name: "Stand In", onboarded: true, googleAccounts: [{ email: MAIL, mail: true, cal: true, scopes: SCOPES }], connections: { gmail: true, googleCalendar: true } });
  const ids = REMINDERS.map((text) => put("task", { text, done: false, reminder: { time: "09:00", repeat: { kind: "once" }, startDate: "2026-12-10" } }));
  const calls = { status: 0, google: [], sync: 0, room: [] };
  let read = false;
  // The Room, the intake and the state his page reads: stand-ins that answer as the database does.
  await context.route("https://standin.supabase.co/rest/v1/rpc/**", async (route) => {
    const fn = new URL(route.request().url()).pathname.split("/").pop();
    let b = {}; try { b = JSON.parse(route.request().postData() || "{}"); } catch {}
    const send = (o) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
    if (route.request().method() === "OPTIONS") return route.fallback();
    if (fn === "intake_digest") return send({ raised: ids.map((id, i) => ({ key: `reminder:${id}`, rev: "r" + i, by: "Claude", reason: null, at: at() })), sections: [], grants: [] });
    if (fn === "room_state") return send({ at: at(), seats: [], flags: [], watchdog: { last_tick_at: at(), overdue: false } });
    if (fn === "room_post_once" || fn === "room_post") { calls.room.push(b); return send({ id: crypto.randomUUID(), from: "Stand In", from_kind: "user", from_connection: null, to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: b.p_body, at: at() }); }
    return route.fallback();
  });
  await context.route("**/api/**", async (route) => {
    const req = route.request(), u = new URL(req.url());
    const send = (o, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname === "/api/connections/status") {
      calls.status++;
      const synced = read ? at() : new Date(Date.now() - 2 * 86_400_000).toISOString();
      return send({ checkedAt: at(), accounts: [{ email: MAIL, auth_state: "valid", state: "connected", transient: null, lastSuccessfulRefreshAt: at(), lastError: null, lastErrorAt: null,
        lastSuccessfulSyncAt: synced, syncCoverage: null, sendReady: { ready: true, reason: "" }, delivery: { kind: "poll", liveness: read ? "fresh" : "stale" }, receipt: null, checkedAt: at(), incident: null, paused: null }] });
    }
    if (u.pathname === "/api/google") { let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch {} calls.google.push(Object.keys(b).join(","));
      return send({ accessToken: "standin-google-token", email: MAIL, expiresIn: 3600, remembered: true, scope: SCOPES }); }
    if (u.pathname === "/api/email/sync") { calls.sync++; if (pass === "still-down") return send({ code: "UNAVAILABLE", safe_message: "Gmail did not answer." }, 503); read = true; return send({ synced: 12, removed: 0, coverage_complete: true }); }
    return send({}, 404);
  });
  // Google's own servers are stood in for too: nothing in this walk leaves the machine, and a signed-in phone is what is being
  // walked (his sign-in was good; his mailbox was not being read). An empty answer is a mailbox and a calendar with nothing new.
  await context.route(/^https:\/\/[a-z.]*googleapis\.com\//, (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
  const shot = (n) => page.screenshot({ path: `${OUT}/o3-${pass}-${n}.png` });
  const res = (results[pass] = {});
  try {
    await page.getByRole("button", { name: /menu/i }).first().click();
    res.menuMark = await page.getByRole("button", { name: /^My Day/ }).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
    // My Day stands open the first time since 28 December 2026; press it only when its lines are folded away.
    if (!(await page.getByRole("button", { name: /^Needs You/ }).count())) await page.getByRole("button", { name: /^My Day/ }).first().click();
    await page.getByRole("button", { name: /^Needs You/ }).first().click();
    await page.getByText("Mail Not Updating").first().waitFor({ timeout: 20000 });
    await page.getByText(/Your Assistants Flagged \d+ Things?/).first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    await shot("1-needs-you");
    res.headline = await page.locator(".needs-page h1 + *, .needs-page .core-lead, .needs-page .hero-lead").first().innerText().catch(() => null);
    res.pageText = (await page.locator(".needs-page").first().innerText()).split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 14);
    res.flaggedLine = await page.getByText(/Your Assistants Flagged \d+ Things?/).first().innerText();
    res.mailButton = await page.locator(".conn-strip-today button.conn-strip-act").innerText();
    // The flagged list: every row names its reminder.
    await page.getByText(/Your Assistants Flagged \d+ Things?/).first().click();
    await page.getByText("Call the Dentist").first().waitFor({ timeout: 8000 });
    await shot("2-flagged-rows");
    res.rows = await page.locator(".sheet-scrim .row").evaluateAll((rows) => rows.map((r) => [r.querySelector(".conn-name")?.textContent ?? "", r.querySelector(".opt-val")?.textContent ?? ""]).filter((r) => r[1]));
    res.bareRows = await page.getByText("A Reminder", { exact: true }).count();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    if (await page.locator("[role=dialog]").count()) await page.mouse.click(215, 60);
    await page.waitForTimeout(500);
    // Reconnect, right there.
    const before = { ...calls, google: calls.google.length };
    await page.locator(".conn-strip-today button.conn-strip-act").click();
    if (pass === "mends") {
      await page.getByText(/Mail Updated/).first().waitFor({ timeout: 15000 });
      await shot("3-reconnected");
      await page.getByText("Mail Not Updating").first().waitFor({ state: "detached", timeout: 15000 });
      res.after = { toast: await page.locator(".toast-msg").first().innerText().catch(() => null), lineGone: (await page.getByText("Mail Not Updating").count()) === 0 };
    } else {
      await page.getByText(/Mail Still Not Updating/).first().waitFor({ timeout: 30000 });
      await shot("3-still-down");
      res.after = { toast: await page.locator(".toast-msg").first().innerText(), buttons: await page.locator(".toast-acts button").allInnerTexts(), lineStillThere: (await page.getByText("Mail Not Updating").count()) > 0 };
      await page.getByRole("button", { name: "Hand It to the Team" }).click();
      await page.getByText("Handed to the Team").first().waitFor({ timeout: 10000 });
      await shot("4-handed");
      res.handed = { posts: calls.room.length, body: calls.room[0]?.p_body ?? null, key: calls.room[0]?.p_key ?? null, to: calls.room[0]?.p_to ?? null };
    }
    res.calls = { googleAsksBeforeTheTap: before.google, googleAsks: calls.google.length - before.google, googleBodies: calls.google.slice(before.google), mailReads: calls.sync - before.sync, statusAsks: calls.status - before.status };
  } catch (e) { await shot("fail"); res.failed = String(e).slice(0, 300); res.text = (await page.locator("#root").innerText().catch(() => "")).slice(0, 1200); }
  res.pageErrors = errors;
  await browser.close(); srv.close();
}
fs.writeFileSync(`${OUT}/o3-problems.json`, JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
// A walk that stopped part way has failed, and says so to whatever ran it: this one once timed out on both passes and came back as a success.
if (Object.values(results).some((r) => r.failed || r.bareRows || r.pageErrors.length)) process.exit(1);
