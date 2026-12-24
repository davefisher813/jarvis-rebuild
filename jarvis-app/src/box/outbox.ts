// WHAT HE SENT HIS AGENTS, UNTIL IT IS THERE (Dave, 23 December 2026: "I can't even send messages").
//
// His phone: words in the box, the arrow grey. The arrow was off while an earlier send was waiting, and that wait had no end, because the app's own
// connection gives a request no time limit. Now a tap always takes the words. They stand in the thread at once and in this list, which is on the phone, and the
// list does the sending: one at a time, in the order he sent them, each try with a time limit, and it goes on if he leaves the page or the app is closed.
//
// A try that ran out of time may still have landed. Before it is tried again the Room is read, so nothing is said twice.
import { agentHub, roomPostOnce, type RoomMessage, type RpcClient } from "../hub/hubClient";
import { dropFile, fileOf, newId, type BoxFile } from "./keep";
import { code, mark, serverId } from "./trace";
import type { FileStore } from "../files/FileStore";

export interface Outgoing {
  id: string; text: string; files: (BoxFile & { line?: string })[]; to: string | null; toName: string | null; at: number;
  state: "waiting" | "sending" | "sent" | "failed"; tries: number;
  /** How many pieces are already there, when the Room will not take the whole at once. */
  parts?: number;
  /** The message it became, until the Room draws it. */
  msg?: string;
  why?: string;
  /** Three seconds on and still not there: the line under it says so. The list keeps the time, so the page draws and runs no clock. */
  slow?: boolean;
}
// A try gets ten seconds. Then the Room is read for it by its id before anything is sent again.
export const TRY_MS = 10_000;
/** Past this the line under it says so. */
export const STILL_MS = 3_000;
const UPLOAD_MS = 90_000;
/** A message this old is not sent by itself any more: he is asked. */
const STALE_MS = 60 * 60_000;
export const ROOM_MAX = 4000;
/** A signed link lives a week: long enough for an assistant that checks in once a week. */
const LINK_S = 7 * 24 * 3600;

const KEY = "haigen.outbox.v1:";
let who: string | null = null;
let list: Outgoing[] = [];
const ears = new Set<() => void>();
export const hearOutbox = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
export const outbox = (): Outgoing[] => list;
const save = (next: Outgoing[]) => {
  list = next;
  try { if (who) { const keep = next.filter((o) => o.state !== "sent"); if (keep.length) localStorage.setItem(KEY + who, JSON.stringify(keep)); else localStorage.removeItem(KEY + who); } } catch { /* still in memory */ }
  ears.forEach((f) => f());
};
const patch = (id: string, p: Partial<Outgoing>) => save(list.map((o) => (o.id === id ? { ...o, ...p } : o)));

let line: { client: RpcClient; store: FileStore | null; onSent?: () => void } | null = null;
/** Who is signed in and what to send with. What was still waiting when the app closed goes on from here. */
export function openOutbox(owner: string | null, client: RpcClient | null, store: FileStore | null, onSent?: () => void): void {
  if (owner !== who) {
    who = owner;
    let kept: Outgoing[] = [];
    try { kept = owner ? JSON.parse(localStorage.getItem(KEY + owner) ?? "[]") as Outgoing[] : []; } catch { kept = []; }
    list = (Array.isArray(kept) ? kept : []).map((o) => ({ ...o, state: o.state === "failed" || Date.now() - o.at > STALE_MS ? "failed" : "waiting", slow: true }));
    ears.forEach((f) => f());
  }
  line = client ? { client, store, ...(onSent ? { onSent } : line?.onSent ? { onSent: line.onSent } : {}) } : null;
  void work();
}
if (typeof window !== "undefined") {
  window.addEventListener("online", () => void work());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void work(); });
}

export function post(m: { text: string; files: BoxFile[]; to: string | null; toName: string | null }): string {
  const id = newId();
  // Its trail (box/trace.ts): times and codes under this id, never a word of it.
  mark(id, "tap", { kind: "room" });
  save([...list, { id, ...m, at: Date.now(), state: "waiting", tries: 0 }]);
  mark(id, "local");
  watch(id);
  void work();
  return id;
}
const watch = (id: string) => setTimeout(() => { const o = list.find((x) => x.id === id); if (o && !o.slow && (o.state === "waiting" || o.state === "sending")) patch(id, { slow: true }); }, STILL_MS);
export function tryAgain(id: string): void { patch(id, { state: "waiting", tries: 0, why: undefined, slow: false }); watch(id); void work(); }
/** Taken out of the list: he is editing it again, or the Room draws it now. */
export function take(id: string): Outgoing | null {
  const o = list.find((x) => x.id === id) ?? null;
  if (o) { mark(id, o.state === "sent" ? "drawn" : "gone"); save(list.filter((x) => x.id !== id)); }
  return o;
}

const inTime = <T,>(p: Promise<T>, ms: number): Promise<T | null> => new Promise((done) => {
  const t = setTimeout(() => done(null), ms);
  p.then((v) => { clearTimeout(t); done(v); }, () => { clearTimeout(t); done(null); });
});
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/** Cut where he would: a blank line, a new line, a space, and only then anywhere. Nothing is dropped. */
export function pieces(text: string, max = ROOM_MAX - 40): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    const at = [head.lastIndexOf("\n\n"), head.lastIndexOf("\n"), head.lastIndexOf(" ")].find((n) => n > max * 0.5) ?? max;
    out.push(rest.slice(0, at)); rest = rest.slice(at).replace(/^\s+/, "");
  }
  return rest ? [...out, rest] : out;
}
export const partHead = (i: number, n: number) => `[Part ${i} of ${n}]`;

