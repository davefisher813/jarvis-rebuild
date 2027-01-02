// THE STRESS BENCH (31 December 2026). It drives the app's real conversation over a store in memory and compares the RECORDS that are saved, before and after, with
// what each line should have saved. What the chat says back is never enough: "Saved" over a wrong day is a wrong write. Every name and number in it is made up.
import { newSitting } from "../turnMark";
// A closed app keeps nothing it only had in its head: the list of what he is sending is read from the phone again, and no card is half answered.
import { forgetSaying } from "../../box/saying";
import { forgetCards } from "../tools/useChatTools";
import { appendFileSync } from "node:fs";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { drawn, open, s, me, say, tap, thumb, wait, words, asked, at, reopen, aiIs, script, type Way } from "../battery.test.kit";
/** STRESS_OUT=<path>: what was said, what was saved and the verdict, one JSON object a line. */
export const OUT = process.env.STRESS_OUT;
export type Rec = { id: string; type: string; d: Record<string, any> };
const SKIP = /^chat_|setting|^profile$/;
let kept: any[] = [];
export async function snap(): Promise<Rec[]> {
  let all: any[]; try { all = await (net.base && net.mine() ? net.base.raw(me()) : (s.store as any).listForUser(me())); kept = all; } catch { all = kept; }
  return all.filter((i: any) => !SKIP.test(i.entityType)).map((i: any) => ({ id: i.id, type: i.entityType, d: structuredClone(i.data) }));
}
const NOISE = /^(source|clientId|updatedAt|createdAt|provenance|order|fromThread|seq|ts|lastEditedAt|history|log|events)$/;
export function brief(r: Rec): Record<string, unknown> {
  const o: Record<string, unknown> = { type: r.type };
  for (const [k, v] of Object.entries(r.d)) if (!NOISE.test(k) && v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)) o[k] = v;
  return o;
}
export interface Diff { added: Rec[]; changed: { was: Rec; now: Rec }[]; removed: Rec[] }
export function diff(a: Rec[], b: Rec[]): Diff {
  const A = new Map(a.map((r) => [r.id, r])), B = new Map(b.map((r) => [r.id, r]));
  return { added: b.filter((r) => !A.has(r.id)), removed: a.filter((r) => !B.has(r.id)),
    changed: b.filter((r) => A.has(r.id) && JSON.stringify(brief(A.get(r.id)!)) !== JSON.stringify(brief(r))).map((r) => ({ was: A.get(r.id)!, now: r })) };
}
export const nameOf = (r: Rec) => String(r.d.title ?? r.d.text ?? r.d.name ?? r.d.merchant ?? r.d.vendor ?? r.d.decision ?? r.d.phrase ?? "");
export async function paste(text: string, typed = ""): Promise<string> {
  const before = drawn().length, box = await screen.findByRole("textbox") as HTMLTextAreaElement;
  if (typed) { fireEvent.change(box, { target: { value: typed } }); box.setSelectionRange(typed.length, typed.length); }
  fireEvent.paste(box, { clipboardData: { getData: () => text, types: ["text/plain"], files: [], items: [] } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
  for (let w = 0; w < 4000 && drawn().length <= before; w += 20) await wait(20);
  await wait(80);
  return drawn().slice(before).map(words).join(" | ");
}
export const buttons = () => screen.queryAllByRole("button").map((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim());
export const record = (o: object) => { if (OUT) appendFileSync(OUT, JSON.stringify(o) + "\n"); };
export { drawn, open, s, me, say, tap, thumb, wait, words, asked, at, reopen, aiIs, script };
export type { Way };

// ---- A connection that can drop, and a second device over the same server. ----
import { InMemoryAdapter, Store, type QueuedOp } from "@core";
import { CachedAdapter } from "../../data/CachedAdapter";
import { tellFresh } from "../../data/store";
export const net = { mode: "ok" as "ok" | "down" | "lost" | "hang", after: Infinity, base: null as Flaky | null, mine: () => (s.store as any) && net.base!.has(me()), made: 0, only: /./ as RegExp };
const drop = () => { throw new TypeError("Failed to fetch"); };
class Flaky extends InMemoryAdapter {
  private async go<T>(write: boolean, type: string, f: () => Promise<T>): Promise<T> {
    if (write && net.only.test(type)) { if (net.made >= net.after && net.mode === "ok") net.mode = nextMode; net.made++; }
    if (net.mode === "hang") return new Promise<T>(() => {});
    if (net.mode === "down") return drop() as never;
    const r = await f();
    if (net.mode === "lost" && write && net.only.test(type)) { net.mode = "down"; drop(); }
    return r;
  }
  override create(...a: Parameters<InMemoryAdapter["create"]>) { this.own(a[0]); return this.go(true, a[1], () => super.create(...a)); }
  override apply(...a: Parameters<InMemoryAdapter["apply"]>) { return this.go(true, "?", async () => { const ok = await super.apply(...a); if (ok) this.wrote.set(a[1], Date.now()); return ok; }); }
  override del(...a: Parameters<InMemoryAdapter["del"]>) { return this.go(true, "?", () => super.del(...a)); }
  override listForUser(...a: Parameters<InMemoryAdapter["listForUser"]>) { return this.go(false, "", () => super.listForUser(...a)); }
  /** What the server holds, read past the broken connection. */
  raw(u: string) { return super.listForUser(u); }
  private owners = new Set<string>(); has(u: string) { return this.owners.has(u); } own(u: string) { this.owners.add(u); }
  /** The real server says when a row was last written by the clock (supabaseAdapter: updated_at), and the in-memory one by a counter. */
  private wrote = new Map<string, number>();
  override read(...a: Parameters<InMemoryAdapter["read"]>) { return this.go(false, "", async () => { const r = await super.read(...a); return r ? { ...r, serverTime: this.wrote.get(r.id) ?? 0 } : r; }); }
}
let nextMode: "down" | "hang" = "down";
export const cut = (after: number, mode: "down" | "hang", only = /^(task|event|money_tx|note)$/) => { net.made = 0; net.after = after; nextMode = mode; net.only = only; };
let queue: QueuedOp[] = [];
/** Built the way data/store.ts builds the real one: the phone's own copy of each list in front, and a queue that outlives the app. */
export function phone(): Store { let st: Store | null = null; st = new Store(new CachedAdapter(net.base!, tellFresh(() => st)), { load: () => structuredClone(queue), save: (q) => { queue = structuredClone(q); } }); return st; }
export function flaky(): Store { Object.assign(net, { mode: "ok", after: Infinity, made: 0, only: /./ }); queue = []; net.base = new Flaky(); return phone(); }
/** The app is killed and opened again: the same account and server, what the phone kept, a new Store, nothing in flight. */
export async function restart(way: Way): Promise<void> { net.mode = "ok"; net.after = Infinity; const keep = new Date(Date.now()); const pad = (n: number) => String(n).padStart(2, "0");
  cleanup(); newSitting(); forgetSaying(); forgetCards(); await open(way, { store: phone(), keep: true, seed: false, user: me(), when: `${keep.getFullYear()}-${pad(keep.getMonth() + 1)}-${pad(keep.getDate())}T${pad(keep.getHours())}:${pad(keep.getMinutes())}:${pad(keep.getSeconds())}` });
  await act(async () => { await s.store!.reconnect(); window.dispatchEvent(new Event("online")); }); await wait(1500); }
export const up = async () => { net.mode = "ok"; net.after = Infinity; await s.store!.reconnect(); s.store!.invalidateAll(); window.dispatchEvent(new Event("online")); };
/** The signal is back and the phone never said it had gone: no "online" event. */
export const upQuiet = async () => { net.mode = "ok"; net.after = Infinity; await s.store!.reconnect(); };
/** The same account on another device: its own Store over the same server. */
export const other = () => new Store(net.base!);
export async function elsewhere(type: string, name: RegExp, patch: object | null): Promise<void> {
  const o = other(), r = (await o.listForUser(me(), type)).find((i: any) => name.test(String(i.data.title ?? i.data.text)))!;
  if (patch) await o.update(me(), r.id, patch as never); else await o.delete(me(), r.id);
}
