// The words while he talks, against a STAND-IN for the vendor's live session: the app's real socket to the vendor's real address is answered here,
// in the vendor's documented messages, by a local speech model. It proves the path (secret, socket, samples up, words into the box, replaced by the
// recording's words) and times the app's own part. It says nothing about how fast the real vendor answers.
//   node live.mjs <cold|warm> <L ms> <offset ms> <sentences csv|all> <repeat> <out.jsonl>
import fs from "node:fs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S, HEAR } from "./lib.mjs";
const [mode, Ls, offS, sents, rep, outFile] = process.argv.slice(2);
const L = Number(Ls), offset = Number(offS), repeat = Number(rep);
const index = JSON.parse(fs.readFileSync(`${S}/speech/index.json`, "utf8"));
const names = sents === "all" ? Object.keys(index) : sents.split(",");
const port = 4960 + Math.floor(Math.random() * 30);
const extra = Object.fromEntries(Object.keys(index).map((k) => [`/__speech/${k}.wav`, `${S}/speech/${k}.wav`]));
const srv = await serve(`${S}/dist-new`, port, extra);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream"] });
const out = fs.createWriteStream(outFile, { flags: "a" });
const sleep = (ms) => new Promise((go) => setTimeout(go, ms));
const hear = async (body, rate) => (await (await fetch(HEAR, { method: "POST", body, headers: rate ? { "x-pcm-rate": String(rate) } : {} })).json()).text;
const rms = (buf) => { let s = 0; const n = buf.length >> 1; for (let i = 0; i < n; i++) { const v = buf.readInt16LE(i * 2) / 32768; s += v * v; } return Math.sqrt(s / Math.max(1, n)); };

