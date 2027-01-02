// THE PING SYSTEM, FINISHED FOR EVERYONE (0110 to 0112), as his phone draws it. The real app at phone width, signed in to a stand-in
// account whose server says: Duet's door works, Dot's wake email has no sender, Alfred's wake address is not set, and last night's check
// timed one answer, found the day's wakes spent for one, no door for one and no answer from one. The Hub's Agents tab draws the Nightly
// Wake Check; Needs You draws each door that cannot work as a line with its fix; the Room says so under the name he picks.
// Chromium, not his iPhone; the server is a stand-in, so no door is knocked on and no session is woken here.
//   node pingForAll.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk)
import fs from "node:fs";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, saw) => checks.push({ name, ok: !!ok, ...(ok ? {} : { saw }) });
const port = 4900 + Math.floor(Math.random() * 90);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
await standInBackend(context);
const at = () => new Date().toISOString();
const night = new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10);
const CL = "c0000000-0000-4000-8000-00000000000c", DOT = "d0000000-0000-4000-8000-00000000000d", ALF = "a0000000-0000-4000-8000-00000000000a";
const agent = (id, name) => ({ connection_id: id, display_name: name, status: "connected", rhythm: { every: "none" }, timezone: "UTC",
  policy: { read: "free", talk: "free", ask: "ask", coordinate: "ask", request: "ask" }, last_checkin_at: null, next_due_at: null, late: false,
  waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } });
const conn = (id, name) => ({ id, display_name: name, provider_key: "manual", status: "connected", transport: "https", mode: "help_me", verified_capabilities: ["read_context", "propose"], revision: 1,
  last_used_at: null, revoked_at: null, created_at: at(), open_grants: 0, grants: [], project_id: null, project_title: null });
const AGENTS = [agent(CL, "Claude"), agent(DOT, "Dot"), agent(ALF, "Alfred CLI")];
const DOORS = [{ connection_id: CL, name: "Duet", seat: "Duet", kind: "claude_task", on: true, leads: true, ready: true }, { connection_id: CL, name: "P1", seat: "P1", kind: "claude_task", on: true, leads: false, ready: true },
  { connection_id: DOT, name: "Dot", seat: null, kind: "wake_email", on: true, leads: true, ready: false }, { connection_id: ALF, name: "Alfred CLI", seat: null, kind: "webhook", on: true, leads: true, ready: false }];
