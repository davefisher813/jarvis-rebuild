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
//   content     a call's content hash recomputes from its tool and input, and
//               the input passes the tool's own check
//   belongs     an approval, dismissal or result names the same AI and tool as
//               its call
//   tap         an approval is re-decided under the roster it was made under:
//               an AI lowered to Never by then may not be approved
//   head        the log ends where an independent record of its head says it
//               does (lines cut off the end leave the chain intact, so the
//               chain alone cannot see them)
//   time        time never runs backwards
//
// What it cannot see it says. A tool whose run() is called outside the
// executor leaves no line here at all; that is caught by the static law in
// laws/laws.law.test.ts, not by this replay.

import type { AI, RecordData } from "../record/types";
import { decide } from "../laws/freedom";
import { GENESIS, canonical, contentHash, lineHash, type LogLine } from "../laws/log";
import { rosterHash, type Registry } from "../laws/executor";

export interface GateFinding {
  seq: number;
  law: "chain" | "decision" | "no-tap-no-effect" | "once" | "unjudged" | "orphan" | "content" | "belongs" | "tap" | "head" | "time";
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

/** Where the log's writer says it ended, kept apart from the log (a store writes it on every append). */
export interface LogHead {
  lines: number;
  hash: string;
}

export function replay(lines: readonly LogLine[], tools: Registry, rosters: AI[][], head?: LogHead): GateReport {
  const findings: GateFinding[] = [];
  const byRoster = new Map(rosters.map((ais) => [rosterHash({ ais } as RecordData), ais] as const));
  const judge = (h: string | undefined) => (h ? byRoster.get(h) : undefined);

  // ── head ──
  if (head) {
    const last = lines.at(-1)?.hash ?? GENESIS;
    if (lines.length !== head.lines || last !== head.hash) {
      findings.push({ seq: lines.length, law: "head", detail: `the log has ${lines.length} lines ending ${last.slice(0, 12)}; its head says ${head.lines} ending ${head.hash.slice(0, 12)}` });
    }
  }

  // ── time ──
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1]!, b = lines[i]!;
    if (b.at < a.at) findings.push({ seq: b.seq, law: "time", detail: `${b.at} is before the line above it (${a.at})` });
  }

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
      if (l.input === undefined || l.contentHash !== contentHash(l.tool, l.input)) {
        findings.push({ seq: l.seq, law: "content", detail: "the content hash does not recompute from the tool and the input" });
      } else {
        let parsed: unknown;
        try { parsed = JSON.parse(l.input); } catch { parsed = undefined; }
        const v = parsed === undefined ? { ok: false as const, error: "the input is not JSON" } : spec.validate(parsed);
        if (!v.ok) findings.push({ seq: l.seq, law: "content", detail: `the input does not pass ${l.tool}'s own check: ${v.error}` });
        else if (canonical(v.value) !== l.input) findings.push({ seq: l.seq, law: "content", detail: "the input is not in its one canonical form" });
      }
      const ais = judge(l.recordHash);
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
    if (l.ai !== c.ai || l.tool !== c.tool) findings.push({ seq: l.seq, law: "belongs", detail: `a ${l.kind} naming ${l.ai} / ${l.tool} for call ${l.call}, which was ${c.ai} / ${c.tool}` });

    if (l.kind === "approval") {
      if (c.decision?.outcome !== "proposed") findings.push({ seq: l.seq, law: "no-tap-no-effect", detail: `an approval for call ${l.call}, which was ${c.decision?.outcome}, not proposed` });
      if (l.contentHash !== c.contentHash) findings.push({ seq: l.seq, law: "no-tap-no-effect", detail: "the approval is bound to different content than the proposal showed" });
      if (approved.has(l.call)) findings.push({ seq: l.seq, law: "once", detail: `call ${l.call} approved twice` });
      if (dismissed.has(l.call)) findings.push({ seq: l.seq, law: "once", detail: `call ${l.call} approved after it was dismissed` });
      const spec = tools.get(c.tool);
      const ais = judge(l.recordHash);
      if (!ais) findings.push({ seq: l.seq, law: "unjudged", detail: "the gate was not given the AI settings this tap was decided under" });
      else if (spec && decide(c.ai, spec.class, { entries: [], people: [], ais }).outcome === "refused") {
        findings.push({ seq: l.seq, law: "tap", detail: `approved, but under the settings at the tap ${c.ai} may not act` });
      }
      approved.add(l.call);
    } else if (l.kind === "dismissal") {
      if (c.decision?.outcome !== "proposed") findings.push({ seq: l.seq, law: "orphan", detail: `a dismissal for call ${l.call}, which was ${c.decision?.outcome}, not proposed` });
      if (approved.has(l.call)) findings.push({ seq: l.seq, law: "once", detail: `call ${l.call} dismissed after it was approved` });
      if (l.recordHash) {
        // A tap refused because the AI's freedom was lowered: the settings it names must really refuse it.
        const ais = judge(l.recordHash);
        const spec = tools.get(c.tool);
        if (!ais) findings.push({ seq: l.seq, law: "unjudged", detail: "the gate was not given the AI settings this refused tap names" });
        else if (spec && decide(c.ai, spec.class, { entries: [], people: [], ais }).outcome !== "refused") {
          findings.push({ seq: l.seq, law: "tap", detail: `says the tap was refused, but under those settings ${c.ai} could act` });
        }
      }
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
