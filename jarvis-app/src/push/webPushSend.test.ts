import { describe, it, expect, vi } from "vitest";
import { b64uToBytes, bytesToB64u, encryptFor, vapidHeader, sendPush, receiptKey, isPushService } from "./webPushSend";

// RFC 8291, section 5 and appendix A: the standard's own worked example.
const RFC = {
  plain: "When I grow up, I want to be a watermelon",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  uaPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  body: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};
const ab = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/** What a phone does with a push body: the receiving side of the same standard, written apart from the sender. */
async function open(body: Uint8Array, uaPublic: string, uaPrivate: string, auth: string): Promise<string> {
  const ua = b64uToBytes(uaPublic);
  const salt = body.slice(0, 16);
  const idLen = body[20]!;
  const as = body.slice(21, 21 + idLen);
  const sealed = body.slice(21 + idLen);
  const priv = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: bytesToB64u(ua.slice(1, 33)), y: bytesToB64u(ua.slice(33, 65)), d: uaPrivate, ext: true }, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const asKey = await crypto.subtle.importKey("raw", ab(as), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, priv, 256);
  const te = new TextEncoder();
  const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
  const hk = async (s: Uint8Array, ikm: ArrayBuffer, info: Uint8Array, n: number) => crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: ab(s), info: ab(info) }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n * 8);
  const ikm = await hk(b64uToBytes(auth), shared, cat(te.encode("WebPush: info\0"), ua, as), 32);
  const cek = await hk(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hk(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const out = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), ab(sealed)));
  expect(out[out.length - 1]).toBe(2);
  return new TextDecoder().decode(out.slice(0, -1));
}

async function newDevice() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const pub = bytesToB64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
  const d = ((await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey).d!;
  return { p256dh: pub, d, auth: bytesToB64u(crypto.getRandomValues(new Uint8Array(16))) };
}
async function newVapid() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  return { publicKey: bytesToB64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))), privateKey: ((await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey).d!, subject: "https://example.test", verify: pair.publicKey };
}

describe("a push, encrypted to one device", () => {
  it("is the standard's own worked example, byte for byte", async () => {
    const body = await encryptFor({ p256dh: RFC.uaPublic, auth: RFC.auth }, new TextEncoder().encode(RFC.plain),
      { salt: b64uToBytes(RFC.salt), publicKey: b64uToBytes(RFC.asPublic), privateKey: b64uToBytes(RFC.asPrivate) });
    expect(bytesToB64u(body)).toBe(RFC.body);
  });
  it("the standard's example opens on the receiving side", async () => {
    expect(await open(b64uToBytes(RFC.body), RFC.uaPublic, RFC.uaPrivate, RFC.auth)).toBe(RFC.plain);
  });
  it("a fresh one opens on the device it was made for, and differs every time", async () => {
    const dev = await newDevice();
    const words = JSON.stringify({ title: "Dot", body: "Practice moved to 5 · the gym is free" });
    const a = await encryptFor(dev, new TextEncoder().encode(words));
    const b = await encryptFor(dev, new TextEncoder().encode(words));
    expect(await open(a, dev.p256dh, dev.d, dev.auth)).toBe(words);
    expect(bytesToB64u(a)).not.toBe(bytesToB64u(b));
    expect(new TextDecoder().decode(a)).not.toContain("Practice");
  });
  it("another device cannot open it", async () => {
    const dev = await newDevice();
    const other = await newDevice();
    const a = await encryptFor(dev, new TextEncoder().encode("for one phone"));
    await expect(open(a, other.p256dh, other.d, other.auth)).rejects.toBeTruthy();
  });
  it("refuses a device that is not one, and words too long for a push", async () => {
    const dev = await newDevice();
    await expect(encryptFor({ p256dh: "AAAA", auth: dev.auth }, new Uint8Array(1))).rejects.toThrow("BAD_DEVICE");
    await expect(encryptFor(dev, new Uint8Array(3001))).rejects.toThrow("TOO_LONG");
  });
});

describe("who is sending", () => {
  it("is signed for that push service, for twelve hours, and the signature holds", async () => {
    const v = await newVapid();
    const now = Date.now();
    const h = await vapidHeader("https://web.push.apple.com/abc/def", v, now);
    const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h)!;
    expect(m[4]).toBe(v.publicKey);
    const claims = JSON.parse(new TextDecoder().decode(b64uToBytes(m[2]!))) as { aud: string; exp: number; sub: string };
    expect(claims.aud).toBe("https://web.push.apple.com");
    expect(claims.exp - Math.floor(now / 1000)).toBe(12 * 3600);
    expect(claims.sub).toBe("https://example.test");
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, v.verify, ab(b64uToBytes(m[3]!)), ab(new TextEncoder().encode(`${m[1]}.${m[2]}`)))).toBe(true);
    expect(h).not.toContain(v.privateKey);
  });
  it("a key that is not a key is refused", async () => {
    await expect(vapidHeader("https://x.test/a", { publicKey: "AAAA", privateKey: "AAAA", subject: "s" }, 0)).rejects.toThrow("BAD_KEY");
  });
});

