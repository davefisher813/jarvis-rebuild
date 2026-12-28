// A NOTIFICATION OPENS THE EXACT THING (Dave's list of 26 December 2026, line 27): the real app at 430, signed in to a stand-in account
// whose Room holds two days of talk, with a question and a request waiting on him and two things under Needs a Look. A tap on an alert
// is played in each state the app can be in, and what is on the screen is measured:
//   closed            the app is opened at the alert's own address: the Room, at that message, marked, in view; the address cleaned.
//   closed, gone      the same for a message that is not there: the Room, and one line that says so.
//   open, in front    the service worker's own message: the Hub, that question's sheet; then that request's card.
//   open, behind      the worker's note of the tap, read as the app comes back to the front: Needs You, at that line, marked.
//   the worker itself an alert is shown and its tap is played inside the app's own service worker (public/sw.js): the worker tells the
//                     window and leaves its note, the Room goes to the message, and the note read later is not acted on a second time.
// Light and dark. Chromium, not his iPhone: no real push is sent, the database is a stand-in, and nothing real is reached.
//   node pingExact.mjs   (build: $SPEECH_LAB/dist-new)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const C1 = "c0000000-0000-4000-8000-000000000001";
const uuid = (n) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const PINGED = uuid(12), LAST = uuid(40), GONE = uuid(999), Q1 = uuid(501), R1 = uuid(601), F1 = uuid(701), F2 = uuid(702);
const WORDS = "Practice moved to five on Thursday";
const results = {};
const t0 = Date.now();
for (const pass of ["light", "dark"]) {
  const port = 5000 + Math.floor(Math.random() * 90);
  const srv = await serve(`${S}/dist-new`, port);
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ ...VIEW, colorScheme: pass, permissions: ["notifications"] });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  const at = (minsAgo = 0) => new Date(Date.now() - minsAgo * 60_000).toISOString();
  rows.set(uuid(1), { id: uuid(1), owner_id: USER.id, entity_type: "profile", data: { name: "Stand In", onboarded: true }, updated_at: at(), created_at: at() });
  // Forty messages, the first twenty from yesterday: longer than the screen, so the one the alert named is far above the foot.
  const room = Array.from({ length: 40 }, (_, i) => { const n = i + 1, mine = n % 2 === 0; return {
    id: uuid(n), from: mine ? "Stand In" : "Dot", from_kind: mine ? "user" : "agent", from_connection: mine ? null : C1, to: mine ? "everyone" : "owner", to_connection: null, to_name: null, work_item_id: null,
    body: n === 12 ? WORDS : mine ? `Noted, line ${n}` : `Line ${n} from Dot, long enough to wrap onto a second line on a phone this narrow.`, at: at(n <= 20 ? 1500 - n : 200 - n * 4) }; });
  const agent = { connection_id: C1, display_name: "Dot", status: "connected", rhythm: { every: "day", at: "09:00" }, timezone: "UTC", policy: { read: "free", talk: "free", ask: "free", coordinate: "free", request: "ask" },
    last_checkin_at: at(30), next_due_at: at(-600), late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } };
  const question = { id: Q1, work_item_id: null, asked_by: "Dot", decision_maker: "dave", question: "which bus do we book?", alternatives: [{ key: "a", label: "the early one" }, { key: "b", label: "the late one" }],
    recommendation: null, delay_cost: null, deadline: null, fallback: null, blocked_work: [], status: "delivered", answer_key: null, overdue: false };
  const request = { id: R1, request_id: "dot-1", operation: "task.create", payload: { text: "Book the hotel" }, payload_hash: "h".repeat(64), work_item_id: null, work_title: null, agent: "Dot",
    reason: "The rate goes up Friday", status: "pending", stale_reason: null, created_at: at(5), expires_at: at(-9000), decided_at: null, settled_at: null, result: null, failure: null };
  const flag = (id, kind) => ({ id, kind, subject: `${C1}/x`, work_id: null, who: "Dot", detail: null, raised_at: at(3), acknowledged_at: null, work_title: "the bus booking", action: null, target: null });
  const asked = [];
  await context.route("https://standin.supabase.co/rest/v1/rpc/**", async (route) => {
    const fn = new URL(route.request().url()).pathname.split("/").pop();
    if (route.request().method() === "OPTIONS") return route.fallback();
    const send = (o) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
    asked.push(fn);
    if (fn === "agent_hub_overview") return send({ agents: [agent], room });
    if (fn === "room_state") return send({ at: at(), seats: [{ connection_id: C1, name: "Dot", seat: "main", state: "away", occupied: false, available: true }], flags: [flag(F1, "stalled"), flag(F2, "knock_no_answer")], watchdog: { last_tick_at: at(), overdue: false } });
    if (fn === "room_jobs") return send({ waiting: [request], settled: [], at: at() });
    if (fn === "continuity_overview") return send({ items: [], holds: [], rulings: [], questions: [question], requests: [request] });
    if (fn === "hub_overview") return send({ ai: "ok", connections: [], projects: [], proposals: [], decisions: [], email_review_count: 0, exploration_notes: [] });
    if (fn === "decision_dependencies_check") return send({ suggested: 0 });
    if (fn === "question_seen") return send({ question_id: Q1, marked: true });
    if (fn === "intake_digest") return send({ raised: [], sections: [], grants: [] });
    return route.fallback();
  });
  await context.route("**/api/**", (route) => route.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const open = async (path) => {
    await page.goto(`http://127.0.0.1:${port}${path}`, { waitUntil: "domcontentloaded" });
    await page.locator("textarea").first().waitFor({ timeout: 20000 });
    for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(600); }
  };
  const shot = (n) => page.screenshot({ path: `${OUT}/ping-${pass}-${n}.png` });
  /** Where the marked line stands: inside the page's own frame, under the top bar and above the box. */
  const where = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s); if (!el) return null;
    const r = el.getBoundingClientRect(), page = el.closest(".app-scroll")?.getBoundingClientRect(), dock = document.querySelector("#chat-dock-host")?.getBoundingClientRect();
    const floor = Math.min(page?.bottom ?? innerHeight, dock && dock.height ? dock.top : innerHeight);
    const mark = getComputedStyle(el.matches(".hg-line") ? el : el.querySelector(".chat-bubble") ?? el);
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), inView: r.top >= (page?.top ?? 0) - 1 && r.bottom <= floor + 1, outline: `${mark.outlineStyle} ${mark.outlineWidth}`, text: (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60) };
  }, sel);
  const toast = () => page.locator(".toast").first().innerText().then((t) => t.replace(/\s+/g, " ").replace(/ ?Dismiss$/, "").trim()).catch(() => null);
  const res = (results[pass] = {});
  try {
    // CLOSED: the app is opened at the alert's own address.
    await open(`/?open=room&what=message&id=${PINGED}`);
    await page.locator(`[data-mid="${PINGED}"].chat-row-found`).waitFor({ timeout: 20000 });
    await page.waitForTimeout(250);
    res.closed = { marked: await page.locator(".chat-row-found").count(), ...(await where(`[data-mid="${PINGED}"]`)), address: await page.evaluate(() => location.pathname + location.search),
      newestInView: (await where(`[data-mid="${LAST}"]`))?.inView ?? null, theme: await page.evaluate(() => document.documentElement.getAttribute("data-theme")),
      sideways: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1) };
    await shot("1-closed-message");
    await page.waitForTimeout(2100);
    res.closed.markLeft = (await page.locator(".chat-row-found").count()) === 0;
    res.closed.stillThere = (await where(`[data-mid="${PINGED}"]`))?.inView ?? false;
    // CLOSED, AND THE MESSAGE IS NOT THERE: the Room, and one line that says so.
    await open(`/?open=room&what=message&id=${GONE}`);
    await page.locator(".toast").first().waitFor({ timeout: 20000 });
    res.gone = { says: await toast(), roomLines: await page.locator(".hub-room-msg[data-mid]").count(), marked: await page.locator(".chat-row-found").count(), address: await page.evaluate(() => location.pathname + location.search) };
    await shot("2-closed-gone");
    // OPEN, IN FRONT: the service worker says which alert was tapped. He is in the main conversation.
    await open("/");
    const say = (url) => page.evaluate((u) => navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "jarvis:open", url: u, at: Date.now() } })), url);
    await say(`/?open=hub&what=question&id=${Q1}`);
    await page.locator(`.form-sheet [data-question="${Q1}"]`).waitFor({ timeout: 20000 });
    res.question = { sheet: (await page.locator(".form-sheet").first().innerText()).replace(/\s+/g, " ").trim().slice(0, 90), seen: asked.includes("question_seen") };
    await shot("3-open-question");
    await page.getByRole("button", { name: "Cancel" }).first().click();
    await page.locator(".form-sheet").waitFor({ state: "detached", timeout: 10000 });
    await say(`/?open=hub&what=request&id=${R1}`);
    await page.locator(".form-sheet").getByText("Book the Hotel").first().waitFor({ timeout: 20000 });
    res.request = { sheet: (await page.locator(".form-sheet").first().innerText()).replace(/\s+/g, " ").trim().slice(0, 90), decided: asked.some((f) => /decide|settle/.test(f)) };
    await shot("4-open-request");
    await page.getByRole("button", { name: "Cancel" }).first().click();
    await page.locator(".form-sheet").waitFor({ state: "detached", timeout: 10000 });
    // OPEN, BEHIND, AND THE WINDOW HEARD NOTHING: the worker's note of the tap is read as the app comes back to the front.
    await page.evaluate(async (u) => {
      const box = await caches.open("jarvis-tap-v1");
      await box.put("/__tapped", new Response(JSON.stringify({ url: u, at: Date.now() }), { headers: { "Content-Type": "application/json" } }));
      document.dispatchEvent(new Event("visibilitychange"));
    }, `/?open=hub&what=trouble&id=${F2}`);
    await page.locator(`.hg-line[data-about="flag:${F2}"].chat-row-found`).waitFor({ timeout: 20000 });
    await page.waitForTimeout(250);
    res.trouble = { marked: await page.locator(".chat-row-found").count(), ...(await where(`.hg-line[data-about="flag:${F2}"]`)), noteLeft: await page.evaluate(async () => !!(await (await caches.open("jarvis-tap-v1")).match("/__tapped"))) };
    await shot("5-behind-trouble");
    // THE WORKER ITSELF: an alert is shown, and its tap is played inside the app's own service worker.
    try {
      // The app reopens where he was for half an hour (shell/lastPlace.ts), which by now is a page with no box: this part starts from the conversation.
      await context.addInitScript(() => { try { for (const k of Object.keys(localStorage)) if (k.startsWith("jarvis.place.last.")) localStorage.removeItem(k); } catch { /* no storage on a blank page */ } });
      await open("/");
      const url = `/?open=room&what=message&id=${PINGED}`;
      await page.evaluate(async (u) => { const reg = await navigator.serviceWorker.ready; await reg.showNotification("Dot", { body: "A stand-in alert", tag: "walk", data: { url: u } }); }, url);
      const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker", { timeout: 5000 }));
      const tapped = await sw.evaluate(async () => {
        const list = await self.registration.getNotifications();
        if (!list.length) return "no alert was shown";
        // An event a test makes is not the phone's own, and the browser refuses `waitUntil` on it: it is given one that only waits.
        const tap = new NotificationEvent("notificationclick", { notification: list[0] }), owed = [];
        tap.waitUntil = (p) => { owed.push(Promise.resolve(p).catch(() => undefined)); };
        self.dispatchEvent(tap);
        await Promise.all(owed);
        return "tapped";
      });
      if (tapped !== "tapped") throw new Error(tapped);
      await page.locator(`[data-mid="${PINGED}"].chat-row-found`).waitFor({ timeout: 15000 });
      res.worker = { landed: true, ...(await where(`[data-mid="${PINGED}"]`)), noteLeftForLater: await page.evaluate(async () => !!(await (await caches.open("jarvis-tap-v1")).match("/__tapped"))) };
      // The note of this same tap is still there (the window was in front, so nothing read it). Coming back to the front reads it, and
      // the one tap is not acted on twice: he has gone back to the conversation, and he stays there.
      await page.waitForTimeout(2000);
      await page.getByRole("tab", { name: /HAiGEN/ }).or(page.getByRole("button", { name: /HAiGEN/ })).first().click();
      await page.locator(".hub-room-msg").first().waitFor({ state: "detached", timeout: 10000 });
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForTimeout(1200);
      res.worker.actedTwice = (await page.locator(".hub-room-msg").count()) > 0;
      res.worker.noteLeft = await page.evaluate(async () => !!(await (await caches.open("jarvis-tap-v1")).match("/__tapped")));
      await shot("6-worker-tap");
    } catch (e) { res.worker = { landed: false, why: String(e).split("\n")[0].slice(0, 160) }; await shot("6-worker-tap-missed").catch(() => {}); }
  } catch (e) { res.error = String(e).split("\n")[0].slice(0, 200); await shot("error").catch(() => {}); }
  res.errors = errors;
  await browser.close(); srv.close();
}
results.seconds = Math.round((Date.now() - t0) / 1000);
console.log(JSON.stringify(results, null, 1));
// A walk that did not land on the exact thing has failed, and says so to whatever ran it.
const bad = (r) => r.error || r.errors.length || r.closed?.marked !== 1 || !r.closed?.inView || r.closed?.address !== "/" || !r.closed?.markLeft
  || r.gone?.says !== "That Message Is No Longer in the Room" || !r.gone?.roomLines || r.gone?.marked !== 0 || !r.question?.seen || r.request?.decided || r.trouble?.marked !== 1 || !r.trouble?.inView || r.trouble?.noteLeft
  || !r.worker?.landed || !r.worker?.inView || r.worker?.actedTwice || r.worker?.noteLeft;
if ([results.light, results.dark].some(bad)) process.exit(1);
