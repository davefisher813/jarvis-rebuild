import { useState, type ReactNode } from "react";
import { ChooseRows } from "../core/picks";
import { KindGlyph } from "../shared/anatomy";
import { Check } from "../shared/icons";
import AskCard from "./AskCard";
import { actOf, canUndo, isStale, type Ask, type Job, type Plan } from "./ask";
import { kindOfAsk, underAsk } from "./askRow";
import type { ChatMessage } from "./ChatService";
import { CANCEL_LABEL, cardFace, confirmLabel, subjectOf } from "./tools/proposals";

// ONE LINE OF THE CONVERSATION THAT NEEDS HIM, OR DID (Dave's order, 26 December 2026; the team's agreement, 22 December 2026). The same
// record in every state it has: a card while it is the one open, one plain row while another is, a card that takes no second tap while it is
// being done, and then an ordinary line that says what was done, with Undo on it, or what was not, with the way to try that again.
//
// Nothing here opens, answers or takes the keyboard by itself. Every handler below is his tap.

export interface AskActs {
  yes(m: ChatMessage, a: Ask): void;
  no(m: ChatMessage, a: Ask): void;
  pick(m: ChatMessage, a: Ask, key: string): void;
  /** He answers in his own words, in the one box. */
  words(m: ChatMessage, a: Ask): void;
  edit(m: ChatMessage, a: Ask, key: string, value: string): void;
  open(m: ChatMessage, a: Ask): void;
  retry(m: ChatMessage, a: Ask): void;
  undo(m: ChatMessage): void;
  /** The other half of the day, when he said neither. */
  flip(m: ChatMessage, a: Ask): void;
  /** A message he said yes to, opened again: he sends it from Messages or from Email. */
  show(m: ChatMessage, a: Ask): void;
  /** Every job of a plan that can still be taken back, last one first. */
  undoAll(ids: string[]): void;
  /** What HAiGEN may do, where the setting that stands in the way is his to move. */
  allow(): void;
  /** Why he waved a suggestion off, when he cares to say; "later" takes a reason back. */
  because(m: ChatMessage, a: Ask, why: "fine" | "stop" | "later"): void;
}
/** How long a suggestion he waved off still asks why, quietly, under its line. */
const WHY_FOR_MS = 10 * 60_000;
const FLIP_FOR_MS = 24 * 3_600_000;
/** A quiet way on under a finished line. */
export interface LineAct { label: string; onTap: () => void }

/** What a screen reader calls the card. */
export function askName(a: Ask): string {
  if (a.kind === "suggestion") return "Suggestion";
  if (a.kind === "question") return "Question";
  if (a.kind === "choice") return "Choice";
  return a.tool ? "Proposed Change" : "Approval Required";
}
export default function AskLine({ m, a, open, now, on, line }: {
  m: ChatMessage;
  a: Ask;
  /** The one card open (ask.ts, whichOpen). */
  open: boolean;
  now: number;
  on: AskActs;
  /** Draws a finished line, as every other line of the conversation is drawn. */
  line: (m: ChatMessage, acts: LineAct[]) => ReactNode;
}) {
  const c = actOf(a.act);
  if (a.state === "running" || (a.state === "open" && open && !isStale(a, now))) {
    const face = c ? cardFace(c, new Date(now)) : null, few = a.options && a.options.length <= 2 && !a.options.some((o) => o.sub) ? a.options : null;
    const words = { name: askName(a), mid: m.id, ...(a.by ? { by: a.by } : {}), lines: [a.title, ...(a.lines ?? [])], ...(face ? { rows: face.rows } : {}), ...(a.clash ? { clash: a.clash } : {}), ...(a.why ? { why: a.why } : {}), ...(a.quoted ? { quoted: true } : {}), danger: !!a.danger, working: a.state === "running", onNo: () => on.no(m, a) };
    if (a.kind === "choice" || (a.kind === "question" && a.options?.length)) {
      // One way offered, and a gap his own words fill ("What Time?" and All Day): saying it is the way, and the one offered is the other.
      if (a.kind === "choice" && a.fill && few?.length === 1) return <AskCard {...words} no="Not Now" yes="Answer" onYes={() => on.words(m, a)} also={few[0]!.label} onAlso={() => on.pick(m, a, few[0]!.key)} />;
      return <AskCard {...words} no="Not Now"
        {...(few?.[0] ? { yes: few[0].label, onYes: () => on.pick(m, a, few[0]!.key) } : {})}
        {...(few?.[1] ? { also: few[1].label, onAlso: () => on.pick(m, a, few[1]!.key) } : {})}
        onOther={() => on.words(m, a)}>
        {!few && <ChooseRows rows={(a.options ?? []).map((o) => ({ id: o.key, label: o.label, ...(o.sub ? { sub: o.sub } : {}) }))} onPick={(key) => on.pick(m, a, key)} />}
      </AskCard>;
    }
    // One or two ways to settle it, and never the box: he can always just say what he wants.
    if (a.kind === "suggestion" && a.options?.length) {
      const [first, second] = a.options;
      return <AskCard {...words} yes={first!.label} onYes={() => on.pick(m, a, first!.key)} {...(second ? { also: second.label, onAlso: () => on.pick(m, a, second.key) } : {})} />;
    }
    if (a.kind === "question") return <AskCard {...words} yes="Answer" onYes={() => on.words(m, a)} />;
    return <AskCard {...words} no={CANCEL_LABEL} yes={a.yes ?? (c ? confirmLabel(c) : "Yes")} onYes={() => on.yes(m, a)} onEdit={(key, value) => on.edit(m, a, key, value)} />;
  }
  if (a.state === "open") {
    // Folded: what it asks and what about, on one row, and a tap opens it where it stands.
    const under = underAsk(a);
    return <button type="button" className="hg-line ask-row" data-mid={m.id} onClick={() => on.open(m, a)}>
      <KindGlyph kind={kindOfAsk(a)} /><span className="hg-line-words"><span>{a.title}</span>{under && <span className="facts">{under.map((f, i) => <span className="fact" key={i} {...(c?.kind === "draft_message" ? { "data-user-text": "" } : {})}>{f}</span>)}</span>}</span>
    </button>;
  }
  if (a.state === "queued") {
    return <div className="ask-next" data-mid={m.id}><span className="ask-next-words">{c ? subjectOf(c) : a.title}</span><span className="fact">Next</span></div>;
  }
  const acts: LineAct[] = [
    ...(a.state === "done" && c?.kind === "draft_message" && c.medium ? [{ label: confirmLabel(c), onTap: () => on.show(m, a) }] : []),
    ...(a.state === "failed" && a.never ? [{ label: "Open AI Permissions", onTap: () => on.allow() }] : []),
    ...(a.state === "failed" ? [{ label: a.look ? "Look Again" : "Try Again", onTap: () => on.retry(m, a) }] : []),
    ...(a.state === "done" && a.rest ? [{ label: "Try the Rest Again", onTap: () => on.retry(m, a) }] : []),
    ...(canUndo(a, now) ? [{ label: "Undo", onTap: () => on.undo(m) }] : []),
    // For as long as it is likely to be noticed: after that the time is changed like any other.
    ...(a.state === "done" && a.flip && now - a.at < FLIP_FOR_MS ? [{ label: a.flip.label, onTap: () => on.flip(m, a) }] : []),
    ...(a.state === "declined" && a.idea?.why === "later" && now - a.at < WHY_FOR_MS ? [{ label: "It’s Fine as It Is", onTap: () => on.because(m, a, "fine") }, { label: a.idea.raised ? "Stop Showing These Here" : "Stop Suggesting This Kind", onTap: () => on.because(m, a, "stop") }] : []),
    ...(a.state === "declined" && a.idea?.why === "stop" && now - a.at < WHY_FOR_MS ? [{ label: a.idea.raised ? "Show These Again" : "Suggest These Again", onTap: () => on.because(m, a, "later") }] : []),
  ];
  return <>{line(m, acts)}</>;
}

