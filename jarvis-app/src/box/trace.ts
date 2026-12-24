// SEEN BEFORE HE SEES IT (Astra's 10/10 spec, item 05: "See failures before Dave does").
//
// Everything he sends leaves a trail under its own id: the tap, the write to this phone, each try on the network, the save on the server, the
// draw. A trail is times, a count and a code. It has no field a word of his could go in: not the message, not who it was for, not a file's
// name. A reason is a code or it is OTHER, an id is one opaque word or the mark is dropped, and what goes to the server is built field by
// field from numbers, so nothing else can ride along. The server keeps the same rule (0091, send_trace_put refuses any key it does not know).
//
// The last 200 are kept on this phone, per account. They go to the server when the app is open and online, at most once in 30 seconds, and
// the server's watch raises the flag (docs/catalog/SEND-TRACE.md). A database without 0091 is asked once and not again.
import type { RpcClient } from "../hub/hubClient";
import { newId } from "./keep";

export const STEPS = ["tap", "local", "shown", "try", "server", "drawn", "failed", "stuck", "gone"] as const;
/** tap: he sent it. local: it is written to this phone. shown: his words stand in the thread. try: a try on the network began. server: it is
 *  saved there. drawn: the Room draws it from its own read (a line to HAiGEN has no second draw: what was shown is what stays). failed: a try
 *  ended in a refusal or ran out of time. stuck: a minute on and neither saved nor failed. gone: taken back, or given back to him. */
export type Step = (typeof STEPS)[number];
/** room: to his agents. chat: to HAiGEN. live: the Room's live channel, from the drop until it is up again. */
export type Lane = "room" | "chat" | "live";

