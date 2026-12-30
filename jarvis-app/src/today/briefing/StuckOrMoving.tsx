import { useState } from "react";
import { KindGlyph } from "../../shared/anatomy";
import { pressable } from "../../shared/pressable";
import type { Pushed } from "./push";

// Dave, 26 December 2026, on his phone, of the Briefing as it first shipped. Of about twenty-five names run together in one sentence:
// "That's a huge eyesore. We can't render something like that on a page ... it's not useful whatsoever." Of the bars under the rows:
// "They don't look like progress bars ... I had to do like a double take." So the steady ones are one line until he opens it, and how
// far along is a short meter under the count.

/** What the steady ones have in common, in one short sentence read from the same reasons their own lines give. Never a count: the
 *  number stands at the right of the line. */
export function steadySays(steady: Pushed[]): string {
  const none = steady.filter((t) => t.why === "No Tasks Yet").length, done = steady.filter((t) => t.why === "Everything Is Done").length;
  if (none === steady.length) return "None of them has a task yet.";
  if (done === steady.length) return "Everything on them is done.";
  if (none * 2 > steady.length) return "Most have no tasks yet.";
  return "They are where you left them.";
}

/** The Briefing's goals and projects, by what each asks of him (today/briefing/push.ts). Lines on the page, drawn like every other line of
 *  Needs You; colour only where something is behind. An empty group is not drawn. */
export default function StuckOrMoving({ things, open }: { things: Pushed[]; open?: (t: Pushed) => void }) {
  const stuck = things.filter((t) => t.state === "stuck"), moving = things.filter((t) => t.state === "moving"), steady = things.filter((t) => t.state === "steady");
  const [shown, setShown] = useState(false);
  const line = (t: Pushed, fact: string | undefined, tone?: "due") => {
    const share = t.total ? Math.max(0, Math.min(1, (t.done ?? 0) / t.total)) : null;
    return <button key={t.kind + t.id} className="hg-line" disabled={!open} onClick={() => open?.(t)}>
      <KindGlyph kind={t.kind} />
      <span className="hg-line-words">{t.title}{fact && <span className={"detail" + (tone ? " core-tone-due" : "")}>{fact}</span>}</span>
      {/* HOW FAR ALONG IS A METER, NEVER A LINE (Dave, 26 December 2026, on his phone: "on the progress bars, those actually look like
          divider lines. They don't look like progress bars ... I had to do like a double take"). It ran the width of the row at its foot,
          in ink, where a divider goes. It is a short green meter under the count now, at the right, so a column of them reads down the
          list, and the row keeps its own thin line. */}
      {t.total ? <span className="hg-line-right"><span><b>{t.done ?? 0}</b> of {t.total}</span>
        {share !== null && <span className="hg-meter" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></span>}</span> : null}
    </button>;
  };
  return <>
    {stuck.length > 0 && <div className="hg-group"><div className="micro">Needs a Push</div>{stuck.map((t) => line(t, t.why, "due"))}</div>}
    {moving.length > 0 && <div className="hg-group"><div className="micro">Moving</div>{moving.map((t) => line(t, t.next ? "Next: " + t.next : t.why))}</div>}
    {/* HOLDING STEADY IS ONE LINE UNTIL HE OPENS IT (Dave, 26 December 2026, on his phone, of twenty-five names run together in one
        sentence; his words are at the top of this file). These ask nothing of him, so they take one line: the name of the group,
        what they have in common, and how many. A tap lists them as plain lines, each with why it is steady. One or two are still
        said by name, because that is shorter than a count. */}
    {steady.length > 0 && steady.length <= 2 && <div className="hg-group"><div className="micro">Holding Steady</div>
      <p className="hg-said">{steady.map((t, i) => <span key={t.kind + t.id}>{i > 0 && "and "}
        {open ? <span className="said-name" {...pressable(() => open(t))}>{t.title}</span> : t.title}{" "}</span>)}
        {steady.length === 1 ? "is where you left it." : "are where you left them."}</p></div>}
    {steady.length > 2 && <div className="hg-group">
      <button type="button" className="hg-steady" aria-expanded={shown} onClick={() => setShown(!shown)}>
        <span className="hg-steady-words"><span className="micro">Holding Steady</span><span className="hg-steady-says">{steadySays(steady)}</span></span>
        <span className="hg-steady-n">{steady.length}</span>
      </button>
      {shown && steady.map((t) => line(t, t.why))}
    </div>}
  </>;
}
