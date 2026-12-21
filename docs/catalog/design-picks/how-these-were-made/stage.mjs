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
const CSS = `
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

const shots = [];
const shoot = async (pick, opt, full = false) => {
  await p.waitForTimeout(700);
  const f = `${OUT}/${pick}/${pick}-${opt}${THEME === "light" ? "-light" : ""}.png`;
  fs.mkdirSync(`${OUT}/${pick}`, { recursive: true });
  await p.screenshot({ path: f, fullPage: full });
  shots.push(f);
};
// Fresh conversation screen each time: reopen the chat route via the real talk bar, with a harmless question.
const reload = async () => { await p.goto("http://localhost:5199/", { waitUntil: "networkidle" }); await p.waitForTimeout(1200); await p.getByText("Skip for now").click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(800); await theme(); };
const freshChat = async () => { await reload(); await ask("What's due today?"); await theme(); };
const A = { count: H.home.needsTitles.length || 3, sched: H.schedToday };

// F1 A: the day arrives as HAiGEN's first message
await freshChat();
await stage(() => { const t = K.chatScreen(); t.innerHTML = ""; t.append(K.dayMessage(true)); document.querySelector(".hg-target")?.remove(); }, A);
await shoot("F1", "A");
await p.evaluate(() => { const s = [...document.querySelectorAll("*")].filter(e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; if (s) s.scrollTop = 900; });
await shoot("F1", "A-more");
// F1 B: a quiet start
await freshChat();
await stage(() => { const t = K.chatScreen(); t.innerHTML = ""; document.querySelector(".hg-target")?.remove();
  t.append(el(`<div class="fx-quiet"><div class="quietHome">${H.home.hero.replace(/<button class="proof".*?<\/button>/, "")}</div><div class="fx-sugg"><div><b>${a.count} Need You</b> · ${H.home.needsTitles.slice(0, 2).join(", ")}</div><div><b>Your Day</b> · ${a.sched} things on the schedule</div><div><b>While You Were Away</b> · What HAiGEN did</div></div></div>`)); }, A);
await shoot("F1", "B");
// F1 C: today pinned above the conversation
await freshChat();
await stage(() => { const t = K.chatScreen(); t.parentElement.insertBefore(el(`<div class="fx-pin"><div class="bar"><span><b>${a.count} Need You</b> · Your Day</span><span>Hide</span></div><div class="fx-guide">${H.ticker}</div></div>`), t); }, A);
await shoot("F1", "C");

// F2 A: HAiGEN writes on the page; B: bubbles as today (the real thread)
await freshChat(); await ask("show my week"); await theme();
await stage(() => { K.chatScreen(); document.querySelector(".screen.chat-ruled").classList.add("fx-plain"); }, A);
await shoot("F2", "A");
await freshChat(); await ask("show my week"); await theme();
await stage(() => { K.chatScreen(); }, A);
await shoot("F2", "B");

// F3: the sidebar over the conversation
for (const [opt, kind] of [["A", "map"], ["B", "chats"], ["C", "tabs"], ["AB", "both"], ["AB-more", "both"]]) {
  await freshChat();
  await stage((k) => { const t = K.chatScreen(); t.innerHTML = ""; t.append(K.dayMessage(false)); document.querySelector(".hg-target")?.remove(); K.sidebar(a.kind); if (a.more) { const sc = document.querySelector(".fx-side .scroll"); sc.scrollTop = sc.scrollHeight; } }, { ...A, kind, more: opt.endsWith("more") });
  await shoot("F3", opt);
}

// F4 A: the real Schedule over the conversation, full screen, back to Conversation, the real talk bar at the foot
await reload(); await go("Schedule"); await theme();
await stage(() => { document.querySelector(".screen.core-page").prepend(K.topbar({ back: true, title: "Schedule", count: a.count })); }, A);
await shoot("F4", "A");
// F4 B: the real Schedule as a panel rising over the conversation
await freshChat();
await stage(() => { const t = K.chatScreen(); t.innerHTML = ""; t.append(K.dayMessage(false)); document.querySelector(".hg-target")?.remove();
  document.querySelector(".app-shell").append(el('<div class="fx-scrim" style="background:rgba(0,0,0,.25)"></div>'), el(`<div class="fx-panel"><div class="grab"></div>${H.sched}</div>`)); }, A);
await shoot("F4", "B");

// F5 A: "show my week" answered in the conversation with the real week's lines and an Open door
await freshChat(); await ask("show my week"); await theme();
await stage(() => { K.chatScreen(); const rows = [...document.querySelectorAll(".chat-thread > .chat-row-jarvis")]; const last = rows[rows.length - 1];
  last.querySelector(".chat-bubble").innerHTML = `<div class="chat-text">${a.sched} things today, then your week.</div><div class="fx-card"><div class="hd"><span>${H.schedHeads[0] || "Today"}</span><button class="core-door">Open Schedule</button></div><div class="core-lines">${H.schedLines.slice(0, 3).join("")}</div></div>`;
  document.querySelector(".screen.chat-ruled").classList.add("fx-plain"); }, A);
await shoot("F5", "A");
// F5 B: it opens the place
await reload(); await go("Schedule"); await theme();
await stage(() => { document.querySelector(".screen.core-page").prepend(K.topbar({ back: true, title: "Schedule", count: a.count })); document.querySelector(".app-shell").append(el('<div class="fx-note">You asked “show my week”. Schedule opened.</div>')); }, A);
await shoot("F5", "B");

// F6: conversations, seen in the sidebar
for (const [opt, kind] of [["A", "days"], ["B", "chats"], ["C", "topics"]]) {
  await freshChat();
  await stage(() => { const t = K.chatScreen(); t.innerHTML = ""; t.append(K.dayMessage(false)); document.querySelector(".hg-target")?.remove(); K.sidebar(a.kind); }, { ...A, kind });
  await shoot("F6", opt);
}
// F7: the agents' conversation (the Room), reachable from the main screen, with its toggle on the main screen
const dayScreen = async () => { await freshChat(); await stage(() => { const t = K.chatScreen(); t.innerHTML = ""; t.append(K.dayMessage(false)); document.querySelector(".hg-target")?.remove(); }, A); };
// A: a switch under the top bar, HAiGEN | Agents; Agents shows the Room in place, with the Room's own talk bar
await dayScreen();
await stage(() => { document.querySelector(".fx-hdr").after(el('<div class="fx-seg"><div class="segmented"><button class="seg active">HAiGEN</button><button class="seg">Agents<span class="dot"></span></button></div></div>')); }, A);
await shoot("F7", "A-hidden");
await dayScreen();
await stage(() => { document.querySelector(".fx-hdr").after(el('<div class="fx-seg"><div class="segmented"><button class="seg">HAiGEN</button><button class="seg active">Agents</button></div></div>'));
  const t = document.querySelector(".screen.chat-ruled .chat-thread"); t.replaceWith(el(H.roomThread)); document.querySelector(".chat-inputbar").replaceWith(el(H.roomBar)); document.querySelector(".screen.chat-ruled").classList.add("hub-room"); }, A);
await shoot("F7", "A-shown");
// B: a switch in the top bar; on, the agents' words sit in the conversation, set in from his own
await dayScreen();
await stage(() => { const h = document.querySelector(".fx-hdr"); h.querySelector(".fx-ib:last-child").replaceWith(el('<span class="fx-tg">Agents<span class="switch" role="switch" aria-checked="true"></span></span>'));
  const msg = document.querySelector(".fx-msg"); msg.after(el(`<div class="fx-agents"><div class="hd">The Room</div>${H.roomThread}</div>`)); }, A);
await p.evaluate(() => { const s = [...document.querySelectorAll("*")].filter(e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; const r = document.querySelector(".fx-agents"); if (s && r) s.scrollTop = r.offsetTop - 140; });
await shoot("F7", "B-shown");
// C: a live line at the top of the conversation; tap opens the Room as a place over the conversation; the switch hides the line
await dayScreen();
await stage(() => { document.querySelector(".fx-hdr").after(el(`<div class="fx-strip"><span class="w"><b>${H.roomLast.who.split("·")[0].replace(/\d{1,2}:\d{2}\s?[AP]M\s*$/,"").trim()}:</b> ${H.roomLast.body}</span><span class="n">1 New</span><span class="switch" role="switch" aria-checked="true" style="transform:scale(.7)"></span></div>`)); }, A);
await shoot("F7", "C-shown");
await dayScreen();
await stage(() => { const scr = document.querySelector(".screen.chat-ruled"); scr.classList.add("hub-room"); document.querySelector(".fx-hdr").replaceWith(K.topbar({ back: true, title: "The Room", count: a.count }));
  scr.querySelector(".chat-thread").replaceWith(el(H.roomThread)); document.querySelector(".chat-inputbar").replaceWith(el(H.roomBar)); }, A);
await shoot("F7", "C-opened");
console.log(shots.join("\n"));
await b.close();
