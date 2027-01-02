// What the app has learned, for READING ONLY (10/10 item 16: "Explain Why did you do that?"). The chat lists the rules so it can name one
// his words matched. Applying one is the capture lane's, for a line in the conversation as well (paste/smartPaste.ts, which tells a rule the
// first time something is saved by it), and a fix of his that makes one is on the change it came with (lesson.ts).
import { useCallback } from "react";
import { useOptionalRules } from "../data/NotesProvider";
import type { LearnedRule } from "../rules/LearnedRulesService";

export function useLearnedList(): () => Promise<LearnedRule[]> {
  const rules = useOptionalRules();
  return useCallback(async () => (rules ? rules.list().catch(() => []) : []), [rules]);
}
