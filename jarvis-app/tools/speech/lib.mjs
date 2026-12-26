// Shared by the speech measurements (docs/catalog/SPEECH-2026-12-26.md): a static server for a built app, a signed-in stand-in account, and the
// stand-in backend. Nothing here reaches a real account, a real database or a real vendor.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const { chromium } = require("playwright");

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wav": "audio/wav", ".webmanifest": "application/manifest+json" };
export function serve(dir, port, extra = {}) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    if (extra[u.pathname]) { const f = extra[u.pathname]; res.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream", "access-control-allow-origin": "*" }); fs.createReadStream(f).pipe(res); return; }
    let f = path.join(dir, decodeURIComponent(u.pathname));
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, "index.html");
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(port, "127.0.0.1", () => ok(srv)));
}

export const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "tester@example.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export function session() {
  const exp = Math.floor(Date.now() / 1000) + 86400;
  const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, aud: "authenticated", role: "authenticated", email: USER.email, exp })}.c2ln`;
  return { access_token, refresh_token: "standin-refresh", token_type: "bearer", expires_in: 86400, expires_at: exp, user: USER };
}

/** The stand-in backend: every database read is empty, every write is taken. The app runs as a new, signed-in account. */
export async function standInBackend(context, log = []) {
  await context.route("https://standin.supabase.co/**", async (route) => {
    const req = route.request(), u = new URL(req.url());
    log.push(req.method() + " " + u.pathname);
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "content-range": "0-0/0" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (u.pathname.startsWith("/auth/v1/user")) return json(USER);
    if (u.pathname.startsWith("/auth/v1/token")) return json(session());
    if (u.pathname.startsWith("/auth/v1/")) return json({});
    if (u.pathname.startsWith("/rest/v1/rpc/")) return json(null);
    if (u.pathname.startsWith("/rest/v1/")) return json([], req.method() === "POST" ? 201 : 200);
    if (u.pathname.startsWith("/storage/")) return json([]);
    return json({});
  });
  await context.addInitScript((s) => { try { localStorage.setItem("sb-standin-auth-token", JSON.stringify(s)); } catch {} }, session());
}
export const VIEW = { viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
export const CHROME = process.env.CHROMIUM_PATH || undefined;
/** The scratch folder: the builds (dist-old, dist-new), the spoken sentences (speech/) and what the runs write (out/). */
export const LAB = process.env.SPEECH_LAB || "";
if (!LAB) { console.error("Set SPEECH_LAB to a scratch folder (see docs/catalog/SPEECH-2026-12-26.md, How to Run It Again)."); process.exit(2); }
/** The local stand-in for the transcriber (standin_transcriber.py). */
export const HEAR = process.env.SPEECH_STANDIN || "http://127.0.0.1:8791/";
