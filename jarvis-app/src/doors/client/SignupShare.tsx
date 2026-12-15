import PageHeader from "../../shared/PageHeader";
import { Group, FieldRow } from "../../shared/FormSheet";
import { Check, CircleSlash } from "../../shared/icons";
import { monthDay } from "../../money/bills";

// THE CLIENT'S DOOR, SCREEN 6: SIGNUP (Dave's order, 2026-12-14: "what is shared with the coach, in plain words, before anything is shared";
// the walls: "client data never flows into Dave's personal record; a client's log is the client's record; what the coach sees is stated in
// plain words at signup"). Preview.
//
// Two lists, said before the one button that shares: what the coach sees, and what the coach never sees. The mark says which list a line is
// in by its shape (a check, a circle struck through), never by colour alone. Nothing is shared until Share is tapped; Not Now shares nothing.
// After, the same words stand, now true, with the date, and Stop Sharing.

const SEES = [
  "The Workouts You Log, Set by Set",
  "The Notes You Write on a Workout",
  "What Has Moved, Read From Your Own Log",
];
const NEVER = [
  "Anything You Do Outside Your Workouts",
  "Your Calendar, Tasks, Notes or Messages",
  "Your Record Mixed into Anyone Else’s",
];

function Lines({ lines, yes }: { lines: string[]; yes: boolean }) {
  return (
    <div className="pad-x list-card"><div className="card list-card-ruled pad">
      {lines.map((l) => (
        <div className={"k-share-line" + (yes ? " yes" : "")} key={l}>
          {yes ? <Check className="ic" aria-hidden="true" /> : <CircleSlash className="ic" aria-hidden="true" />}
          <span className="k-share-t">{l}</span>
        </div>
      ))}
    </div></div>
  );
}

export default function SignupShare({ coach, name, onName, sharedAt, onShare, onNotNow, onStop }: {
  coach: string; name: string; onName: (v: string) => void;
  /** Absent: nothing is shared yet. */
  sharedAt?: string;
  onShare: () => void; onNotNow: () => void; onStop: () => void;
}) {
  return (
    <div className="screen ruled health-ruled wo-screen">
      <PageHeader title={sharedAt ? "Shared" : "Before You Share"} />
      {!sharedAt && (
        // The field rows are styled inside the form scope (.xs) only, which a sheet gives them; a page gives it here. The head is
        // the page's own quiet head, as the two lists below wear, not a sheet's eyebrow.
        <>
        <div className="sh2 sh2-quiet"><span className="t">You</span></div>
        <Group className="xs">
          <FieldRow label="Name" value={name} onChange={onName} ariaLabel="Your Name" autoComplete="name" />
        </Group>
        </>
      )}
      <div className="sh2 sh2-quiet"><span className="t">{coach + " Sees"}</span>
        {sharedAt && <span className="sec-left"><span className="fact date">{"Since " + monthDay(sharedAt)}</span></span>}
      </div>
      <Lines lines={SEES} yes />
      <div className="sh2 sh2-quiet"><span className="t">{coach + " Never Sees"}</span></div>
      <Lines lines={NEVER} yes={false} />
      <div className="pad-x sheet-actions">
        {sharedAt ? (
          <button type="button" className="btn btn-secondary btn-block" onClick={onStop}>Stop Sharing</button>
        ) : (
          <>
            <button type="button" className="btn btn-primary btn-launch btn-block" onClick={onShare}>{"Share with " + coach}</button>
            <button type="button" className="btn btn-secondary btn-block" onClick={onNotNow}>Not Now</button>
          </>
        )}
      </div>
      <div className="screen-foot" />
    </div>
  );
}
