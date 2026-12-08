// THE ACTION LOG: every call the Brain makes, written before anything happens,
// chained by hash so a line removed, reordered or edited breaks the chain.
//
// The executor writes it; the gate (gate/replay.ts) reads it. The gate trusts
// nothing else: not the executor's return value, not a report, not this seat.

import { createHash } from "node:crypto";
import type { Decision } from "./types";

export type LogKind =
  | "call"      // the Brain asked; the decision is recorded with it
  | "result"    // a tool ran; ok or failed
  | "approval"  // Dave tapped a proposal; bound to the content hash he saw
  | "dismissal"; // Dave said Not Now, or the proposal timed out

export interface LogLine {
  seq: number;
  at: string;
  kind: LogKind;
  /** The call this line belongs to (its own seq for a call). */
  call: number;
  ai: string;
  tool: string;
  /** Canonical JSON of the input, exactly as validated. Only on a call. */
  input?: string;
  /** Hash of { tool, input }: what a proposal shows and an approval binds to. */
  contentHash?: string;
  decision?: Decision;
  /** Hash of the AI roster (their freedom settings) the decision was made under. On a call, and on an approval (the tap is re-decided). */
  recordHash?: string;
  ok?: boolean;
  error?: string;
  prev: string;
  hash: string;
}

export const GENESIS = "0".repeat(64);

/** Canonical JSON: keys sorted, NFC strings, no undefined. One form, so one hash. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") {
    if (typeof v === "number" && !Number.isFinite(v)) throw new Error("canonical: number must be finite");
    return JSON.stringify(typeof v === "string" ? v.normalize("NFC") : v) ?? "null";
  }
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const contentHash = (tool: string, input: string) => sha256(`${tool}\n${input}`);

/** The hash of a line covers every field but its own hash, and the previous line's hash. */
export function lineHash(l: Omit<LogLine, "hash">): string {
  return sha256(canonical(l));
}

export interface ActionLog {
  append(line: Omit<LogLine, "seq" | "prev" | "hash">): LogLine;
  lines(): readonly LogLine[];
}

/** In memory. A durable store implements the same two methods; the gate reads `lines()` only. */
export function memoryLog(): ActionLog {
  const all: LogLine[] = [];
  return {
    append(line) {
      const prev = all.at(-1)?.hash ?? GENESIS;
      const seq = all.length;
      // A call is its own call: the executor cannot know the number before the line exists.
      const body = { ...line, call: line.kind === "call" ? seq : line.call, seq, prev };
      const full: LogLine = { ...body, hash: lineHash(body) };
      all.push(Object.freeze(full) as LogLine);
      return full;
    },
    lines: () => all.slice(),
  };
}
