// BUILDER G'S WALK (29 December 2026 to 2 January 2027). The real app at phone width.
//   fine:81: a guest moves their own booking from the link in their confirmation email. The page says the owner's policy before anything
//   is tried, offers the server's own open times, rides out a time somebody else took, says what it did, and says where to go when the
//   policy has closed the door. The booking server here is a stand-in that holds ONE booking and moves it the way the real one does:
//   the same booking, never a second.
//   fine:49: passkeys, offered only on the sign-in server's own yes. With the stand-in server saying passkeys are off there is no
//   passkey line on the sign-in page or on the You page. With it on, Add a Passkey makes a real key in Chromium's own virtual
//   authenticator (the browser runs the whole ceremony; the stand-in checks only that the key that signs in is the one that was
//   added, never a signature), the sign-in page then leads with it, it signs in, and Remove takes it off.
//   The coach desk, still a file he sends himself (M085 to M089): a signed session says who holds it (fine:95), a share writes that down
//   where it left from, and Stop Sharing leaves a receipt that stays (fine:75). Nothing here joins two accounts.
// Chromium, not his iPhone. No real booking server, sign-in server, mail or account is reached, and no real passkey is made.
//   node buildersG.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { settingTable } from "./settingTable.mjs";
import { chromium, serve, standInBackend, session, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, saw) => { checks.push({ name, ok: !!ok, ...(ok ? {} : { saw }) }); };
const port = 4800 + Math.floor(Math.random() * 90);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const HOUR = 3_600_000;
const ID = "3f2a1c4e-5b6d-4e8f-9a0b-1c2d3e4f5a6b";