describe("one push to one device", () => {
  it("posts the sealed body with the standard's headers and says sent", async () => {
    const dev = await newDevice();
    const v = await newVapid();
    const f = vi.fn(async (_u: unknown, _i?: unknown) => new Response(null, { status: 201 }));
    const r = await sendPush({ endpoint: "https://web.push.apple.com/q/1", p256dh: dev.p256dh, auth: dev.auth }, { title: "Dot", body: "hello" }, v, f as unknown as typeof fetch, Date.now());
    expect(r).toEqual({ ok: true, gone: false, code: "201" });
    const init = f.mock.calls[0]![1] as { headers: Record<string, string>; body: ArrayBuffer; method: string };
    expect(init.method).toBe("POST");
    expect(init.headers["content-encoding"]).toBe("aes128gcm");
    expect(init.headers.urgency).toBe("high");
    expect(init.headers.authorization).toMatch(/^vapid t=/);
    expect(await open(new Uint8Array(init.body), dev.p256dh, dev.d, dev.auth)).toBe(JSON.stringify({ title: "Dot", body: "hello" }));
  });
  it("404 and 410 mean the device is gone; a 500, a 429 and silence do not", async () => {
    const dev = await newDevice();
    const v = await newVapid();
    const to = { endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: dev.p256dh, auth: dev.auth };
    const answer = (s: number) => (async () => new Response(null, { status: s })) as unknown as typeof fetch;
    expect(await sendPush(to, {}, v, answer(410), 0)).toEqual({ ok: false, gone: true, code: "410" });
    expect(await sendPush(to, {}, v, answer(404), 0)).toEqual({ ok: false, gone: true, code: "404" });
    expect(await sendPush(to, {}, v, answer(500), 0)).toEqual({ ok: false, gone: false, code: "500" });
    expect(await sendPush(to, {}, v, answer(429), 0)).toEqual({ ok: false, gone: false, code: "429" });
    expect(await sendPush(to, {}, v, (async () => { throw new Error("down"); }) as unknown as typeof fetch, 0)).toEqual({ ok: false, gone: false, code: "NO_ANSWER" });
  });
  it("never throws on a bad device or a bad key, and never calls out for one", async () => {
    const dev = await newDevice();
    const v = await newVapid();
    const f = vi.fn();
    expect(await sendPush({ endpoint: "http://plain.test/1", p256dh: dev.p256dh, auth: dev.auth }, {}, v, f as unknown as typeof fetch, 0)).toEqual({ ok: false, gone: true, code: "BAD_DEVICE" });
    expect(await sendPush({ endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: dev.p256dh, auth: dev.auth }, {}, { ...v, privateKey: "AAAA" }, f as unknown as typeof fetch, 0)).toEqual({ ok: false, gone: false, code: "BAD_KEY" });
    expect(f).not.toHaveBeenCalled();
  });
  it("posts only to a push service a browser can register with, so a planted address is never a request this server makes", async () => {
    const dev = await newDevice();
    const v = await newVapid();
    const f = vi.fn();
    for (const endpoint of ["https://169.254.169.254/latest/meta-data", "https://localhost/x", "https://evil.example/push.apple.com", "https://push.apple.com.evil.example/1",
      "https://user:pw@web.push.apple.com/1", "https://web.push.apple.com:8443/1", "https://internal.vercel.app/api/agent", "not a url"]) {
      expect(isPushService(endpoint)).toBe(false);
      expect(await sendPush({ endpoint, p256dh: dev.p256dh, auth: dev.auth }, {}, v, f as unknown as typeof fetch, 0)).toEqual({ ok: false, gone: true, code: "BAD_DEVICE" });
    }
    expect(f).not.toHaveBeenCalled();
    for (const endpoint of ["https://web.push.apple.com/QGz", "https://fcm.googleapis.com/fcm/send/abc", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=1"]) expect(isPushService(endpoint)).toBe(true);
  });
});

describe("the receipt's key", () => {
  it("is the same for the same ping, differs by ping and by secret, and holds neither", async () => {
    const a = await receiptKey("s3cret-value", "11111111-1111-4111-8111-111111111111");
    expect(a).toBe(await receiptKey("s3cret-value", "11111111-1111-4111-8111-111111111111"));
    expect(a).not.toBe(await receiptKey("s3cret-value", "22222222-2222-4222-8222-222222222222"));
    expect(a).not.toBe(await receiptKey("other", "11111111-1111-4111-8111-111111111111"));
    expect(a).toMatch(/^[\w-]{32}$/);
    expect(a).not.toContain("s3cret");
  });
});
