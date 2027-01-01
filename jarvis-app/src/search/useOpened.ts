import { useEffect } from "react";
import { useUserId } from "../data/NotesProvider";
import { noteOpened } from "./opened";

/** Record the id only when a specific page or sheet opens, never on list load or re-render. */
export function useOpened(kind: string | undefined, id: string | null | undefined): void {
  const owner = useUserId();
  useEffect(() => {
    if (kind && id) noteOpened(owner, kind, id);
  }, [owner, kind, id]);
}
