// Renders every option of F1 to F6 from the REAL app (DEMO data, the dev server on 5199), at 390 wide.
// Each option is a real screen of the app; the proposed form (top bar, sidebar, guest back, day message) is staged on it in the page.
import { open } from "./cat.mjs";
import fs from "node:fs";
const THEME = process.argv[2] || "dark";
const OUT = process.argv[3] || "picks-real";
fs.mkdirSync(OUT, { recursive: true });
const { b, p, home, go } = await open(2);
const theme = () => p.evaluate((t) => { document.documentElement.dataset.theme = t; }, THEME);
await theme();

// ---- 1. Harvest real screens (HTML and numbers) ----
const H = {};
await p.goto("http://localhost:5199/bench-room.html?theme=" + THEME, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
H.roomThread = await p.evaluate(() => document.querySelector(".hub-room .chat-thread").outerHTML);
H.roomBar = await p.evaluate(() => document.querySelector(".hub-room-bar").outerHTML);
H.roomLast = await p.evaluate(() => { const b = [...document.querySelectorAll(".hub-room-msg.theirs")]; const m = b[b.length - 1]; return { who: (m.children[1]?.textContent || ""), body: m.querySelector(".chat-text").textContent }; });
await p.goto("http://localhost:5199/", { waitUntil: "networkidle" }); await p.waitForTimeout(1200); await p.getByText("Skip for now").click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(800); await theme();
H.brand = await p.evaluate(() => document.querySelector(".quietHome .brand img")?.outerHTML || "");
H.home = await p.evaluate(() => {
  const v = document.querySelector(".quietHome .viewport");
  const secs = [...v.children].filter((e) => e.tagName === "SECTION");
  const byHead = (w) => secs.find((s) => (s.querySelector("h2")?.textContent || "").startsWith(w));
  return {
    hero: v.querySelector(".hero")?.outerHTML,
    date: v.querySelector(".hero .micro")?.textContent,
    greet: v.querySelector(".hero h1")?.textContent,
    lead: v.querySelector(".hero .lead")?.textContent,
    needs: byHead("Needs You")?.outerHTML,
    needsN: byHead("Needs You")?.querySelectorAll("button, .hg-line, li").length,
    needsTitles: [...(byHead("Needs You")?.querySelectorAll("button") || [])].map((e) => e.textContent.trim()).filter((t) => t && t !== "All Tasks"),
    brief: byHead("The Briefing")?.outerHTML,
    today: byHead("Today")?.outerHTML,
    away: byHead("While You Were Away")?.outerHTML,
  };
});
await p.getByText("See full day").first().click(); await p.waitForTimeout(2000);
H.guide = await p.evaluate(() => document.querySelector(".sched-ticker").closest(".pad-x").parentElement.outerHTML);
H.ticker = await p.evaluate(() => document.querySelector(".sched-ticker").closest(".pad-x").outerHTML);
await home(); await go("Schedule");
H.sched = await p.evaluate(() => document.querySelector(".screen.core-page").outerHTML);
H.schedToday = await p.evaluate(() => document.querySelectorAll(".core-sect")[0].querySelectorAll(".core-line").length);
H.schedLines = await p.evaluate(() => [...document.querySelectorAll(".core-sect .core-line")].slice(0, 4).map((e) => e.outerHTML));
H.schedHeads = await p.evaluate(() => [...document.querySelectorAll(".core-sect .core-h2")].map((e) => e.textContent));
await home(); await go("Life");
H.areas = await p.evaluate(() => [...document.querySelectorAll(".core-sect")].map((s) => ({ name: s.querySelector(".core-h2")?.textContent, mark: s.querySelector(".hg-edge")?.outerHTML || "", sub: s.querySelector(".core-line-title")?.textContent || "" })).filter((a) => a.mark));
await home(); await go("Email");
H.mailN = await p.evaluate(() => document.querySelectorAll(".core-line, .mail-row, .em-row").length);
await home();
fs.writeFileSync(`${OUT}/harvest.json`, JSON.stringify({ ...H, guide: "(html)", sched: "(html)" }, null, 1));

// The real conversation: ask HAiGEN, through the real talk bar, what is due today and to show the week.
const ask = async (q) => { await home(); const i = p.getByLabel("Say something to HAiGEN"); await i.fill(q); await i.press("Enter"); await p.waitForTimeout(2800); };
await ask("What's due today?");
await ask("show my week");
H.thread = await p.evaluate(() => [...document.querySelectorAll(".chat-thread > *")].slice(-4).map((e) => e.outerHTML));

// ---- 2. The staging kit, injected into the page ----
let CSS = `
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
.return-pill{display:none!important}
.fx-hdr{display:flex;align-items:center;justify-content:space-between;padding:calc(6px + env(safe-area-inset-top)) 12px 4px;background:var(--hg-canvas,var(--bg));position:sticky;top:0;z-index:5}
.fx-hdr .t{font-weight:650;font-size:15px;letter-spacing:.16em;display:flex;align-items:center;gap:8px;color:var(--hg-ink)}
.fx-hdr .t.place{letter-spacing:0;font-size:16px;font-weight:600}
.fx-ib{position:relative;width:44px;height:44px;display:grid;place-items:center;border:0;background:none;color:var(--hg-ink);border-radius:50%}
.fx-ib .n{position:absolute;top:6px;right:4px;min-width:16px;height:16px;border-radius:8px;background:var(--hg-action);color:var(--hg-on-action);font-size:10px;font-weight:700;display:grid;place-items:center;padding:0 4px}
.fx-back{display:flex;align-items:center;gap:2px;border:0;background:none;color:var(--hg-ink);font:inherit;font-size:14px;min-height:44px;padding:0 6px}
.fx-day{display:flex;align-items:center;gap:10px;font-size:10px;letter-spacing:.17em;text-transform:uppercase;color:var(--hg-secondary);font-weight:650;margin:6px 0 14px}
.fx-day:before,.fx-day:after{content:"";flex:1;height:1px;background:var(--hg-border)}
.fx-who{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:650;color:var(--hg-secondary);margin:0 0 6px}
.fx-msg{align-self:stretch;max-width:100%}
.fx-msg .quietHome{background:none}
.fx-msg .quietHome .sect{margin-top:18px}
.fx-msg .quietHome .sect h2{font-size:21px}
.fx-msg p.fx-p{margin:0 0 6px;font-size:15px;line-height:1.55;color:var(--hg-ink)}
.fx-msg .fx-guide{margin:0 -16px}
.fx-plain .chat-jarvis{background:none!important;padding-left:0!important;padding-right:0!important;max-width:100%!important;align-self:stretch}
.fx-plain .chat-row-jarvis{align-self:stretch}
.fx-scrim{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:50}
.fx-side{position:fixed;inset:0 auto 0 0;width:84%;background:var(--hg-canvas,var(--bg));border-right:1px solid var(--hg-border);display:flex;flex-direction:column;padding:14px 0 0;z-index:51;color:var(--hg-ink);font-family:var(--f)}
.fx-side .srch{margin:0 16px 6px;display:flex;align-items:center;gap:8px;height:40px;border-radius:20px;background:var(--hg-quiet);padding:0 14px;color:var(--hg-secondary);font-size:14px}
.fx-side .scroll{flex:1;overflow:hidden;padding:0 8px}
.fx-side .grp{font-size:10px;letter-spacing:.17em;text-transform:uppercase;color:var(--hg-secondary);font-weight:650;margin:12px 12px 0}
.fx-side .it{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 12px;border-radius:12px;font-size:15px}
.fx-side .it.on{background:var(--hg-quiet);font-weight:600}
.fx-side .it .ic{color:var(--hg-secondary);display:grid;place-items:center;width:20px}
.fx-side .it .cnt{margin-left:auto;font-size:12px;color:var(--hg-secondary)}
.fx-side .it .cnt.hot{color:var(--hg-ink);font-weight:650}
.fx-side .it .hg-edge{height:18px}
.fx-side .it.chat{min-height:42px;font-size:14px}
.fx-side .it.chat .when{margin-left:auto;font-size:12px;color:var(--hg-secondary)}
.fx-side .foot{display:flex;align-items:center;gap:10px;border-top:1px solid var(--hg-border);padding:12px 20px 22px;font-size:14px}
.fx-side .foot .av{width:32px;height:32px;border-radius:50%;background:var(--hg-quiet);display:grid;place-items:center;font-size:12px;font-weight:650}
.fx-side .foot .gear{margin-left:auto;color:var(--hg-secondary)}
.fx-side .newc{display:flex;align-items:center;gap:12px;min-height:44px;margin:0 8px;padding:0 12px;font-size:15px;font-weight:600}
.fx-side .icons{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:4px 12px}
.fx-side .icons div{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;color:var(--hg-secondary);padding:10px 0;border-radius:12px;background:var(--hg-quiet)}
.fx-side .segwrap{padding:4px 16px 0}
.fx-panel{position:fixed;inset:64px 0 0 0;background:var(--hg-canvas,var(--bg));border-radius:16px 16px 0 0;border-top:1px solid var(--hg-border);overflow:hidden;z-index:51}
.fx-panel .grab{width:36px;height:5px;border-radius:3px;background:var(--hg-border);margin:8px auto 0}
.fx-panel .core-hero{padding-top:12px}
.fx-quiet{padding:40px 22px 10px}
.fx-quiet .quietHome .hero{padding-top:30px}
.fx-sugg{display:flex;flex-direction:column;gap:8px;margin-top:8px}
.fx-sugg div{border:1px solid var(--hg-border);border-radius:14px;padding:12px 14px;font-size:14px;color:var(--hg-secondary)}
.fx-sugg b{color:var(--hg-ink);font-weight:600}
.fx-pin{border-bottom:1px solid var(--hg-border);padding-bottom:6px}
.fx-pin .bar{display:flex;justify-content:space-between;align-items:center;padding:6px 22px;font-size:13px;color:var(--hg-secondary)}
.fx-pin .bar b{color:var(--hg-ink);font-weight:600}
.fx-card{border:1px solid var(--hg-border);border-radius:16px;padding:4px 14px;margin-top:8px}
.fx-card .hd{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--hg-secondary);padding-top:6px}
.fx-card .core-line{padding-left:0;padding-right:0}
.fx-seg{padding:2px 16px 8px;background:var(--hg-canvas,var(--bg));position:sticky;top:54px;z-index:5}
.fx-seg .seg{position:relative}
.fx-seg .dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--hg-signal,var(--hg-action));margin-left:6px;vertical-align:middle}
.fx-tg{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--hg-ink)}
.fx-tg .switch{transform:scale(.8)}
.fx-agents{border-left:3px solid var(--hg-border);padding:2px 0 2px 12px;margin:4px 0 14px}
.fx-agents .hd{font-size:10px;letter-spacing:.17em;text-transform:uppercase;color:var(--hg-secondary);font-weight:650;margin:0 0 6px}
.fx-agents .chat-thread{padding:0!important;gap:6px}
.fx-agents .chat-bubble{font-size:14px}
.fx-agents .day-divide{display:none}
.fx-strip{display:flex;align-items:center;gap:10px;margin:0 16px 8px;padding:10px 12px;border:1px solid var(--hg-border);border-radius:14px;font-size:13px;color:var(--hg-secondary)}
.fx-strip b{color:var(--hg-ink);font-weight:600}
.fx-strip .w{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fx-strip .n{font-size:11px;font-weight:650;color:var(--hg-ink)}
.fx-note{position:fixed;left:12px;right:12px;bottom:92px;background:var(--hg-ink);color:var(--hg-canvas,var(--bg));border-radius:12px;padding:10px 14px;font-size:13px;z-index:60}
`;
const svg = {
  side: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h16"/></svg>',
  pen: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m15 18-6-6 6-6"/></svg>',
  search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  spark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></svg>',
  cal: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  mail: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  money: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12h2"/></svg>',
  gym: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/></svg>',
  brain: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 0V4a3 3 0 0 0-3 0Z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 0"/></svg>',
  chat: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/></svg>',
  user: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  gear: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
};
const stage = (fn, arg) => p.evaluate(([src, a, css, svg, H]) => {
  if (!document.getElementById("fx-css")) { const s = document.createElement("style"); s.id = "fx-css"; s.textContent = css; document.head.append(s); }
  const el = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  const brand = '<span class="t">' + H.brand.replace(/width="\d+"/, 'width="24"').replace(/height="\d+"/, 'height="22"') + "HAiGEN</span>";
  const K = {
    el, brand,
    topbar(o = {}) {
      const left = o.back ? `<button class="fx-back">${svg.back}Conversation</button>` : `<button class="fx-ib">${svg.side}${o.count ? `<span class="n">${o.count}</span>` : ""}</button>`;
      const mid = o.title ? `<span class="t place">${o.title}</span>` : brand;
      const right = o.back ? `<button class="fx-ib">${svg.side}${o.count ? `<span class="n">${o.count}</span>` : ""}</button>` : `<button class="fx-ib">${svg.pen}</button>`;
      return el(`<header class="fx-hdr">${left}${mid}${right}</header>`);
    },
    chatScreen() { // the real conversation screen, its old page head swapped for the form's top bar
      const scr = document.querySelector(".screen.chat-ruled");
      scr.querySelector(".pagebar")?.remove(); scr.querySelector(".pagehead")?.remove();
      scr.prepend(K.topbar({ count: a.count }));
      return scr.querySelector(".chat-thread");
    },
    sidebar(kind) {
      const it = (ic, label, cnt, hot, on) => `<div class="it${on ? " on" : ""}"><span class="ic">${ic}</span>${label}${cnt ? `<span class="cnt${hot ? " hot" : ""}">${cnt}</span>` : ""}</div>`;
      const chat = (label, when, on) => `<div class="it chat${on ? " on" : ""}">${label}<span class="when">${when}</span></div>`;
      const places = it(svg.spark, "Needs You", String(a.count), true) + it(svg.cal, "Schedule", a.sched + " Today") + it(svg.mail, "Mail") + it(svg.money, "Money", "2 Bills") + it(svg.gym, "Training") + it(svg.brain, "Brain") + it(svg.user, "Assistants") + it(svg.chat, "The Room", "1 New");
      const life = '<div class="grp">Your Life</div>' + H.areas.map((x) => `<div class="it"><span class="ic">${x.mark}</span>${x.name}</div>`).join("");
      const foot = `<div class="foot"><span class="av">D</span>You<span class="gear">${svg.gear}</span></div>`;
      const srch = `<div class="srch">${svg.search}Search everything</div>`;
      let body;
      if (kind === "map") body = srch + `<div class="scroll">${it(svg.pen, "Today’s Conversation", "", false, true)}<div class="grp">Your Places</div>${places}${life}<div class="grp">Conversations</div>${chat("Earlier Days", "")}</div>` + foot;
      else if (kind === "chats") body = srch + `<div class="newc">${svg.pen}New Conversation</div><div class="icons"><div>${svg.cal}Schedule</div><div>${svg.mail}Mail</div><div>${svg.money}Money</div><div>${svg.spark}Life</div></div><div class="scroll"><div class="grp">Today</div>${chat("Your Day", H.home.date.split(",")[0], true)}${chat("What’s Due Today", "")}${chat("Show My Week", "")}<div class="grp">Earlier</div>${chat("Your Day, Yesterday", "")}<div class="grp">More</div>${it(svg.gym, "Training")}${it(svg.brain, "Brain")}${it(svg.user, "Assistants")}</div>` + foot;
      // F3 A and B combined (Dave's write-in, 21 Dec: "Can we combine a/b?"), with F6 as he ruled it ("Can it be like muse? A main chat but can
      // create separate ones if necessary?"): the main conversation on top, New Chat, his separate chats, then A's whole map under them.
      else if (kind === "both") body = srch + `<div class="scroll">${it(svg.pen, "Main Conversation", "Today", false, true)}${it(svg.pen, "New Chat")}<div class="grp">Your Chats</div>${chat("A Chat You Started", "")}${chat("Another Chat", "")}<div class="grp">Your Places</div>${places}${life}</div>` + foot;
      else if (kind === "tabs") body = srch + `<div class="segwrap"><div class="segmented"><button class="seg active">Places</button><button class="seg">Conversations</button></div></div><div class="scroll"><div class="grp">Your Places</div>${places}${life}</div>` + foot;
      else if (kind === "days") body = srch + `<div class="scroll"><div class="grp">The Conversation</div>${chat("Today", "", true)}${chat("Yesterday", "")}${chat("Two Days Ago", "")}<div class="grp">Your Places</div>${places}</div>` + foot;
      else body = srch + `<div class="scroll">${it(svg.pen, "Today’s Conversation", "", false, true)}${it(svg.pen, "New Topic")}<div class="grp">Topics</div>${chat("A Topic You Started", "")}${chat("Another Topic", "")}<div class="grp">Earlier Days</div>${chat("Yesterday", "")}${chat("Two Days Ago", "")}<div class="grp">Your Places</div>${places}</div>` + foot;
      document.querySelector(".app-shell").append(el('<div class="fx-scrim"></div>'), el(`<aside class="fx-side">${body}</aside>`));
    },
    dayMessage(guide = true) {
      const quiet = (h) => `<div class="quietHome">${h || ""}</div>`;
      return el(`<div class="fx-msg"><div class="fx-day">${H.home.date}</div><div class="fx-who">${H.brand.replace(/width="\d+"/, 'width="16"').replace(/height="\d+"/, 'height="15"')}HAiGEN</div>
        <p class="fx-p"><b>${H.home.greet.replace(/\.$/, "")}.</b> ${H.home.lead}</p>
        ${quiet(H.home.needs)}${guide ? `<div class="fx-guide">${H.guide}</div>` : ""}${quiet(H.home.brief)}${quiet(H.home.away)}</div>`);
    },
  };
  return new Function("K", "a", "H", "el", "svg", src)(K, a, H, el, svg);
}, [fn.toString().replace(/^[^{]*{/, "").replace(/}$/, ""), arg || {}, CSS, svg, H]);


// ======================= THE VISUAL CATALOG (Dave's order of 20 Dec, via Alfred) =======================
// Every page of HAiGEN in the signed form (F1 A, F2 A, F4 A, F5 A with the full-page door, F6 as he ruled), at 390, from the real
// app (DEMO data). Live pages are restaged; a page whose structure the design system changes is rebuilt from the page's own real
// content with the app's own parts (core-hero, core-sect, core-line, core-door, the capsule, the segmented switch) through the real
// stylesheets. Open decisions are drawn at each option, side by side.
const reload = async () => { await p.goto("http://localhost:5199/", { waitUntil: "networkidle" }); await p.waitForTimeout(1200); await p.getByText("Skip for now").click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(800); await theme(); };
const freshChat = async () => { await reload(); await ask("What's due today?"); await theme(); };
const A = { count: H.home.needsTitles.length || 3, sched: H.schedToday };
const HV = JSON.parse(fs.readFileSync(new URL("./vc-harvest.json", import.meta.url)));
const rowsAfter = (key, head) => { const s = HV[key] || []; const i = s.findIndex((e) => e.h && e.h.toLowerCase().startsWith(head.toLowerCase())); if (i < 0) return []; const out = []; for (const e of s.slice(i + 1)) { if (e.h) break; out.push(e); } return out; };
const cap = (s) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
const tc = (s) => String(s || "").split(" ").map((w) => !w || /^[A-Z0-9#$]/.test(w) ? w : w[0].toUpperCase() + w.slice(1)).join(" ");

CSS += `
.vc-amt{margin-left:auto;padding-left:12px;font-size:15px;font-variant-numeric:tabular-nums;color:var(--hg-ink);white-space:nowrap;align-self:center}
.vc-check{flex:none;width:22px;height:22px;border-radius:50%;border:1.5px solid var(--hg-secondary);margin-top:1px}
.vc-check.on{background:var(--hg-ink);border-color:var(--hg-ink)}
.vc-av{flex:none;width:32px;height:32px;border-radius:50%;background:var(--hg-quiet);display:grid;place-items:center;font-size:12px;font-weight:650;color:var(--hg-ink)}
.vc-kind{flex:none;width:20px;display:grid;place-items:center;color:var(--hg-secondary);padding-top:1px}
.vc-grp{font-size:10px;letter-spacing:.17em;text-transform:uppercase;color:var(--hg-secondary);font-weight:650;margin:14px 0 2px}
.vc-empty{font-size:15px;color:var(--hg-secondary);padding:10px 0}
.vc-val{margin-left:auto;padding-left:12px;font-size:14px;color:var(--hg-secondary);white-space:nowrap;align-self:center}
.vc-act{padding:22px var(--screen-x) 120px}
.vc-cap .core-sect{margin-top:28px}
.vc-small .core-h2{font-family:var(--f);font-size:10px!important;letter-spacing:.17em;text-transform:uppercase;color:var(--hg-secondary);font-weight:650}
.vc-done .core-line-title{color:var(--hg-secondary);text-decoration:line-through}
.vc-plus{width:44px;height:44px;display:grid;place-items:center;border:0;background:none;color:var(--hg-ink)}
.vc-compact .core-hero{display:none}
.vc-switch{padding:0 var(--screen-x) 4px}
.vc-switch .core-tools{margin-top:0}
.vc-chips{display:flex;gap:8px;padding:0 var(--screen-x) 6px}
.vc-chips span{min-height:36px;display:inline-flex;align-items:center;padding:0 14px;border-radius:18px;border:1px solid var(--hg-border);font-size:13px;color:var(--hg-ink)}
.vc-chips span.on{background:var(--hg-ink);color:var(--hg-canvas,var(--bg));border-color:var(--hg-ink)}
.vc-sheetwrap{position:fixed;inset:0;z-index:80}
`;
svg.task = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>';
svg.plus = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
svg.note = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/></svg>';

// The builder, installed in the page once per render.
function VCLIB(svg) {
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const kindIc = { task: svg.task, event: svg.cal, mail: svg.mail, person: svg.user, money: svg.money, note: svg.note, gym: svg.gym, brain: svg.brain, chat: svg.chat, set: svg.gear };
  const line = (l, o = {}) => {
    if (typeof l === "string") l = { t: l };
    const facts = (l.f || []).filter(Boolean);
    return `<div class="core-line${l.lead ? " core-line-timed" : ""}${l.done ? " vc-done" : ""}">`
      + (l.lead ? `<span class="core-line-lead">${esc(l.lead)}</span>` : "")
      + (o.D5 === "B" && l.kind ? `<span class="vc-kind">${kindIc[l.kind] || ""}</span>` : "")
      + (l.kind === "task" && o.D5 !== "B" ? `<span class="vc-check${l.done ? " on" : ""}"></span>` : "")
      + (l.init && o.D5 !== "B" ? `<span class="vc-av">${esc(l.init)}</span>` : "")
      + (l.edge || "")
      + `<span class="core-line-body">${l.label ? `<span class="hg-edge-label">${esc(l.label)}</span>` : ""}<span class="core-line-title${l.tone ? " core-tone-" + l.tone : ""}">${esc(l.t)}</span>`
      + (facts.length ? `<span class="core-line-facts">${facts.map((f) => `<span class="core-fact">${esc(f)}</span>`).join("")}</span>` : "") + `</span>`
      + (l.amt ? `<span class="vc-amt">${esc(l.amt)}</span>` : "") + (l.val ? `<span class="vc-val">${esc(l.val)}</span>` : "")
      + `</div>`;
  };
  const section = (s, o = {}) => {
    const door = s.door && o.D12 !== "A" && o.D12 !== "C" ? `<button class="core-door">${esc(s.door)}</button>` : (s.see ? `<button class="core-door">${esc(s.see)}</button>` : "");
    const body = s.html ? s.html : s.empty && !(s.lines || []).length ? `<div class="vc-empty">${esc(s.empty)}</div>`
      : (s.groups ? s.groups.map((g) => `<div class="vc-grp">${esc(g.name)}</div>` + g.lines.map((l) => line(l, o)).join("")).join("") : (s.lines || []).map((l) => line(l, o)).join(""));
    return `<section class="core-sect${s.cls ? " " + s.cls : ""}"><div class="core-secthead"><h2 class="core-h2${s.edge ? " core-h2-marked" : ""}">${s.edge || ""}<span>${esc(s.title)}</span></h2>${door}</div><div class="core-lines">${body}</div>${s.after || ""}</section>`;
  };
  const head = (spec, o = {}) => {
    const tools = [...(spec.tools || []), ...(o.D12 === "A" ? (spec.adds || []) : [])];
    return `<section class="core-hero">${spec.kicker ? `<div class="core-micro">${esc(spec.kicker)}</div>` : ""}<h1 class="core-title">${esc(spec.title)}</h1>`
      + (spec.lead && o.D7 !== "A" ? `<p class="core-lead">${esc(spec.lead)}</p>` : spec.leadA ? `<p class="core-lead">${esc(spec.leadA)}</p>` : "")
      + (tools.length ? `<div class="core-tools">${tools.map((t) => `<button class="core-door">${esc(t)}</button>`).join("")}</div>` : "") + `</section>`
      + (o.D7 === "A" && spec.stats ? `<div class="pad-x"><div class="stat-tiles area-tiles">${spec.stats.map(([n, w, c]) => `<span class="stat-tile ${c || "st-quiet"}"><span class="st-n">${n}</span><span class="st-w">${w}</span></span>`).join("")}</div></div>` : "")
      + (spec.switch ? VC.sw(spec.switch, o.D6) : "");
  };
  const VC = {
    esc, line, section,
    sw(sw, D6 = "A") {
      const [opts, on] = sw;
      if (D6 === "B") return `<div class="vc-switch"><div class="core-tools">${opts.map((x, i) => `<button class="core-door${i === on ? " core-door-on" : ""}">${esc(x)}</button>`).join("")}</div></div>`;
      if (D6 === "C") return `<div class="vc-chips">${opts.map((x, i) => `<span class="${i === on ? "on" : ""}">${esc(x)}</span>`).join("")}</div>`;
      return `<div class="vc-switch"><div class="segmented">${opts.map((x, i) => `<button class="seg${i === on ? " active" : ""}">${esc(x)}</button>`).join("")}</div></div>`;
    },
    page(spec, o = {}) {
      return head(spec, o) + (spec.top || "") + (spec.sections || []).map((s) => section(s, o)).join("")
        + (spec.action ? `<div class="pad-x vc-act"><button class="btn btn-primary btn-lg btn-block">${esc(spec.action)}</button></div>` : "") + `<div class="screen-foot"></div>`;
    },
    topbar(o) {
      const sideBtn = `<button class="fx-ib">${svg.side}${o.count ? `<span class="n">${o.count}</span>` : ""}</button>`;
      const left = o.back ? `<button class="fx-back">${svg.back}${esc(o.back)}</button>` : sideBtn;
      const right = o.plus ? `<button class="vc-plus">${svg.plus}</button>` : o.back ? sideBtn : `<button class="fx-ib">${svg.pen}</button>`;
      const t = document.createElement("template");
      t.innerHTML = `<header class="fx-hdr">${left}<span class="t place">${esc(o.title || "")}</span>${right}</header>`;
      return t.content.firstElementChild;
    },
    screen() { return [...document.querySelectorAll(".app-shell .screen")].find((s) => s.offsetParent !== null) || document.querySelector(".app-shell .screen"); },
    mount(spec, o, bar) {
      const scr = VC.screen(); scr.className = "screen core-page" + (o.cls ? " " + o.cls : ""); scr.innerHTML = VC.page(spec, o);
      document.querySelectorAll(".pagebar").forEach((e) => e.remove());
      scr.prepend(VC.topbar(bar)); return scr;
    },
    restage(bar, hd, o = {}) { // a live page: the old back row and boxed head go, the form's top bar and the stack's head come in
      const scr = VC.screen();
      scr.querySelectorAll(".pagebar").forEach((e) => e.remove()); document.querySelectorAll(".pagebar").forEach((e) => e.remove());
      const old = scr.querySelector(".pagehead");
      if (hd) {
        const t = document.createElement("template"); t.innerHTML = head(hd, o);
        if (old) old.replaceWith(...t.content.childNodes); else { const h = scr.querySelector(".core-hero"); if (h) h.replaceWith(...t.content.childNodes); else scr.prepend(...t.content.childNodes); }
      }
      scr.classList.add("core-page");
      if (o.D4 !== "B") scr.querySelectorAll(".sh2").forEach((sh) => { // D4 A: a group head in the section head's one look; its add is a door on it
        const tt = sh.querySelector(".t")?.textContent || ""; const acts = [...sh.querySelectorAll("button")].filter((b) => !b.classList.contains("head-more")).map((b) => `<button class="core-door">${esc(b.textContent.trim())}</button>`).join("");
        const padL = parseFloat(getComputedStyle(sh.parentElement).paddingLeft) || 0; const t = document.createElement("template"); t.innerHTML = `<div class="core-secthead" style="margin:28px 0 4px;${padL < 8 ? "padding:0 var(--screen-x)" : ""}"><h2 class="core-h2"><span>${esc(tc(tt))}</span></h2>${acts}</div>`; sh.replaceWith(t.content.firstElementChild);
      });
      scr.prepend(VC.topbar(bar)); return scr;
    },
  };
  const tc = (s) => s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\bHaigen\b/g, "HAiGEN").replace(/\bAi\b/g, "AI").replace(/\b(Of|The|And|To|In|On|A)\b(?!$)/g, (m, w, i) => i ? w.toLowerCase() : w);
  return VC;
}
const bodyOf = (fn) => { const m = fn.toString().match(/^\s*(?:async\s*)?\([^)]*\)\s*=>\s*([\s\S]*)$/); const b = m[1].trim(); return b.startsWith("{") ? b.slice(1, -1) : "return (" + b + ")"; };
const vc = (fn, arg) => p.evaluate(([lib, src, a, css, svg, H]) => {
  if (!document.getElementById("fx-css")) { const s = document.createElement("style"); s.id = "fx-css"; s.textContent = css; document.head.append(s); }
  const VC = new Function("svg", "return (" + lib + ")(svg)")(svg);
  return new Function("VC", "a", "H", "svg", src)(VC, a, H, svg);
}, [VCLIB.toString(), bodyOf(fn), arg || {}, CSS, svg, H]);

// The shot: the whole page, its full height (the sticky top bar at the top, the talk bar at the foot), at 390.
const done = [];
const shootFull = async (slug, opt, maxH = 3600) => {
  await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelectorAll("*").forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }));
  const h = await p.evaluate(() => { const els = [...document.querySelectorAll("*")].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY) && !e.closest(".fx-side")); els.sort((a, b) => b.scrollHeight - a.scrollHeight); return (els[0] || document.documentElement).scrollHeight; });
  await p.setViewportSize({ width: 390, height: Math.max(844, Math.min(maxH, h + 24)) }); await p.waitForTimeout(500);
  const f = `${OUT}/${slug}/${slug}${opt ? "-" + opt : ""}${THEME === "light" ? "-light" : ""}.png`;
  fs.mkdirSync(`${OUT}/${slug}`, { recursive: true });
  await p.screenshot({ path: f }); done.push(f);
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
};
const R = async (name, fn) => { try { await fn(); } catch (e) { console.log("FAIL", name, e.message.split("\n")[0].slice(0, 140)); } };
const life = async (i) => { await reload(); await go("Life"); await p.locator(".core-secthead").nth(i).getByText("Open").click({ timeout: 5000 }); await p.waitForTimeout(1500); await theme(); };
const to = async (d, sub) => { await reload(); await go(d); if (sub) { await p.getByText(sub, { exact: true }).first().click({ timeout: 5000 }); await p.waitForTimeout(1500); } await theme(); };
const C = A.count;

