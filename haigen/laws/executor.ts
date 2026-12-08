// THE EXECUTOR: the only module that runs a tool.
//
// One call, in this order, and every step is a hold:
//   1. the tool is on the registry (the menu is closed: no tool comes from the call);
//   2. the input passes the tool's own validate, and is fixed in canonical form;
//   3. freedom.decide says refused, proposed or ran, from the Record alone;
//   4. the call and its decision are LOGGED before anything happens;
//   5. ran: the tool's run, then a result line. proposed: a proposal bound to
//      the content hash, which only approve() with that same hash can run.
//
// The Brain gets back what happened in plain words. It never gets a handle on
// run(), so a model that "decides" it may act has nothing to act with.

import type { RecordData } from "../record/types";
import { decide } from "./freedom";
import { canonical, contentHash, sha256, type ActionLog } from "./log";
import type { Decision, ToolSpec } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each tool keeps its own input type; the executor only passes validated values through
export type AnyTool = ToolSpec<any, unknown>;
export type Registry = ReadonlyMap<string, AnyTool>;

export function registry(tools: AnyTool[]): Registry {
  const m = new Map<string, AnyTool>();
  for (const t of tools) {
    if (m.has(t.name)) throw new Error(`two tools named ${t.name}`);
    m.set(t.name, Object.freeze({ ...t }));
  }
  return m;
}

export interface Proposal {
  call: number;
  ai: string;
  tool: string;
  input: string;
  contentHash: string;
  says: string;
}

export type CallResult =
  | { outcome: "refused"; call: number | null; reasons: string[] }
  | { outcome: "proposed"; call: number; proposal: Proposal; reasons: string[] }
  | { outcome: "ran"; call: number; ok: true; value: unknown }
  | { outcome: "ran"; call: number; ok: false; error: string };

export interface Executor {
  call(ai: string, tool: string, input: unknown): Promise<CallResult>;
  approve(call: number, hashSeen: string): Promise<CallResult>;
  dismiss(call: number): void;
  open(): readonly Proposal[];
}

export interface ExecutorDeps {
  tools: Registry;
  record: () => RecordData;
  log: ActionLog;
  now: () => string;
}

/** The version of the AI settings a decision was made under; the gate replays against the same one. */
export const rosterHash = (r: RecordData) => sha256(canonical(r.ais));

export function executor(d: ExecutorDeps): Executor {
  const waiting = new Map<number, Proposal>();

  const refuse = (ai: string, tool: string, reason: string, input?: string): CallResult => {
    const decision: Decision = { outcome: "refused", effective: "never", reasons: [reason], rulings: [] };
    const line = d.log.append({ at: d.now(), kind: "call", call: -1, ai, tool, input, decision, recordHash: rosterHash(d.record()) });
    return { outcome: "refused", call: line.seq, reasons: [reason] };
  };

  async function runIt(seq: number, ai: string, spec: AnyTool, value: unknown): Promise<CallResult> {
    try {
      const out = await spec.run(value as never);
      d.log.append({ at: d.now(), kind: "result", call: seq, ai, tool: spec.name, ok: true });
      return { outcome: "ran", call: seq, ok: true, value: out };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      d.log.append({ at: d.now(), kind: "result", call: seq, ai, tool: spec.name, ok: false, error });
      return { outcome: "ran", call: seq, ok: false, error };
    }
  }

  return {
    async call(ai, tool, input) {
      const spec = d.tools.get(tool);
      if (!spec) return refuse(ai, tool, `${tool} is not a tool HAiGEN has`);
      const v = spec.validate(input);
      if (!v.ok) return refuse(ai, tool, `the input was refused: ${v.error}`);
      const text = canonical(v.value);
      const rec = d.record();
      const decision = decide(ai, spec.class, rec);
      const hash = contentHash(tool, text);
      const line = d.log.append({ at: d.now(), kind: "call", call: -1, ai, tool, input: text, contentHash: hash, decision, recordHash: rosterHash(rec) });
      if (decision.outcome === "refused") return { outcome: "refused", call: line.seq, reasons: decision.reasons };
      if (decision.outcome === "proposed") {
        const p: Proposal = { call: line.seq, ai, tool, input: text, contentHash: hash, says: spec.says };
        waiting.set(line.seq, p);
        return { outcome: "proposed", call: line.seq, proposal: p, reasons: decision.reasons };
      }
      return runIt(line.seq, ai, spec, JSON.parse(text));
    },

    async approve(seq, hashSeen) {
      const p = waiting.get(seq);
      if (!p) return { outcome: "refused", call: seq, reasons: ["there is no open proposal with that number"] };
      if (hashSeen !== p.contentHash) return { outcome: "refused", call: seq, reasons: ["what was approved is not what the proposal shows"] };
      const spec = d.tools.get(p.tool);
      if (!spec) return { outcome: "refused", call: seq, reasons: [`${p.tool} is no longer a tool`] };
      // The freedom is decided again at the tap: a setting Dave lowered to Never since the card was drawn wins.
      // Both ends are logged with the roster they were decided under, so the gate re-decides the tap too.
      const rec = d.record();
      waiting.delete(seq);
      if (decide(p.ai, spec.class, rec).outcome === "refused") {
        d.log.append({ at: d.now(), kind: "dismissal", call: seq, ai: p.ai, tool: p.tool, recordHash: rosterHash(rec), error: "refused at the tap: this AI may no longer act" });
        return { outcome: "refused", call: seq, reasons: ["this AI may no longer act"] };
      }
      d.log.append({ at: d.now(), kind: "approval", call: seq, ai: p.ai, tool: p.tool, contentHash: hashSeen, recordHash: rosterHash(rec) });
      return runIt(seq, p.ai, spec, JSON.parse(p.input));
    },

    dismiss(seq) {
      const p = waiting.get(seq);
      if (!p) return;
      waiting.delete(seq);
      d.log.append({ at: d.now(), kind: "dismissal", call: seq, ai: p.ai, tool: p.tool });
    },

    open: () => [...waiting.values()],
  };
}
