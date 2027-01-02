import { useEffect, useRef } from "react";
import { bus } from "../events";
import { useFreshLists } from "./useFreshLists";

/** Local writes arrive on the bus. Resume and other devices use the fresh-list signal. */
export function useRecordChanges(types: readonly string[], reload: () => unknown): void {
  useFreshLists(types, reload);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const key = types.join(",");
  useEffect(() => {
    const want = new Set(key.split(",").filter(Boolean));
    return bus.subscribe((e) => {
      if (e.entityType && want.has(e.entityType)) void reloadRef.current();
    });
  }, [key]);
}