// ---------- live harvests the catalog needs (the Waiting On list, the real start capsule) ----------
await reload(); await go("Email");
await p.locator("button.seg", { hasText: "Waiting On" }).first().click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(1000);
const waiting = await p.evaluate(() => [...document.querySelectorAll(".card > .row")].map((r) => r.innerText.split("\n").map((s) => s.trim()).filter(Boolean)).filter((r) => r.length === 2 && r[1].includes(":")));
console.log("waiting", JSON.stringify(waiting));
const mailRows = rowsAfter("email", "NEEDS YOU").filter((e) => e.r && e.r.length >= 4).map((e) => e.r);

// =============== THE CONVERSATION ===============
await R("conversation", async () => {
  await freshChat();
  await stage(() => { const t = K.chatScreen(); t.innerHTML = ""; t.append(K.dayMessage(true)); document.querySelector(".hg-target")?.remove(); }, A);
  await shootFull("01-the-conversation", "", 5200);
});
await R("answer", async () => {
  await freshChat(); await ask("show my week"); await theme();
  await stage(() => { K.chatScreen(); const rows = [...document.querySelectorAll(".chat-thread > .chat-row-jarvis")]; const last = rows[rows.length - 1];
    last.querySelector(".chat-bubble").innerHTML = `<div class="chat-text">${a.sched} things today, then your week.</div><div class="fx-card"><div class="hd"><span>${H.schedHeads[0] || "Today"}</span><button class="core-door">Open Schedule</button></div><div class="core-lines">${H.schedLines.slice(0, 3).join("")}</div></div>`;
    document.querySelector(".screen.chat-ruled").classList.add("fx-plain"); }, A);
  await shootFull("02-an-answer", "");
});
await R("approval", async () => {
  await reload(); await ask("move Deep Work to 4pm"); await theme();
  await stage(() => { K.chatScreen(); document.querySelector(".screen.chat-ruled").classList.add("fx-plain"); }, A);
  await shootFull("03-a-change-asks-first", "");
});
await R("newchat", async () => {
  await reload(); await ask("What am I waiting on?"); await theme();
  await stage(() => { K.chatScreen(); const h = document.querySelector(".fx-hdr .t"); h.className = "t place"; h.textContent = "New Chat"; document.querySelector(".screen.chat-ruled").classList.add("fx-plain"); }, A);
  await shootFull("05-a-separate-chat", "");
  await stage(() => { K.sidebar("both"); const it = [...document.querySelectorAll(".fx-side .it")]; it.forEach((e) => e.classList.remove("on")); const c = [...document.querySelectorAll(".fx-side .it.chat")][0]; c.classList.add("on"); c.firstChild.textContent = "What Am I Waiting On"; }, A);
  await shootFull("05-a-separate-chat", "in-the-sidebar");
});

