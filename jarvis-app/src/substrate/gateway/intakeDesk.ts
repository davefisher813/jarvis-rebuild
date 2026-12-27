// THE INTAKE, READ AND ANSWERED (27 December 2026). Two halves. The reading: his rows from the database (0093), turned into what an assistant reads
// by the app's own rules, whole at check-in and short when it comes in by another door. The answers: several in one call, a pile as one thing, a
// receipt for each with the way to take it back, and never a dead end: a refusal says who has it, or what it is now, or what is missing.
//
// NOTHING HERE TOUCHES A RECORD OF HIS. An answer writes intake_finding and nothing else, which is the database's own rule and not this file's word.
//
// AN ANSWER IS CHECKED BEFORE IT IS WRITTEN. The database takes any revision it is given, so an answer for a task he has changed since was kept
// against the old one and the task handed out again, with nobody told. So the same rows are read once for the whole call and every answer is held
// against them. When they cannot be read, or not all of them were, the answers are written as they always were: the database still decides who
// holds what, and nothing is called gone because it was not seen.

import type { GatewayDeps, RpcResult } from "./handler";
import { INTAKE_SAID as SAID, LIMITS } from "./protocol";

/** His rows as the desk an answer is checked at (src/intake/build.ts makes it; the substrate imports none of the app). */
export interface IntakeDesk {
  of(key: string, rev: string):
    | { state: "open"; of: { key: string; rev: string; title: string }[]; pile?: unknown }
    | { state: "changed"; now: unknown }
    | { state: "held"; by: string; disposition: string; until: string | null }
    | { state: "gone" }
    | { state: "unseen" };
  standing(key: string): { rev: string; mine: boolean; by: string; disposition: string; title: string } | null;
}

const nowOf = (deps: GatewayDeps) => (deps.now?.() ?? new Date()).getTime();
const NOT_READ = { state: "unavailable", reason: "His day could not be read just now; this is not the same as nothing being there" };
export const isUnread = (intake: unknown) => (intake as { state?: unknown } | null)?.state === "unavailable";

/** The intake for one connection. Never throws and never fails its caller: what cannot be read is said as unavailable, never as empty. */
export async function readIntake(deps: GatewayDeps, owner: string, conn: string, form: "whole" | "short", after?: unknown): Promise<unknown> {
  const make = form === "short" ? deps.intakeEntry : deps.intake;
  if (!make) return { state: "unavailable", reason: "This server does not build the intake" };
  try {
    // What he took off his list himself is one small read of its own, beside the other: without it nobody could be told he had.
    const [r, left] = await Promise.all([deps.rpc("intake_rows", { p_owner: owner, p_connection: conn }), deps.leftAlone ? deps.leftAlone(owner, conn).catch(() => null) : null]);
    if (r.error) return NOT_READ;
    const off = left ? new Set(left) : null;
    return form === "short" ? deps.intakeEntry!(r.data, nowOf(deps), off) : deps.intake!(r.data, nowOf(deps), { ...(after === undefined ? {} : { after }), left: off });
  } catch { return NOT_READ; }
}

/** The short one, beside the call it rides on, and never longer than its time. */
export function readEntry(deps: GatewayDeps, owner: string, conn: string): Promise<unknown> {
  const read = readIntake(deps, owner, conn, "short");
  return deps.sleep ? Promise.race([read, deps.sleep(LIMITS.entryMs).then(() => ({ state: "unavailable", reason: "His day took too long to read just now; call intake for it" }))]) : read;
}

export interface Asked { key: string; rev: string; disposition: string; reason?: string; until?: string }
export interface Receipt {
  key: string;
  ok: boolean;
  /** Its own name; for a pile the names of what was in it, and how many. */
  title?: string;
  count?: number;
  /** What was answered. On a refusal because another assistant has it: what that one answered. */
  disposition?: string;
  said: string;
  /** What to do instead. On every refusal. */
  next?: string;
  held_by?: string;
  /** The finding, or the pile, as it is now. */
  now?: unknown;
  undo?: { method: "intake.undo"; params: { keys: string[] } };
}
/** `off`: he has not opened his day to this assistant, in the words that say where he does. */
export type Answered = { receipts: Receipt[] } | { off: string } | { unread: true };

