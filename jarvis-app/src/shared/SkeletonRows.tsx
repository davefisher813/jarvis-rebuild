// A LIST THAT IS STILL BEING READ (rewritten 27 December 2026; Dave: "haigens visuals and loading, processing, ect still are subpar").
// It was grey bars and a row of circles inside a rounded box: the boxed card his redesign retired on every real page ("lines on the
// page, never boxes"), so a wait looked like a different app from the page that replaced it, and the page jumped when it arrived.
// Now it is the page's own line, unfilled: a mark on the page margin, words where words go, the app's row height, no box and no rule.
// It stands under the page's real head, which is already drawn, and it draws nothing for the first 400 ms (his pick fine:47, "Show
// status after 400 ms"), so a read that is quick never flickers. The classes are the ones the tests and the walks already look for.
export default function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="skel-rows" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div className="skel-row" key={i}>
          <div className="skel-mark" />
          <div className="skel-stack"><div className="skel-line" /><div className="skel-line short" /></div>
        </div>
      ))}
    </div>
  );
}