declare const aCode: unique symbol;
declare const anId: unique symbol;
/** A reason. Only `code` makes one, so a sentence cannot be passed where a reason goes. */
export type Code = string & { readonly [aCode]: true };
/** The server's id for what was saved. Only `serverId` makes one. */
export type ServerId = string & { readonly [anId]: true };
const CODE = /^[A-Z0-9_]{1,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The id a browser without randomUUID makes (keep.ts): the clock and a random number, in letters and digits.
const OWN = /^(?=[a-z0-9]*\d)[a-z0-9]{12,40}$/;
export const code = (x: unknown): Code => (typeof x === "string" && CODE.test(x) ? x : "OTHER") as Code;
export const serverId = (x: unknown): ServerId | undefined => (typeof x === "string" && UUID.test(x) ? (x as ServerId) : undefined);
const opaque = (x: unknown): x is string => typeof x === "string" && (UUID.test(x) || OWN.test(x));

export interface Trace {
  id: string; kind: Lane;
  /** The tap, on this phone's clock. It leaves the phone only as an age. */
  at: number;
  /** Milliseconds from the tap. */
  steps: Partial<Record<Step, number>>;
  tries: number;
  reason?: Code;
  msg?: ServerId;
  /** Where the time went: the tap to the phone's own write, the last try to the save, the AI's lane from the ask to its answer. */
  local?: number; network?: number; model?: number;
  /** Counts every change; `sent` is the count the server last took. */
  rev: number; sent: number;
}
export interface Extra { kind?: Lane; reason?: Code; msg?: ServerId }

const KEY = "haigen.trace.v1:";
export const KEEP = 200;
/** A minute, and the server's watch runs each minute: something stuck is flagged inside two. */
export const STUCK_MS = 60_000;
export const FLUSH_MS = 30_000;
export const SETTLE_MS = 2_000;
const PUT_MS = 10_000;
const PUT_ROWS = 50;
const DAY = 86_400_000;

let who: string | null = null;
let list: Trace[] = [];
let line: RpcClient | null = null;
/** The database has no send_trace_put: not asked again until the app is opened again. */
let missing = false;
let lastPut = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let putting = false;
let liveId: string | null = null;

export const traces = (): readonly Trace[] => list;
const ms = (x: unknown, max = 7 * DAY): number | undefined => (typeof x === "number" && Number.isFinite(x) ? Math.min(max, Math.max(0, Math.round(x))) : undefined);

/** A trail read back from the phone is rebuilt field by field, so what was stored can hold no more than what a mark can make. */
function clean(x: unknown): Trace | null {
  const v = x as Partial<Trace> | null;
  if (!v || !opaque(v.id) || (v.kind !== "room" && v.kind !== "chat" && v.kind !== "live") || ms(v.at, Number.MAX_SAFE_INTEGER) === undefined) return null;
  const steps: Trace["steps"] = { tap: 0 };
  for (const s of STEPS) { const n = ms((v.steps as Record<string, unknown> | undefined)?.[s]); if (n !== undefined && s !== "tap") steps[s] = n; }
  const t: Trace = { id: v.id, kind: v.kind, at: v.at as number, steps, tries: Math.min(1000, ms(v.tries) ?? 0), rev: ms(v.rev) ?? 1, sent: ms(v.sent) ?? 0 };
  if (typeof v.reason === "string") t.reason = code(v.reason);
  const m = serverId(v.msg); if (m) t.msg = m;
  for (const k of ["local", "network", "model"] as const) { const n = ms(v[k], DAY); if (n !== undefined) t[k] = n; }
  return t;
}

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
const write = () => { try { if (who) localStorage.setItem(KEY + who, JSON.stringify(list)); } catch { /* still in memory */ } };
let unkept = false;
/** Written once for all the marks of one moment (a tap is three of them), before the phone does anything else. */
function keep(): void {
  if (unkept) return;
  unkept = true;
  queueMicrotask(() => { unkept = false; write(); soon(); });
}

/** One step of one send. A mark for an id that was never tapped, or for an id that is not one opaque word, is dropped. */
export function mark(id: string, step: Step, extra: Extra = {}): void {
  if (!opaque(id) || !STEPS.includes(step)) return;
  // The types already refuse a sentence here. This is for a caller that got one past them.
  const reason = extra.reason === undefined ? undefined : code(extra.reason), msg = serverId(extra.msg);
  const now = Date.now();
  const t = list.find((x) => x.id === id);
  if (!t) {
    if (step !== "tap" || (extra.kind !== "room" && extra.kind !== "chat" && extra.kind !== "live")) return;
    list = [...list, { id, kind: extra.kind, at: now, steps: { tap: 0 }, tries: 0, rev: 1, sent: 0 }].slice(-KEEP);
    if (typeof window !== "undefined") setTimeout(look, STUCK_MS + 50);
    keep();
    return;
  }
  const s = t.steps, off = Math.max(0, Math.round(now - t.at));
  if (step === "tap" || (step === "gone" && s.server !== undefined)) return;
  if (step === "try") { t.tries = Math.min(1000, t.tries + 1); s.try = off; }
  else if (step === "failed") { s.failed = off; t.reason = reason ?? code(null); }
  else if (s[step] !== undefined) return;
  else s[step] = off;
  if (step === "local") t.local = off;
  if (step === "server") { if (s.try !== undefined) t.network = Math.max(0, off - s.try); if (msg) t.msg = msg; }
  if (step === "stuck" && reason && !t.reason) t.reason = reason;
  t.rev++;
  keep();
}
/** How long the AI's lane took for this line, where it was asked. */
export function modelTook(id: string | undefined, took: number): void {
  const t = id ? list.find((x) => x.id === id) : undefined, n = ms(took, DAY);
  if (!t || n === undefined) return;
  t.model = n; t.rev++;
  keep();
}

/** The Room's live channel dropped. One trail from the drop until it is up again, or until the Room is closed. */
export function liveDown(status: unknown): void {
  if (liveId) return;
  liveId = newId();
  mark(liveId, "tap", { kind: "live" });
  mark(liveId, "failed", { reason: code(status) });
}
export function liveUp(): void { if (liveId) mark(liveId, "server"); liveId = null; }
export function liveClosed(): void { if (liveId) mark(liveId, "gone"); liveId = null; }

// ---- reading them ----
/** The step that never happened: the phone's own write, a try on the network, the save. Null when it was saved. */
export function missingStep(t: Trace): "local" | "try" | "server" | "subscribe" | null {
  const s = t.steps;
  if (s.server !== undefined) return null;
  if (t.kind === "live") return "subscribe";
  return s.local === undefined ? "local" : s.try === undefined ? "try" : "server";
}
/** Sent, and a minute on neither saved nor failed nor taken back. */
export function stuckNow(all: readonly Trace[], now: number, after: number = STUCK_MS): Trace[] {
  return all.filter((t) => t.kind !== "live" && t.steps.server === undefined && t.steps.failed === undefined && t.steps.gone === undefined && now - t.at > after);
}
const p95 = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)]!;
};
export interface TraceSummary {
  total: number; saved: number; failed: number; stuck: number; open: number;
  /** The tap to the phone's own write, to his words standing in the thread, and to the save, in milliseconds. */
  localP95: number | null; shownP95: number | null; serverP95: number | null;
  lastFailure: { code: Code; step: NonNullable<ReturnType<typeof missingStep>> } | null;
}
export function summary(all: readonly Trace[], now: number = Date.now()): TraceSummary {
  const sends = all.filter((t) => t.kind !== "live");
  const saved = sends.filter((t) => t.steps.server !== undefined);
  const failed = sends.filter((t) => t.steps.failed !== undefined && t.steps.server === undefined);
  const stuck = stuckNow(sends, now);
  const last = [...failed].sort((a, b) => (b.at + b.steps.failed!) - (a.at + a.steps.failed!))[0];
  return {
    total: sends.length, saved: saved.length, failed: failed.length, stuck: stuck.length,
    open: sends.filter((t) => t.steps.server === undefined && t.steps.failed === undefined && t.steps.gone === undefined).length - stuck.length,
    localP95: p95(sends.flatMap((t) => (t.steps.local === undefined ? [] : [t.steps.local]))),
    shownP95: p95(sends.flatMap((t) => (t.steps.shown === undefined ? [] : [t.steps.shown]))),
    serverP95: p95(saved.map((t) => t.steps.server!)),
    lastFailure: last ? { code: last.reason ?? code(null), step: missingStep(last) ?? "server" } : null,
  };
}

