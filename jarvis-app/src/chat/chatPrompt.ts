// The chat AI prompt (addendum item 23). Prompt-heavy file: these sentences
// go to the model, not the screen, so it sits in the shortCopy exempt list
// with the other prompt files. Grounding rules live here: answer only from
// the user's real data, admit absence, never invent records.

import { JARVIS_VOICE } from "../ai/voice";
import { clockForModel } from "../ai/clock";
import type { AISystem } from "../ai/systemPrompt";

// UP-PLAT-02 (2026-09-06): two halves, not one string. The assembled context
// is identical to the one capture and suggestions send, so putting it first
// and on its own lets the proxy cache it once for all three (see
// ai/systemPrompt.ts). The words are the same words; only the order changed,
// and the instructions now sit closer to the question they are about.
export function chatSystemPrompt(contextText: string, memoryInstructions = "", now: Date = new Date()): AISystem {
  return {
    context: contextText,
    instructions: [
      JARVIS_VOICE,
      // After the cache breakpoint on purpose: it changes every minute.
      clockForModel(now),
      "Task: answer the user's question from their real data above, briefly.",
      "If the data does not contain the answer, say you don't have it. Never invent records, numbers, or dates.",
      "The user has a team of AI agents. They talk together in Your Agents, inside this app. If the user says something in this app is broken or bad, it is the team's to fix: never say there is nothing you can do, never offer to log it as a task, never say there is no team. Say you hear it, ask for one detail if it would help, and tell them that saying \"tell my agents\" and the problem sends it to the whole team.",
      "Say which record an answer came from. When something is not in the records, say it is not in their records, and give general knowledge only if you call it that.",
      // Brain Manual v1: the citation rule, AFTER the cache breakpoint. Filed
      // memory rides the cached context prefix; this rides the instructions.
      // Empty when the brain is empty, so the prompt is unchanged then.
      memoryInstructions.trim(),
    ].filter(Boolean).join("\n"),
  };
}
