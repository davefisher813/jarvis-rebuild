import AskCard from "../AskCard";
import { CANCEL_LABEL, cardLines, confirmLabel, type Proposal } from "./proposals";

// THE CARDS IN THE THREAD (chat box order, 2026-10-24: "every consequential action shows its EXACT content before it can happen").
//
// Every one is the chat's one card (chat/AskCard.tsx): the card's own lines (proposals.ts, cardLines), whole and in order, so what the person
// reads is what the change will do and nothing the model said, with what acts on it inside.
//
//   open      the question and the content, then the change named for what it does (Add Task, Mark Done, Move Task) and Not Now.
//   working   the tap was accepted and the change is being made; it says so until the receipt lands.
//   expired   five minutes passed. The content stays so the person can see what it was, the grey line says nothing was changed, and the
//             only button closes it. There is no way to approve it.
//
// Tapping Not Now or the change itself is the person's alone: nothing in this file can make either happen without a tap.

export default function ProposalCards({ proposals, onApprove, onCancel, onDismiss }: {
  proposals: Proposal[];
  onApprove(p: Proposal): void;
  onCancel(p: Proposal): void;
  onDismiss(p: Proposal): void;
}) {
  return <>{proposals.map((p) => {
    const ended = p.state === "expired";
    return <AskCard key={p.id} name="Proposed Change" lines={cardLines(p.content)} working={p.state === "approved"}
      {...(ended ? { ended: "Timed out · Nothing was changed", no: "Dismiss" } : { yes: confirmLabel(p.content), no: CANCEL_LABEL })}
      onYes={() => onApprove(p)} onNo={() => (ended ? onDismiss(p) : onCancel(p))} />;
  })}</>;
}