for (const name of names) {
  const context = await browser.newContext({ ...VIEW, permissions: ["microphone"] });
  await standInBackend(context);
  const ev = { mints: 0, sockets: [], appends: [], sent: [], uploads: [] };
  await context.route("**/api/**", async (route) => {
    const req = route.request(), voice = req.headers()["x-jarvis-transcribe"];
    if (req.method() === "POST" && voice === "1") {
      const body = req.postDataBuffer();
      const text = await hear(body);
      ev.uploads.push({ at: Date.now(), bytes: body.length, text });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text }) });
    }
    if (voice === "live") {
      ev.mints++;
      // What api/_transcribe.ts answers when the vendor mints a secret (its shape is held by api/_transcribe.test.ts).
      const live = { engine: "openai-realtime", url: "wss://api.openai.com/v1/realtime?intent=transcription", secret: "ek_standin", model: "stand-in", rate: 24000, expiresAt: Math.floor(Date.now() / 1000) + 60,
        session: { type: "transcription", audio: { input: { format: { type: "audio/pcm", rate: 24000 }, transcription: { model: "stand-in", delay: "low", languages: ["en"] }, turn_detection: null } } } };
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "cache-control": "no-store" }, body: JSON.stringify({ live }) });
    }
    return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });
  await context.routeWebSocket(/api\.openai\.com\/v1\/realtime/, (ws) => {
    const st = { chunks: [], bytes: 0, asked: 0, last: "", busy: false, item: 0, closed: false };
    ev.sockets.push({ at: Date.now(), url: ws.url() });
    const id = () => "item_" + st.item;
    const ask = async (final) => {
      if (st.busy) return;
      st.busy = true;
      try {
        const upTo = st.bytes, text = st.bytes > 4800 ? await hear(Buffer.concat(st.chunks), 24000) : "";
        st.asked = upTo;
        if (!final && text.startsWith(st.last) && text.length > st.last.length) {
          const delta = text.slice(st.last.length);
          st.last = text;
          ev.sent.push({ at: Date.now(), type: "delta", delta });
          if (!st.closed) ws.send(JSON.stringify({ type: "conversation.item.input_audio_transcription.delta", item_id: id(), content_index: 0, delta }));
        }
        if (final) {
          ev.sent.push({ at: Date.now(), type: "completed", transcript: text });
          if (!st.closed) {
            ws.send(JSON.stringify({ type: "input_audio_buffer.committed", item_id: id() }));
            ws.send(JSON.stringify({ type: "conversation.item.input_audio_transcription.completed", item_id: id(), content_index: 0, transcript: text }));
          }
          st.item++; st.chunks = []; st.bytes = 0; st.asked = 0; st.last = "";
        }
      } finally { st.busy = false; }
    };
    ws.onClose(() => { st.closed = true; });
    ws.onMessage(async (raw) => {
      const m = JSON.parse(String(raw));
      if (m.type === "session.update") { ev.session = m.session; return; }
      if (m.type === "input_audio_buffer.append") {
        const b = Buffer.from(m.audio, "base64");
        st.chunks.push(b); st.bytes += b.length;
        ev.appends.push({ at: Date.now(), bytes: b.length, rms: rms(b) });
        if (st.bytes - st.asked >= 24000 * 2 * 0.25) void ask(false);
      } else if (m.type === "input_audio_buffer.commit") {
        while (st.busy) await sleep(20);
        await ask(true);
      }
    });
  });
  await context.addInitScript(({ L, warm, owner }) => {
    try { localStorage.setItem("jarvis.mic.explained.v1", "1"); if (warm) localStorage.setItem("haigen.mic.ready.v1:" + owner, "on"); } catch {}
    const W = (window.__w = { down: [], speechAt: null, ctx: null, bus: null, bufs: {}, texts: [] });
    document.addEventListener("pointerdown", () => W.down.push(performance.now()), true);
    const world0 = () => {
      if (W.ctx) return;
      W.ctx = new AudioContext({ sampleRate: 48000 });
      W.bus = W.ctx.createGain();
      const n = W.ctx.createBuffer(1, 48000 * 2, 48000), d = n.getChannelData(0);
      let s = 12345; for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff - 0.5) * 0.002; }
      const room = W.ctx.createBufferSource(); room.buffer = n; room.loop = true; room.connect(W.bus); room.start();
      const sink = W.ctx.createGain(); sink.gain.value = 0; W.bus.connect(sink); sink.connect(W.ctx.destination);
    };
    navigator.mediaDevices.getUserMedia = async () => { world0(); await new Promise((go) => setTimeout(go, L)); const d = W.ctx.createMediaStreamDestination(); W.bus.connect(d); return d.stream; };
    window.__load = async (name) => { world0(); if (!W.bufs[name]) W.bufs[name] = await W.ctx.decodeAudioData(await (await fetch("/__speech/" + name + ".wav")).arrayBuffer()); return W.bufs[name].duration; };
    window.__speak = (name, inMs) => { const src = W.ctx.createBufferSource(); src.buffer = W.bufs[name]; src.connect(W.bus); const at = W.ctx.currentTime + inMs / 1000; src.start(at); const ts = W.ctx.getOutputTimestamp(); W.speechAt = ts.performanceTime + (at - ts.contextTime) * 1000; };
    // Every change of what the box holds, with the time it was drawn.
    let was = "";
    const watch = () => { const a = [...document.querySelectorAll("textarea")].pop(); const v = a ? a.value : ""; if (v !== was) { was = v; W.texts.push([performance.now(), v]); } requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
    window.__reset = () => { W.down.length = 0; W.texts.length = 0; W.speechAt = null; was = ""; };
  }, { L, warm: mode === "warm", owner: USER.id });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
  await page.getByRole("button", { name: "Speak" }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  const cdp = await context.newCDPSession(page);
  const tap = async (x, y, hold = 90) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await sleep(hold); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  try {
    for (let n = 0; n < repeat; n++) {
      const box = await page.getByRole("button", { name: "Speak" }).boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.evaluate(() => window.__reset());
      Object.assign(ev, { mints: 0, sockets: [], appends: [], sent: [], uploads: [] });
      const dur = await page.evaluate((nm) => window.__load(nm), name);
      await page.evaluate(([nm, lead]) => window.__speak(nm, lead), [name, 700]);
      await sleep(Math.max(0, 700 - offset - 12));
      await tap(x, y);
      await sleep(Math.max(0, offset) + dur * 1000 + 1800);
      if (process.env.SHOT && n === 0) await page.screenshot({ path: `${S}/out/live-${mode}-${name}.png` });
      await tap(x, y, 60);
      const area = page.locator("textarea").last();
      for (let i = 0; i < 80 && !ev.uploads.length; i++) await sleep(250);
      await sleep(1200);
      const w = await page.evaluate(() => ({ down: window.__w.down[0], speechAt: window.__w.speechAt, texts: window.__w.texts, origin: performance.timeOrigin }));
      const speechEpoch = w.origin + w.speechAt;
      const firstLoud = ev.appends.find((a) => a.rms > 0.01);
      const firstText = w.texts.find((t) => t[1]);
      out.write(JSON.stringify({ mode, L, name, want: index[name].text, n, offset: Math.round(w.speechAt - w.down), mints: ev.mints, sockets: ev.sockets.length, session: ev.session,
        appends: ev.appends.length, audioSecondsUp: ev.appends.reduce((s, a) => s + a.bytes, 0) / 48000,
        voiceAtSocketMs: firstLoud ? Math.round(firstLoud.at - speechEpoch) : null,
        firstDeltaSentMs: ev.sent.length ? Math.round(ev.sent[0].at - speechEpoch) : null, firstDelta: ev.sent[0]?.delta ?? ev.sent[0]?.transcript ?? null,
        firstWordOnPageMs: firstText ? Math.round(firstText[0] - w.speechAt) : null, firstOnPage: firstText ? firstText[1] : null,
        drawAfterSentMs: firstText && ev.sent.length ? Math.round((w.origin + firstText[0]) - ev.sent[0].at) : null,
        texts: w.texts.map((t) => [Math.round(t[0] - w.speechAt), t[1]]), final: await area.inputValue(), fromRecording: ev.uploads.map((u) => u.text) }) + "\n");
      await area.fill("");
      await sleep(mode === "warm" ? 1200 : 700);
    }
  } catch (e) { out.write(JSON.stringify({ mode, L, name, error: String(e).slice(0, 400) }) + "\n"); }
  await context.close();
}
out.end();
await browser.close(); srv.close();
