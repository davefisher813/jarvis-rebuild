import type { Program } from "./types";

/** WHICH PROGRAM IS HIS CURRENT ONE, one place (24 December 2026): the one he picked on the Training page, else the first he has not archived.
 *  The coach and the AI's own reading of his day took the first in the list whatever he had picked, so they could name another program's day. */
const ACTIVE_PROGRAM_KEY = "jarvis.gym.activeProgram.v1";
export function readActiveProgramId(): string | null {
  try { return localStorage.getItem(ACTIVE_PROGRAM_KEY); } catch { return null; }
}
export function writeActiveProgramId(id: string): void {
  try { localStorage.setItem(ACTIVE_PROGRAM_KEY, id); } catch { /* private mode */ }
}
export function currentProgram(programs: readonly Program[]): Program | null {
  const open = programs.filter((p) => !p.data.archived), picked = readActiveProgramId();
  return open.find((p) => p.id === picked) ?? open[0] ?? null;
}