/** Several jobs from one ask: what he asked for, how far it is, and every job's own line, in order. A job that is done is one short line, and a
 *  tap opens the whole of it, with its own Undo. One that needs him, or did not go through, stands open: it is the part to look at. */
export function PlanLine({ m, plan, said = false, jobs, openId, now, on, line, find }: {
  m: ChatMessage;
  plan: Plan;
  /** His own line, in those words, stands right above it: they are not said twice. */
  said?: boolean;
  jobs: readonly Job[];
  openId: string | null;
  now: number;
  on: AskActs;
  line: (m: ChatMessage, acts: LineAct[]) => ReactNode;
  find: (id: string) => ChatMessage | undefined;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const done = jobs.filter((j) => j.ask.state === "done"), not = jobs.filter((j) => j.ask.state === "failed" || j.ask.state === "blocked").length, back = jobs.filter((j) => j.ask.state === "undone").length;
  const undo = done.filter((j) => canUndo(j.ask, now)), one = (n: number, w: string) => (n > 0 ? `${n} ${w}` : null);
  // A message is written, and nobody has it until he sends it: it is counted as that, and never as something done.
  const isDraft = (a: Ask) => actOf(a.act)?.kind === "draft_message", drafts = done.filter((j) => isDraft(j.ask)).length, did = done.length - drafts, all = done.length === plan.n;
  const facts: [string | null, string?][] = [
    [did > 0 || !all ? (!all ? `${did} of ${plan.n} Done` : drafts ? `${did} Done` : plan.n === 2 ? "Both Done" : `All ${plan.n} Done`) : null, all ? "good" : undefined],
    [drafts > 0 ? (drafts === 1 ? "Message Ready, Not Sent" : `${drafts} Messages Ready, Not Sent`) : null], [one(not, "Not Done"), "warn"], [one(back, "Undone")],
  ];
  return <div className="ask-plan" role="group" aria-label="Plan" data-mid={m.id}>
    {!said && <div className="ask-plan-title chat-text" data-user-text="">{plan.title}</div>}
    <div className="facts">{facts.map(([words, tone]) => words && <span key={words} className={"fact" + (tone ? " " + tone : "")}>{words}</span>)}</div>
    {jobs.map((j) => {
      const x = find(j.id);
      if (!x) return null;
      const a = j.ask, whole = <AskLine key={j.id} m={x} a={a} open={openId === j.id} now={now} on={on} line={line} />;
      if (a.state !== "done" || a.rest) return whole;
      const [first, ...rest] = x.data.text.split("\n").filter(Boolean);
      return <div key={j.id} className="ask-job" {...(shown === j.id ? {} : { "data-mid": j.id })}>
        <button type="button" className="hg-line ask-row" aria-expanded={shown === j.id} onClick={() => setShown(shown === j.id ? null : j.id)}>
          {isDraft(a) ? <KindGlyph kind="mail" /> : <span className="core-line-glyph"><Check className="ic ask-job-done" /></span>}<span className="hg-line-words"><span>{first}</span>{rest.length > 0 && <span className="facts">{rest.map((t, i) => <span className="fact" key={i}>{t}</span>)}</span>}</span>
        </button>
        {shown === j.id && whole}
      </div>;
    })}
    {undo.length > 1 && <div className="chat-acts"><button type="button" className="answer-door" onClick={() => on.undoAll(undo.map((j) => j.id))}>{undo.length === 2 ? "Undo Both" : `Undo All ${undo.length}`}</button></div>}
  </div>;
}