// =============== LIFE AND THE AREAS ===============
await R("life", async () => { await to("Life"); await vc(() => VC.restage({ back: "Conversation", title: "Life", count: a.C }), { C }); await shootFull("10-life", ""); });

const workRows = (h) => rowsAfter("areaWork", h);
const workSpec = {
  kicker: "Your Area", title: "Work",
  lead: "2 things are due today, next is Reply to Nadia Re: Invoice. 3 done this week, 3 events today.",
  leadA: "2 things are due today, next is Reply to Nadia Re: Invoice.",
  stats: [[3, "done", "st-goal"], [3, "events"]],
  adds: ["Add Task", "Add Project", "Add Event"],
  sections: [
    { title: "Due and Next Up", door: "Add Task", lines: workRows("Up Next").map((e) => ({ kind: "task", t: e.r[0], f: e.r.slice(1), tone: e.r[1] === "Today" ? "due" : undefined })) },
    { title: "Projects", door: "Add Project", lines: workRows("Projects").map((e) => ({ t: e.r[0], f: ["Next: " + e.r[2], e.r[3], tc(e.r[4] || "")] })) },
    { title: "Goals", door: "Add Goal", lines: workRows("Goals").map((e) => ({ t: e.r[0], f: [e.r[1], tc(e.r[2] || "")] })) },
    { title: "Coming Up", door: "Add Event", lines: workRows("Coming Up").map((e) => ({ lead: e.r[0], t: e.r[1], f: [e.r[3]] })) },
    { title: "Done This Week", lines: workRows("This Week").map((e) => ({ kind: "task", t: e.r[0], done: true })) },
  ],
};
for (const [opt, o, bar] of [["", { D7: "B", D12: "B" }, {}], ["D7-A", { D7: "A", D12: "B" }, {}], ["D12-A", { D7: "B", D12: "A" }, {}], ["D12-C", { D7: "B", D12: "C" }, { plus: true }]]) {
  await R("work " + opt, async () => { await life(1); await vc(() => VC.mount(a.spec, a.o, { back: "Life", title: "Work", count: a.C, plus: a.bar.plus }), { spec: workSpec, o, bar, C }); await shootFull("11-an-area-work", opt); });
}

