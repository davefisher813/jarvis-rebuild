import { useState, type ReactNode } from "react";
import { ChooseRows } from "../core/picks";
import { KindGlyph, type RowKind } from "../shared/anatomy";
import { Check } from "../shared/icons";
import AskCard from "./AskCard";
import { actOf, canUndo, isStale, type Ask, type Job, type Plan } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { IdeaKind } from "./ideas";
import { CANCEL_LABEL, cardFace, confirmLabel, subjectOf } from "./tools/proposals";
import type { DeletedOf } from "./tools/changes";
import type { EditOf } from "./tools/edits";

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
const OF: Record<EditOf | DeletedOf, RowKind> = { task: "task", event: "event", note: "note", project: "project", goal: "goal", person: "person", waiting: "person", bill: "money", expense: "money", strand: "insight", memory: "insight" };
const IDEA_OF: Record<IdeaKind, RowKind> = { clash: "event", bill: "money", follow: "person", late: "task", moved: "task", birthday: "person" };
const glyphFor = (a: Ask): RowKind => {
  if (a.idea) return IDEA_OF[a.idea.kind];
  const c = actOf(a.act);
  switch (c?.kind) {
    case "move_event": case "cancel_events": return "event";
    case "track": return c.side === "owe" ? "task" : "person";
    case "revoke_decision": case "capture_decision": return "decision";
    case "log_set": case "amend_set": return "gym";
    case "draft_message": return "mail";
    case "edit": case "delete_record": return OF[c.of];
    case "pay_bill": case "set_budget": case "set_balance": case "add_sub": return "money";
    case "create_record": return c.of === "area" ? "insight" : c.of;
    case "log_metric": return "health";
    case "protect": return "event";
    case "add_to_note": return "note";
    case "remember": return "insight";
    case "save": {
      const k = c.plan[0]?.kind;
      return k === "event" || k === "note" || k === "person" || k === "decision" ? k : k === "bill" || k === "expense" ? "money" : k === "fact" ? "insight" : "task";
    }
    case "create_task": case "update_task": case "delete_tasks": case "correct": return "task";
    default: return a.question || a.by ? "assistant" : "insight";
  }
};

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
    const words = { name: askName(a), mid: m.id, lines: [a.title, ...(a.lines ?? [])], ...(face ? { rows: face.rows } : {}), ...(a.clash ? { clash: a.clash } : {}), ...(a.why ? { why: a.why } : {}), danger: !!a.danger, working: a.state === "running", onNo: () => on.no(m, a) };
    if (a.kind === "choice" || (a.kind === "question" && a.options?.length)) {
      return <AskCard {...words} no="Not Now"
        {...(few?.[0] ? { yes: few[0].label, onYes: () => on.pick(m, a, few[0]!.key) } : {})}
        {...(few?.[1] ? { also: few[1].label, onAlso: () => on.pick(m, a, few[1]!.key) } : {})}>
        {!few && <ChooseRows rows={(a.options ?? []).map((o) => ({ id: o.key, label: o.label, ...(o.sub ? { sub: o.sub } : {}) }))} onPick={(key) => on.pick(m, a, key)} />}
        {a.state === "open" && <button type="button" className="answer-door ask-other" onClick={() => on.words(m, a)}>Something Else</button>}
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
    // Folded: what it asks, on one row, and a tap opens it where it stands.
    return <button type="button" className="hg-line ask-row" data-mid={m.id} onClick={() => on.open(m, a)}>
      <KindGlyph kind={glyphFor(a)} /><span className="hg-line-words"><span>{a.title}</span>{c && !a.title.includes(subjectOf(c)) && <span className="facts"><span className="fact">{subjectOf(c)}</span></span>}</span>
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
    ...(a.state === "declined" && a.idea?.why === "later" && now - a.at < WHY_FOR_MS ? [{ label: "It’s Fine as It Is", onTap: () => on.because(m, a, "fine") }, { label: "Stop Suggesting This Kind", onTap: () => on.because(m, a, "stop") }] : []),
    ...(a.state === "declined" && a.idea?.why === "stop" && now - a.at < WHY_FOR_MS ? [{ label: "Suggest These Again", onTap: () => on.because(m, a, "later") }] : []),
  ];
  return <>{line(m, acts)}</>;
}

/** Several jobs from one ask: what he asked for, how far it is, and every job's own line, in order. A job that is done is one short line, and a
 *  tap opens the whole of it, with its own Undo. One that needs him, or did not go through, stands open: it is the part to look at. */
export function PlanLine({ m, plan, jobs, openId, now, on, line, find }: {
  m: ChatMessage;
  plan: Plan;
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
  return <div className="ask-plan" role="group" aria-label="Plan" data-mid={m.id}>
    <div className="ask-plan-title chat-text" data-user-text="">{plan.title}</div>
    <div className="facts">
      {(did > 0 || !all) && <span className={all ? "fact good" : "fact"}>{all ? (drafts ? `${did} Done` : `All ${plan.n} Done`) : `${did} of ${plan.n} Done`}</span>}
      {drafts > 0 && <span className="fact">{drafts === 1 ? "Message Ready, Not Sent" : `${drafts} Messages Ready, Not Sent`}</span>}
      {not > 0 && <span className="fact warn">{one(not, "Not Done")}</span>}
      {back > 0 && <span className="fact">{one(back, "Undone")}</span>}
    </div>
    {jobs.map((j) => {
      const x = find(j.id);
      if (!x) return null;
      const a = j.ask, whole = <AskLine key={j.id} m={x} a={a} open={openId === j.id} now={now} on={on} line={line} />;
      if (a.state !== "done" || a.rest) return whole;
      const [first, ...rest] = x.data.text.split("\n").filter(Boolean);
      return <div key={j.id} className="ask-job" {...(shown === j.id ? {} : { "data-mid": j.id })}>
        <button type="button" className="hg-line ask-row" aria-expanded={shown === j.id} onClick={() => setShown(shown === j.id ? null : j.id)}>
          {isDraft(a) ? <KindGlyph kind="mail" /> : <Check className="ic ask-job-done" />}<span className="hg-line-words"><span>{first}</span>{rest.length > 0 && <span className="facts">{rest.map((t, i) => <span className="fact" key={i}>{t}</span>)}</span>}</span>
        </button>
        {shown === j.id && whole}
      </div>;
    })}
    {undo.length > 1 && <div className="chat-acts"><button type="button" className="answer-door" onClick={() => on.undoAll(undo.map((j) => j.id))}>Undo All {undo.length}</button></div>}
  </div>;
}
