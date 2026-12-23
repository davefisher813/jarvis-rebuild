import { draftWord } from "./keptDraft";

/** The line over a form that opened on a draft. Nothing when it opened fresh. */
export default function DraftNote({ at }: { at: number | null }) {
  return at === null ? null : <div className="input-hint xs-note draft-note" role="status">{draftWord(at)}</div>;
}
