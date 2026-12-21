import { chromium } from "/home/user/jarvis-rebuild/jarvis-app/node_modules/playwright/index.mjs";
export async function open(dpr = 1) {
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr });
  p.on("pageerror", e => console.log("ERR", e.message));
  await p.goto("http://localhost:5199/", { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
  await p.getByText("Skip for now").click().catch(() => {}); await p.waitForTimeout(1500);
  const home = async () => { if (!(await p.getByRole("button", { name: "Menu" }).first().isVisible().catch(()=>false))) { await p.locator(".return-pill").first().click(); await p.waitForTimeout(1200); } };
  const go = async (d) => { await home(); await p.getByRole("button", { name: "Menu" }).first().click(); await p.waitForTimeout(400); await p.getByRole("button", { name: d, exact: true }).last().click(); await p.waitForTimeout(1500); };
  const scroll = async (y) => { await p.evaluate((y) => { const els=[...document.querySelectorAll("*")].filter(e=>e.scrollHeight>e.clientHeight+50 && /auto|scroll/.test(getComputedStyle(e).overflowY)); els.sort((a,b)=>b.scrollHeight-a.scrollHeight); (els[0]||document.scrollingElement).scrollTop = y; }, y); await p.waitForTimeout(300); };
  const click = async (t, i = 0) => { await p.getByText(t, { exact: true }).nth(i).click(); await p.waitForTimeout(1300); };
  return { b, p, go, home, scroll, click };
}
