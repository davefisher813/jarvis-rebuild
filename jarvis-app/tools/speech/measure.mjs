// Speech measurements on the real app in Chromium at 430 wide.
//   node measure.mjs <old|new> <cold|warm> <world: scripted|device> <L ms> <offsets csv> <sentences csv|all> <repeat> <out.jsonl>
// scripted: a speaker in the page says a sentence at a set moment against the tap; the microphone only hears from the moment it is open, L ms
//           after it was asked for. device: Chromium's own fake microphone (real getUserMedia), for start delay only.
import fs from "node:fs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S, HEAR } from "./lib.mjs";
const [build, mode, world, Ls, offs, sents, rep, outFile] = process.argv.slice(2);
const L = Number(Ls), offsets = offs.split(",").map(Number), repeat = Number(rep);
const index = JSON.parse(fs.readFileSync(`${S}/speech/index.json`, "utf8"));
const names = sents === "all" ? Object.keys(index) : sents.split(",");
const port = 4800 + Math.floor(Math.random() * 150);
const extra = Object.fromEntries(Object.keys(index).map((k) => [`/__speech/${k}.wav`, `${S}/speech/${k}.wav`]));
const srv = await serve(`${S}/dist-${build}`, port, extra);
const args = ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream"];
if (world === "device") args.push("--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${S}/speech/p_please.wav`);
const browser = await chromium.launch({ executablePath: CHROME, args });
const out = fs.createWriteStream(outFile, { flags: "a" });
let clipNo = 0;

async function trialPage() {
  const context = await browser.newContext({ ...VIEW, permissions: ["microphone"] });
  await standInBackend(context);
  const uploads = [];
  await context.route("**/api/**", async (route) => {
    const req = route.request();
    const voice = req.headers()["x-jarvis-transcribe"];
    if (req.method() === "POST" && voice === "1") {
      const body = req.postDataBuffer();
      const type = req.headers()["content-type"] ?? "";
      const file = `${S}/out/clips/${build}-${mode}-${process.pid}-${++clipNo}.${type.includes("wav") ? "wav" : type.includes("webm") ? "webm" : type.includes("mp4") ? "m4a" : "bin"}`;
      fs.writeFileSync(file, body);
      const r = await fetch(HEAR, { method: "POST", body });
      const j = await r.json();
      uploads.push({ file, type, bytes: body.length, text: j.text, seconds: j.seconds, at: Date.now() });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: j.text }) });
    }
    if (voice === "live") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ live: null }) });
    return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });
  await context.addInitScript(({ L, world, warm, owner }) => {
    try { localStorage.setItem("jarvis.mic.explained.v1", "1"); if (warm) localStorage.setItem("haigen.mic.ready.v1:" + owner, "on"); } catch {}
    const W = (window.__w = { asked: [], opened: [], recStart: [], down: [], click: [], speechAt: null, ctx: null, bus: null, bufs: {} });
    document.addEventListener("pointerdown", () => W.down.push(performance.now()), true);
    document.addEventListener("click", () => W.click.push(performance.now()), true);
    const MR = window.MediaRecorder;
    if (MR) { const st = MR.prototype.start; MR.prototype.start = function (...a) { W.recStart.push(performance.now()); return st.apply(this, a); }; }
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    const world0 = () => {
      if (W.ctx) return;
      W.ctx = new AudioContext({ sampleRate: 48000 });
      W.bus = W.ctx.createGain();
      // A quiet room: a floor of noise, so the microphone is never digitally silent.
      const n = W.ctx.createBuffer(1, 48000 * 2, 48000), d = n.getChannelData(0);
      let s = 12345; for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff - 0.5) * 0.002; }
      const room = W.ctx.createBufferSource(); room.buffer = n; room.loop = true; room.connect(W.bus); room.start();
      const sink = W.ctx.createGain(); sink.gain.value = 0; W.bus.connect(sink); sink.connect(W.ctx.destination);
    };
    navigator.mediaDevices.getUserMedia = async (c) => {
      W.asked.push(performance.now());
      if (world === "device") { const s = await real(c); W.opened.push(performance.now()); return s; }
      world0();
      await new Promise((go) => setTimeout(go, L));
      // The microphone hears the room from now on, and nothing from before.
      const d = W.ctx.createMediaStreamDestination();
      W.bus.connect(d);
      W.opened.push(performance.now());
      return d.stream;
    };
    window.__load = async (name) => { world0(); if (!W.bufs[name]) W.bufs[name] = await W.ctx.decodeAudioData(await (await fetch("/__speech/" + name + ".wav")).arrayBuffer()); return W.bufs[name].duration; };
    window.__speak = (name, inMs) => {
      const src = W.ctx.createBufferSource(); src.buffer = W.bufs[name]; src.connect(W.bus);
      const at = W.ctx.currentTime + inMs / 1000; src.start(at);
      const ts = W.ctx.getOutputTimestamp();
      W.speechAt = ts.performanceTime + (at - ts.contextTime) * 1000;
      return W.speechAt;
    };
    window.__reset = () => { W.asked.length = W.opened.length = W.recStart.length = W.down.length = W.click.length = 0; W.speechAt = null; performance.clearMarks(); };
  }, { L, world, warm: mode === "warm", owner: USER.id });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
  await page.getByRole("button", { name: "Speak" }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  const cdp = await context.newCDPSession(page);
  return { context, page, cdp, uploads };
}

const sleep = (ms) => new Promise((go) => setTimeout(go, ms));
async function tap(cdp, x, y, hold = 90) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await sleep(hold);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

for (const name of names) for (const offset of offsets) {
  const t = await trialPage();
  const { page, cdp, uploads } = t;
  try {
    for (let n = 0; n < repeat; n++) {
      const box = await page.getByRole("button", { name: "Speak" }).boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      let dur = 2.6;
      await page.evaluate(() => window.__reset());
      uploads.length = 0;
      if (world === "scripted") {
        dur = await page.evaluate((nm) => window.__load(nm), name);
        // The speech is set for a moment ahead, and the touch is timed against it: offset > 0 means he speaks that long after the touch.
        const lead = 700;
        await page.evaluate(([nm, lead]) => window.__speak(nm, lead), [name, lead]);
        await sleep(Math.max(0, lead - offset - 12));
      }
      await tap(cdp, x, y);
      await sleep(Math.max(0, offset) + dur * 1000 + 900);
      // Done talking: the same button.
      await tap(cdp, x, y, 60);
      const area = page.locator("textarea").last();
      let text = "";
      for (let i = 0; i < 80; i++) { text = await area.inputValue(); if (text && uploads.length) break; await sleep(250); }
      await sleep(400);
      text = await area.inputValue();
      const w = await page.evaluate(() => ({ ...window.__w, ctx: null, bus: null, bufs: null, marks: performance.getEntriesByType("mark").filter((m) => m.name.startsWith("haigen-voice-")).map((m) => [m.name.slice(13), m.startTime]) }));
      out.write(JSON.stringify({ build, mode, world, L, name, want: index[name].text, offset, n, text, uploads: uploads.map((u) => ({ ...u })), down: w.down[0], click: w.click[0], asked: w.asked, opened: w.opened, recStart: w.recStart, speechAt: w.speechAt, marks: w.marks }) + "\n");
      await area.fill("");
      await sleep(mode === "warm" ? 1200 : 700);
    }
  } catch (e) { out.write(JSON.stringify({ build, mode, world, L, name, offset, error: String(e).slice(0, 300) }) + "\n"); }
  await t.context.close();
}
out.end();
await browser.close(); srv.close();
