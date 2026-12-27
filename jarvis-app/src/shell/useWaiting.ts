import { useEffect, useReducer, useState } from "react";
import { useTasks, useUserId } from "../data/NotesProvider";
import { bus } from "../events";
import { useAskNeeds } from "../chat/askNeeds";
import { chatToolsOn, storeFor } from "../chat/tools/useChatTools";
import { todaysTasks } from "../today/todayData";
import { todayISO } from "../tasks/grouping";
import { useAsked, useListed } from "./shelfCount";

/** How many things need him, for the mark on the menu: cards waiting in his conversations, questions and flags from his assistants, and what is due.
 *  It is the same list Needs You draws, counted where every page can see it. */
export function useWaiting(): number {
  const tasks = useTasks(), owner = useUserId(), asked = useAsked(), listed = useListed(), cards = useAskNeeds();
  const [due, setDue] = useState(0);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const store = owner && chatToolsOn() ? storeFor(owner) : null;
  useEffect(() => {
    let on = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => void tasks.listTasks().then((l) => { if (on) setDue(todaysTasks(l, todayISO()).filter((t) => !t.data.done && !t.data.bill).length); }, () => {});
    read();
    const stop = bus.subscribe(() => { clearTimeout(timer); timer = setTimeout(read, 250); });
    return () => { on = false; clearTimeout(timer); stop(); };
  }, [tasks]);
  useEffect(() => (store ? store.subscribe(tick) : undefined), [store]);
  // The free grant about to lapse is a line on the page too.
  const ends = store ? store.limits.ends : 0;
  const grant = ends > 0 && ends - Date.now() < 86_400_000 ? 1 : 0;
  return (cards?.length ?? 0) + grant + asked + (listed ?? due);
}
