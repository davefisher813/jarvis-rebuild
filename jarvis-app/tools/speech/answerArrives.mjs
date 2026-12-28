// AN ANSWER AS IT IS WRITTEN, WATCHED (line 19 of his list of 26 December 2026: answers appear word by word). The real app at phone width, signed in to a stand-in
// account, with a small server in the model's place that sends its words a piece at a time, in the proxy's own frames, with real pauses between them. It watches every
// frame the page draws and checks what no test without a layout can: the words come in and only grow, the page follows them down and never jumps, the finished answer
// takes their place without anything moving, what is not going to stand is never on the screen, and his Stop keeps what he was reading.
//   node answerArrives.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk; it fails with a count when a check does)
// Chromium, not his iPhone; the database, the Room and the model are stand-ins and nothing real is reached.
import fs from "node:fs";
import http from "node:http";
import { itemTable } from "./itemTable.mjs";
import { standInRoom } from "./standinRoom.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const pass = process.argv[2] ?? "light", width = Number(process.argv[3] ?? 430);
const port = (pass === "dark" ? 5300 : 4900) + Math.floor(Math.random() * 300), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [], check = (what, ok, saw = "") => { checks.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `   saw: ${String(typeof saw === "string" ? saw : JSON.stringify(saw)).slice(-600)}`}`); };

const LONG = ["Here is how I would run Tuesday, start to finish. ", "Open with ten minutes of dynamic stretching and long toss, working back to ninety feet.\n\n", "Then split into four groups for infield, eight minutes a station, and keep the rotations tight so nobody stands around. ", "Pitchers throw a short bullpen while the rest hit off the tee.\n\n", "- Station one: slow rollers\n- Station two: double play feeds\n- Station three: backhands\n- Station four: relays\n\n", "Finish with base running at game speed, two trips each, first to third on a single. ", "Bring everybody in for five minutes at the end and say what went well.\n\n",
  "For the pitchers, count every throw and stop at thirty five, flat ground included. ", "Whoever threw on Sunday stays on flat ground and works on his glove side. ", "Catchers get ten minutes of blocking before anyone throws to them.\n\n",
  "If it rains, the cages hold two groups at a time, so run infield on the turf inside and swap at the half hour. ", "Keep the tees in the back corner and leave the door open for air. ", "Text the parents by three if it moves indoors, so nobody drives to the wrong field."];
const SHORT = ["It keeps moving because the part is on order. ", "He has said Friday twice, ", "and both times the supplier was late."];
/** What it says to each ask, in order: pieces, a pause between them, and whether it is asked again after it. */
const plays = { long: [{ pieces: LONG }], short: [{ pieces: SHORT }], claim: [{ pieces: ["Here is what I found on him. ", "I've moved the plumber to Friday. ", "Anything else?"] }, { pieces: SHORT }], stop: [{ pieces: LONG, slow: 900 }] };
let play = "long", turn = 0, asks = [];
const model = http.createServer((req, res) => {
  let raw = ""; req.on("data", (d) => { raw += d; }); req.on("end", async () => {
    const body = JSON.parse(raw || "{}"), json = (o) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (!body.tools) return json({ text: "" });
    asks.push(!!body.stream);
    const p = plays[play][Math.min(turn++, plays[play].length - 1)], text = p.pieces.join("");
    if (!body.stream) return json({ text, toolCalls: [], stop: "end_turn" });
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" });
    const put = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    res.write(": on the way\n\n"); await wait(700);
    // A few words at a time, as a model writes.
    for (const piece of p.pieces) for (const w of piece.match(/(?:\S+\s*){1,4}/g) ?? [piece]) { put("text", { t: w }); await wait(p.slow ? p.slow / 4 : 45); }
    put("done", { text, toolCalls: [], stop: "end_turn" }); res.end();
  });
});
await new Promise((ok) => model.listen(0, "127.0.0.1", ok));
const srv = await serve(`${S}/dist-new`, port), browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: pass, timezoneId: "America/New_York" });
await standInBackend(context);
const rows = new Map(), now = new Date().toISOString(), add = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: now, created_at: now }); };
add("profile", { name: "Stand In", onboarded: true });
// A thread with something in it already: an empty one hides how a page moves.
for (let i = 0; i < 6; i++) { add("chat_message", { role: "user", text: `An earlier line of his, number ${i + 1}`, ts: new Date(Date.now() - (60 - i * 4) * 60_000).toISOString() }); add("chat_message", { role: "jarvis", text: `And what was said to it, a sentence or two long, so the thread is taller than the page it stands on (${i + 1}).`, ts: new Date(Date.now() - (59 - i * 4) * 60_000).toISOString(), provenance: { kind: "records" } }); }
await itemTable(context, USER, rows);
await standInRoom(context);
await context.route("**/api/**", (route) => new URL(route.request().url()).pathname === "/api/ai" ? route.continue({ url: `http://127.0.0.1:${model.address().port}/api/ai` }) : route.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
const page = await context.newPage(), errors = [];
page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(600); }
const box = page.locator("#chat-dock-host textarea");
await box.waitFor({ timeout: 20000 });
let n = 0;
const shot = (name) => page.screenshot({ path: `${OUT}/arrives-${pass}-${width}-${String(++n).padStart(2, "0")}-${name}.png` });
/** Every frame from now on: the words of the answer on its way (or the saved one that took its place), where its first line stands, and where the page is. */
const watch = () => page.evaluate(() => {
  window.__seen = []; window.__on = true;
  const page_ = document.querySelector(".chat-thread").closest(".app-scroll"), from = document.querySelectorAll(".chat-row-jarvis").length;
  const look = () => {
    if (!window.__on) return;
    const live = document.querySelector('.chat-row-jarvis[aria-busy="true"]'), all = document.querySelectorAll(".chat-row-jarvis"), row = live ?? (all.length > from ? all[all.length - 1] : null), r = row?.getBoundingClientRect();
    window.__seen.push({ t: Math.round(performance.now()), live: !!live, text: row?.querySelector(".chat-text")?.textContent ?? "", top: r ? Math.round(r.top) : null, h: r ? Math.round(r.height) : 0, at: Math.round(page_.scrollTop), under: r ? Math.round(r.bottom - document.querySelector("#chat-dock-host").getBoundingClientRect().top) : 0, busy: !!document.querySelector(".chat-thinking") });
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
});
const seen = () => page.evaluate(() => { window.__on = false; return window.__seen; });
const send = async (which, text) => { play = which; turn = 0; asks = []; await watch(); await box.fill(text); await page.getByRole("button", { name: "Send", exact: true }).click(); };
const saved = () => [...rows.values()].filter((r) => r.entity_type === "chat_message" && r.data.role === "jarvis").map((r) => r.data).filter((d) => d.ts > now).sort((a, b) => a.ts.localeCompare(b.ts)).map((d) => d.text);
const until = async (ok, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (await ok()) return true; return false; };

try {
  // 1. A SHORT ANSWER: word by word, following him down, and nothing moves when it is done.
  await send("short", "Why does the plumber keep rescheduling?");
  await page.waitForTimeout(1300); await shot("arriving");
  await until(() => saved().some((t) => t.startsWith("It keeps moving"))); await page.waitForTimeout(500);
  let f = await seen(), live = f.filter((x) => x.live), steps = [...new Set(live.map((x) => x.text))];
  check("it was asked for as it is written", asks.length === 1 && asks[0], asks);
  check("its words came in one after another", steps.length >= 6, steps);
  check("and only ever grew", steps.every((t, i) => !i || t.startsWith(steps[i - 1])), steps);
  check("the page followed them down: the newest words are never under the box", live.length > 0 && live.every((x) => x.under <= 0), live.map((x) => x.under));
  let last = live.at(-1), then = f.slice(f.indexOf(last) + 1).find((x) => x.text);
  // Where it stands on the page itself, whatever the page has scrolled by.
  check("the finished answer took their place where they stood", then && Math.abs(then.top + then.at - last.top - last.at) <= 1 && then.text.startsWith(last.text), { last, then });
  check("and nothing under it says it is still being worked on", !f.slice(f.indexOf(last) + 1).some((x) => x.busy), f.slice(f.indexOf(last) + 1).filter((x) => x.busy).length);
  check("with no empty frame between", f.slice(f.findIndex((x) => x.live)).every((x) => x.text), f.filter((x) => !x.text).length);
  check("the working line stood until the first words, and not beside them", f.some((x) => x.busy && !x.live) && !live.some((x) => x.busy));
  check("it is saved once, whole", saved().filter((t) => t.startsWith("It keeps moving")).length === 1 && saved().at(-1) === SHORT.join(""), saved());
  await shot("landed");

  // 2. A LONG ONE: it stops following once it fills the page, so its first line stays where he is reading.
  await send("long", "What should Tuesday look like for the team?");
  await page.waitForTimeout(2600); await shot("long-arriving");
  await until(() => saved().some((t) => t.startsWith("Here is how"))); await page.waitForTimeout(600);
  f = await seen(); live = f.filter((x) => x.live); last = live.at(-1); then = f.at(-1);
  check("a long one keeps its first line on the page", then.top >= 0 && then.top < 700, then);
  check("and nothing jumps when it is done", Math.abs(then.top - last.top) <= 1 && Math.abs(then.at - last.at) <= 1, { last: { ...last, text: "" }, then: { ...then, text: "" } });
  await shot("long-landed");

  // 3. ONE THAT SAYS IT DID WHAT IT DID NOT: never on the screen, not for a frame. He sees what came of asking it again.
  await send("claim", "Why is the plumber always late?");
  await until(() => saved().filter((t) => t.startsWith("It keeps moving")).length === 2); await page.waitForTimeout(400);
  f = await seen();
  check("a claim that is not so is never on the screen, in any frame", f.length > 30 && !f.some((x) => /moved the plumber|I've mov/.test(x.text)), f.map((x) => x.text).filter((t) => /mov/.test(t)));
  check("he was asked nothing, and it was asked again by itself", asks.length === 2 && saved().at(-1) === SHORT.join(""), { asks, s: saved() });

  // 4. HIS STOP KEEPS WHAT HE WAS READING.
  await send("stop", "Give me another way to run it?");
  await until(async () => (await page.locator('.chat-row-jarvis[aria-busy="true"]').count()) > 0 && (await page.locator('.chat-row-jarvis[aria-busy="true"]').innerText()).includes("long toss"));
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await until(() => saved().at(-1) === "Stopped"); await page.waitForTimeout(500);
  const kept = saved().at(-2);
  check("what was up stays, and the line under it says it was stopped", saved().at(-1) === "Stopped" && LONG.join("").startsWith(kept) && kept.length > 20, saved().slice(-2));
  await shot("stopped");
  check("nothing went wrong on the page", errors.length === 0, errors);
} finally {
  await browser.close(); srv.close(); model.close(); model.closeAllConnections?.();
}
const bad = checks.filter((c) => !c).length;
console.log(`${checks.length - bad} of ${checks.length} (${pass}, ${width})`);
process.exit(bad ? 1 : 0);
