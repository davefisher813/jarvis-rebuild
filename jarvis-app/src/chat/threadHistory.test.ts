import { expect, it } from "vitest";
import { linesOf, turnsOf } from "./saidBefore";
import type { ChatMessage } from "./ChatService";
const msg = (id: string, role: string, chat?: string) => ({ id, data: { role, text: id, chat } }) as unknown as ChatMessage;
const history = [msg("a", "user"), msg("b", "user", "other"), msg("c", "jarvis"), msg("d", "jarvis", "other")];
it("attributes interleaved outcomes to their own chats", () => {
  expect(turnsOf(history).map((t) => t.after.map((m) => m.id))).toEqual([["c"], ["d"]]);
});
it("opens the surrounding lines in the matched chat while general history spans chats", () => {
  expect(linesOf(history, { around: "d" }).lines.map((m) => m.id)).toEqual(["b", "d"]);
  expect(linesOf(history, {}).lines).toEqual(history);
});
