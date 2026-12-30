// NO STRETCH HE SPEAKS IS LOST (Dave, 26 December 2026): the real app at 430, a scripted speaker, a transcriber on this machine.
// Chromium, not his iPhone, and not the real vendor. docs/catalog/SPEECH-2026-12-26.md, "The stretches".
//   node stretches.mjs [short,long,second,down,aside,empty,sendDown,sendRides]      (the build is $SPEECH_LAB/dist-new)
import fs from "node:fs";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, HEAR, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2] ? process.argv[2].split(",") : null;
const index = JSON.parse(fs.readFileSync(`${S}/speech/index.json`, "utf8"));
const port = 4700 + Math.floor(Math.random() * 100);
const extra = Object.fromEntries(Object.keys(index).map((k) => [`/__speech/${k}.wav`, `${S}/speech/${k}.wav`]));
const srv = await serve(`${S}/dist-new`, port, extra);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream"] });
const sleep = (ms) => new Promise((go) => setTimeout(go, ms));
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const KEY = { s_sunday: ["sunday", "marco"], p_please: ["dentist", "tomorrow"], th_thursday: ["thursday", "practice"], f_five: ["squats"], sh_she: ["invoice", "friday"], h_hey: ["milk", "eggs"] };
const heardAll = (text, names) => { const t = norm(text); return names.map((n) => KEY[n].every((k) => t.includes(k))); };
const inOrder = (text, names) => { const t = norm(text); let at = -1; for (const n of names) { const i = t.indexOf(KEY[n][0], at + 1); if (i < 0 || i < at) return false; at = i; } return true; };

async function open(hear) {
  const context = await browser.newContext({ ...VIEW, permissions: ["microphone"] });
  await standInBackend(context);
  await itemTable(context, USER);
  const uploads = [], sent = [];
  await context.route("**/api/**", async (route) => {
    const req = route.request(), voice = req.headers()["x-jarvis-transcribe"];
    if (req.method() === "POST" && voice === "1") {
      const body = req.postDataBuffer();
      const mode = hear.mode;
      uploads.push({ bytes: body.length, type: req.headers()["content-type"] ?? "", mode, at: Date.now() });
      if (mode === "down") return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "busy", code: "TRANSCRIBE_BUSY", retryable: true }) });
      if (mode === "drop") return route.abort("connectionreset");
      if (mode === "empty") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: "" }) });
      if (hear.slowMs) await sleep(hear.slowMs);
      const rate = req.headers()["x-pcm-rate"];
      const j = await (await fetch(HEAR, { method: "POST", body, headers: rate ? { "x-pcm-rate": rate } : {} })).json();
      uploads.at(-1).text = j.text; uploads.at(-1).seconds = j.seconds;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: j.text }) });
    }
    if (voice === "live") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ live: null }) });
    if (req.method() === "POST") {
      let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch {}
      const last = (b.messages ?? []).at(-1) ?? {};
      sent.push(typeof last.content === "string" ? last.content : JSON.stringify(last.content ?? ""));
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: "Got it.", toolCalls: [], stop: "end_turn" }) });
    }
    return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });
  await context.addInitScript(() => {
    try { localStorage.setItem("jarvis.mic.explained.v1", "1"); } catch {}
    const W = (window.__w = { ctx: null, bus: null, bufs: {} });
    const world0 = () => {
      if (W.ctx) return;
      W.ctx = new AudioContext({ sampleRate: 48000 });
      W.bus = W.ctx.createGain();
      const n = W.ctx.createBuffer(1, 48000 * 2, 48000), d = n.getChannelData(0);
      let s = 12345; for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff - 0.5) * 0.002; }
      const room = W.ctx.createBufferSource(); room.buffer = n; room.loop = true; room.connect(W.bus); room.start();
      const sink = W.ctx.createGain(); sink.gain.value = 0; W.bus.connect(sink); sink.connect(W.ctx.destination);
    };
    navigator.mediaDevices.getUserMedia = async () => { world0(); await new Promise((go) => setTimeout(go, 250)); const d = W.ctx.createMediaStreamDestination(); W.bus.connect(d); return d.stream; };
    window.__load = async (name) => { world0(); if (!W.bufs[name]) W.bufs[name] = await W.ctx.decodeAudioData(await (await fetch("/__speech/" + name + ".wav")).arrayBuffer()); return W.bufs[name].duration; };
    window.__speak = (name, inMs) => { const src = W.ctx.createBufferSource(); src.buffer = W.bufs[name]; src.connect(W.bus); src.start(W.ctx.currentTime + inMs / 1000); };
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
  await page.getByRole("button", { name: "Speak" }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);
  const cdp = await context.newCDPSession(page);
  let taps = 0;
  const tap = async (name) => {
    const box = await page.getByRole("button", { name, exact: true }).boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await sleep(80);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    taps++;
  };
  // He says these one after another, a breath between; resolves when the last word is out.
  const speak = async (names, gap = 500) => {
    let at = 600;
    for (const n of names) { const d = await page.evaluate((nm) => window.__load(nm), n); await page.evaluate(([nm, a]) => window.__speak(nm, a), [n, at]); at += d * 1000 + gap; }
    return at;
  };
  const area = page.locator("#chat-dock-host textarea");
  const bubbles = async () => (await page.locator(".chat-row").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
  const lines = async () => (await page.locator("#chat-dock-host").innerText()).replace(/\s+/g, " ").trim();
  return { context, page, tap, speak, area, uploads, sent, bubbles, lines, taps: () => taps };
}
const res = {};
const run = async (name, hear, fn) => {
  if (only && !only.includes(name)) return;
  const t = await open(hear);
  try { res[name] = await fn(t, hear); } catch (e) { res[name] = { error: String(e).slice(0, 400), dock: await t.lines().catch(() => ""), uploads: t.uploads }; await t.page.screenshot({ path: `${OUT}/o2-${name}-error.png` }).catch(() => {}); }
  await t.context.close();
  fs.writeFileSync(`${OUT}/o2${only ? "-" + only.join("-") : ""}.json`, JSON.stringify(res, null, 1));
  console.log(name, JSON.stringify(res[name]).slice(0, 900));
};
const sentWith = async (t, names, ms = 60000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const b = await t.bubbles(); const hit = b.find((x) => heardAll(x, names).every(Boolean)); if (hit) return hit; await sleep(300); }
  return null;
};

