import { KindGlyph } from "../../shared/anatomy";
import { pressable } from "../../shared/pressable";
import type { Pushed } from "./push";

/** The Briefing's goals and projects, by what each asks of him (today/briefing/push.ts). Lines on the page, drawn like every other line of
 *  Needs You; colour only where something is behind. An empty group is not drawn. */
export default function StuckOrMoving({ things, open }: { things: Pushed[]; open?: (t: Pushed) => void }) {
  const stuck = things.filter((t) => t.state === "stuck"), moving = things.filter((t) => t.state === "moving"), steady = things.filter((t) => t.state === "steady");
  const line = (t: Pushed, fact: string | undefined, tone?: "due") => {
    const share = t.total ? Math.min(1, (t.done ?? 0) / t.total) : null;
    return <button key={t.kind + t.id} className={"hg-line" + (share !== null && !tone ? " hg-line-barred" : "")} disabled={!open} onClick={() => open?.(t)}>
      <KindGlyph kind={t.kind} />
      <span className="hg-line-words">{t.title}{fact && <span className={"detail" + (tone ? " core-tone-due" : "")}>{fact}</span>}</span>
      {t.total ? <span className="hg-line-right"><b>{t.done ?? 0}</b> of {t.total}</span> : null}
      {share !== null && !tone && <span className="hg-bar" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></span>}
    </button>;
  };
  return <>
    {stuck.length > 0 && <div className="hg-group"><div className="micro">Needs a Push</div>{stuck.map((t) => line(t, t.why, "due"))}</div>}
    {moving.length > 0 && <div className="hg-group"><div className="micro">Moving</div>{moving.map((t) => line(t, t.next ? "Next: " + t.next : t.why))}</div>}
    {steady.length > 0 && <div className="hg-group"><div className="micro">Holding Steady</div>
      <p className="hg-said">{steady.map((t, i) => <span key={t.kind + t.id}>{i > 0 && i === steady.length - 1 && "and "}
        {/* A name in a sentence is words, so it wraps with the sentence and its comma never starts a line. */}
        {open ? <span className="said-name" {...pressable(() => open(t))}>{t.title}</span> : t.title}{i < steady.length - 2 ? "," : ""}{" "}</span>)}
        {steady.length === 1 ? "is where you left it." : "are where you left them."}</p></div>}
  </>;
}