// Health: D11 A is the app today (the area holds the gym); B is the area with Training's summary in Coming Up, and Training its own place.
await R("health A", async () => { await life(0); await vc(() => { VC.restage({ back: "Life", title: "Health", count: a.C }); document.querySelector(".app-shell .screen .core-hero")?.previousElementSibling?.remove?.(); }, { C }); await shootFull("12-an-area-health", "D11-A"); });
const hRows = (h) => rowsAfter("areaHealth", h);
const healthSpec = {
  kicker: "Your Area", title: "Health", lead: "Vitamin D is next at 1:00 PM. Pull Day is next in Training, and the gym is at 5:30 PM.",
  sections: [
    { title: "Due and Next Up", door: "Add Task", lines: hRows("Up Next").map((e) => ({ kind: "task", t: e.r[0], f: e.r.slice(1), done: e.done })) },
    { title: "Goals", door: "Add Goal", lines: hRows("Training Goals").map((e) => ({ t: e.r[0], f: [tc(e.r[1]), e.r[2], tc(e.r[3] || "")] })) },
    { title: "Coming Up", door: "Add Event", lines: [...hRows("Coming Up").map((e) => ({ lead: e.r[0], t: e.r[1], f: [e.r[3]] })), { lead: "Training", t: "Pull Day Is Next", f: ["4 Exercises", "36 Min", "Open Training"] }] },
    { title: "Done This Week", empty: "Nothing done yet this week." },
  ],
};
await R("health B", async () => { await life(0); await vc(() => VC.mount(a.spec, {}, { back: "Life", title: "Health", count: a.C }), { spec: healthSpec, C }); await shootFull("12-an-area-health", "D11-B"); });