const proof = (connection_id, name, result, more = {}) => ({ connection_id, name, night, result, seconds: null, ...more });
const BOARD = { at: at(), pass_seconds: 60, names: [proof(CL, "Duet", "pass", { seconds: 24.2 }), proof(CL, "P1", "held", { held_by: "day" }), proof(DOT, "Dot", "no_door"), proof(ALF, "Alfred CLI", "no_answer")] };
const rows = await itemTable(context, USER);
await context.route("https://standin.supabase.co/rest/v1/rpc/**", async (route) => {
  const req = route.request(), fn = new URL(req.url()).pathname.split("/").pop();
  const send = (body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  if (req.method() === "OPTIONS") return route.fallback();
  if (fn === "agent_hub_overview") return send({ agents: AGENTS, room: [] });
  if (fn === "hub_overview") return send({ ai: "ok", connections: [conn(CL, "Claude"), conn(DOT, "Dot"), conn(ALF, "Alfred CLI")], projects: [], proposals: [], decisions: [], email_review_count: 0, exploration_notes: [] });
  if (fn === "room_state") return send({ at: at(), flags: [], watchdog: { last_tick_at: at(), overdue: false },
    seats: [{ connection_id: CL, name: "Claude", seat: "P1", state: "away", occupied: false, available: true }, { connection_id: CL, name: "Claude", seat: "Duet", state: "away", occupied: false, available: true },
      { connection_id: DOT, name: "Dot", seat: "", state: "away", occupied: false, available: true }, { connection_id: ALF, name: "Alfred CLI", seat: "", state: "away", occupied: false, available: true }] });
  if (fn === "room_doors") return send(DOORS);
  if (fn === "wake_proof_board") return send(BOARD);
  return route.fallback();
});
rows.set("p", { id: "p", owner_id: USER.id, entity_type: "profile", data: { name: "Stand In", onboarded: true }, updated_at: at(), created_at: at() });
const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const shot = (n) => page.screenshot({ path: `${OUT}/ping-${scheme}-${width}-${n}.png` });
const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const menu = async (line) => { await page.locator('.shell-bar [aria-label^="Menu"]').click(); const side = page.getByRole("dialog"); await side.waitFor(); await side.getByText(line, { exact: true }).first().click(); await page.waitForTimeout(1200); };
try {
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }

  // 1. THE NIGHTLY WAKE CHECK, on the Hub's Agents tab
  await menu("Assistants");
  const card = page.locator("[data-wake-proof]");
  await card.waitFor({ timeout: 15000 });
  await card.scrollIntoViewIfNeeded();
  const said = (await card.innerText()).replace(/\s+/g, " ");
  check("the check has its own head", (await page.getByText("Nightly Wake Check", { exact: true }).count()) === 1);
  check("an answer is said in whole seconds", /Duet Answered in 24 Seconds/.test(said), said);
  check("a knock the day's ceiling held is No Wakes Left, never a miss", /P1 No Wakes Left/.test(said), said);
  check("an assistant nothing can wake is No Door Yet, never a pass", /Dot No Door Yet/.test(said), said);
  check("a door that did not answer says so", /Alfred CLI No Answer/.test(said), said);
  const tall = await card.locator(".row").evaluateAll((l) => l.map((r) => Math.round(r.getBoundingClientRect().height)));
  check("each line is a full tap (48 or more)", tall.length === 4 && tall.every((h) => h >= 48), tall);
  check("nothing runs off the side of the Hub", (await sideways()) <= 0, await sideways());
  await shot("1-wake-check");

  // 2. A DOOR THAT CANNOT WORK IS A LINE WITH ITS FIX, on Needs You
  await menu("Needs You");
  const dot = page.locator(".hg-line", { hasText: "Dot Can’t Be Woken Yet" });
  await dot.waitFor({ timeout: 15000 });
  const lines = await page.locator(".hg-line", { hasText: "Can’t Be Woken Yet" }).allInnerTexts();
  check("one line for each door that cannot work, and none for the doors that can", lines.length === 2 && !lines.some((t) => /Duet|P1/.test(t)), lines);
  check("each says why in plain words", lines.some((t) => /Its Wake Email Has No Sender/.test(t)) && lines.some((t) => /Its Wake Address Is Not Set/.test(t)), lines);
  await dot.scrollIntoViewIfNeeded(); await shot("2-needs-you");
  await dot.click(); await page.waitForTimeout(700);
  const sheet = page.locator(".sheet-scrim").last();
  const fix = (await sheet.innerText()).replace(/\s+/g, " ");
  check("the line opens its fix: Hand It to the Team, and a Done", /Hand It to the Team/.test(fix) && (await sheet.getByRole("button", { name: "Done" }).count()) === 1, fix);
  await shot("3-fix");
  await sheet.getByRole("button", { name: "Done" }).click(); await page.waitForTimeout(400);
  check("nothing runs off the side of Needs You", (await sideways()) <= 0, await sideways());

  // 3. THE ROOM SAYS IT UNDER THE NAME HE PICKS
  await page.getByRole("button", { name: /conversation/i }).first().click(); await page.waitForTimeout(1200);
  await page.locator(".front-switch").getByRole("tab", { name: /the room|your agents/i }).click();
  const chips = page.locator(".hub-room-who .chip");
  await chips.first().waitFor({ timeout: 20000 }); await page.waitForTimeout(800);
  const reach = () => page.locator(".hub-room-reach").innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => null);
  await chips.filter({ hasText: /^Dot$/ }).first().click(); await page.waitForTimeout(300);
  check("picking Dot says it cannot be woken yet, never a promise", /Can’t Be Woken Yet/.test((await reach()) ?? ""), await reach());
  await chips.filter({ hasText: /^Duet$/ }).first().click(); await page.waitForTimeout(300);
  check("picking Duet says the message wakes it", /Your Message Wakes It/.test((await reach()) ?? ""), await reach());
  await shot("4-room");
  check("no page error", errors.length === 0, errors);
} catch (e) { check("the walk ran to its end", false, String(e).slice(0, 400)); await shot("x-stopped").catch(() => {}); }
await browser.close(); srv.close();
const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ scheme, width, passed: checks.length - failed.length, of: checks.length, failed }, null, 1));
process.exit(failed.length ? 1 : 0);
