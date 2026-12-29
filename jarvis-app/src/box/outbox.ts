// WHAT HE SENT HIS AGENTS, UNTIL IT IS THERE (Dave, 23 December 2026: "I can't even send messages").
//
// His phone: words in the box, the arrow grey. The arrow was off while an earlier send was waiting, and that wait had no end, because the app's own
// connection gives a request no time limit. Now a tap always takes the words. They stand in the thread at once and in this list, which is on the phone, and the
// list does the sending: one at a time, in the order he sent them, each try with a time limit, and it goes on if he leaves the page or the app is closed.
//
// IT RIDES OUT A BAD MINUTE (24 December 2026, 8:39 PM, his phone: "This page is still extremely buggy." "Uploads don't upload."). The server stopped answering
// for seven minutes. His message had landed; the answer to it was lost. The list tried twice in eighteen seconds, read the Room to be sure, got no answer to
// that either, and handed the words back as Not Sent, under a new id, so his next tap posted them a second time. So:
//  - A try that ran out of time is made again under the same key, which the Room holds once however often it is sent (0090). Nothing has to be read first.
//  - It goes on by itself, a little longer apart each time, for TEN MINUTES, and at once when the phone or the Room comes back. Only then is it his.
//  - The picture and the message are two steps. What is up is up: a later try starts from there.
//  - What comes back to the box keeps its id. Sent again as it is, it is the same message.
//
// AN EDIT AND A TAKING BACK GO THE SAME WAY (27 December 2026). The Room's record is append-only, so his edit of a message there is a NEW
// message that says it corrects the first (purpose `correction`, in reply to it), and taking one back is a `cancellation`. Each waits here
// until his Undo has left the screen (`hold`), so Undo truly un-sends: it takes the entry out of this list before anything was posted.
// One that cannot be posted is his to try again, and the line stands as it was until it is (hub/roomEdits.ts draws that).
import { agentHub, roomPostKeyed, roomPostOnce, roomSay, type RoomMessage, type RpcClient } from "../hub/hubClient";
import { retireOperation } from "../shared/toast";
import { BoxStorageError, dropFile, fileOf, newId, type BoxFile } from "./keep";
import { code, mark, serverId } from "./trace";
import { UploadError, type FileStore } from "../files/FileStore";

export interface Outgoing {
  id: string; text: string; files: BoxFile[]; to: string | null; toName: string | null; /** The named agent, on a connection several share. */ seat?: string | null; at: number;
  state: "waiting" | "sending" | "sent" | "failed"; tries: number;
  /** How many pieces are already there, when the Room will not take the whole at once. */
  parts?: number;
  /** The message it became, until the Room draws it. */
  msg?: string;
  why?: string;
  /** When the next try is due, after one that did not get through. */
  next?: number;
  /** His last tap on it (the send, or Try Again): the ten minutes run from here. */
  since?: number;
  /** Three seconds on and still not there: the line under it says so. The list keeps the time, so the page draws and runs no clock. */
  slow?: boolean;
  /** Not a message of its own: his correction of, or his taking back of, one the Room already holds. Never drawn as a line. */
  about?: { id: string; purpose: "correction" | "cancellation" };
  /** Not before this: his Undo is still on the screen. */
  hold?: number;
}
/** How long an edit or a taking back waits before it is posted: his Undo's own time on the screen, and a moment more. */
// Undo's time on the screen (shared/toast.ts UNDO_TOAST_MS) and half a second. Written out, not read from that module as this one loads:
// a page under test that stands in for the toast module would stop every file that sends. box/outbox.about.test.ts holds the two together.
export const HOLD_MS = 8_500;
/** One try. */
export const TRY_MS = 10_000;
/** Past this the line under it says so. */
export const STILL_MS = 3_000;
/** The waits between tries; the last one repeats. */
export const WAITS = [1_000, 2_000, 4_000, 8_000, 15_000];
/** How long it goes on by itself. */
export const GIVE_UP_MS = 10 * 60_000;
const UPLOAD_MS = 90_000;
/** A message this old is not sent by itself any more: he is asked. */
const STALE_MS = 60 * 60_000;
export const ROOM_MAX = 4000;
/** A signed link lives a week: long enough for an assistant that checks in once a week. */
export const LINK_S = 7 * 24 * 3600;

