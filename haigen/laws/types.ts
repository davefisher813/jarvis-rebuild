// THE LAWS AS CODE: the executor's spine (Dave's order, 2026-12-07, step 2:
// "typed tools, the freedom model enforced by the machine itself, not by
// instructions the Brain can talk itself around. A law is a hold or it is
// nothing.").
//
// The Brain proposes a call. It cannot act: it has no handle on a tool's
// effect. Only the executor (executor.ts) runs a tool, and only after the
// decision (freedom.ts) says it may. Every call, allowed or not, is written to
// the log (log.ts) before anything happens, and the gate (gate/replay.ts)
// re-decides every logged call from the log alone.

import type { Freedom } from "../record/types";

export type { Freedom } from "../record/types";

/**
 * What a tool does to the world. The same ladder JARVIS's chat dispatcher
 * already holds (jarvis-app/src/chat/tools/registry.ts tiers 0 to 3):
 *   read   0  looks, changes nothing
 *   write  1  changes Dave's own records, reversibly, with an Undo
 *   draft  2  makes words nobody receives (a composer, a note to self)
 *   send   3  reaches another person or system outside HAiGEN
 *   delete 3  removes something
 */
export type ActionClass = "read" | "write" | "draft" | "send" | "delete";

export const ACTION_CLASSES: readonly ActionClass[] = ["read", "write", "draft", "send", "delete"];

/** A tool's input check: the value it accepts, or why not. Never throws. */
export type Validate<I> = (input: unknown) => { ok: true; value: I } | { ok: false; error: string };

export interface ToolSpec<I = unknown, O = unknown> {
  name: string;
  class: ActionClass;
  /** One plain line the card and the log show. */
  says: string;
  validate: Validate<I>;
  /**
   * The effect. Reached only through executor.ts; the law in laws.law.test.ts
   * scans the package and fails if anything else calls it.
   */
  run: (input: I) => Promise<O>;
}

/** What the machine did with a call. */
export type Outcome = "refused" | "proposed" | "ran";

export interface Decision {
  outcome: Outcome;
  /** The freedom that governed, after the AI's setting and the class ceiling. */
  effective: Freedom;
  /** Plain reasons, in the order they applied. */
  reasons: string[];
  /** Record entry ids the decision stands on. */
  rulings: string[];
}