// Training (D11 B): the gym as its own place, live, with its settings at its foot (D9 B).
const trainSet = (HV["settings:Training"] || []).filter((e) => e.r).map((e) => ({ t: e.r[0], f: e.r.slice(1, 2) }));
await R("training", async () => {
  await life(0);
  await vc(() => {
    const scr = VC.restage({ back: "Conversation", title: "Training", count: a.C }, { kicker: "Your Training", title: "Training", lead: "Pull Day is next in your program: 4 exercises, about 36 minutes. No workouts yet this week." });
    scr.querySelectorAll(".h-tabs").forEach((e) => e.remove());
    { let e = scr.querySelector(".fx-hdr").nextElementSibling; while (e && !e.classList.contains("core-hero")) { const n = e.nextElementSibling; e.remove(); e = n; } }
    const heroes = scr.querySelectorAll(".core-hero"); if (heroes.length > 1) heroes[1].remove();
    const sects = [...scr.querySelectorAll(".core-sect, section, .pad-x")].filter((s) => s.querySelector(".core-h2"));
    let cut = false; for (const s of sects) { const t = s.querySelector(".core-h2").textContent; if (/^(Projects|Training Goals|Coming Up|Up Next|Goals)/.test(t)) cut = true; if (cut) s.remove(); }
    scr.querySelectorAll(".card.list-card-ruled, .sched-card").forEach((e) => e.remove());
    const t = document.createElement("template"); t.innerHTML = VC.section({ title: "Training Settings", lines: a.set.slice(0, 5).map((l) => ({ t: l.t, f: l.f })) });
    scr.querySelector(".screen-foot")?.before(t.content.firstElementChild) || scr.append(t.content.firstElementChild);
  }, { C, set: trainSet });
  await shootFull("13-training", "");
});
await R("training settings", async () => { await to("Settings", "Training"); await vc(() => VC.restage({ back: "Training", title: "Training Settings", count: a.C }, { kicker: "Training", title: "Training Settings" }), { C }); await shootFull("14-training-settings", ""); });

