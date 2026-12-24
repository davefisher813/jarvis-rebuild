// WEB PUSH, SENT FROM HERE (24 December 2026). Dave: "The ping system has to be flawless though. We really, really have to focus on that."
//
// Until today a push to his phone went through a second server this repo cannot see, to every device it knew. A ping that matters cannot
// ride something nobody here can test, so this is the whole sender: the message encrypted to one device (RFC 8291, aes128gcm) and signed as
// this app (RFC 8292, VAPID), with the runtime's own WebCrypto and no dependency. The test holds the RFC's own worked example, byte for byte.
//
// What an answer means. The push service saying yes is "sent", never "arrived": only the phone's own receipt is arrival (public/sw.js posts it).
// 404 and 410 mean the device is gone for good. Anything else is a failure that may be tried again.

const enc = new TextEncoder();

export function b64uToBytes(s: string): Uint8Array {
  const padded = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
export function bytesToB64u(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const buf = (b: Uint8Array): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/** A P-256 private key from its two public halves and its secret number, as WebCrypto wants it. */
function jwkOf(publicKey: Uint8Array, d: Uint8Array): JsonWebKey {
  return { kty: "EC", crv: "P-256", x: bytesToB64u(publicKey.slice(1, 33)), y: bytesToB64u(publicKey.slice(33, 65)), d: bytesToB64u(d), ext: true };
}
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", buf(ikm), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: buf(salt), info: buf(info) }, key, bytes * 8));
}

export interface Device { endpoint: string; p256dh: string; auth: string }
export interface Vapid { publicKey: string; privateKey: string; subject: string }
/** For the RFC's worked example only: the sender's one-time key pair and the salt, which are random everywhere else. */
export interface Fixed { salt: Uint8Array; publicKey: Uint8Array; privateKey: Uint8Array }

/** The body of one push: the words, readable by that one device and by nothing between here and it. */
export async function encryptFor(device: Pick<Device, "p256dh" | "auth">, plain: Uint8Array, fixed?: Fixed): Promise<Uint8Array> {
  const ua = b64uToBytes(device.p256dh);
  const auth = b64uToBytes(device.auth);
  if (ua.length !== 65 || ua[0] !== 4 || auth.length !== 16) throw new Error("BAD_DEVICE");
  if (plain.length > 3000) throw new Error("TOO_LONG");
  let asPublic: Uint8Array;
  let asPrivate: CryptoKey;
  if (fixed) {
    asPublic = fixed.publicKey;
    asPrivate = await crypto.subtle.importKey("jwk", jwkOf(fixed.publicKey, fixed.privateKey), { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  } else {
    const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    asPrivate = pair.privateKey;
  }
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const uaKey = await crypto.subtle.importKey("raw", buf(ua), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asPrivate, 256));
  const ikm = await hkdf(auth, shared, join(enc.encode("WebPush: info\0"), ua, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", buf(cek), "AES-GCM", false, ["encrypt"]);
  // One record: the words, then the byte that says this is the last one.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: buf(nonce) }, key, buf(join(plain, new Uint8Array([2])))));
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), asPublic, sealed);
}

/** Who is sending, signed: the push service takes it as this app and nobody else. Good for twelve hours, for that one service. */
export async function vapidHeader(endpoint: string, vapid: Vapid, nowMs: number): Promise<string> {
  const pub = b64uToBytes(vapid.publicKey);
  const d = b64uToBytes(vapid.privateKey);
  if (pub.length !== 65 || pub[0] !== 4 || d.length !== 32) throw new Error("BAD_KEY");
  const key = await crypto.subtle.importKey("jwk", jwkOf(pub, d), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (o: unknown) => bytesToB64u(enc.encode(JSON.stringify(o)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(nowMs / 1000) + 12 * 3600, sub: vapid.subject })}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, buf(enc.encode(unsigned))));
  return `vapid t=${unsigned}.${bytesToB64u(sig)}, k=${vapid.publicKey}`;
}

export interface SendResult { ok: boolean; gone: boolean; code: string }
const SEND_MS = 8000;

/** One push to one device. Never throws: what happened is the answer. */
/** A device's address is whatever a signed-in browser handed over, and this server posts to it. So it is posted to only when it is one of the
 *  push services a browser can actually register with; anything else is a device that is retired, never a request this server makes. */
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
export function isPushService(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.username && !u.password && (u.port === "" || u.port === "443") && PUSH_HOSTS.some((h) => h.test(u.hostname.toLowerCase()));
  } catch { return false; }
}

export async function sendPush(device: Device, payload: unknown, vapid: Vapid, doFetch: typeof fetch, nowMs: number): Promise<SendResult> {
  let body: Uint8Array;
  let authorization: string;
  try {
    if (!isPushService(device.endpoint)) throw new Error("BAD_DEVICE");
    body = await encryptFor(device, enc.encode(JSON.stringify(payload)));
    authorization = await vapidHeader(device.endpoint, vapid, nowMs);
  } catch (e) {
    const code = e instanceof Error && /^[A-Z_]+$/.test(e.message) ? e.message : "BAD_DEVICE";
    return { ok: false, gone: code === "BAD_DEVICE", code };
  }
  try {
    const res = await doFetch(device.endpoint, {
      method: "POST",
      headers: { authorization, "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "43200", urgency: "high" },
      body: buf(body),
      signal: AbortSignal.timeout(SEND_MS),
    });
    return { ok: res.ok, gone: res.status === 404 || res.status === 410, code: String(res.status) };
  } catch {
    return { ok: false, gone: false, code: "NO_ANSWER" };
  }
}

/** The receipt's key: the phone proves which ping it got without a sign-in the service worker does not hold. */
export async function receiptKey(secret: string, pingId: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", buf(enc.encode("haigen-ping-receipt:" + secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf(enc.encode(pingId))));
  return bytesToB64u(sig).slice(0, 32);
}