async function there(o: Outgoing, body: string): Promise<RoomMessage | null | "unknown"> {
  if (!line) return "unknown";
  const h = await inTime(agentHub(line.client), 8_000);
  if (!h?.ok) return "unknown";
  // Two minutes of grace: his phone's clock and the server's are not the same clock.
  return h.value.room.find((m) => m.from_kind === "user" && m.body.trim() === body.trim() && (m.to_connection ?? null) === o.to && Date.parse(m.at) >= o.at - 120_000
    && !list.some((x) => x.id !== o.id && x.msg === m.id)) ?? null;
}

/** One message to the Room from anywhere else in the app: under its own key, and whole. */
export async function postWhole(client: RpcClient, body: string, to: string | null, key: string): Promise<RoomMessage | null> {
  const r = await inTime(roomPostOnce(client, body, to, key), TRY_MS);
  if (r?.ok) return r.value;
  if (r?.code !== "INVALID_PAYLOAD" || body.length <= ROOM_MAX) return null;
  const cut = pieces(body);
  let last: RoomMessage | null = null;
  for (const [i, piece] of cut.entries()) {
    const p = await inTime(roomPostOnce(client, `${partHead(i + 1, cut.length)}\n${piece}`, to, `${key}:${i}`), TRY_MS);
    if (!p?.ok) return null;
    last = p.value;
  }
  return last;
}

type Try = { ok: true; id: string } | { ok: false; why: string; again: boolean };
async function put(o: Outgoing, body: string, key: string): Promise<Try> {
  if (o.tries > 1) {
    const was = await there(o, body);
    if (was === "unknown") return { ok: false, why: "UNAVAILABLE", again: true };
    if (was) return { ok: true, id: was.id };
  }
  const r = await inTime(roomPostOnce(line!.client, body, o.to, key), TRY_MS);
  if (!r) return { ok: false, why: "UNAVAILABLE", again: true };
  if (r.ok) return { ok: true, id: r.value.id };
  return { ok: false, why: r.code, again: r.code === "UNAVAILABLE" || r.code === "OFFLINE" };
}

async function deliver(id: string): Promise<Try> {
  let o = list.find((x) => x.id === id)!;
  for (const f of o.files) {
    if (f.line) continue;
    const file = await fileOf(f);
    if (!file || !line?.store) return { ok: false, why: "FILE_GONE", again: false };
    const up = await inTime(line.store.upload("room", file).then(async (s) => ({ s, url: await line!.store!.link(s.path, LINK_S) }), (e: unknown) => ({ bad: e instanceof Error ? e.message : "" })), UPLOAD_MS);
    if (!up || ("s" in up && !up.url)) return { ok: false, why: "UNAVAILABLE", again: true };
    if ("bad" in up) return { ok: false, why: up.bad || "UNAVAILABLE", again: false };
    const said = `${/^image\//.test(up.s.mime) ? "Picture" : "File"}: ${f.name}\n${up.url}`;
    o = list.find((x) => x.id === id)!;
    patch(id, { files: o.files.map((x) => (x.id === f.id ? { ...x, line: said } : x)) });
  }
  o = list.find((x) => x.id === id)!;
  const body = [o.text.trim(), ...o.files.map((f) => f.line!)].filter(Boolean).join("\n\n");
  if (!o.parts) {
    const whole = await put(o, body, o.id);
    if (whole.ok || body.length <= ROOM_MAX || whole.why !== "INVALID_PAYLOAD") return whole;
  }
  // The Room's database still stops at 4000 letters: it goes whole all the same, in order, and the thread draws it as one.
  const cut = pieces(body);
  let last: Try = { ok: false, why: "UNAVAILABLE", again: true };
  for (let i = o.parts ?? 0; i < cut.length; i++) {
    last = await put(list.find((x) => x.id === id)!, `${partHead(i + 1, cut.length)}\n${cut[i]}`, `${o.id}:${i}`);
    if (!last.ok) return last;
    patch(id, { parts: i + 1 });
  }
  return last;
}

let working = false;
async function work(): Promise<void> {
  if (working) return;
  working = true;
  try {
    for (;;) {
      const next = list.find((o) => o.state === "waiting");
      if (!next || !line || offline()) return;
      const owner = who;
      patch(next.id, { state: "sending", tries: next.tries + 1 });
      mark(next.id, "try");
      const r = await deliver(next.id).catch((): Try => ({ ok: false, why: "UNAVAILABLE", again: true }));
      if (who !== owner) return;
      if (r.ok) { next.files.forEach((f) => dropFile(f.id)); patch(next.id, { state: "sent", msg: r.id }); mark(next.id, "server", { msg: serverId(r.id) }); line?.onSent?.(); continue; }
      if (r.again && offline()) { patch(next.id, { state: "waiting" }); return; }
      // One more try by itself, then it is his to send again.
      patch(next.id, r.again && next.tries < 1 ? { state: "waiting" } : { state: "failed", why: r.why });
      if (!(r.again && next.tries < 1)) mark(next.id, "failed", { reason: code(r.why) });
    }
  } finally { working = false; }
}
/** For tests. */
export function forgetOutbox(): void { who = null; list = []; line = null; working = false; ears.clear(); }
