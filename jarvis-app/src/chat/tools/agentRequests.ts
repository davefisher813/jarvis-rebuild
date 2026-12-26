// AN OUTSIDE AGENT'S REQUEST, AS A CARD THE APP CAN MAKE (the agent layer, Phase 3, migration 0076; Alfred's order 2026-12-19, Astra's build
// order step 3: "connect execution to the existing approval flow, permissions, record and Undo").
//
// An agent never writes (Dave, 18 Dec: "Keep unattended remote execution off"). It asks, the server keeps the exact payload under a hash, and
// the AI Hub draws it as a card. This file is pure: it turns the stored payload into the one content shape the chat's cards already use
// (proposals.ts), so the change is made by the same executor with the same record and the same Undo, and it says what the card shows.
//
// A task.update names the task as the agent saw it. The card is drawn against the task as it is now; a field the agent named that no longer
// matches makes the card say so and it cannot be approved (Astra: a stale approval is never run). The basis handed to the executor is the
// task as Dave saw it on the card, so execute.ts refuses again if it moves between his look and his tap.

import type { TaskData } from "../../notes/types";
import { plain, type Priority, type ProposalContent } from "./proposals";

export type AgentOperation = "task.create" | "task.update" | "decision.capture";

export interface AgentPayloadCreate { text: string; due?: string; priority?: Priority }
export interface AgentPayloadUpdate {
  task_id: string;
  basis: { text?: string; due?: string | null; priority?: Priority | null; done?: boolean };
  change: { text?: string; due?: string | null; priority?: Priority | null; done?: boolean };
}
export interface AgentPayloadDecision { decision: string; why?: string; ruled_out?: string }

export type AgentCard =
  | { ok: true; content: ProposalContent }
  /** The task is gone, finished, or no longer what the agent saw: nothing can be approved. */
  | { ok: false; why: "gone" | "changed" | "done" };

/** The card's content, from the stored payload and (for an update) the task as it is now. `requestId` rides on a new task's source, so a
 *  crash after the tap can be checked by looking for it. */
export function agentCard(operation: AgentOperation, payload: unknown, now: TaskData | null, requestId: string): AgentCard {
  switch (operation) {
    case "task.create": {
      const p = payload as AgentPayloadCreate;
      return { ok: true, content: { kind: "create_task", text: plain(p.text), ...(p.due ? { due: p.due } : {}), ...(p.priority ? { priority: p.priority } : {}), origin: { agentRequest: requestId } } };
    }
    case "task.update": {
      const p = payload as AgentPayloadUpdate;
      if (!now) return { ok: false, why: "gone" };
      if (now.done) return { ok: false, why: "done" };
      const b = p.basis;
      const saw = (b.text === undefined || plain(b.text) === plain(now.text))
        && (b.due === undefined || (b.due ?? null) === (now.due ?? null))
        && (b.priority === undefined || (b.priority ?? null) === (now.priority ?? null))
        && (b.done === undefined || b.done === !!now.done);
      if (!saw) return { ok: false, why: "changed" };
      const c = p.change;
      return {
        ok: true,
        content: {
          kind: "update_task",
          taskId: p.task_id,
          title: now.text,
          basis: { text: now.text, due: now.due ?? null, done: !!now.done, priority: (now.priority ?? null) as Priority | null },
          change: {
            ...(c.text !== undefined ? { text: plain(c.text) } : {}),
            ...(c.due !== undefined ? { due: c.due } : {}),
            ...(c.priority !== undefined ? { priority: c.priority } : {}),
            ...(c.done ? { done: true as const } : {}),
          },
        },
      };
    }
    case "decision.capture": {
      const p = payload as AgentPayloadDecision;
      return { ok: true, content: { kind: "capture_decision", decision: plain(p.decision), ...(p.why ? { why: p.why } : {}), ...(p.ruled_out ? { ruledOut: p.ruled_out } : {}) } };
    }
  }
}

/** The change as the agent asked for it, with no look at the record: what a crash check compares the record against. */
export function asked(operation: AgentOperation, payload: unknown, requestId: string): ProposalContent {
  if (operation !== "task.update") return (agentCard(operation, payload, null, requestId) as { ok: true; content: ProposalContent }).content;
  const p = payload as AgentPayloadUpdate;
  const b = p.basis;
  const c = p.change;
  return {
    kind: "update_task", taskId: p.task_id, title: b.text ?? "",
    basis: { text: b.text ?? "", due: b.due ?? null, done: !!b.done, priority: b.priority ?? null },
    change: { ...(c.text !== undefined ? { text: plain(c.text) } : {}), ...(c.due !== undefined ? { due: c.due } : {}), ...(c.priority !== undefined ? { priority: c.priority } : {}), ...(c.done ? { done: true as const } : {}) },
  };
}

/** Whether a change an approved request asked for is already on the record (a crash after the tap): yes, no, or the task moved on. */
export function landed(content: ProposalContent, find: { taskBySource?: boolean; task?: TaskData | null; decisionTexts?: readonly string[] }): "yes" | "no" | "changed" {
  switch (content.kind) {
    case "create_task": return find.taskBySource ? "yes" : "no";
    case "capture_decision": return (find.decisionTexts ?? []).some((d) => plain(d) === content.decision) ? "yes" : "no";
    case "update_task": {
      const t = find.task;
      if (!t) return "changed";
      const c = content.change;
      const made = (c.text === undefined || t.text === c.text) && (c.due === undefined || (t.due ?? null) === c.due)
        && (c.priority === undefined || (t.priority ?? null) === c.priority) && (!c.done || !!t.done || !!t.lastDone);
      if (made) return "yes";
      // Nothing it asked for is there. Whether the record still stands as the agent saw it is not known from here, so it is "changed":
      // the request is settled as not done, never run a second time on its own.
      return "changed";
    }
    // An agent may ask for the three above and nothing else (0076).
    default: return "changed";
  }
}