const LATER_MS = 30 * 86_400_000;
/** What the database would refuse for its shape, in words that say what is missing. */
function missing(a: Asked, nowMs: number): Receipt | null {
  if ((a.disposition === "no_action" || a.disposition === "unavailable") && !a.reason?.trim()) return { key: a.key, ok: false, said: SAID.needsReason(a.disposition), next: SAID.needsReasonNext };
  if (a.disposition === "later") {
    const at = Date.parse(a.until ?? "");
    if (!(at > nowMs && at <= nowMs + LATER_MS)) return { key: a.key, ok: false, said: SAID.needsUntil, next: SAID.needsUntilNext };
  }
  return null;
}
/** Eight at a time: quick, and never a burst the database has to queue. */
async function inGroups<T, R>(all: readonly T[], run: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < all.length; i += 8) out.push(...await Promise.all(all.slice(i, i + 8).map(run)));
  return out;
}
type Wrote = { ok: true } | { ok: false; receipt: Omit<Receipt, "key" | "ok">; off?: true; lost?: true };
function readWrite(r: RpcResult): Wrote {
  const d = r.data as { ok?: unknown; error?: unknown; detail?: unknown; held_by?: unknown; disposition?: unknown } | null;
  if (r.error || !d) return { ok: false, lost: true, receipt: { said: SAID.notWritten, next: SAID.notWrittenNext } };
  if (d.ok === true) return { ok: true };
  if (typeof d.held_by === "string") return { ok: false, receipt: { said: SAID.held(d.held_by, String(d.disposition ?? "")), next: SAID.heldNext(null), held_by: d.held_by, disposition: String(d.disposition ?? "") } };
  if (d.error === "POLICY_NEVER") return { ok: false, off: true, receipt: { said: SAID.refused } };
  if (d.detail === "until") return { ok: false, receipt: { said: SAID.needsUntil, next: SAID.needsUntilNext } };
  return { ok: false, receipt: { said: SAID.refused, next: SAID.goneNext } };
}