/** A booking server holding one booking. `policy` is the owner's; `taken` is a start somebody else takes at the moment it is asked for. */
function bookingServer({ policy, startsInHours = 72, withPolicy = true }) {
  const base = Math.floor(Date.now() / HOUR) * HOUR;
  const b = { name: "Intro Call", status: "confirmed", startMs: base + startsInHours * HOUR, endMs: base + startsInHours * HOUR + HOUR / 2, moves: 0 };
  const open = [96, 97, 98, 120, 121].map((h) => ({ startMs: base + h * HOUR, endMs: base + h * HOUR + HOUR / 2 }));
  const seen = { patch: [], gets: 0, times: 0, taken: open[0].startMs };
  const face = () => {
    const late = policy.noticeHours > 0 && b.startMs - policy.noticeHours * HOUR < Date.now();
    const spent = policy.maxMoves !== null && b.moves >= policy.maxMoves;
    const canMove = b.status === "confirmed" && !late && !spent, canCancel = b.status === "confirmed" && !late;
    return { noticeHours: policy.noticeHours, maxMoves: policy.maxMoves, moves: b.moves, canMove, canCancel,
      ...(canMove ? {} : { moveWhy: late ? "TOO_LATE" : "NO_MOVES_LEFT" }), ...(canCancel ? {} : { cancelWhy: "TOO_LATE" }) };
  };
  const visitor = () => ({ name: b.name, status: b.status, startMs: b.startMs, endMs: b.endMs });
  return { seen, b, open, async answer(route) {
    const req = route.request(), u = new URL(req.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (req.method() === "GET") {
      seen.gets++;
      if (!withPolicy) return json({ booking: visitor() });
      if (u.searchParams.get("times") !== "1") return json({ booking: visitor(), policy: face() });
      seen.times++;
      return json({ booking: visitor(), policy: face(), timezone: "UTC", durationMin: 30, slots: open.filter((s) => s.startMs !== b.startMs && s.startMs !== seen.gone) });
    }
    if (req.method() === "PATCH") {
      const body = JSON.parse(req.postData() || "{}");
      seen.patch.push(body);
      if (!face().canMove) return json({ error: "That booking cannot be moved here", code: face().moveWhy }, 409);
      if (body.startMs === seen.taken && !seen.gone) { seen.gone = seen.taken; return json({ error: "Someone just took that time", code: "TAKEN" }, 409); }
      const slot = open.find((s) => s.startMs === body.startMs && s.startMs !== seen.gone);
      if (!slot) return json({ error: "That time is no longer open", code: "NOT_OPEN" }, 409);
      // The same booking: its hour is replaced, and there is still exactly one.
      b.startMs = slot.startMs; b.endMs = slot.endMs; b.moves++;
      return json({ moved: true, startMs: b.startMs, endMs: b.endMs, timezone: "UTC", name: b.name, confirmationSent: true, movesLeft: policy.maxMoves === null ? null : policy.maxMoves - b.moves });
    }
    if (req.method() === "DELETE") { b.status = "cancelled"; return json({ cancelled: true, already: false }); }
    return json({ error: "Method not allowed" }, 405);
  } };
}

async function guest(name, server) {
  const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme, timezoneId: "America/New_York", locale: "en-US" });
  await standInBackend(context);
  // A guest has no account: the stand-in session is taken back out, as it would be for somebody opening a link from their email.
  await context.addInitScript(() => { try { localStorage.removeItem("sb-standin-auth-token"); } catch {} });
  await context.route("**/api/book**", (route) => server.answer(route));
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/book/wide-harbour?cancel=${ID}`, { waitUntil: "domcontentloaded" });
  const shot = (n) => page.screenshot({ path: `${OUT}/buildersG-${scheme}-${width}-${name}-${n}.png` });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const words = () => page.locator("#root").innerText();
  /** The shortest tap on the page, measured as the hit: a chip is 28 on his ladder, every other control 44. */
  const taps = () => page.evaluate(() => [...document.querySelectorAll("#root button")].filter((e) => e.getClientRects().length).map((e) => {
    const r = e.getBoundingClientRect(), after = parseFloat(getComputedStyle(e, "::after").top) || 0;
    return { text: (e.textContent || "").trim().slice(0, 30), chip: e.classList.contains("chip"), h: Math.round(r.height - Math.min(0, after) * 2) };
  }));
  return { context, page, errors, shot, wide, words, taps };
}
const small = (list) => list.filter((t) => t.h < (t.chip ? 28 : 44));

try {
  // ONE: A BOOKING THAT CAN STILL BE MOVED.
  {
    const server = bookingServer({ policy: { noticeHours: 24, maxMoves: 2 } });
    const g = await guest("move", server);
    await g.page.getByText("Your Booking").waitFor({ timeout: 20000 });
    let w = await g.words();
    check("the page opens on the booking, with the owner's policy said before anything is tried",
      /Intro Call/.test(w) && w.includes("You can move this to another time 2 more times or cancel it, until 24 hours before it starts."), w.slice(0, 400));
    check("both doors are in sight in plain words", await g.page.getByRole("button", { name: "Move It to Another Time" }).isVisible() && await g.page.getByRole("button", { name: "Cancel It" }).isVisible());
    check("its time is on a 12-hour clock", /\d{1,2}:\d{2} (AM|PM) to \d{1,2}:\d{2} (AM|PM)/.test(w), w.slice(0, 300));
    check("the booking page fits the screen", (await g.wide()) <= 0, await g.wide());
    check("no tap on the booking page is under his ladder", small(await g.taps()).length === 0, small(await g.taps()));
    check("arriving changed nothing", server.seen.patch.length === 0 && server.b.moves === 0);
    await g.page.waitForTimeout(1200); // the launch screen has lifted before the picture is taken
    await g.shot("1-booking");

    await g.page.getByRole("button", { name: "Move It to Another Time" }).click();
    await g.page.getByText("Pick a New Time").waitFor({ timeout: 8000 });
    await g.page.locator("button.chip").first().waitFor({ timeout: 8000 });
    w = await g.words();
    const chips = await g.page.locator("button.chip").allInnerTexts();
    check("the open times are the server's, each on a 12-hour clock", chips.length === 5 && chips.every((c) => /^\d{1,2}:\d{2} (AM|PM)$/.test(c)), chips);
    check("the page says the booking stands until the move is confirmed, and whose clock the times are on",
      w.includes("Your booking stays as it is until you confirm, and times are shown in America/New_York."), w.slice(0, 300));
    check("no confirm is drawn before a time is picked", (await g.page.getByRole("button", { name: /^Move It to \d/ }).count()) === 0);
    check("the times page fits the screen", (await g.wide()) <= 0, await g.wide());
    check("no tap on the times page is under his ladder", small(await g.taps()).length === 0, small(await g.taps()));
    await g.shot("2-times");

    // A TIME SOMEBODY ELSE TAKES AT THAT MOMENT.
    await g.page.locator("button.chip").first().click();
    check("a picked time is pressed", (await g.page.locator("button.chip").first().getAttribute("aria-pressed")) === "true");
    await g.page.getByRole("button", { name: /^Move It to \d/ }).click();
    await g.page.getByText("Someone just took that time, so pick another.").waitFor({ timeout: 8000 });
    await g.page.waitForFunction(() => document.querySelectorAll("button.chip").length === 4, null, { timeout: 8000 }).catch(() => undefined);
    check("a time that was taken is said, with what to do, and the fresh times are asked for again",
      server.seen.times === 2 && server.b.moves === 0, { times: server.seen.times, moves: server.b.moves });
    // THE FRESH TIMES ARE THE FRESH ONES. The app's worker once answered this second ask from its cache, the taken time still on it
    // (public/sw.js v7). This is the check that found it.
    const fresh = await g.page.locator("button.chip").count();
    check("the time that was taken is gone from the times now offered (not an older answer)", fresh === 4, fresh);
    check("nothing stays picked on a time that is gone", (await g.page.getByRole("button", { name: /^Move It to \d/ }).count()) === 0);
    await g.shot("3-taken");

    // THE MOVE.
    const was = server.b.startMs;
    await g.page.locator("button.chip").nth(1).click();
    await g.page.getByRole("button", { name: /^Move It to \d/ }).click();
    await g.page.getByText("Moved", { exact: true }).waitFor({ timeout: 8000 });
    w = await g.words();
    check("the move is said as what happened: the new time, the old hour free, the email on its way",
      w.includes("Your meeting is at its new time and the old one is free again, and a new confirmation is on its way to your email.") && /It Was/.test(w), w.slice(0, 400));
    check("it is the same booking at a new hour: one booking, moved once", server.b.startMs !== was && server.b.moves === 1 && server.b.status === "confirmed");
    const sent = server.seen.patch[server.seen.patch.length - 1];
    check("what was sent names the booking and the start and nothing about who", Object.keys(sent).sort().join() === "move,startMs,timezone" && sent.move === ID, sent);
    check("the moved page fits the screen", (await g.wide()) <= 0, await g.wide());
    await g.shot("4-moved");

    // THE WAY BACK: the booking again, with what the policy still allows.
    await g.page.getByRole("button", { name: "Back to Your Booking" }).click();
    await g.page.getByText("Your Booking").waitFor({ timeout: 8000 });
    w = await g.words();
    check("Back to Your Booking shows it at the new time with one move left", w.includes("You can move this to another time once more or cancel it"), w.slice(0, 300));
    await g.page.getByRole("button", { name: "Move It to Another Time" }).click();
    await g.page.locator("button.chip").first().waitFor({ timeout: 8000 });
    await g.page.getByRole("button", { name: "Keep It as It Is" }).click();
    await g.page.getByText("Your Booking").waitFor({ timeout: 8000 });
    check("Keep It as It Is moves nothing", server.b.moves === 1);
    check("nothing on the way threw", g.errors.length === 0, g.errors);
    await g.context.close();
  }

  // TWO: TOO LATE UNDER THE OWNER'S POLICY.
  {
    const server = bookingServer({ policy: { noticeHours: 48, maxMoves: null }, startsInHours: 5 });
    const g = await guest("late", server);
    await g.page.getByText("Your Booking").waitFor({ timeout: 20000 });
    const w = await g.words();
    check("too late says why and where to go, in the page's one sentence",
      w.includes("It is inside 2 days of the start, which is too late to move or cancel here, so reply to your confirmation email and it reaches a person."), w.slice(0, 400));
    check("a door the policy has shut is not drawn", (await g.page.getByRole("button").count()) === 0, await g.page.getByRole("button").allInnerTexts());
    check("the too-late page fits the screen", (await g.wide()) <= 0, await g.wide());
    await g.shot("1-too-late");
    await g.context.close();
  }

  // THREE: OUT OF MOVES, THE CANCEL STILL STANDS.
  {
    const server = bookingServer({ policy: { noticeHours: 0, maxMoves: 0 } });
    const g = await guest("nomove", server);
    await g.page.getByText("Your Booking").waitFor({ timeout: 20000 });
    const w = await g.words();
    check("moving switched off says so, and that the cancel still stands", w.includes("Moving is switched off for this meeting; you can still cancel it, or reply to your confirmation email and it reaches a person."), w.slice(0, 400));
    check("only Cancel It is drawn", (await g.page.getByRole("button").allInnerTexts()).join() === "Cancel It");
    await g.page.getByRole("button", { name: "Cancel It" }).click();
    await g.page.getByText("Cancelled", { exact: true }).waitFor({ timeout: 8000 });
    check("the cancel still works and says the hour is free", (await g.words()).includes("The hour is free again"));
    await g.shot("1-cancelled");
    await g.context.close();
  }

  // FOUR: A SERVER THAT SENDS NO POLICY (one without this build) IS THE PAGE IT ALWAYS WAS.
  {
    const server = bookingServer({ policy: { noticeHours: 0, maxMoves: null }, withPolicy: false });
    const g = await guest("old", server);
    await g.page.getByText("Cancel This Booking").waitFor({ timeout: 20000 });
    check("with no policy from the server the page is as it was: the meeting and Cancel It", (await g.page.getByRole("button").allInnerTexts()).join() === "Cancel It");
    check("nothing threw on any guest page", g.errors.length === 0, g.errors);
    await g.context.close();
  }

  // FIVE AND SIX: PASSKEYS (fine:49).
  /** A sign-in server's passkey routes. `on` false answers as a server with passkeys switched off. */
  const passkeyServer = (on) => {
    const kept = [], seen = { options: 0, registered: 0, signedIn: 0, refused: 0, removed: 0 };
    const b64 = () => crypto.randomBytes(32).toString("base64url");
    return { kept, seen, async answer(route) {
      const req = route.request(), u = new URL(req.url()), path = u.pathname.replace("/auth/v1/passkeys", "");
      const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
      if (!on) return json({ code: 400, error_code: "passkey_disabled", msg: "Passkeys are disabled" }, 400);
      const body = req.postData() ? JSON.parse(req.postData()) : {};
      if (path === "/authentication/options") { seen.options++; return json({ challenge_id: crypto.randomUUID(), options: { challenge: b64(), rpId: "localhost", userVerification: "preferred" }, expires_at: Math.floor(Date.now() / 1000) + 300 }); }
      if (path === "/registration/options") return json({ challenge_id: crypto.randomUUID(), expires_at: Math.floor(Date.now() / 1000) + 300, options: {
        challenge: b64(), rp: { id: "localhost", name: "Stand In" }, user: { id: Buffer.from(USER.id).toString("base64url"), name: USER.email, displayName: "Stand In" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }], authenticatorSelection: { residentKey: "required", userVerification: "preferred" }, excludeCredentials: kept.map((k) => ({ type: "public-key", id: k.credential })) } });
      if (path === "/registration/verify") { const k = { id: crypto.randomUUID(), created_at: new Date().toISOString(), credential: body.credential?.id }; kept.push(k); seen.registered++; return json({ id: k.id, created_at: k.created_at }); }
      if (path === "/authentication/verify") {
        // Only the key that was added signs in here. A real server checks the signature too; this one cannot and does not claim to.
        const k = kept.find((x) => x.credential && x.credential === body.credential?.id);
        if (!k) { seen.refused++; return json({ code: 400, error_code: "passkey_not_found", msg: "No such passkey" }, 400); }
        k.last_used_at = new Date().toISOString(); seen.signedIn++;
        return json(session());
      }
      const id = path.replace(/^\//, "");
      if (req.method() === "GET") return json(kept.map(({ credential, ...k }) => k));
      const at = kept.findIndex((k) => k.id === id);
      if (at < 0) return json({ code: 404, error_code: "passkey_not_found", msg: "No such passkey" }, 404);
      if (req.method() === "PATCH") { kept[at].friendly_name = body.friendly_name; const { credential, ...k } = kept[at]; return json(k); }
      if (req.method() === "DELETE") { kept.splice(at, 1); seen.removed++; return json({}); }
      return json({}, 405);
    } };
  };
  async function account(name, server) {
    const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
    await standInBackend(context);
    const rows = await itemTable(context, USER);
    await settingTable(context);
    const id = crypto.randomUUID(), at = new Date().toISOString();
    rows.set(id, { id, owner_id: USER.id, entity_type: "profile", data: { name: "Stand In", onboarded: true }, updated_at: at, created_at: at });
    await context.route(/^https:\/\/standin\.supabase\.co\/auth\/v1\/passkeys(\/|\?|$)/, (route) => server.answer(route));
    // Signed out when the walk says so: the stand-in session is taken back out before the app reads it.
    await context.addInitScript(() => { try { if (localStorage.getItem("walk.out.v1") === "1") localStorage.removeItem("sb-standin-auth-token"); } catch {} });
    const page = await context.newPage();
    const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    // localhost, not 127.0.0.1: a passkey belongs to a domain, and a bare address is not one.
    const home = `http://localhost:${port}/`;
    const shot = (n) => page.screenshot({ path: `${OUT}/buildersG-${scheme}-${width}-${name}-${n}.png` });
    const you = async () => {
      await page.goto(home, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2500);
      for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
      await page.locator('.shell-bar [aria-label^="Menu"]').click();
      const side = page.getByRole("dialog"); await side.waitFor();
      await side.locator('[aria-label="Settings"]').click();
      await page.getByText("You", { exact: true }).first().click();
      await page.getByText("Change Password").waitFor({ timeout: 10000 });
    };
    const signedOut = async () => {
      await page.evaluate(() => localStorage.setItem("walk.out.v1", "1"));
      await page.goto(home, { waitUntil: "domcontentloaded" });
      await page.getByText("Welcome to HAiGEN").waitFor({ timeout: 15000 });
      await page.waitForTimeout(1500);
    };
    return { context, page, errors, shot, you, signedOut, wide: () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) };
  }

  // FIVE: THE SERVER HAS PASSKEYS SWITCHED OFF, WHICH IS TODAY.
  {
    const server = passkeyServer(false);
    const a = await account("passkey-off", server);
    await a.you();
    await a.page.waitForTimeout(800);
    const w = await a.page.locator("#root").innerText();
    check("with passkeys off at the server, the You page has no passkey line and is as it was", !/Passkey/i.test(w) && /Change Password/.test(w), w.slice(0, 400));
    await a.shot("1-you");
    await a.signedOut();
    const s = await a.page.locator("#root").innerText();
    check("and the sign-in page offers email and no passkey", !/Passkey/i.test(s) && /Continue with Email/.test(s), s.slice(0, 300));
    check("nothing threw with passkeys off", a.errors.length === 0, a.errors);
    await a.context.close();
  }

  // SIX: THE SERVER HAS THEM ON.
  {
    const server = passkeyServer(true);
    const a = await account("passkey-on", server);
    const cdp = await a.context.newCDPSession(a.page);
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    const held = async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials;
    await a.you();
    const add = a.page.getByText("Add a Passkey", { exact: true });
    await add.waitFor({ timeout: 8000 });
    check("with passkeys on, the You page offers Add a Passkey and says email still works",
      (await a.page.locator("#root").innerText()).includes("A passkey signs you in without a password, and email still works."));
    const box = await add.locator("xpath=ancestor::*[contains(@class,'set-row')][1]").boundingBox();
    check("the Add a Passkey line is a full tap", box && box.height >= 44, box);
    await a.shot("1-you");
    await add.click();
    await a.page.getByText("Passkey Added").waitFor({ timeout: 10000 });
    const made = await held();
    check("Add a Passkey made one real key in the browser's authenticator, for this site", made.length === 1 && made[0].rpId === "localhost" && made[0].isResidentCredential === true, made.map((c) => ({ rpId: c.rpId, resident: c.isResidentCredential })));
    check("the server holds that key's id and a name that is the kind of device, never a person", server.kept.length === 1 && server.kept[0].credential === Buffer.from(made[0].credentialId, "base64").toString("base64url") && /^(Linux Computer|Android Phone|Android Tablet|Mac|Windows PC|Chromebook|iPhone|iPad|This Device)$/.test(server.kept[0].friendly_name ?? ""), server.kept);
    await a.page.getByText(/Added .+ \u00b7 Not Used Yet/).waitFor({ timeout: 8000 });
    check("the new passkey is a line on the page, with when it was added", true);
    check("the You page fits the screen", (await a.wide()) <= 0, await a.wide());
    await a.shot("2-added");

    // SIGNED OUT: THIS PHONE LEADS WITH ITS PASSKEY, EMAIL UNDER IT.
    await a.signedOut();
    const lead = a.page.getByRole("button", { name: "Sign In With a Passkey" });
    await lead.waitFor({ timeout: 8000 });
    const order = await a.page.locator(".signin-actions button").allInnerTexts();
    check("the sign-in page leads with the passkey on a phone that has one, email still under it", order[0] === "Sign In With a Passkey" && order.some((t) => /Continue with Email/.test(t)), order);
    check("it is the one filled button", (await a.page.locator(".signin-actions .btn-primary").count()) === 1 && /btn-primary/.test(await lead.getAttribute("class")));
    check("the sign-in page fits the screen", (await a.wide()) <= 0, await a.wide());
    await a.shot("3-sign-in");
    await lead.click();
    await a.page.locator(".shell-bar").waitFor({ timeout: 15000 });
    check("the passkey signs in: the server took the key that was added, and the app opens", server.seen.signedIn === 1 && server.seen.refused === 0, server.seen);

    // REMOVE IT. It asks once, Cancel first, and says the way back.
    await a.page.evaluate(() => localStorage.removeItem("walk.out.v1"));
    await a.you();
    const line = a.page.getByText(/Added .+ \u00b7 Last Used /);
    await line.waitFor({ timeout: 8000 });
    check("the passkey's line now says when it last signed in", true);
    await line.click();
    const sheet = a.page.getByRole("dialog");
    await sheet.getByRole("button", { name: "Remove Passkey" }).waitFor({ timeout: 6000 });
    check("a tap on a passkey asks before anything is removed, with Cancel beside it", await sheet.getByRole("button", { name: "Cancel" }).isVisible() && server.kept.length === 1);
    await a.shot("4-remove");
    await sheet.getByRole("button", { name: "Remove Passkey" }).click();
    await a.page.getByText("Passkey Removed").waitFor({ timeout: 8000 });
    check("Remove Passkey takes it off the account and says the way back", server.kept.length === 0 && server.seen.removed === 1 && (await a.page.getByText(/Last Used/).count()) === 0 && await a.page.getByText("Add a Passkey", { exact: true }).isVisible());
    check("nothing threw with passkeys on", a.errors.length === 0, a.errors);
    await a.context.close();
  }

  // SEVEN: THE COACH DESK. A made-up athlete and trainer, one signed session, on this phone only.
  {
    const a = await account("desk", passkeyServer(false));
    const lifts = [{ day: "Monday", name: "Back Squat", sets: 3, low: 8, high: 8, load: 100, unit: "lb", rest: 90, step: 5, swaps: "", cue: "", equipment: "" }];
    await a.context.addInitScript(([key, lifts]) => {
      try {
        if (localStorage.getItem(key)) return;
        const day = new Date().toISOString().slice(0, 10), at = new Date(Date.now() - 3 * 3_600_000).toISOString();
        const plan = { id: "wk1", client: "Athlete", coach: "Trainer", date: day, lifts, lighter: false };
        const session = { id: "s1", plan, day: "Monday", signed: "Athlete", time: at, actual: [8, 8, 7].map((reps) => ({ index: 0, name: "Back Squat", load: 100, reps, author: "Athlete" })) };
        localStorage.setItem(key, JSON.stringify({ plans: [plan], logs: [session], copies: [], count: 2, consent: { [JSON.stringify(["Athlete", "Trainer"])]: { at, shares: true } } }));
      } catch {}
    }, [`haigen.training.v1.${USER.id}`, lifts]);
    const book = () => a.page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "{}"), `haigen.training.v1.${USER.id}`);
    await a.page.goto(`http://localhost:${port}/`, { waitUntil: "domcontentloaded" });
    await a.page.waitForTimeout(2500);
    for (let i = 0; i < 6; i++) { const b = a.page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await a.page.waitForTimeout(1000); }
    await a.page.locator('.shell-bar [aria-label^="Menu"]').click();
    const side = a.page.getByRole("dialog"); await side.waitFor();
    await side.getByRole("searchbox").or(side.locator("input")).first().fill("Training");
    await side.locator("button", { hasText: /^Training/ }).first().click();
    await a.page.getByText("Coach and Client").first().click({ timeout: 15000 });
    await a.page.getByText("See It as a Client").click({ timeout: 8000 });
    await a.page.getByText(/^History/).first().click();
    const seen = a.page.locator("[data-seen-by]");
    await a.page.locator("details details summary").first().click();
    await seen.waitFor({ timeout: 6000 });
    check("a signed session that never left says so on the record", (await seen.innerText()) === "Only on This Phone", await seen.innerText());
    await a.page.getByText("Share with Trainer").click();
    await a.page.getByText("Approve and Share").waitFor({ timeout: 6000 });
    check("the share is previewed before anything leaves, and nothing is written down yet", !(await book()).sent);
    const down = a.page.waitForEvent("download", { timeout: 8000 }).catch(() => null);
    await a.page.getByText("Approve and Share").click();
    const file = await down;
    await a.page.waitForFunction((k) => !!JSON.parse(localStorage.getItem(k) || "{}").sent, `haigen.training.v1.${USER.id}`, { timeout: 8000 });
    const sent = (await book()).sent?.s1 ?? [];
    check("approving it writes down who it was made for, when and how, on this phone", sent.length === 1 && sent[0].to === "Trainer" && ["file", "shared"].includes(sent[0].how), sent);
    const line = await seen.innerText();
    check("the record now says who holds a copy, and never that it arrived", /^(File Made for|Handed to Your Share Sheet for) Trainer \u00b7 /.test(line) && !/seen|opened|delivered/i.test(line), line);
    if (file) {
      const body = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
      check("the file that left is the plan and that session and nothing else", Object.keys(body).sort().join() === "plan,session,version" && body.session.id === "s1", Object.keys(body));
    }
    await a.shot("1-record");
    await a.page.getByRole("button", { name: "Stop Sharing With Trainer" }).click();
    const receipt = a.page.locator("[data-stop-receipt]");
    await receipt.waitFor({ timeout: 6000 });
    check("Stop Sharing leaves its receipt on the page: what stopped and what the coach already holds", (await receipt.innerText()) === "1 Session Already Handed Over Stays With Trainer \u00b7 Nothing New Is Sent", await receipt.innerText());
    check("stopping forgets nothing and takes nothing back", ((await book()).sent?.s1 ?? []).length === 1 && Object.values((await book()).consent)[0].shares === false);
    check("the desk fits the screen", (await a.wide()) <= 0, await a.wide());
    await a.shot("2-stopped");
    check("nothing threw on the desk", a.errors.length === 0, a.errors);
    await a.context.close();
  }
} catch (e) {
  check("the walk ran to its end", false, String(e).slice(0, 400));
}
await browser.close();
srv.close();
const failed = checks.filter((c) => !c.ok);
fs.writeFileSync(`${S}/buildersG-${scheme}-${width}.json`, JSON.stringify({ scheme, width, checks }, null, 2));
console.log(JSON.stringify({ scheme, width, passed: checks.length - failed.length, of: checks.length, failed }, null, 2));
process.exit(failed.length ? 1 : 0);
