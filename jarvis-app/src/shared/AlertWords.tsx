import { Fragment } from "react";

// AN ALERT'S WORDS, WRAPPED CLEANLY (Dave, 24 December 2026: "Can you please fix all of these alert visuals"). The words are the app's own copy
// ("Offline · Showing Saved Mail"), unchanged; what changes is where a line may turn. Each part keeps to its own line when the line is full, and
// the dot between two parts is drawn in the lead of the part after it, which the stylesheet clips at a line's start: never a dot left hanging at the
// end of a line (his rule of 5 October 2026, D7). One place, for the strip on Today, the strip on Email and Email's notes.

/** The words, with a place to break after an @, a dot, a hyphen or an underscore. A narrow column (a 360 phone, large text) then
 *  cuts an address as "dave.fisher@" and "icloud.com", not "icloud.co" and "m". A <wbr> adds no character: the text, what a
 *  screen reader says and what is copied are the words themselves. */
export function Words({ text }: { text: string }) {
  const bits = text.match(/[^@._-]+[@._-]?|[@._-]/g) ?? [text];
  return <>{bits.map((b, i) => <Fragment key={i}>{i > 0 && <wbr />}{b}</Fragment>)}</>;
}

const DOT = " \u00B7 ";

export default function AlertWords({ text }: { text: string }) {
  return (
    <span className="alert-words">
      {text.split(DOT).map((t, i) => <span className="alert-part" key={i}>{i > 0 && <span className="alert-dot">{DOT}</span>}<Words text={t} /></span>)}
    </span>
  );
}
