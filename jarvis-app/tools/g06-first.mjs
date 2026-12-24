import { chromium } from "playwright";
const S = "/tmp/claude-0/s/400579120871/scratchpad";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const words = async () => (await p.locator("#root").innerText()).split("\n").map((t) => t.trim()).filter(Boolean);
const snap = async (n) => { await p.screenshot({ path: `${S}/g06-first-${n}.png` }); console.log(n, JSON.stringify((await words()).slice(0, 14)), "| inputs:", JSON.stringify(await p.locator("input:visible, textarea:visible").evaluateAll((e) => e.map((x) => x.getAttribute("placeholder"))))); };
await p.goto("http://localhost:4190/", { waitUntil: "networkidle" });
await p.waitForTimeout(700);
await snap(1);
const start = p.getByRole("button", { name: /Get Started|Begin|Start|Continue|Let.s Go/i });
if (await start.count()) { await start.first().click(); await p.waitForTimeout(500); await snap(2); }
const t0 = Date.now(); let taps = 0;
await p.locator("input:visible").first().fill("Sam");
await p.locator("button:visible").first().click(); taps++; await p.waitForTimeout(700); await snap(3);
const pers = p.getByText("Personal", { exact: true });
if (await pers.count()) { await pers.first().click(); taps++; await p.waitForTimeout(1200); await snap(4); }
const enter = p.getByRole("button", { name: /Enter HAiGEN/ });
if (await enter.count()) { await enter.first().click(); taps++; await p.waitForTimeout(1500); await snap(5); }
const box = p.locator("#chat-dock-host textarea");
console.log("box placeholder:", await box.getAttribute("placeholder"));
await box.fill("Call the dentist Friday");
await p.getByRole("button", { name: "Send", exact: true }).click(); taps++; await p.waitForTimeout(1800); await snap(6);
const ok = p.getByRole("button", { name: "Approve" });
if (await ok.count()) { await ok.first().click(); taps++; await p.waitForTimeout(1500); await snap(7); }
for (const q of ["What's due Friday?", "change it to Call the orthodontist", "What's due Friday?", "What's open?"]) {
  await box.fill(q);
  await p.getByRole("button", { name: "Send", exact: true }).click(); await p.waitForTimeout(1500);
  const ok2 = p.getByRole("button", { name: "Approve" }); if (await ok2.count()) { await ok2.first().click(); await p.waitForTimeout(1200); }
  const w = await words(); const i = w.lastIndexOf(q);
  console.log("Q:", q, "=>", JSON.stringify(w.slice(i + 1, i + 6)));
}
await p.screenshot({ path: S + "/g06-first-9.png" });
console.log("taps:", taps, "machine ms:", Date.now() - t0);
await b.close();
