// THE CHAT BOX, AS HE USES IT (Dave's nightly order, 28 December 2026: "messages never lost ... Stop, copy, edit and resend, try again"). The real app at phone width, signed in to a
// stand-in account, with a small server in the model's place. It does what no other walk does: the app goes away the instant after Send, lines are sent on top of each other, an
// answer and a line are copied to the letter, a line is changed and sent again, an answer is asked for again, and one that was stopped is asked for again. What is checked is
// what is SAVED and what is on the screen, never what the app says of itself. Answers arriving: answerArrives.mjs. Cards on a second screen, no signal: chatRebuild.mjs.
//   node parity.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk; it fails with a count when a check does)
// Chromium, not his iPhone; the database, the Room and the model are stand-ins and nothing real is reached.
import fs from "node:fs";
import http from "node:http";
import { itemTable } from "./itemTable.mjs";
import { standInRoom } from "./standinRoom.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const pass = process.argv[2] ?? "light", width = Number(process.argv[3] ?? 430);
const port = (pass === "dark" ? 6300 : 5900) + Math.floor(Math.random() * 300), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [], check = (what, ok, saw = "") => { checks.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `   saw: ${String(typeof saw === "string" ? saw : JSON.stringify(saw)).slice(-700)}`}`); };

const FIRST = "Pasta, and plenty of it. Two pounds feeds eleven kids with a little left over.", SECOND = "Chili and rice. It holds for an hour if practice runs late.";
const LONG = ["Start with ten minutes of long toss. ", "Then split into four groups for infield, eight minutes a station, and keep the lines short. ", "Finish with base running and a quick talk about Saturday. ", "Put the nets away before anyone leaves."];
/** What it says to the next asks, in order. `slow`: between words. */
let plays = [];
const model = http.createServer((req, res) => {
  let raw = ""; req.on("data", (d) => { raw += d; }); req.on("end", async () => {
    const body = JSON.parse(raw || "{}"), json = (o) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (!body.tools) return json({ text: "" });
    const p = plays.shift() ?? { text: "All right." };
    if (!body.stream) return json({ text: p.text, toolCalls: [], stop: "end_turn" });
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" });
    const put = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    res.write(": on the way\n\n");
    for (const w of p.text.match(/(?:\S+\s*){1,4}/g) ?? [p.text]) { put("text", { t: w }); await wait(p.slow ?? 15); }
    put("done", { text: p.text, toolCalls: [], stop: "end_turn" }); res.end();
  });
});
await new Promise((ok) => model.listen(0, "127.0.0.1", ok));
const srv = await serve(`${S}/dist-new`, port), browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: pass, timezoneId: "America/New_York", permissions: ["clipboard-read", "clipboard-write", "microphone"] });
await standInBackend(context);
const rows = new Map(), at = () => new Date().toISOString(), began = at();
const add = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
add("profile", { name: "Stand In", onboarded: true });
// A thread with something in it already, and a person and a task he has.
for (let i = 0; i < 4; i++) { add("chat_message", { role: "user", text: `An earlier line of his, number ${i + 1}`, ts: new Date(Date.now() - (60 - i * 4) * 60_000).toISOString() }); add("chat_message", { role: "jarvis", text: `And the answer to it, number ${i + 1}.`, ts: new Date(Date.now() - (59 - i * 4) * 60_000).toISOString(), provenance: { kind: "records" } }); }
await itemTable(context, USER, rows);
await standInRoom(context);
/** What the next recording says, when he talks: the dictation walks (stretches.mjs) have a speaker and a listener, and this one only needs the words back. */
let spoken = "";
await context.route("**/api/**", (route) => {
  const voice = route.request().headers()["x-jarvis-transcribe"], json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
  if (voice) return json(voice === "live" ? { live: null } : { text: spoken });
  return new URL(route.request().url()).pathname === "/api/ai" ? route.continue({ url: `http://127.0.0.1:${model.address().port}/api/ai` }) : json({}, 404);
});
await context.addInitScript(() => {
  try { localStorage.setItem("jarvis.mic.explained.v1", "1"); } catch {}
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext(), out = ctx.createMediaStreamDestination(), voice = ctx.createOscillator(), loud = ctx.createGain(), up = ctx.createOscillator();
    voice.frequency.value = 180; up.frequency.value = 3; loud.gain.value = 0.2; up.connect(loud.gain); voice.connect(loud); loud.connect(out); voice.start(); up.start();
    return out.stream;
  };
});
const errors = [];
let page;
/** The app, opened: for the first time, or again after the phone put it away. */
const open = async () => {
  if (page) await page.close({ runBeforeUnload: false }).catch(() => {});
  page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(600); }
  await box().waitFor({ timeout: 20000 });
};
const box = () => page.locator("#chat-dock-host textarea"), arrow = () => page.getByRole("button", { name: "Send", exact: true });
let n = 0;
const shot = (name) => page.screenshot({ path: `${OUT}/parity-${pass}-${width}-${String(++n).padStart(2, "0")}-${name}.png` });
const until = async (ok, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(80)) if (await ok()) return true; return false; };
const of = (type, want) => [...rows.values()].filter((r) => r.entity_type === type && r.created_at >= began && want.test(JSON.stringify(r.data)));
const his = (want) => of("chat_message", want).filter((r) => r.data.role === "user");
/** What is drawn of the conversation, in order. */
const thread = () => page.evaluate(() => [...document.querySelectorAll(".chat-row")].map((r) => `${r.classList.contains("chat-row-user") ? "you" : "app"}: ${(r.querySelector("[data-user-text]") ?? r.querySelector(".chat-text") ?? r).textContent.replace(/\s+/g, " ").trim()}`));
const send = async (text) => { await box().fill(text); await arrow().click(); };
const quiet = async () => { await until(async () => !(await page.locator('.chat-thread .chat-thinking, .chat-thread [aria-busy="true"]').count()), 15000); await page.waitForTimeout(350); };
/** A held finger on a line of his, as on the phone: the menu of every line but the newest opens by it. */
const menu = async (text) => {
  const line = page.locator(".chat-row-user", { hasText: text }).last().locator(".chat-bubble");
  await line.scrollIntoViewIfNeeded(); await page.waitForTimeout(150);
  const r = await line.boundingBox(), cdp = await context.newCDPSession(page), pt = [{ x: Math.round(r.x + Math.min(40, r.width / 2)), y: Math.round(r.y + r.height / 2) }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt }); await wait(700);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await cdp.detach();
  await page.waitForTimeout(350);
};
const change = async (text) => { await menu(text); await page.getByText("More", { exact: true }).click(); await page.waitForTimeout(250); await page.getByText("Edit and Resend", { exact: true }).click(); await page.waitForTimeout(350); };

