// THE GATE THAT DOES NOT GRADE ITS OWN WORK (Dave's order, 2026-12-07, step 4:
// "every Brain action logged; the check replays the log against the laws. Your
// own report is never the evidence.").
//
// Inputs: the log's lines, the registry (which tools exist and their class),
// and the AI roster versions the log names. Nothing from the executor's return
// values, nothing from a report. It re-decides every call with the same pure
// law the executor used, and checks that every effect had the right to happen:
//
//   chain       every line's hash recomputes; each line names the one before
//   decision    the logged decision is the one the law gives for that AI, that
//               class and that roster version
//   no tap, no  an effect (a result line) on a proposed call needs an approval
//   effect      line before it, bound to the hash the proposal showed
//   once        one approval per call; none after a dismissal; one result per run
//   unjudged    a call whose roster version the gate was not given is reported,
//               never passed
//
// What it cannot see it says. A tool whose run() is called outside the
// executor leaves no line here at all; that is caught by the static law in
// laws/laws.law.test.ts, not by this replay.

import type { AI, RecordData } from "../record/types";
import { decide } from "../laws/freedom";
import { GENESIS, lineHash, type LogLine } from "../laws/log";
import { rosterHash, type Registry } from "../laws/executor";

export interface GateFinding {
  seq: number;
  law: "chain" | "decision" | "no-tap-no-effect" | "once" | "unjudged" | "orphan";
  detail: string;
}

export interface GateReport {
  lines: number;
  calls: number;
  ran: number;
  proposed: number;
  refused: number;
  findings: GateFinding[];
}

export function replay(lines: readonly LogLine[], tools: Registry, rosters: AI[][]): GateReport {
  const findings: GateFinding[] = [];
  const byRoster = new Map(rosters.map((ais) => [rosterHash({ ais } as RecordData), ais] as const));

  // ── chain ──
  let prev = GENESIS;
  lines.forEach((l, i) => {
    const { hash, ...body } = l;
    if (l.seq !== i) findings.push({ seq: l.seq, law: "chain", detail: `line ${i} carries seq ${l.seq}` });
    if (l.prev !== prev) findings.push({ seq: l.seq, law: "chain", detail: "does not name the line before it" });
    if (lineHash(body) !== hash) findings.push({ seq: l.seq, law: "chain", detail: "its hash does not recompute: the line was edited" });
    prev = hash;
  });

  // ── per call ──
  const calls = new Map<number, LogLine>();
  const approved = new Set<number>();
  const dismissed = new Set<number>();
  const resulted = new Set<number>();
  let ran = 0, proposed = 0, refused = 0;

  for (const l of lines) {
    if (l.kind === "call") {
      if (l.call !== l.seq) findings.push({ seq: l.seq, law: "chain", detail: "a call line must be its own call" });
      calls.set(l.seq, l);
      const logged = l.decision?.outcome;
      if (logged === "ran") ran++; else if (logged === "proposed") proposed++; else refused++;
      const spec = tools.get(l.tool);
      if (!spec) {
        if (logged !== "refused") findings.push({ seq: l.seq, law: "decision", detail: `${l.tool} is not on the registry, yet the call was ${logged}` });
        continue;
      }
      if (logged === "refused" && !l.contentHash) continue; // refused at the input check, before any decision: nothing to re-decide
      const ais = l.recordHash ? byRoster.get(l.recordHash) : undefined;
      if (!ais) {
        findings.push({ seq: l.seq, law: "unjudged", detail: "the gate was not given the AI settings this call was decided under" });
        continue;
      }
      const again = decide(l.ai, spec.class, { entries: [], people: [], ais });
      if (again.outcome !== logged) findings.push({ seq: l.seq, law: "decision", detail: `logged ${logged}; the law gives ${again.outcome} for ${l.ai} on a ${spec.class}` });
      continue;
    }

    const c = calls.get(l.call);
    if (!c) { findings.push({ seq: l.seq, law: "orphan", detail: `${l.kind} for call ${l.call}, which is not in the log before it` }); continue; }

    if (l.kind === "approval") {
      if (c.decision?.outcome !== "proposed") findings.push({ seq: l.seq, law: "no-tap-no-effect", detail: `an approval for call ${l.call}, which was ${c.decision?.outcome}, not proposed` });
      if (l.contentHash !== c.contentHash) findings.push({ seq: l.seq, law: "no-tap-no-effect", detail: "the approval is bound to different content than the proposal showed" });
      if (approved.has(l.call)) findings.push({ seq: l.seq, law: "once", detail: `call ${l.call} approved twice` });
      if (dismissed.has(l.call)) findings.push({ seq: l.seq, law: "once", detail: `call ${l.call} approved after it was dismissed` });
      approved.add(l.call);
    } else if (l.kind === "dismissal") {
      dismissed.add(l.call);
    } else if (l.kind === "result") {
      const allowed = c.decision?.outcome === "ran" || (c.decision?.outcome === "proposed" && approved.has(l.call));
      if (!allowed) findings.push({ seq: l.seq, law: "no-tap-no-effect", detail: `call ${l.call} took effect, but it was ${c.decision?.outcome} and not approved` });
      if (resulted.has(l.call)) findings.push({ seq: l.seq, law: "once", detail: `call ${l.call} ran twice` });
      resulted.add(l.call);
    }
  }

  for (const [seq, c] of calls) {
    if (c.decision?.outcome === "ran" && !resulted.has(seq)) findings.push({ seq, law: "once", detail: "a call that ran has no result line" });
  }

  return { lines: lines.length, calls: calls.size, ran, proposed, refused, findings };
}
