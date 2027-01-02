// PUTTING A CHANGE BACK, FROM WHAT WAS WRITTEN DOWN (26 December 2026: "Everything it does is undoable", and "the same conversation, cards
// and state on phone and computer").
//
// The Undo on a toast was a function held in memory: gone with the toast, with the page, and never on his other device. An Undo here is data,
// kept on the line that says what was done: a few steps, each naming one record, what to put back, and the record's fingerprint as the change
// left it. Played back on any device, up to seven days on.
//
// HONEST (10/10 item 10): a record edited since is left alone, and the caller is told its name. A step that cannot be written throws, after
// every other step has been tried, so the screen says it did not go through.
//
// Pure but for the writes it is handed (carryOut.ts, OwnWrites).

import { hashPayload } from "../../substrate/canonical";
import type { Json } from "../../substrate/contracts";
import type { SavedEntity } from "../../paste/smartPaste";
import type { SetLogged } from "../../capture/logSpokenSet";
import type { OwnWrites } from "./carryOut";
import type { DeletedOf, RestoredOf } from "./changes";
import type { EditOf } from "./edits";
import type { OtherChange } from "./otherChanges";
import type { Kept } from "../../rules/lesson";

/** Which records a step may name. Everything else his words can save goes back through its own saved entry. */
export type StepKind = EditOf | "area";
export type UndoStep =
  /** A thing his words saved: removed, or (a person's card) put back as it was. */
  | { act: "unsave"; entity: SavedEntity; v?: string }
  | { act: "drop"; of: StepKind; id: string; name: string; v?: string }
  | { act: "put"; of: "task" | "event"; id: string; name: string; data: Record<string, unknown> }
  /** One thing deleted by its name, back under its own id, with what was filed under it. */
  | { act: "restore"; of: DeletedOf; id: string; name: string; data: Record<string, unknown>; links?: string[] }
  /** One thing put back from the Trash, deleted again: the copy is kept as it was, so it can still come back. */
  | { act: "trash"; of: RestoredOf; id: string; name: string }
  /** Lines this put on the end of a note, taken off again. */
  | { act: "cut"; id: string; name: string; lines: string[] }
  /** Fields put back as they were; null is a field it did not have. */
  | { act: "fields"; of: EditOf; id: string; name: string; data: Record<string, unknown>; v?: string }
  /** Something he told it: `words` puts back what it said before, and without them it is forgotten again. `now` is what this change left there. */
  | { act: "fact"; of: "strand" | "memory"; id: string; name: string; now: string; words?: string }
  | { act: "unrevoke"; id: string; name: string }
  /** A bill marked paid, a budget, a balance, a number logged, a stretch kept free: put back to `was`, and null is nothing there before. */
  | { act: "other"; change: OtherChange; id: string; name: string; was: Record<string, unknown> | null }
  /** A line of a note said another way, said as it was; one taken out, back under the line it stood under. */
  | { act: "reword"; id: string; name: string; line: string; to: string; after?: string }
  /** What a fix of his taught, forgotten again, with the rule it took the place of back. `to`: what it left there. */
  | { act: "unlearn"; name: string; to: string; kept: Kept }
  /** A line of a note ticked off, back on. */
  | { act: "tick"; id: string; name: string; line: string; done: boolean }
  | { act: "set"; where: SetLogged["where"]; name: string; at: SetLogged["at"]; /** The weight and reps it had; absent takes the set off. */ back?: { w?: number; r?: number } };

/** What a record looks like now, in one short word, so a later look can tell whether anybody has touched it since. */
export const fingerprint = async (record: unknown): Promise<string | undefined> => (record === null || record === undefined ? undefined : (await hashPayload(1, record as Json)).slice(0, 24));

/** Play the steps back. `left`: the names of what had been edited since, and so was not touched. */
export async function playSteps(steps: readonly UndoStep[], own: OwnWrites): Promise<{ left: string[] }> {
  const left: string[] = [];
  let missed = false;
  const touched = async (name: string, v: string | undefined, now: () => Promise<unknown>): Promise<boolean> => {
    if (v === undefined) return false;
    if (await fingerprint(await now()) === v) return false;
    left.push(name);
    return true;
  };
  for (const s of steps) {
    try {
      switch (s.act) {
        case "unsave":
          if (!await touched(s.entity.title, s.v, () => own.readSaved(s.entity))) await own.unsave(s.entity);
          break;
        case "drop":
          if (!await touched(s.name, s.v, () => own.read(s.of, s.id))) await own.drop(s.of, s.id);
          break;
        case "put":
          // Already there again (another device, or an earlier try): that is what was asked for.
          if (!await own.read(s.of, s.id) && !await own.put(s.of, s.id, s.data)) missed = true;
          break;
        case "fields":
          if (!await touched(s.name, s.v, () => own.read(s.of, s.id)) && !await own.fields(s.of, s.id, s.data)) missed = true;
          break;
        case "restore": if (!await own.restore(s.of, s.id, s.data, s.links ?? [])) missed = true; break;
        case "trash": if (!await own.reTrash(s.of, s.id)) missed = true; break;
        case "cut": if (!await own.cut(s.id, s.lines)) left.push(s.name); break;
        case "fact": {
          const now = await own.fact(s.of, s.id);
          if (now === null ? s.words !== undefined : now !== s.now && now !== s.words) left.push(s.name);
          else if (s.words === undefined) { if (now !== null) await own.dropFact(s.of, s.id); }
          else if (now !== s.words && !await own.setFact(s.of, s.id, s.words)) missed = true;
          break;
        }
        case "unrevoke": if (!await own.unrevoke(s.id)) missed = true; break;
        case "other": { const r = await own.putOther(s.change, s.id, s.was); if (r === "changed") left.push(s.name); else if (!r) missed = true; break; }
        case "reword": if (!await own.reword(s.id, s.line, s.to, s.after)) left.push(s.name); break;
        case "tick": if (!await own.tick(s.id, s.line, s.done)) left.push(s.name); break;
        case "unlearn": if (await own.unlearn?.(s.kept, s.to) === "changed") left.push(s.name); break;
        case "set": {
          const at = { where: s.where, name: s.name, at: s.at };
          if (!await (s.back ? own.amendSet(at, s.back) : own.removeSet(at))) missed = true;
          break;
        }
      }
    } catch { missed = true; }
  }
  if (missed) throw new Error("undo incomplete");
  return { left };
}