/** One receipt for each answer, in the order asked. One that cannot be done never takes the others with it. */
export async function answerIntake(deps: GatewayDeps, owner: string, conn: string, asked: readonly Asked[]): Promise<Answered> {
  const nowMs = nowOf(deps), last = new Map(asked.map((a, i) => [a.key, i]));
  const receipts: (Receipt | null)[] = asked.map((a, i) => (last.get(a.key) !== i ? { key: a.key, ok: false, said: SAID.twice, next: SAID.twiceNext } : missing(a, nowMs)));
  if (receipts.every((r) => r !== null)) return { receipts: receipts as Receipt[] };

  let desk: IntakeDesk | null = null;
  if (deps.intakeDesk) {
    const rows = await deps.rpc("intake_rows", { p_owner: owner, p_connection: conn });
    const made = rows.error ? null : deps.intakeDesk(rows.data, nowMs);
    if (made && "off" in made) return { off: made.off };
    desk = made;
  }

  let room = LIMITS.intakeWrites;
  const jobs: { i: number; a: Asked; of: { key: string; rev: string; title?: string }[]; pile: boolean }[] = [];
  asked.forEach((a, i) => {
    if (receipts[i]) return;
    const pile = a.key.startsWith("pile:"), s = desk?.of(a.key, a.rev);
    if (pile && !s) { receipts[i] = { key: a.key, ok: false, said: SAID.notWritten, next: SAID.notWrittenNext }; return; }
    if (s?.state === "changed") { receipts[i] = { key: a.key, ok: false, said: SAID.changed, next: SAID.changedNext, now: s.now }; return; }
    if (s?.state === "held") { receipts[i] = { key: a.key, ok: false, said: SAID.held(s.by, s.disposition), next: SAID.heldNext(s.disposition === "looking" || s.disposition === "later" ? s.until : null), held_by: s.by, disposition: s.disposition }; return; }
    // Gone: there is nothing left to raise, to look at or to come back to. Saying it was dealt with still takes it off his list, if it stands there.
    if (s?.state === "gone" && (pile || a.disposition === "raised" || a.disposition === "looking" || a.disposition === "later")) {
      receipts[i] = { key: a.key, ok: false, said: pile ? SAID.pileGone : SAID.gone, next: SAID.goneNext };
      return;
    }
    const of = s?.state === "open" ? s.of : [{ key: a.key, rev: a.rev }];
    if (of.length > room) { receipts[i] = { key: a.key, ok: false, said: SAID.tooMany(LIMITS.intakeWrites), next: SAID.tooManyNext }; return; }
    room -= of.length;
    jobs.push({ i, a, of, pile });
  });

  const writes = jobs.flatMap((j) => j.of.map((f) => ({ j, f })));
  const wrote = await inGroups(writes, ({ j, f }) => deps.rpc("intake_answer", { p_owner: owner, p_connection: conn, p_key: f.key, p_rev: f.rev, p_disposition: j.a.disposition, p_reason: j.a.reason ?? null, p_until: j.a.until ?? null }).then(readWrite, () => readWrite({ data: null, error: { code: "network" } })));
  if (wrote.length && wrote.every((w) => !w.ok && w.off)) return { off: "" };
  // Nothing at all was written and nothing else was asked: that is a server that did not answer, and it is said as one, to be sent again whole.
  if (wrote.length && jobs.length === asked.length && wrote.every((w) => !w.ok && w.lost)) return { unread: true };
  jobs.forEach((j) => {
    const mine = writes.map((w, k) => ({ w, r: wrote[k]! })).filter((x) => x.w.j === j), good = mine.filter((x) => x.r.ok), bad = mine.find((x) => !x.r.ok)?.r;
    const title = j.pile ? j.of.slice(0, 5).map((f) => f.title).join(", ") : j.of[0]!.title;
    if (!good.length) { receipts[j.i] = { key: j.a.key, ok: false, ...(title ? { title } : {}), ...(bad as Extract<Wrote, { ok: false }>).receipt }; return; }
    receipts[j.i] = {
      key: j.a.key, ok: true, ...(title ? { title } : {}), ...(j.pile ? { count: good.length } : {}), disposition: j.a.disposition, said: SAID.done[j.a.disposition] ?? "",
      ...(bad && !bad.ok ? { next: `${SAID.someNot(mine.length - good.length)} ${bad.receipt.said}` } : {}),
      undo: { method: "intake.undo", params: { keys: good.map((x) => x.w.f.key) } },
    };
  });
  return { receipts: receipts as Receipt[] };
}

/** Takes answers of this assistant's own back. The finding is open again for everyone, and off his list if it was put on it. */
export async function undoIntake(deps: GatewayDeps, owner: string, conn: string, keys: readonly string[]): Promise<Answered> {
  if (!deps.intakeDesk) return { unread: true };
  const rows = await deps.rpc("intake_rows", { p_owner: owner, p_connection: conn });
  const desk = rows.error ? null : deps.intakeDesk(rows.data, nowOf(deps));
  if (!desk) return { unread: true };
  if ("off" in desk) return { off: desk.off };
  const receipts = await inGroups([...new Set(keys)], async (key): Promise<Receipt> => {
    const a = desk.standing(key), title = a?.title ? { title: a.title } : {};
    if (!a) return { key, ok: false, said: SAID.noAnswer, next: SAID.noAnswerNext };
    if (!a.mine) return { key, ok: false, ...title, said: SAID.notYours(a.by), next: SAID.notYoursNext, held_by: a.by, disposition: a.disposition };
    if (a.disposition === "unavailable") return { key, ok: true, ...title, said: SAID.already };
    // "Unavailable" is the one answer that holds nobody and stands on nobody's list: it is what taking one back is, with its reason said.
    const w = readWrite(await deps.rpc("intake_answer", { p_owner: owner, p_connection: conn, p_key: key, p_rev: a.rev, p_disposition: "unavailable", p_reason: "Taken back", p_until: null }).catch(() => ({ data: null, error: { code: "network" } })));
    return w.ok ? { key, ok: true, ...title, said: a.disposition === "raised" ? SAID.undoneRaised : SAID.undone } : { key, ok: false, ...title, ...w.receipt };
  });
  return { receipts };
}