// ---- telling the server ----
type Wire = { id: string; kind: Lane; age: number; steps: Partial<Record<Step, number>>; tries: number; reason?: string; msg?: string; local?: number; network?: number; model?: number };
/** What leaves the phone for one trail. Numbers, a code and ids; built here and nowhere else. */
export function wire(t: Trace, now: number): Wire {
  const steps: Wire["steps"] = {};
  for (const s of STEPS) if (t.steps[s] !== undefined) steps[s] = t.steps[s]!;
  return {
    id: t.id, kind: t.kind, age: Math.min(7 * DAY, Math.max(0, Math.round(now - t.at))), steps, tries: t.tries,
    ...(t.reason ? { reason: code(t.reason) } : {}), ...(t.msg && serverId(t.msg) ? { msg: t.msg } : {}),
    ...(t.local !== undefined ? { local: t.local } : {}), ...(t.network !== undefined ? { network: t.network } : {}), ...(t.model !== undefined ? { model: t.model } : {}),
  };
}

/** A minute on and still not there: the trail says so itself, with the one cause the phone knows. */
function look(): void {
  for (const t of stuckNow(list, Date.now())) if (t.steps.stuck === undefined) mark(t.id, "stuck", offline() ? { reason: code("OFFLINE") } : {});
}
// A drop that is still a drop is said again with each report, so the server can tell a channel still down from a phone that has gone.
const due = () => liveId !== null || list.some((t) => t.rev > t.sent && Date.now() - t.at < 7 * DAY);
function soon(): void {
  if (timer || putting || !line || !who || missing || typeof window === "undefined" || !due()) return;
  // A beat after the tap, so the report never races the send it is about, and a quick send goes up whole in one call.
  timer = setTimeout(() => { timer = null; void flush(); }, Math.max(SETTLE_MS, lastPut + FLUSH_MS - Date.now()));
}
const inTime = <T,>(p: PromiseLike<T>, limit: number): Promise<T | null> => new Promise((done) => {
  const t = setTimeout(() => done(null), limit);
  Promise.resolve(p).then((v) => { clearTimeout(t); done(v); }, () => { clearTimeout(t); done(null); });
});

/** Send what changed. Nothing is said about it in the app: a report that does not go is tried again with the next one. */
export async function flush(): Promise<void> {
  if (putting || !line || !who || missing || offline() || hidden()) return;
  putting = true;
  try {
    look();
    const down = liveId ? list.find((t) => t.id === liveId) : undefined;
    if (down) down.rev++;
    const now = Date.now(), owner = who, client = line;
    const rows = list.filter((t) => t.rev > t.sent && now - t.at < 7 * DAY).slice(0, PUT_ROWS);
    if (!rows.length) return;
    const took = rows.map((t) => [t, t.rev] as const);
    lastPut = now;
    const r = await inTime(client.rpc("send_trace_put", { p_rows: rows.map((t) => wire(t, now)) }), PUT_MS);
    if (who !== owner || !r) return;
    const e = r.error as { code?: unknown } | null;
    if (e?.code === "PGRST202" || e?.code === "42883") { missing = true; return; }
    const refusal = (r.data as { error?: unknown } | null)?.error;
    // Refused as a whole for its shape: sending the same rows again would be refused again.
    if (e || (refusal && refusal !== "INVALID_PAYLOAD")) return;
    for (const [t, rev] of took) t.sent = rev;
    write();
  } finally { putting = false; soon(); }
}

/** Who is signed in and what to report with. */
export function openTrace(owner: string | null, client: RpcClient | null): void {
  if (owner !== who) {
    if (unkept) write();
    who = owner; liveId = null;
    let kept: unknown = [];
    try { kept = owner ? JSON.parse(localStorage.getItem(KEY + owner) ?? "[]") : []; } catch { kept = []; }
    list = (Array.isArray(kept) ? kept : []).map(clean).filter((t): t is Trace => !!t).slice(-KEEP);
  }
  line = client;
  soon();
}
if (typeof window !== "undefined") {
  window.addEventListener("online", soon);
  document.addEventListener("visibilitychange", () => { if (!hidden()) soon(); });
}
/** For tests. */
export function forgetTrace(): void { if (unkept) write(); who = null; list = []; line = null; missing = false; lastPut = 0; putting = false; liveId = null; if (timer) clearTimeout(timer); timer = null; }
