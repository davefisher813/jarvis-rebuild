// WHAT HIS PHONE HEARD, SPELLED THE WAY HE SPELLS IT (W8, Dave's ruling relayed 1 January 2027: "corrections stick ... a name's spelling is remembered as his standing rule").
//
// A name he put right once was written down wrong again by the next recording, and he had to put it right in the box every time. Now the words land with his spelling. It is done
// on the phone, after the recording has come back as words: nothing of his is sent along with his voice. Read when the box opens, when a recording starts and when a rule is
// made or taken back, never on a key.
import { useCallback, useEffect, useRef } from "react";
import { useOptionalPeople, useOptionalRules } from "../data/NotesProvider";
import { onRulesWritten } from "./LearnedRulesService";
import { respelled, type Spelling } from "./spelling";

export function useSpellings(): { /** Read them again: a recording is starting. */ look: () => void; heard: (words: string) => string } {
  const rules = useOptionalRules(), people = useOptionalPeople(), at = useRef<{ fixes: Spelling[]; names: string[] }>({ fixes: [], names: [] });
  const look = useCallback(() => {
    if (!rules) return;
    void (async () => {
      const fixes = await rules.spellings(), names = fixes.length ? ((await people?.list()) ?? []).flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])]) : [];
      at.current = { fixes, names };
    })().catch(() => { /* they land as they were heard */ });
  }, [rules, people]);
  useEffect(() => { look(); return onRulesWritten(look); }, [look]);
  return { look, heard: useCallback((words: string) => respelled(words, at.current.fixes, at.current.names), []) };
}
