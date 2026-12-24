// What the app has learned, for READING ONLY (10/10 item 16: "Explain Why did you do that?"). The chat lists the rules so it can name one
// his words matched; it never applies one, so it holds no rules service of its own. Applying a rule belongs to the capture lane, which
// announces a rule the first time it uses it.
import { useCallback } from "react";
import { useOptionalRules } from "../data/NotesProvider";
import type { LearnedRule } from "../rules/LearnedRulesService";

export function useLearnedList(): () => Promise<LearnedRule[]> {
  const rules = useOptionalRules();
  return useCallback(async () => (rules ? rules.list().catch(() => []) : []), [rules]);
}
