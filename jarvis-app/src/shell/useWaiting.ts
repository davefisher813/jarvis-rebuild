import { useEffect, useReducer, useState } from "react";
import { useTasks, useUserId } from "../data/NotesProvider";
import { bus } from "../events";
import { chatToolsOn, storeFor } from "../chat/tools/useChatTools";
import { todaysTasks } from "../today/todayData";
import { todayISO } from "../tasks/grouping";
import { useAsked } from "./shelfCount";

/** How many things need him, for the mark on the menu: open cards, questions and flags from his assistants, and what is due. It is the same
 *  list Needs You draws, counted where every page can see it. */
export function useWaiting(): number {
  const tasks = useTasks(), owner = useUserId(), asked = useAsked();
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
  const cards = store ? store.list().filter((p) => p.state === "open" && p.expiresAt > Date.now() && store.allowed(p)).length : 0;
  return cards + asked + due;
}
