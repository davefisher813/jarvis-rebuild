// A DOOR PER NAMED AGENT (Dave through Alfred, 27 December 2026): the real app at 430, signed in to a stand-in account whose server has
// four assistants' worth of names (Duet and P1 on one connection, Dot, Alfred). He opens his agents, sees each by name, picks one, reads
// what his message does on the way, and sends: the message goes to that name. Then a name the server will not take: his words come back.
// Light and dark. Chromium, not his iPhone; the server is a stand-in, so no session is woken here.
//   node namedDoors.mjs   (build: $SPEECH_LAB/dist-new)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const results = {};
const agent = (id, name) => ({ connection_id: id, display_name: name, status: "connected", rhythm: { every: "none" }, timezone: "UTC",
  policy: { read: "free", talk: "free", ask: "ask", coordinate: "ask", request: "ask" }, last_checkin_at: null, next_due_at: null, late: false,
  waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } });
const AGENTS = [agent("c0000000-0000-4000-8000-00000000000c", "Claude"), agent("d0000000-0000-4000-8000-00000000000d", "Dot"), agent("a0000000-0000-4000-8000-00000000000a", "Alfred CLI")];
const [CL, DOT, ALF] = AGENTS.map((a) => a.connection_id);
for (const pass of ["light", "dark"]) {
  const port = 5100 + Math.floor(Math.random() * 90);
  const srv = await serve(`${S}/dist-new`, port);
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ ...VIEW, colorScheme: pass });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  const room = [], said = [];
  const known = new Set(["p1", "duet"]);
  await context.route("https://standin.supabase.co/rest/v1/rpc/**", async (route) => {
    const req = route.request(), fn = new URL(req.url()).pathname.split("/").pop();
    const send = (body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fallback();
    let a = {}; try { a = JSON.parse(req.postData() || "{}"); } catch {}
    const now = new Date().toISOString();
    const make = (to_seat) => { const m = { id: crypto.randomUUID(), from: "Dave", from_kind: "user", from_connection: null, to: a.p_to ? "agent" : "everyone", to_connection: a.p_to ?? null,
      to_name: to_seat ?? AGENTS.find((x) => x.connection_id === a.p_to)?.display_name ?? null, to_seat: to_seat ?? null, work_item_id: null, body: a.p_body, at: now }; room.push(m); return m; };
    if (fn === "agent_hub_overview") return send({ agents: AGENTS, room });
    if (fn === "room_state") return send({ at: now, flags: [], watchdog: { last_tick_at: now, overdue: false },
      seats: [{ connection_id: CL, name: "Claude", seat: "P1", state: "away", occupied: false, available: true }, { connection_id: CL, name: "Claude", seat: "Duet", state: "away", occupied: false, available: true },
        { connection_id: CL, name: "Claude", seat: "Builder", state: "away", occupied: false, available: true }, { connection_id: ALF, name: "Alfred CLI", seat: "", state: "holding", occupied: false, available: true }] });
    if (fn === "room_doors") return send([{ connection_id: CL, name: "Duet", seat: "Duet", kind: "claude_task", on: true, leads: true }, { connection_id: CL, name: "P1", seat: "P1", kind: "claude_task", on: true, leads: false }]);
    if (fn === "room_say") { said.push({ seat: a.p_seat, to: a.p_to, body: a.p_body, key: a.p_key }); return a.p_seat && !known.has(String(a.p_seat).toLowerCase()) ? send({ error: "NOT_FOUND" }) : send(make(a.p_seat)); }
    if (fn === "room_post_once" || fn === "room_post") { said.push({ seat: null, to: a.p_to ?? null, body: a.p_body, plain: true }); return send(make(null)); }
    return route.fallback();
  });
  await context.route("**/api/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: "Understood.", toolCalls: [], stop: "end_turn" }) }));
  const at = () => new Date().toISOString();
  rows.set("p", { id: "p", owner_id: USER.id, entity_type: "profile", data: { name: "Stand In", onboarded: true }, updated_at: at(), created_at: at() });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const res = (results[pass] = {});
  const shot = (n) => page.screenshot({ path: `${OUT}/doors-${pass}-${n}.png` });
  const box = () => page.locator("textarea.chat-box").last();
  const chips = () => page.locator(".hub-room-who .chip");
  const reach = () => page.locator(".hub-room-reach").innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => null);
  const pick = async (name) => { await chips().filter({ hasText: new RegExp(`^${name}$`) }).first().click(); await page.waitForTimeout(300); };
  const say = async (text) => { await box().click(); await page.keyboard.type(text, { delay: 5 }); await page.getByRole("button", { name: "Send" }).last().click(); await page.waitForTimeout(1500); };
  try {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
    await page.locator(".front-switch").getByRole("tab", { name: /the room/i }).click();
    await chips().first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1200);
    res.theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    res.names = await chips().allInnerTexts();
    res.chipTaps = await chips().evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    res.reachForEveryone = await reach();
    res.reach = {};
    for (const n of res.names.slice(1)) { await pick(n); res.reach[n] = await reach(); }
    await pick("P1");
    res.placeholder = await box().getAttribute("placeholder");
    res.pressed = await chips().evaluateAll((l) => l.filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent));
    await shot("p1");
    await say("P1, where does the build stand?");
    res.toP1 = said.at(-1);
    res.drawn = await page.locator(".hub-room-msg").last().innerText().then((t) => t.replace(/\s+/g, " ").trim().slice(0, 120)).catch(() => null);
    await pick("Dot");
    await say("Dot, check the proof.");
    res.toDot = said.at(-1);
    await pick("Everyone");
    await say("All of you: status.");
    res.toAll = said.at(-1);
    // A name the server will not take: it is not sent to anyone, and his words are in the box again with the reason.
    await pick("Builder");
    const before = room.length;
    await say("Builder, one for you.");
    await page.waitForTimeout(1200);
    res.refused = { asked: said.at(-1), posted: room.length - before, backInBox: await box().inputValue(),
      notice: await page.locator(".chat-dock .email-note").allInnerTexts().then((l) => l.map((t) => t.replace(/\s+/g, " ").trim())), sentPlain: said.filter((x) => x.plain && /Builder/.test(x.body)).length };
    await shot("refused");
    // Kept with the box: a reload still shows who it is for.
    await pick("P1"); await box().fill("half a thought for P1"); await page.waitForTimeout(500);
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForTimeout(2500);
    await page.locator(".front-switch").getByRole("tab", { name: /the room/i }).click();
    await chips().first().waitFor({ timeout: 20000 }); await page.waitForTimeout(1000);
    res.afterReload = { box: await box().inputValue(), pressed: await chips().evaluateAll((l) => l.filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent)), reach: await reach() };
    res.sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    res.boxClear = await page.evaluate(() => { const w = document.querySelector(".hub-room-reach")?.getBoundingClientRect(), b = document.querySelector("textarea.chat-box")?.getBoundingClientRect(); return w && b ? Math.round(b.top - w.bottom) : null; });
  } catch (e) { res.error = String(e).split("\n").slice(0, 3).join(" | ").slice(0, 400); await shot("error").catch(() => {}); }
  res.errors = errors;
  await browser.close(); srv.close();
}
fs.writeFileSync(`${OUT}/namedDoors.json`, JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
