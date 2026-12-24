import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const words = async () => (await p.locator("#root").innerText()).split("\n").map((t) => t.trim()).filter(Boolean);
await p.goto("http://localhost:4190/", { waitUntil: "networkidle" });
await p.getByText("Skip for now").click(); await p.waitForTimeout(900);
const box = p.locator("#chat-dock-host textarea");
const send = async (q, wait = 1500) => { await box.fill(q); await p.getByRole("button", { name: "Send", exact: true }).click(); await p.waitForTimeout(wait); const w = await words(); const i = w.lastIndexOf(q); console.log("Q:", q, "=>", JSON.stringify(w.slice(i + 1, i + 7))); };
await send("Call the dentist Friday"); await p.getByRole("button", { name: "Approve" }).click(); await p.waitForTimeout(900);
await send("Buy stamps"); await p.getByRole("button", { name: "Not Now" }).click(); await p.waitForTimeout(700); console.log("  after not now:", JSON.stringify((await words()).slice(-4)));
await send("What's open?");
await send("delete all my tasks"); console.log("  btns:", JSON.stringify((await p.locator("button:visible").allTextContents()).map((t) => t.trim()).filter((t) => t && t.length < 26).slice(-5)));
const nn = p.getByRole("button", { name: /Not Now|Cancel|Keep/ }); if (await nn.count()) { await nn.first().click(); await p.waitForTimeout(600); }
await send("What's open?");
await send("Lunch with Sam tomorrow");
await send("12:30");
console.log("  btns:", JSON.stringify((await p.locator("button:visible").allTextContents()).map((t) => t.trim()).filter((t) => t && t.length < 26).slice(-5)));
const ap = p.getByRole("button", { name: "Approve" }); if (await ap.count()) { await ap.first().click(); await p.waitForTimeout(900); console.log("  after approve:", JSON.stringify((await words()).slice(-6))); }
await send("asdf qwer zxcv");
// double send
await box.fill("Renew the passport"); const sb = p.getByRole("button", { name: "Send", exact: true }); await sb.dblclick(); await p.waitForTimeout(1500);
console.log("  dbl:", JSON.stringify((await words()).filter((w) => /Renew the passport|Add Task/i.test(w))));
const ap2 = p.getByRole("button", { name: "Approve" }); console.log("  approve cards:", await ap2.count()); if (await ap2.count()) { await ap2.first().click(); await p.waitForTimeout(800); }
// offline
await ctx.setOffline(true);
await send("Pick up the dry cleaning", 2000); const ap3 = p.getByRole("button", { name: "Approve" }); if (await ap3.count()) { await ap3.first().click(); await p.waitForTimeout(900); console.log("  offline approve:", JSON.stringify((await words()).slice(-5))); }
await ctx.setOffline(false);
// interrupted
await box.fill("Half a thought about the roster"); await p.waitForTimeout(400);
await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(1200);
console.log("  after reload box:", JSON.stringify(await box.inputValue()), "| skip:", await p.getByText("Skip for now").count());
await box.fill(""); await send("What's open?");
await b.close();