// =============== SCHEDULE ===============
const schedFoot = { title: "Schedule Settings", lines: [{ t: "Your Hours", f: ["Up 7:00 AM", "Asleep 10:00 PM", "Work 9:00 AM to 5:00 PM"] }, { t: "Protected Time", f: ["Nothing Protected Yet"] }, { t: "Booking", f: ["Your Booking Page"] }] };
await R("schedule B", async () => { await to("Schedule"); await vc(() => { const scr = VC.restage({ back: "Conversation", title: "Schedule", count: a.C }); const t = document.createElement("template"); t.innerHTML = VC.section(a.foot); scr.querySelector(".screen-foot").before(t.content.firstElementChild); }, { C, foot: schedFoot }); await shootFull("15-schedule", ""); });
await R("schedule A", async () => { await to("Schedule"); await vc(() => VC.restage({ back: "Conversation", title: "Schedule", count: a.C }), { C }); await shootFull("15-schedule", "D9-A"); });
await R("your hours", async () => { await to("Brain", "Your Routine"); await vc(() => VC.restage({ back: "Schedule", title: "Your Hours", count: a.C }, { kicker: "Schedule", title: "Your Hours", lead: "When your day starts and ends, and the time HAiGEN keeps free." }), { C }); await shootFull("16-your-hours", ""); });
for (const D6 of ["A", "B", "C"]) await R("planner " + D6, async () => {
  await to("Schedule", "Open the Planner");
  await vc(() => { const scr = VC.restage({ back: "Schedule", title: "Planner", count: a.C }, { title: "Planner", switch: [["Day", "Week", "Month"], 0] }, { D6: a.D6 }); scr.querySelectorAll(".segmented").forEach((s, i) => { if (!s.closest(".vc-switch")) s.closest(".pad-x, div")?.remove(); }); }, { C, D6 });
  await shootFull("17-planner", D6 === "A" ? "" : "D6-" + D6);
});
await R("month", async () => { await to("Schedule", "See the Month"); await vc(() => { const scr = VC.restage({ back: "Schedule", title: "Planner", count: a.C }, { title: "Planner", switch: [["Day", "Week", "Month"], 2] }); scr.querySelectorAll(".segmented").forEach((s) => { if (!s.closest(".vc-switch")) s.closest(".pad-x, div")?.remove(); }); }, { C }); await shootFull("18-month", ""); });

// =============== EMAIL ===============
const mailLine = (r) => ({ kind: "mail", init: r[0], t: r[1], f: [r[3]], val: /AM|PM/.test(r[2]) ? r[2] : tc(r[2].toLowerCase()) });
const mailSpec = {
  kicker: "Your Mail", title: "Email", lead: `${mailRows.length} need you and ${waiting.length || 4} are waiting on someone else. 14 more sit in The Rest, none of them urgent.`,
  tools: ["All Mail", "Drafts"],
  sections: [
    { title: "Needs You", see: "Sweep", lines: mailRows.map(mailLine) },
    { title: "Waiting On", lines: waiting.slice(0, 4).map((r) => { const [who, ...sub] = r[1].split(": "); return { kind: "mail", init: who[0].toUpperCase(), t: who, f: [sub.join(": "), "Next: " + r[0]] }; }) },
    { title: "The Rest", see: "Open", lines: [{ t: "14 Threads", f: ["Newsletters, Receipts and Updates"] }] },
    { title: "Tools", lines: [{ kind: "set", t: "Clean Out", f: ["14 Threads from 6 Senders"] }, { kind: "set", t: "Only a Few Minutes?", f: ["A Timed Drain That Stops Itself"] }, { kind: "set", t: "Read It to Me", f: ["Gists, Never the Message"] }] },
    { title: "Email Settings", lines: [{ kind: "set", t: "Signatures" }, { kind: "set", t: "Email Windows" }, { kind: "set", t: "Connect Your Inbox", f: ["Real Mail Replaces These Samples"] }] },
  ],
};
for (const D5 of ["A", "B"]) await R("email " + D5, async () => { await to("Email"); await vc(() => VC.mount(a.spec, { D5: a.D5 }, { back: "Conversation", title: "Email", count: a.C }), { spec: mailSpec, D5, C }); await shootFull("20-email", D5 === "A" ? "" : "D5-B"); });
await R("email C", async () => { await to("Email"); await vc(() => VC.restage({ back: "Conversation", title: "Email", count: a.C }), { C }); await shootFull("20-email", "D5-C"); });
await R("the rest", async () => { await to("Email"); await p.locator(".row", { hasText: "The Rest" }).first().click({ timeout: 4000 }); await p.waitForTimeout(1500); await theme(); await vc(() => VC.restage({ back: "Email", title: "The Rest", count: a.C }, { title: "The Rest", lead: "Mail that needs nothing from you, newest first." }), { C }); await shootFull("21-the-rest", ""); });
const nadia = mailRows.find((r) => r[1] === "Nadia Brandt") || mailRows[0];
const msgSpec = {
  kicker: "Email", title: nadia[3], lead: `From ${nadia[1]} at ${nadia[2]}. It needs a reply, and Reply to Nadia Re: Invoice is due today.`,
  tools: ["Edit", "More"],
  sections: [
    { title: "Facts", lines: [{ t: "From", val: nadia[1] }, { t: "Received", val: nadia[2] }, { t: "Area", val: "Work" }, { t: "Person", val: nadia[1] }] },
    { title: "Linked", lines: [{ kind: "task", t: "Reply to Nadia Re: Invoice", f: ["Due Today", "Work"] }, { lead: "10:00 AM", t: "Call with Nadia", f: ["Today", "Zoom"] }] },
    { title: "History", lines: [{ t: "HAiGEN put it in Needs You", f: [nadia[2]] }] },
  ],
  action: "Reply",
};
await R("message", async () => { await to("Email"); await vc(() => VC.mount(a.spec, {}, { back: "Email", title: "Email", count: a.C }), { spec: msgSpec, C }); await shootFull("22-a-message", ""); });