const KEY = "haigen.outbox.v1:";
let who: string | null = null;
let list: Outgoing[] = [];
const ears = new Set<() => void>();
export const hearOutbox = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
export const outbox = (): Outgoing[] => list;
const save = (next: Outgoing[], required = false) => {
  try { if (who) { const keep = next.filter((o) => o.state !== "sent"); if (keep.length) localStorage.setItem(KEY + who, JSON.stringify(keep)); else localStorage.removeItem(KEY + who); } } catch { if (required) throw new BoxStorageError(); }
  list = next;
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
    list = (Array.isArray(kept) ? kept : []).map((o) => ({ ...o, next: undefined, since: Date.now(), state: o.state === "failed" || Date.now() - o.at > STALE_MS ? "failed" : "waiting", slow: true }));
    ears.forEach((f) => f());
  }
  line = client ? { client, store, ...(onSent ? { onSent } : line?.onSent ? { onSent: line.onSent } : {}) } : null;
  void work();
}
if (typeof window !== "undefined") {
  window.addEventListener("online", () => tryNow());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tryNow(); });
}
/** The phone is back, or the Room has just answered: what was waiting for its next try goes now. */
export function tryNow(): void {
  if (list.some((o) => o.state === "waiting" && o.next)) save(list.map((o) => (o.state === "waiting" && o.next ? { ...o, next: undefined } : o)));
  void work();
}

/** `again`: the id of a send that came back to the box and is sent again as it was. */
export function post(m: { text: string; files: BoxFile[]; to: string | null; toName: string | null; seat?: string | null }, again?: string): string {
  const id = again && !list.some((o) => o.id === again) ? again : newId();
  // Its trail (box/trace.ts): times and codes under this id, never a word of it.
  mark(id, "tap", { kind: "room" });
  save([...list, { id, ...m, at: Date.now(), since: Date.now(), state: "waiting", tries: 0 }], true);
  mark(id, "local");
  watch(id);
  void work();
  return id;
}
const watch = (id: string) => setTimeout(() => { const o = list.find((x) => x.id === id); if (o && !o.slow && (o.state === "waiting" || o.state === "sending")) patch(id, { slow: true }); }, STILL_MS);
/** His edit of a message the Room holds, or his taking it back. It waits out his Undo, then goes as every send does. A newer one about the
 *  same message replaces one still waiting. `text` is what his assistants are sent: the corrected words, or the words that say it is taken back. */
export function postAbout(m: { about: string; purpose: "correction" | "cancellation"; text: string; to: string | null; toName: string | null; seat?: string | null }, hold = HOLD_MS): string {
  const id = newId();
  mark(id, "tap", { kind: "room" });
  save([...list.filter((o) => !(o.about?.id === m.about && o.state !== "sending" && o.state !== "sent")),
    { id, text: m.text, files: [], to: m.to, toName: m.toName, ...(m.seat && m.to ? { seat: m.seat } : {}), at: Date.now(), since: Date.now(), state: "waiting", tries: 0, about: { id: m.about, purpose: m.purpose }, hold: Date.now() + hold }]);
  mark(id, "local");
  void work();
  return id;
}
/** His Undo: taken out before it was posted. False when it has already gone, and then it cannot be un-sent. */
export function unsend(id: string): boolean {
  const o = list.find((x) => x.id === id);
  if (!o || o.state !== "waiting" || o.tries > 0) return false;
  mark(id, "gone");
  save(list.filter((x) => x.id !== id));
  return true;
}
export function tryAgain(id: string): void { patch(id, { state: "waiting", tries: 0, why: undefined, slow: false, next: undefined, since: Date.now() }); watch(id); void work(); }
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

/** The message as the Room holds it, once everything in it is up. */
const wholeOf = (o: Outgoing): string | null => (o.files.every((f) => f.line) ? [o.text.trim(), ...o.files.map((f) => f.line!)].filter(Boolean).join("\n\n") : null);
/** THE ROOM HAS IT ALREADY, though the answer to the send was lost: the Room's own copy is drawn and this one is not, or he sees it twice until the next try is
 *  answered. Each of the Room's messages stands for one send, so the same words sent twice on purpose are still two. One that failed is never hidden: it is his. */
export function heldAlready(list: readonly Outgoing[], room: readonly RoomMessage[]): Set<string> {
  const taken = new Set(list.flatMap((o) => (o.msg ? [o.msg] : []))), out = new Set<string>();
  for (const o of list) {
    const body = o.msg || !o.slow || !o.tries || o.parts || o.about || o.state === "failed" ? null : wholeOf(o);
    const m = body && room.find((x) => x.from_kind === "user" && !taken.has(x.id) && x.body.trim() === body && (x.to_connection ?? null) === o.to && Date.parse(x.at) >= o.at - 5_000);
    if (m) { taken.add(m.id); out.add(o.id); }
  }
  return out;
}