try {
  await open();
  // 1. THE PHONE PUTS THE APP AWAY AS HE LIFTS HIS THUMB.
  for (const [i, ms] of [0, 15, 60, 200].entries()) {
    const what = ["call the vet", "call the florist", "call the printer", "call the landlord"][i], line = `remind me to ${what} tomorrow at 9am`;
    await send(line);
    if (ms) await wait(ms);
    await open();
    await until(() => of("task", new RegExp(what, "i")).length > 0); await quiet();
    const made = of("task", new RegExp(what, "i"));
    check(`the app went away ${ms} ms after Send: his line is there once, and it was done once`, his(new RegExp(what)).length === 1 && made.length === 1 && made[0].data.reminder?.time === "09:00", { his: his(new RegExp(what)).length, made: made.map((r) => r.data), thread: (await thread()).slice(-4) });
    check("  and the box is empty, so nothing is sent twice", (await box().inputValue()) === "", await box().inputValue());
  }
  // 2. LINES ON TOP OF EACH OTHER: he does not wait for one to finish.
  const three = ["buy cones", "order the jerseys", "wash the van"];
  for (const t of three) await send(t);
  await until(() => three.every((t) => of("task", new RegExp(t, "i")).length)); await quiet();
  const order = (await thread()).filter((l) => three.some((t) => l === `you: ${t}`));
  check("three lines sent with no wait between them: each is there, in his order", JSON.stringify(order) === JSON.stringify(three.map((t) => `you: ${t}`)), order);
  check("and each was done once", three.every((t) => of("task", new RegExp(t, "i")).length === 1), three.map((t) => of("task", new RegExp(t, "i")).length));
  await shot("three-lines");

  // 3. COPY, TO THE LETTER.
  plays = [{ text: FIRST }];
  await send("what would you cook for eleven hungry kids?");
  await until(async () => (await thread()).at(-1) === `app: ${FIRST}`); await quiet();
  await page.locator(".chat-row-newest").getByRole("button", { name: "Copy", exact: true }).click(); await page.waitForTimeout(250);
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  check("Copy takes the answer, word for word", (await clip()) === FIRST, await clip());
  await menu("wash the van"); await page.getByText("Copy", { exact: true }).click(); await page.waitForTimeout(250);
  check("and his own line, as he said it", (await clip()) === "wash the van", await clip());

  // 4. ANOTHER TRY TAKES THE PLACE OF THE FIRST ANSWER.
  plays = [{ text: SECOND, slow: 90 }];
  await page.locator(".chat-row-newest").getByRole("button", { name: "Try Again", exact: true }).click();
  await until(async () => (await thread()).at(-1) === `app: ${SECOND}`); await quiet();
  check("Try Again: the second answer is there and the first is not", !(await thread()).includes(`app: ${FIRST}`) && (await thread()).at(-1) === `app: ${SECOND}`, (await thread()).slice(-4));
  check("on the server too, and he asked once", of("chat_message", /Pasta, and plenty/).length === 0 && his(/hungry kids/).length === 1, { first: of("chat_message", /Pasta, and plenty/).length, asked: his(/hungry kids/).length });
  await shot("second-answer");

  // 5. HIS STOP, AND THEN HE WANTS IT AFTER ALL.
  plays = [{ text: LONG.join(""), slow: 220 }];
  await send("what should a short practice look like?");
  await until(async () => (await page.locator('.chat-row-jarvis[aria-busy="true"]').count()) > 0 && (await page.locator('.chat-row-jarvis[aria-busy="true"]').innerText()).includes("long toss"));
  await page.getByRole("button", { name: "Stop", exact: true }).click(); await quiet();
  check("Stop keeps what he was reading", (await thread()).some((l) => l.startsWith("app: Start with ten minutes")) && (await thread()).at(-1) === "app: Stopped", (await thread()).slice(-4));
  await shot("stopped");
  plays = [{ text: LONG.join("") }];
  await page.getByRole("button", { name: "Try Again", exact: true }).last().click();
  await until(async () => (await thread()).at(-1) === `app: ${LONG.join("").trim()}`); await quiet();
  check("and Try Again is the whole answer, once, with no Stopped left behind", (await thread()).filter((l) => l.startsWith("app: Start with ten minutes")).length === 1 && !(await thread()).includes("app: Stopped") && (await thread()).at(-1) === `app: ${LONG.join("").trim()}`, (await thread()).slice(-5));

  // 6. A LINE CHANGED AND SENT AGAIN.
  await send("remind me to call Kim tomorrow at 9am"); await until(() => of("task", /call kim/i).length === 1); await quiet();
  await change("call Kim");
  const strip = () => page.locator("[data-changing]");
  check("Edit and Resend: his words are in the box, and the line over it says what they stand in for", (await box().inputValue()) === "remind me to call Kim tomorrow at 9am" && (await strip().innerText()).trim() === "In Place of: remind me to call Kim tomorrow at 9am", { box: await box().inputValue(), strip: await strip().count() ? await strip().innerText() : null });
  const tall = await strip().getByRole("button", { name: "Keep Both" }).evaluate((b) => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, right: r.right }; });
  check("the way to keep both is in sight and a thumb wide", tall.h >= 34 && tall.w >= 34 && tall.right <= width, tall);
  await shot("changing");
  // Every frame of it: the two lines are never up together, and the page is never empty.
  await page.evaluate(() => { window.__both = 0; window.__bare = 0; window.__on = true; const look = () => { if (!window.__on) return; const t = [...document.querySelectorAll(".chat-row-user [data-user-text]")].map((x) => x.textContent); if (t.some((x) => /call Kim tomorrow at 9am/.test(x)) && t.some((x) => /call Kim tomorrow at 10am/.test(x))) window.__both++; if (!t.length) window.__bare++; requestAnimationFrame(look); }; requestAnimationFrame(look); });
  await send("remind me to call Kim tomorrow at 10am");
  await until(() => of("task", /call kim/i).some((r) => r.data.reminder?.time === "10:00")); await quiet();
  const frames = await page.evaluate(() => { window.__on = false; return { both: window.__both, bare: window.__bare }; });
  check("one reminder, at the new time", of("task", /call kim/i).length === 1 && of("task", /call kim/i)[0].data.reminder?.time === "10:00", of("task", /call kim/i).map((r) => r.data));
  check("the first line and its receipt are gone, on the screen and on the server", !(await thread()).some((l) => /9am|9:00/.test(l) && /Kim/i.test(l)) && his(/call Kim/).length === 1, (await thread()).slice(-4));
  check("the two were never up together, in any frame", frames.both === 0 && frames.bare === 0, frames);
  check("and the line over the box went with it", (await strip().count()) === 0);
  await shot("changed");
  await open(); await quiet();
  check("opened again, it is as he left it", (await thread()).filter((l) => /call Kim/.test(l)).length === 1 && of("task", /call kim/i).length === 1, (await thread()).slice(-4));

  // 7. THE APP GOES AWAY WHILE ONE LINE IS TAKING THE PLACE OF ANOTHER.
  for (const ms of [0, 40, 150]) {
    const from = of("task", /call kim/i)[0]?.data.reminder?.time, to = from === "10:00" ? "11am" : "10am", hour = from === "10:00" ? "11:00" : "10:00";
    await change("call Kim"); await send(`remind me to call Kim tomorrow at ${to}`); if (ms) await wait(ms); await open();
    await until(() => of("task", /call kim/i).length === 1 && of("task", /call kim/i)[0].data.reminder?.time === hour); await quiet();
    check(`the app went away ${ms} ms into it: one line, one reminder, the new time`, his(/call Kim/).length === 1 && of("task", /call kim/i).length === 1 && of("task", /call kim/i)[0].data.reminder?.time === hour, { his: his(/call Kim/).map((r) => r.data.text), made: of("task", /call kim/i).map((r) => r.data.reminder) });
  }
  // 8. OR HE KEEPS BOTH.
  await change("buy cones"); await page.getByRole("button", { name: "Keep Both", exact: true }).click(); await send("buy cones for Saturday too");
  await until(() => of("task", /cones/i).length === 2); await quiet();
  check("Keep Both keeps both", of("task", /cones/i).length === 2 && his(/buy cones/).length === 2, of("task", /cones/i).map((r) => r.data.text));
  // 9. AND HE CHANGES ONE BY TALKING: the words that were there out, his voice in, and the arrow while he is still talking.
  await change("call Kim"); await box().fill(""); spoken = "remind me to call Kim tomorrow at 2pm";
  await page.getByRole("button", { name: "Speak", exact: true }).click(); await page.getByRole("button", { name: "Stop Listening", exact: true }).waitFor({ timeout: 8000 }); await wait(1500);
  check("while he talks, the line over the box still says what it stands in for", (await strip().count()) === 1 && /In Place of/.test(await strip().innerText()), await page.locator("#chat-dock-host").innerText());
  await shot("changing-by-voice");
  await arrow().click();
  await until(() => of("task", /call kim/i).some((r) => r.data.reminder?.time === "14:00")); await quiet();
  check("changed by voice: one line, one reminder, the new time", his(/call Kim/).length === 1 && of("task", /call kim/i).length === 1 && of("task", /call kim/i)[0].data.reminder?.time === "14:00", { his: his(/call Kim/).map((r) => r.data.text), made: of("task", /call kim/i).map((r) => r.data.reminder) });
  check("nothing went wrong on the page", errors.length === 0, errors);
} finally {
  await browser.close(); srv.close(); model.close();
}
const bad = checks.filter((c) => !c).length;
console.log(`\n${checks.length - bad} of ${checks.length} checks passed at ${width} ${pass}`);
process.exit(bad ? 1 : 0);