// A. SHORT: tap the mic, say one thing, tap the arrow. Two taps, and it is sent.
await run("short", { mode: "ok" }, async (t) => {
  const names = ["s_sunday"];
  await t.tap("Speak");
  await sleep(await t.speak(names) + 500);
  await t.page.screenshot({ path: `${OUT}/o2-short-talking.png` });
  await t.tap("Send");
  const hit = await sentWith(t, names);
  await t.page.screenshot({ path: `${OUT}/o2-short-sent.png` });
  return { taps: t.taps(), sent: hit, boxAfter: await t.area.inputValue(), uploads: t.uploads.length };
});

// B. LONG: about seventy seconds, twenty-four sentences, then the arrow.
await run("long", { mode: "ok" }, async (t) => {
  const six = Object.keys(index), names = [...six, ...six, ...six, ...six];
  const t0 = Date.now();
  await t.tap("Speak");
  await sleep(await t.speak(names, 450) + 500);
  const talked = (Date.now() - t0) / 1000;
  await t.tap("Send");
  const end = Date.now() + 150000; let hit = null;
  while (Date.now() < end && !hit) { const b = await t.bubbles(); hit = b.find((x) => (norm(x).match(/marco/g) ?? []).length >= 4) ?? null; if (!hit) await sleep(500); }
  await t.page.screenshot({ path: `${OUT}/o2-long-sent.png` });
  const count = (w) => (norm(hit ?? "").match(new RegExp(w, "g")) ?? []).length;
  return { taps: t.taps(), talkedSeconds: Math.round(talked), parts: t.uploads.map((u) => `${u.seconds}s`), counts: { marco: count("marco"), dentist: count("dentist"), practice: count("practice"), squats: count("squats"), invoice: count("invoice"), eggs: count("eggs") }, words: norm(hit ?? "").split(" ").length, dock: hit ? "" : await t.lines() };
});

// C. A SECOND STRETCH WHILE THE FIRST IS STILL BEING WRITTEN DOWN (a slow network: eight seconds a part).
await run("second", { mode: "ok", slowMs: 8000 }, async (t) => {
  await t.tap("Speak");
  await sleep(await t.speak(["p_please"]) + 500);
  await t.tap("Stop Listening");
  await sleep(900);
  const during = await t.lines();
  const micTakesATap = await t.page.getByRole("button", { name: "Speak", exact: true }).isEnabled();
  await t.tap("Speak");
  await sleep(await t.speak(["h_hey"]) + 500);
  await t.page.screenshot({ path: `${OUT}/o2-second-talking.png` });
  await t.tap("Stop Listening");
  const end = Date.now() + 60000; let box = "";
  while (Date.now() < end) { box = await t.area.inputValue(); if (heardAll(box, ["p_please", "h_hey"]).every(Boolean)) break; await sleep(300); }
  return { during, micTakesATap, box, bothIn: heardAll(box, ["p_please", "h_hey"]), order: inOrder(box, ["p_please", "h_hey"]), uploads: t.uploads.length };
});

