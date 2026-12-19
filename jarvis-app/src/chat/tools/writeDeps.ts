// THE WRITES A CARD MAY MAKE, AND THE ONLY PLACE THE TOOL LAYER TOUCHES A SERVICE'S WRITE (chat box order, 2026-10-24).
//
// execute.ts is handed this and nothing else: ten small functions over the task and decision services, each the very call the rest of the
// app makes for the same act (a finished task rolls or completes through completeTask, a date moves through setDue, an Undo puts back what a
// tick changes through restoreCompletion). Nothing here is reachable from the model: the file is imported by the hook, the hook hands it to
// the approval path, and the approval path calls it only after a tap has been accepted (laws/chatTools.test.ts holds each step of that).

import type { TasksService } from "../../tasks/TasksService";
import type { DecisionService } from "../../decisions/DecisionService";
import { madeBy } from "../../shared/provenance";
import type { WriteDeps } from "./execute";

export function makeWriteDeps(s: { tasks: TasksService; decisions: DecisionService }): WriteDeps {
  return {
    task: (id) => s.tasks.task(id),
    // Words the model wrote and the person approved: the task says where it came from, as the chat's other model-made tasks (a split) do.
    // A task an outside agent asked for and Dave approved says so, with the request it came from (the agent layer, Phase 3).
    createTask: (text, o) => s.tasks.createTask(text, { source: o.agentRequest ? madeBy("agent", o.agentRequest) : madeBy("chat"), ...(o.due ? { due: o.due } : {}), ...(o.priority ? { priority: o.priority } : {}), ...(o.personId ? { personId: o.personId } : {}) }),
    deleteTask: (id) => s.tasks.deleteTask(id),
    restoreMove: (id, before) => s.tasks.restoreMove(id, before),
    setDue: (id, due) => s.tasks.setDue(id, due),
    completeTask: (id) => s.tasks.completeTask(id),
    restoreCompletion: (id, before) => s.tasks.restoreCompletion(id, before),
    editText: (id, text) => s.tasks.editText(id, text),
    setPriority: (id, priority) => s.tasks.setPriority(id, priority),
    createDecision: ({ decision, why, ruledOut }) => s.decisions.create({
      decision,
      ...(why ? { why } : {}),
      ...(ruledOut ? { ruledOut: [ruledOut] } : {}),
      source: { kind: "chat", at: new Date().toISOString() },
    }),
    removeDecision: (id) => s.decisions.remove(id),
  };
}
