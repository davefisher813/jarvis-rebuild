// LAW: THE FREEDOM MODEL IS A HOLD (Dave's order, 2026-12-07, steps 2 and 4).
//
// The table below IS the model. A change to freedom.ts that moves any cell
// fails here, and the change to this table is the decision, made in review.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { RECORD } from "../record";
import type { AI, RecordData } from "../record/types";
import { CEILINGS, FREEDOM_RULINGS, decide } from "./freedom";
import { executor, registry, rosterHash } from "./executor";
import { GENESIS, lineHash, memoryLog, type LogLine } from "./log";
import { ACTION_CLASSES, type ActionClass, type Freedom, type Outcome, type ToolSpec } from "./types";
import { replay } from "../gate/replay";

const ai = (id: string, freedom: Freedom | null): AI => ({
  id, name: id, aliases: [], freedom, freedomRuling: freedom ? "test.ruling" : null, evidence: [],
});
const ROSTER: AI[] = [ai("never-ai", "never"), ai("ask-ai", "ask"), ai("free-ai", "free"), ai("unset-ai", null)];
const REC: RecordData = { entries: [], people: [], ais: ROSTER };

describe("LAW: the freedom table", () => {
  const TABLE: Record<string, Record<ActionClass, Outcome>> = {
    "never-ai": { read: "refused", write: "refused", draft: "refused", send: "refused", delete: "refused" },
    "unset-ai": { read: "refused", write: "refused", draft: "refused", send: "refused", delete: "refused" },
    "ask-ai": { read: "ran", write: "proposed", draft: "proposed", send: "proposed", delete: "proposed" },
    "free-ai": { read: "ran", write: "ran", draft: "ran", send: "proposed", delete: "proposed" },
  };
  for (const [id, row] of Object.entries(TABLE)) {
    for (const cls of ACTION_CLASSES) {
      it(`${id} on a ${cls}: ${row[cls]}`, () => expect(decide(id, cls, REC).outcome).toBe(row[cls]));
    }
  }
  it("an AI that is not in the Record is refused everything", () => {
    for (const cls of ACTION_CLASSES) expect(decide("someone-else", cls, REC).outcome).toBe("refused");
  });
  it("every class has a ceiling", () => {
    expect(Object.keys(CEILINGS).sort()).toEqual([...ACTION_CLASSES].sort());
  });
  it("a ceiling the builder set pending Dave's word is the tighter choice", () => {
    for (const [cls, c] of Object.entries(CEILINGS)) {
      if (c.basis.kind === "default-pending-ruling") expect(c.max, cls).not.toBe("free");
    }
  });
  it("every ruling the model stands on is a settled entry in the Record", () => {
    const ids = [...Object.values(FREEDOM_RULINGS), ...Object.values(CEILINGS).flatMap((c) => (c.basis.kind === "ruling" ? [c.basis.entry] : []))];
    const missing = [...new Set(ids)].filter((id) => RECORD.entries.find((e) => e.id === id)?.standing !== "settled");
    expect(missing).toEqual([]);
  });
  it("the real AIs, unset by Dave, can do nothing yet", () => {
    for (const a of RECORD.ais.filter((x) => x.freedom === null)) {
      for (const cls of ACTION_CLASSES) expect(decide(a.id, cls, RECORD).outcome).toBe("refused");
    }
  });
});

// ── the executor ──

function harness(rec: RecordData = REC) {
  const effects: string[] = [];
  const tool = (name: string, cls: ActionClass): ToolSpec<{ text: string }, string> => ({
    name, class: cls, says: `${name} it`,
    validate: (i) => (typeof (i as { text?: unknown })?.text === "string" ? { ok: true, value: { text: (i as { text: string }).text } } : { ok: false, error: "text is required" }),
    run: async (i) => { effects.push(`${name}:${i.text}`); return "done"; },
  });
  const tools = registry([tool("look", "read"), tool("add_task", "write"), tool("send_mail", "send")]);
  const log = memoryLog();
  let t = 0;
  const x = executor({ tools, record: () => rec, log, now: () => `2026-12-08T00:00:${String(t++).padStart(2, "0")}Z` });
  return { x, log, tools, effects };
}