// =============== MONEY ===============
await R("money", async () => { await to("Money"); await vc(() => VC.restage({ back: "Conversation", title: "Money", count: a.C }), { C }); await shootFull("23-money", ""); });
await R("tracker", async () => {
  await to("Money", "Tracker"); await p.getByText("Budgets", { exact: true }).first().click().catch(() => {}); await p.waitForTimeout(1200); await theme();
  await vc(() => { const scr = VC.restage({ back: "Money", title: "Tracker", count: a.C }, { title: "Tracker", lead: "Nothing is spent yet this month.", switch: [["Activity", "Budgets", "Subscriptions"], 1] }); scr.querySelectorAll(".h-tabs, .tracker-tabs, [role=tablist]").forEach((e) => e.remove()); }, { C });
  await shootFull("24-tracker", "");
});

// =============== THE BRAIN ===============
const brainSpec = {
  kicker: "HAiGEN's Memory", title: "Brain", lead: "What HAiGEN knows about you, open to read and correct. It is watching 2 patterns.",
  sections: [
    { title: "Memory", lines: [{ kind: "note", t: "Notes", f: ["4 Notes"] }, { kind: "person", t: "Contacts", f: ["5 People"] }, { kind: "brain", t: "Decisions", f: ["3 Decisions"] }] },
    { title: "About You", lines: [{ kind: "brain", t: "Values", f: ["Not Written Yet"] }, { kind: "brain", t: "Life Philosophy", f: ["Not Written Yet"] }, { kind: "brain", t: "How You Write", f: ["Not Written Yet"] }] },
    { title: "What It Learned", lines: [{ kind: "brain", t: "What HAiGEN Knows", f: ["You Train Between 2 AM and 5 AM"] }, { kind: "brain", t: "Watching", f: ["When Tasks Get Done", "When You Train"] }, { kind: "brain", t: "Insights" }, { kind: "brain", t: "Rules It Learned", f: ["Nothing Learned Yet"] }] },
  ],
};
await R("brain B", async () => { await to("Brain"); await vc(() => VC.mount(a.spec, {}, { back: "Conversation", title: "Brain", count: a.C }), { spec: brainSpec, C }); await shootFull("30-brain", ""); });
await R("brain A", async () => { await to("Brain"); await vc(() => VC.restage({ back: "Conversation", title: "Brain", count: a.C }), { C }); await shootFull("30-brain", "D10-A"); });
await R("knows", async () => { await to("Brain", "What HAiGEN Knows"); await vc(() => VC.restage({ back: "Brain", title: "What HAiGEN Knows", count: a.C }, { kicker: "What It Learned", title: "What HAiGEN Knows", lead: "What it has learned from how you live, and the rules it learned when you corrected it." }), { C }); await shootFull("31-what-haigen-knows", ""); });
await R("notes", async () => { await to("Brain", "Notes"); await vc(() => VC.restage({ back: "Brain", title: "Notes", count: a.C }, { kicker: "Memory", title: "Notes", lead: "4 notes across 3 areas; the newest is Coach Onboarding Plan." }), { C }); await shootFull("32-notes", ""); });
for (const D3 of ["A", "B", "C"]) await R("contacts " + D3, async () => {
  await to("Brain", "Contacts");
  await vc(() => VC.restage({ back: "Brain", title: "Contacts", count: a.C }, a.D3 === "B" ? null : { kicker: "Memory", title: "Contacts", lead: "5 people. Nadia Brandt is on today: a call at 10:00 AM and a reply due." }, {}), { C, D3 });
  if (D3 === "C") await vc(() => VC.screen().classList.add("vc-compact"));
  await shootFull("33-contacts", D3 === "A" ? "" : "D3-" + D3);
});
const personSpec = {
  kicker: "Person", title: "Nadia Brandt", lead: "Northlake. A call at 10:00 AM today, and you owe her a reply on the invoice.",
  tools: ["Edit", "More"],
  sections: [
    { title: "Facts", lines: [{ t: "Company", val: "Northlake" }, { t: "Area", val: "Work" }] },
    { title: "Linked", lines: [{ lead: "10:00 AM", t: "Call with Nadia", f: ["Today", "Zoom"] }, { kind: "task", t: "Reply to Nadia Re: Invoice", f: ["Due Today"] }, { kind: "mail", t: nadia[3], f: ["Email", nadia[2]] }] },
    { title: "History", empty: "Nothing recorded yet." },
  ],
  action: "Message",
};
await R("person", async () => { await to("Brain", "Contacts"); await vc(() => VC.mount(a.spec, {}, { back: "Contacts", title: "Person", count: a.C }), { spec: personSpec, C }); await shootFull("34-a-person", ""); });
await R("decisions", async () => { await to("Brain", "Decisions"); await vc(() => VC.restage({ back: "Brain", title: "Decisions", count: a.C }, { kicker: "Memory", title: "Decisions", lead: "3 decisions, each with its reason. One comes up for a second look today." }), { C }); await shootFull("35-decisions", ""); });
for (const [slug, s, lead] of [["36-values", "Values", "What matters to you, and the hard lines HAiGEN never crosses."], ["37-life-philosophy", "Life Philosophy", "How you see life and work, in your words."], ["38-how-you-write", "How You Write", "Your voice, in your own words. It shapes every draft."]])
  await R(slug, async () => { await to("Brain", s); await vc(() => VC.restage({ back: "Brain", title: a.s, count: a.C }, { kicker: "About You", title: a.s, lead: a.lead }), { C, s, lead }); await shootFull(slug, ""); });

// =============== ASSISTANTS AND THE ROOM ===============
const asstSpec = {
  kicker: "Your Assistants", title: "Assistants", lead: "Dot and Duet are wired in. Each does only what you let it, and asks you first.",
  sections: [
    { title: "Waiting For You", empty: "Nothing waiting for you." },
    { title: "Your Assistants", door: "Add Assistant", lines: [{ init: "D", t: "Dot", f: ["ChatGPT's Agent", "Checks In Every Morning"] }, { init: "D", t: "Duet", f: ["Claude's Agent", "Checks In Every Morning"] }] },
    { title: "The Room", see: "Open", lines: [{ kind: "chat", t: (H.roomLast.who.split("·")[0] || "").replace(/\d{1,2}:\d{2}\s?[AP]M\s*$/, "").trim() || "The Room", f: [H.roomLast.body.slice(0, 60)] }] },
    { title: "What They May Do", lines: [{ t: "Read", val: "Free" }, { t: "Talk", val: "Free" }, { t: "Request a Change", val: "Ask Me" }] },
  ],
};
await R("assistants", async () => { await to("Settings"); await vc(() => VC.mount(a.spec, {}, { back: "Conversation", title: "Assistants", count: a.C }), { spec: asstSpec, C }); await shootFull("40-assistants", ""); });

