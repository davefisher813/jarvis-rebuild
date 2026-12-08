// JARVIS's chat tools, under HAiGEN's laws.
//
// The chat's closed menu (jarvis-app/src/chat/tools/registry.ts: six reads,
// three proposals) is the first set of real tools HAiGEN governs. Nothing is
// copied: the names, tiers and input schemas are read from JARVIS's own
// registry, and each tool's input is checked by JARVIS's own validator. What
// HAiGEN adds is the class each tier means, and the executor that decides.
//
// The effect is NOT here. A tool's run is handed in by whoever wires the
// executor (the app, a test), so this module cannot write anything itself.

import { TOOL_NAMES, TOOL_REGISTRY, type ToolDef, type ToolName, type ToolTier } from "../../jarvis-app/src/chat/tools/registry";
import { validateInput } from "../../jarvis-app/src/chat/tools/validate";
import type { ActionClass, ToolSpec } from "./types";

/**
 * The class each JARVIS tier means. Tier 3 holds both send and delete, so a
 * tier 3 tool must say which by name; there is none yet, and the law fails
 * the build when one appears without being placed here.
 */
export const TIER_CLASS: Record<Exclude<ToolTier, 3>, ActionClass> = { 0: "read", 1: "write", 2: "draft" };
export const TIER3_CLASS: Partial<Record<ToolName, "send" | "delete">> = {};

export function classOf(def: ToolDef): ActionClass {
  if (def.tier === 3) {
    const c = TIER3_CLASS[def.name];
    if (!c) throw new Error(`${def.name} is tier 3 and not placed as send or delete`);
    return c;
  }
  return TIER_CLASS[def.tier];
}

export type Effect = (name: ToolName, input: Record<string, unknown>) => Promise<unknown>;

/** Every JARVIS chat tool as a HAiGEN ToolSpec, its effect supplied by the caller. */
export function jarvisTools(effect: Effect): ToolSpec<Record<string, unknown>>[] {
  return TOOL_NAMES.map((name) => {
    const def = TOOL_REGISTRY[name];
    return {
      name,
      class: classOf(def),
      says: def.working,
      validate: (input: unknown) => {
        const bad = validateInput(def.input_schema, input);
        return bad === null ? { ok: true as const, value: input as Record<string, unknown> } : { ok: false as const, error: bad };
      },
      run: (input: Record<string, unknown>) => effect(name, input),
    };
  });
}