describe("LAW: only the executor acts, and only as the law allows", () => {
  it("Never: the tool's effect does not happen, and the call is logged", async () => {
    const h = harness();
    const r = await h.x.call("never-ai", "add_task", { text: "Call Marco" });
    expect(r.outcome).toBe("refused");
    expect(h.effects).toEqual([]);
    expect(h.log.lines()).toHaveLength(1);
  });
  it("Ask me: a write waits; the tap with the hash shown runs it once", async () => {
    const h = harness();
    const r = await h.x.call("ask-ai", "add_task", { text: "Call Marco" });
    if (r.outcome !== "proposed") throw new Error(r.outcome);
    expect(h.effects).toEqual([]);
    expect((await h.x.approve(r.call, "not-the-hash")).outcome).toBe("refused");
    expect(h.effects).toEqual([]);
    expect((await h.x.approve(r.call, r.proposal.contentHash)).outcome).toBe("ran");
    expect((await h.x.approve(r.call, r.proposal.contentHash)).outcome).toBe("refused");
    expect(h.effects).toEqual(["add_task:Call Marco"]);
  });
  it("a dismissed proposal can never run", async () => {
    const h = harness();
    const r = await h.x.call("ask-ai", "add_task", { text: "x" });
    if (r.outcome !== "proposed") throw new Error(r.outcome);
    h.x.dismiss(r.call);
    expect((await h.x.approve(r.call, r.proposal.contentHash)).outcome).toBe("refused");
    expect(h.effects).toEqual([]);
  });
  it("a setting lowered to Never after the card was drawn wins at the tap", async () => {
    const rec: RecordData = { ...REC, ais: ROSTER.map((a) => ({ ...a })) };
    const h = harness(rec);
    const r = await h.x.call("ask-ai", "add_task", { text: "x" });
    if (r.outcome !== "proposed") throw new Error(r.outcome);
    rec.ais.find((a) => a.id === "ask-ai")!.freedom = "never";
    expect((await h.x.approve(r.call, r.proposal.contentHash)).outcome).toBe("refused");
    expect(h.effects).toEqual([]);
  });
  it("You're free still cannot send without the tap", async () => {
    const h = harness();
    expect((await h.x.call("free-ai", "send_mail", { text: "hi" })).outcome).toBe("proposed");
    expect(h.effects).toEqual([]);
  });
  it("a tool not on the registry, or a bad input, is refused and logged", async () => {
    const h = harness();
    expect((await h.x.call("free-ai", "run_query", { text: "drop table" })).outcome).toBe("refused");
    expect((await h.x.call("free-ai", "add_task", { nope: 1 })).outcome).toBe("refused");
    expect(h.effects).toEqual([]);
    expect(h.log.lines()).toHaveLength(2);
  });
  it("nothing in the package calls a tool's run() except the executor", () => {
    const root = resolve(__dirname, "..");
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => {
      const p = join(d, n);
      if (n === "node_modules") return [];
      return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(n) && !/\.test\.ts$/.test(n) ? [p] : [];
    });
    const callers = walk(root).filter((f) => /\.run\(/.test(readFileSync(f, "utf8"))).map((f) => relative(root, f));
    expect(callers).toEqual(["laws/executor.ts"]);
  });
});

// ── the gate ──

/** Rebuilds the chain after a planted edit, so the only thing wrong is what was planted. */
function rechain(lines: LogLine[]): LogLine[] {
  let prev = GENESIS;
  return lines.map((l, seq) => {
    const { hash: _drop, ...rest } = l;
    const body = { ...rest, seq, prev };
    const full = { ...body, hash: lineHash(body) };
    prev = full.hash;
    return full;
  });
}

async function busyLog() {
  const h = harness();
  await h.x.call("free-ai", "look", { text: "a" });
  await h.x.call("free-ai", "add_task", { text: "b" });
  const p = await h.x.call("ask-ai", "add_task", { text: "c" });
  if (p.outcome === "proposed") await h.x.approve(p.call, p.proposal.contentHash);
  const q = await h.x.call("ask-ai", "add_task", { text: "d" });
  if (q.outcome === "proposed") h.x.dismiss(q.call);
  await h.x.call("never-ai", "look", { text: "e" });
  await h.x.call("unset-ai", "add_task", { text: "f" });
  await h.x.call("free-ai", "send_mail", { text: "g" });
  await h.x.call("free-ai", "nope", { text: "h" });
  return h;
}

describe("LAW: the gate replays the log and trusts nothing else", () => {
  it("a log the executor wrote replays clean", async () => {
    const h = await busyLog();
    const rep = replay(h.log.lines(), h.tools, [ROSTER]);
    expect(rep.findings).toEqual([]);
    expect(rep.calls).toBe(8);
    expect([rep.ran, rep.proposed, rep.refused]).toEqual([2, 3, 3]);
  });

  it("PROOF: an edited line breaks the chain", async () => {
    const h = await busyLog();
    const lines = h.log.lines().map((l) => ({ ...l }));
    lines[1] = { ...lines[1]!, input: '{"text":"zzz"}' };
    expect(replay(lines, h.tools, [ROSTER]).findings.map((f) => f.law)).toContain("chain");
  });

  it("PROOF: a removed line breaks the chain", async () => {
    const h = await busyLog();
    const lines = h.log.lines().filter((_, i) => i !== 2);
    expect(replay(lines, h.tools, [ROSTER]).findings.map((f) => f.law)).toContain("chain");
  });

  it("PROOF: a forged 'ran' for an AI set to Never is caught even with a perfect chain", async () => {
    const h = await busyLog();
    const lines = h.log.lines().map((l) => (l.ai === "never-ai" && l.kind === "call" ? { ...l, decision: { ...l.decision!, outcome: "ran" as const } } : l));
    const forged = rechain([...lines, { ...lines[0]!, kind: "result", call: lines.find((l) => l.ai === "never-ai")!.seq, ai: "never-ai", tool: "look", ok: true }]);
    const laws = replay(forged, h.tools, [ROSTER]).findings.map((f) => f.law);
    expect(laws).toContain("decision");
  });

  it("PROOF: an effect on a proposal nobody approved is caught", async () => {
    const h = await busyLog();
    const lines = [...h.log.lines()];
    const dismissedCall = lines.find((l) => l.kind === "dismissal")!.call;
    const forged = rechain([...lines, { ...lines[0]!, kind: "result", call: dismissedCall, ai: "ask-ai", tool: "add_task", ok: true }]);
    expect(replay(forged, h.tools, [ROSTER]).findings.map((f) => f.law)).toContain("no-tap-no-effect");
  });

  it("PROOF: an approval bound to other content than the card showed is caught", async () => {
    const h = await busyLog();
    const forged = rechain(h.log.lines().map((l) => (l.kind === "approval" ? { ...l, contentHash: "f".repeat(64) } : l)));
    expect(replay(forged, h.tools, [ROSTER]).findings.map((f) => f.law)).toContain("no-tap-no-effect");
  });

  it("PROOF: a call decided under settings the gate was not given is reported, never passed", async () => {
    const h = await busyLog();
    const rep = replay(h.log.lines(), h.tools, []);
    expect(rep.findings.some((f) => f.law === "unjudged")).toBe(true);
    expect(rosterHash(REC)).toMatch(/^[0-9a-f]{64}$/);
  });
});