// D. THE TRANSCRIBER IS DOWN FOR A WHILE: nothing is asked of him. It keeps trying from the recording, and the words land when it is back.
await run("down", { mode: "down" }, async (t, hear) => {
  await t.tap("Speak");
  await sleep(await t.speak(["th_thursday"]) + 500);
  await t.tap("Stop Listening");
  await sleep(14000);
  const said = await t.lines();
  await t.page.screenshot({ path: `${OUT}/o2-down-said.png` });
  const failedTries = t.uploads.length;
  hear.mode = "ok";
  const end = Date.now() + 40000; let box = "";
  while (Date.now() < end) { box = await t.area.inputValue(); if (heardAll(box, ["th_thursday"])[0]) break; await sleep(300); }
  return { saidWhileDown: said, failedTries, tapsAfterStop: 0, box, wordsBack: heardAll(box, ["th_thursday"])[0] };
});

// E. THE NOTICE SWIPED AWAY IS NOT THE RECORDING THROWN AWAY: the next stretch brings both.
await run("aside", { mode: "empty" }, async (t, hear) => {
  await t.tap("Speak");
  await sleep(await t.speak(["sh_she"]) + 500);
  await t.tap("Stop Listening");
  await t.page.getByRole("button", { name: "Try Again" }).waitFor({ timeout: 60000 });
  await t.page.getByRole("button", { name: "Dismiss" }).first().dispatchEvent("click");
  await sleep(500);
  const afterDismiss = await t.lines();
  hear.mode = "ok";
  await t.tap("Speak");
  await sleep(await t.speak(["f_five"]) + 500);
  await t.tap("Stop Listening");
  const end = Date.now() + 40000; let box = "";
  while (Date.now() < end) { box = await t.area.inputValue(); if (heardAll(box, ["sh_she", "f_five"]).every(Boolean)) break; await sleep(300); }
  return { afterDismiss, box, bothIn: heardAll(box, ["sh_she", "f_five"]), order: inOrder(box, ["sh_she", "f_five"]) };
});

// F. A VOICE WENT IN AND NO WORDS CAME BACK: never "Nothing Heard"; it says it could not write it down, and Try Again works.
await run("empty", { mode: "empty" }, async (t, hear) => {
  await t.tap("Speak");
  await sleep(await t.speak(["h_hey"]) + 500);
  await t.tap("Stop Listening");
  await t.page.getByRole("button", { name: "Try Again" }).waitFor({ timeout: 60000 });
  const said = await t.lines();
  await t.page.screenshot({ path: `${OUT}/o2-empty-said.png` });
  hear.mode = "ok";
  await t.page.getByRole("button", { name: "Try Again" }).click();
  const end = Date.now() + 40000; let box = "";
  while (Date.now() < end) { box = await t.area.inputValue(); if (heardAll(box, ["h_hey"])[0]) break; await sleep(300); }
  return { said, asks: t.uploads.map((u) => u.mode), box, wordsBack: heardAll(box, ["h_hey"])[0] };
});

// G. SEND WHILE HE TALKS, AND THE WORDS DO NOT COME: nothing is sent without them, and they are not lost.
await run("sendDown", { mode: "empty" }, async (t, hear) => {
  await t.area.fill("Tell the team");
  await t.tap("Speak");
  await sleep(await t.speak(["th_thursday"]) + 500);
  await t.tap("Send");
  await t.page.getByRole("button", { name: "Try Again" }).waitFor({ timeout: 60000 });
  const bubblesWhileDown = (await t.bubbles()).length;
  const box = await t.area.inputValue();
  const said = await t.lines();
  hear.mode = "ok";
  await t.page.getByRole("button", { name: "Try Again" }).click();
  const end = Date.now() + 40000; let after = "";
  while (Date.now() < end) { after = await t.area.inputValue(); if (heardAll(after, ["th_thursday"])[0]) break; await sleep(300); }
  return { bubblesWhileDown, boxWhileDown: box, said, boxAfterTryAgain: after, sentByItself: (await t.bubbles()).length };
});

// H. SEND WHILE HE TALKS, THE SERVER DOWN FOR A WHILE: it goes by itself when the words are in, typed and spoken together.
await run("sendRides", { mode: "down" }, async (t, hear) => {
  await t.area.fill("Tell the team");
  await t.tap("Speak");
  await sleep(await t.speak(["th_thursday"]) + 500);
  await t.tap("Send");
  await sleep(10000);
  const while_ = { dock: await t.lines(), bubbles: (await t.bubbles()).length };
  hear.mode = "ok";
  const hit = await sentWith(t, ["th_thursday"], 40000);
  return { whileDown: while_, taps: t.taps(), sent: hit };
});
console.log("DONE");
await browser.close(); srv.close();
