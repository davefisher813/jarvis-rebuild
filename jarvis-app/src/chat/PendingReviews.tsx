import type { AskNeed } from "./askNeeds";

/** Full Day's one door to the cards still waiting on him in his conversations. Each is a line of its own on Needs You; here it is how many, and a tap goes to
 *  the first of them. */
export default function PendingReviews({ waiting }: { waiting: readonly AskNeed[] }) {
  return <div className="pad-x"><button type="button" className="btn btn-secondary btn-block" onClick={() => waiting[0]!.open()}>
    Review HAiGEN Changes ({waiting.length})
  </button></div>;
}