// =============== SETTINGS ===============
const setSpec = {
  kicker: "Your Rules", title: "Settings", lead: "HAiGEN works inside what you set here.",
  sections: [
    { title: "You", lines: [{ t: "Account" }, { t: "Notifications" }] },
    { title: "The App", lines: [{ t: "Appearance", f: ["Dark", "Champagne"] }, { t: "Feedback Style" }, { t: "System", f: ["Backup", "Advanced", "About"] }] },
    { title: "HAiGEN", lines: [{ t: "AI Control", f: ["Draft Only"] }, { t: "Connections", f: ["Google Not Connected"] }, { t: "Assistants", f: ["Dot", "Duet"] }] },
  ],
};
await R("settings B", async () => { await to("Settings"); await vc(() => VC.mount(a.spec, {}, { back: "Conversation", title: "Settings", count: a.C }), { spec: setSpec, C }); await shootFull("50-settings", ""); });
await R("settings A", async () => { await to("Settings"); await vc(() => VC.restage({ back: "Conversation", title: "Settings", count: a.C }), { C }); await shootFull("50-settings", "D9-A"); });
for (const [slug, s, lead] of [["51-account", "Account", "Your profile, your data, and your notifications."], ["53-appearance", "Appearance", "Dark, Champagne, the default size."], ["55-connections", "Connections", "Google is not connected yet."], ["56-ai-control", "AI Control", "Draft Only: HAiGEN drafts, nothing acts on its own."], ["57-system", "System", "Backup, Advanced and About."]]) {
  await R(slug, async () => { await to("Settings", s); await vc(() => { const scr = VC.restage({ back: "Settings", title: a.s, count: a.C }, { kicker: "Settings", title: a.s, lead: a.lead }); if (a.s === "Connections") scr.querySelectorAll(".row").forEach((r) => { if (/Email Signatures|Booking/.test(r.textContent)) r.remove(); }); }, { C, s, lead }); await shootFull(slug, ""); });
  if (s === "Appearance") await R("appearance D4-B", async () => { await to("Settings", s); await vc(() => VC.restage({ back: "Settings", title: a.s, count: a.C }, { kicker: "Settings", title: a.s, lead: a.lead }, { D4: "B" }), { C, s, lead }); await shootFull(slug, "D4-B"); });
}
await R("feedback style", async () => { await to("Settings", "Appearance"); await p.getByText("Feedback Style", { exact: true }).first().click({ timeout: 4000 }); await p.waitForTimeout(1500); await theme(); await vc(() => VC.restage({ back: "Appearance", title: "Feedback Style", count: a.C }, { kicker: "Settings", title: "Feedback Style", lead: "How HAiGEN marks what you finish." }), { C }); await shootFull("54-feedback-style", ""); });
await R("signatures", async () => { await to("Settings", "Connections"); await p.getByText("Email Signatures", { exact: true }).first().click({ timeout: 4000 }); await p.waitForTimeout(1500); await theme(); await vc(() => VC.restage({ back: "Email", title: "Signatures", count: a.C }, { kicker: "Email Settings", title: "Signatures", lead: "The sign-off on every mail you send." }), { C }); await shootFull("25-email-signatures", ""); });
await R("booking", async () => { await to("Settings", "Connections"); await p.getByText("Booking", { exact: true }).first().click({ timeout: 4000 }); await p.waitForTimeout(1500); await theme(); await vc(() => VC.restage({ back: "Schedule", title: "Booking", count: a.C }, { kicker: "Schedule Settings", title: "Booking", lead: "The page people use to book time with you." }), { C }); await shootFull("19-booking", ""); });

// =============== RECORDS ===============
const taskSpec = {
  kicker: "Task", title: "Create Calder Invoice", lead: "Due today, about 45 minutes. The Planner has it at 11:00 AM.",
  tools: ["Edit", "Move", "More"],
  sections: [
    { title: "Facts", lines: [{ t: "When", val: "Today" }, { t: "Length", val: "45 Min" }, { t: "Priority", val: "Normal" }, { t: "Area", val: "Money" }] },
    { title: "Linked", empty: "Not part of a project or goal yet." },
    { title: "History", lines: [{ t: "The Planner proposed 11:00 AM", f: ["Today"] }] },
  ],
  action: "Done",
};
await R("task B", async () => { await to("Schedule"); await vc(() => VC.mount(a.spec, {}, { back: "Conversation", title: "Task", count: a.C }), { spec: taskSpec, C }); await shootFull("60-a-task", ""); });
await R("task A", async () => { await reload(); await theme(); await p.getByText("Create Calder Invoice").first().click({ timeout: 5000 }); await p.waitForTimeout(1500); await theme(); await shootFull("60-a-task", "D8-A", 1700); });
const proj = rowsAfter("areaWork", "Projects")[0]?.r || ["Rebuild Calder App"];
const projSpec = {
  kicker: "Project", title: proj[0], lead: `Next is ${proj[2] || "Draft the Coach Onboarding Email"}. 1 done today.`, tools: ["Edit", "More"],
  sections: [
    { title: "Next Up", door: "Add Task", lines: workRows("Up Next").filter((e) => e.r.includes(proj[0])).map((e) => ({ kind: "task", t: e.r[0], f: e.r.slice(1).filter((x) => x !== proj[0]) })) },
    { title: "Facts", lines: [{ t: "Area", val: "Work" }, { t: "Goal", val: "Ship the App Store Launch" }] },
    { title: "Done", lines: [{ kind: "task", t: "Ship the New Landing Hero", done: true }] },
  ],
};
await R("project", async () => { await life(1); await vc(() => VC.mount(a.spec, {}, { back: "Work", title: "Project", count: a.C }), { spec: projSpec, C }); await shootFull("61-a-project", ""); });
const evSpec = {
  kicker: "Event", title: "Call with Nadia", lead: "Today at 10:00 AM on Zoom. Fixed, so the Planner works around it.", tools: ["Edit", "More"],
  sections: [
    { title: "Facts", lines: [{ t: "When", val: "10:00 AM" }, { t: "Where", val: "Zoom" }, { t: "Area", val: "Work" }, { t: "Person", val: "Nadia Brandt" }] },
    { title: "Linked", lines: [{ kind: "task", t: "Reply to Nadia Re: Invoice", f: ["Due Today"] }, { kind: "mail", t: nadia[3], f: ["Email"] }] },
  ],
  action: "Join",
};
await R("event", async () => { await to("Schedule"); await vc(() => VC.mount(a.spec, {}, { back: "Schedule", title: "Event", count: a.C }), { spec: evSpec, C }); await shootFull("62-an-event", ""); });
const goal = rowsAfter("areaWork", "Goals")[0]?.r || ["Ship the App Store Launch", "0 of 1 Done", "ON TRACK"];
const goalSpec = {
  kicker: "Goal", title: goal[0], lead: `${goal[1]}, and on track.`, tools: ["Edit", "More"],
  sections: [
    { title: "Projects", door: "Add Project", lines: [{ t: proj[0], f: ["Next: " + (proj[2] || "")] }] },
    { title: "Facts", lines: [{ t: "Area", val: "Work" }, { t: "Progress", val: goal[1] }] },
  ],
};
await R("goal", async () => { await life(1); await vc(() => VC.mount(a.spec, {}, { back: "Work", title: "Goal", count: a.C }), { spec: goalSpec, C }); await shootFull("63-a-goal", ""); });

console.log(done.length + " shots\n" + done.join("\n"));
await b.close();