async function there(o: Outgoing, body: string): Promise<RoomMessage | null | "unknown"> {
  if (!line) return "unknown";
  const h = await inTime(agentHub(line.client), 8_000);
  if (!h?.ok) return "unknown";
  // Two minutes of grace: his phone's clock and the server's are not the same clock.
  return h.value.room.find((m) => m.from_kind === "user" && m.body.trim() === body.trim() && (m.to_connection ?? null) === o.to && Date.parse(m.at) >= o.at - 120_000
    && !list.some((x) => x.id !== o.id && x.msg === m.id)) ?? null;
}

/** One message to the Room from anywhere else in the app: under its own key, and whole. */
export async function postWhole(client: RpcClient, body: string, to: string | null, key: string, seat: string | null = null): Promise<RoomMessage | null> {
  // A delayed, missing or refused seat must never widen the audience.
  if (seat && !to) return null;
  const said = seat && to ? await inTime(roomSay(client, { body, to, key, seat }), TRY_MS) : null;
  if (said?.ok) return said.value;
  if (seat && to) {
    if (said?.code !== "INVALID_PAYLOAD" || body.length <= ROOM_MAX) return null;
    const chunks = pieces(body);
    let sent: RoomMessage | null = null;
    for (const [i, piece] of chunks.entries()) {
      const part = await inTime(roomSay(client, { body: `${partHead(i + 1, chunks.length)}\n${piece}`, to, key: `${key}:${i}`, seat }), TRY_MS);
      if (!part?.ok) return null;
      sent = part.value;
    }
    return sent;
  }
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

/** A file of his as a message says it: what it is, and a link that opens it. */
export const fileLine = (f: { name: string; mime: string }, url: string): string => `${/^image\//.test(f.mime) ? "Picture" : "File"}: ${f.name}\n${url}`;

type Try = { ok: true; id: string } | { ok: false; why: string; again: boolean };
async function put(o: Outgoing, body: string, key: string): Promise<Try> {
  // A correction or a cancellation goes by the one post that can say what it is about, or not at all: as a plain post it would be a second message.
  if (o.about) {
    const r = await inTime(roomSay(line!.client, { body, to: o.to, key, seat: o.seat ?? null, purpose: o.about.purpose, replyTo: o.about.id }), TRY_MS);
    if (!r) return { ok: false, why: "UNAVAILABLE", again: true };
    return r.ok ? { ok: true, id: r.value.id } : { ok: false, why: r.code, again: AGAIN.has(r.code) };
  }
  // Only a Room without 0090, which cannot tell a second try from a second message, has to be read first.
  if (o.tries > 1 && !roomPostKeyed()) {
    const was = await there(o, body);
    if (was === "unknown") return { ok: false, why: "UNAVAILABLE", again: true };
    if (was) return { ok: true, id: was.id };
  }
  // To a named agent: the one post that can carry a name. A name the server will not take is his to pick again, never sent to someone else.
  const r = await inTime(o.seat && o.to ? roomSay(line!.client, { body, to: o.to, key, seat: o.seat }) : roomPostOnce(line!.client, body, o.to, key), TRY_MS);
  if (!r) return { ok: false, why: "UNAVAILABLE", again: true };
  if (r.ok) return { ok: true, id: r.value.id };
  // A server that cannot be told a name at all (no 0107): it goes to that agent's connection, which every seat on it reads, with the name
  // leading his words so the one it is for knows. Under the same key, so a second try is the same message.
  if (o.seat && r.code === "MODULE_UNAVAILABLE") {
    const plain = await inTime(roomPostOnce(line!.client, named(o.seat, body), o.to, key), TRY_MS);
    if (!plain) return { ok: false, why: "UNAVAILABLE", again: true };
    return plain.ok ? { ok: true, id: plain.value.id } : { ok: false, why: plain.code, again: AGAIN.has(plain.code) };
  }
  // The server takes names and has none like this one now (no door, and silent for a week): his to pick again, never sent to another.
  if (o.seat && r.code === "NOT_FOUND") return { ok: false, why: "SEAT_GONE", again: false };
  return { ok: false, why: r.code, again: AGAIN.has(r.code) };
}
/** His words with the agent's name leading them, for a server that cannot carry the name beside them. Never doubled. */
export const named = (seat: string, body: string): string => (body.toLowerCase().startsWith("@" + seat.toLowerCase()) ? body : `@${seat} ${body}`);
/** The answers that mean "not now". A sign-in that is being renewed is one of them. */
const AGAIN = new Set(["UNAVAILABLE", "OFFLINE", "AUTH_REQUIRED"]);

async function deliver(id: string): Promise<Try> {
  let o = list.find((x) => x.id === id)!;
  // Signed out in the middle of it: nothing more of his goes anywhere, and never through the next person's sign-in.
  const from = line, mine = who, left = () => who !== mine;
  for (const f of o.files) {
    if (f.line) continue;
    if (left()) return { ok: false, why: "UNAVAILABLE", again: true };
    const store = from?.store;
    if (!store) return { ok: false, why: "UNAVAILABLE", again: true }; // the app is still opening
    const keep = (p: Partial<BoxFile>) => { const at = list.find((x) => x.id === id); if (at) patch(id, { files: at.files.map((x) => (x.id === f.id ? { ...x, ...p } : x)) }); };
    let path = f.path, mime = f.mime;
    if (!path) {
      const file = await fileOf(f);
      if (!file) return { ok: false, why: "FILE_GONE", again: false };
      // Every try of one picture goes to one place, so a try whose answer was lost leaves no second copy.
      const up = await inTime(store.upload("room", file, { uniq: f.id.slice(0, 8) }).then((s) => ({ s }), (e: unknown) => ({ again: e instanceof UploadError && e.again })), UPLOAD_MS);
      if (!up) return { ok: false, why: "UNAVAILABLE", again: true };
      if ("again" in up) return { ok: false, why: up.again ? "UNAVAILABLE" : "FILE_REFUSED", again: up.again };
      path = up.s.path; mime = up.s.mime;
      keep({ path, mime });
    }
    const url = await inTime(store.link(path, LINK_S), TRY_MS);
    if (!url) return { ok: false, why: "UNAVAILABLE", again: true };
    keep({ line: fileLine({ name: f.name, mime }, url) });
  }
  if (left()) return { ok: false, why: "UNAVAILABLE", again: true };
  o = list.find((x) => x.id === id)!;
  const body = wholeOf(o)!;
  if (o.about) return put(o, body, o.id);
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
let alarm: ReturnType<typeof setTimeout> | null = null;
/** One at a time, in the order he sent them. One that is waiting for its next try does not hold up the one behind it. */
async function work(): Promise<void> {
  if (working) return;
  working = true;
  if (alarm) { clearTimeout(alarm); alarm = null; }
  try {
    for (;;) {
      if (!line || offline()) return;
      const due = (o: Outgoing) => Math.max(o.next ?? 0, o.hold ?? 0);
      const waiting = list.filter((o) => o.state === "waiting"), next = waiting.find((o) => due(o) <= Date.now());
      if (!next) {
        if (waiting.length) alarm = setTimeout(() => { alarm = null; void work(); }, Math.max(50, Math.min(...waiting.map(due)) - Date.now()));
        return;
      }
      const owner = who, tries = next.tries + 1;
      patch(next.id, { state: "sending", tries, next: undefined });
      mark(next.id, "try");
      // It is going now: its Undo leaves the screen with it, and "undo that" said in words finds nothing to claim it undid.
      if (next.about) retireOperation(next.id);
      const r = await deliver(next.id).catch((): Try => ({ ok: false, why: "UNAVAILABLE", again: true }));
      if (who !== owner) return;
      if (r.ok) { next.files.forEach((f) => dropFile(f.id)); patch(next.id, { state: "sent", msg: r.id }); mark(next.id, "server", { msg: serverId(r.id) }); line?.onSent?.(); tryOthers(); continue; }
      if (r.again && offline()) { patch(next.id, { state: "waiting" }); return; }
      if (r.again && Date.now() - (next.since ?? next.at) < GIVE_UP_MS) {
        patch(next.id, { state: "waiting", slow: true, next: Date.now() + WAITS[Math.min(tries, WAITS.length) - 1]! });
        continue;
      }
      patch(next.id, { state: "failed", why: r.why });
      mark(next.id, "failed", { reason: code(r.why) });
    }
  } finally { working = false; }
}
/** One got through, so the server is well: the others do not sit out their wait. */
const tryOthers = () => { if (list.some((o) => o.next)) save(list.map((o) => ({ ...o, next: undefined }))); };
/** For tests. */
export function forgetOutbox(): void { who = null; list = []; line = null; working = false; ears.clear(); if (alarm) clearTimeout(alarm); alarm = null; }
