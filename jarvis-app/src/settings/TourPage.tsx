import LargeTitleNav from "../shared/LargeTitleNav";
import type { LineIcon } from "../shared/lineIcons";
import { Card, Head, Row, Wrap } from "./kit";

// THE TOUR IS A PAGE HE OPENS, NEVER A POP-UP (fine:98 "Optional labeled tour"). Each part of the app by the name it wears on screen, and
// what it is for. Nothing here is marked done, counted or offered twice.
const PARTS: { head: string; rows: { icon: LineIcon; label: string; meta: string }[] }[] = [
  { head: "The Main Screen", rows: [
    { icon: "chat", label: "The Conversation", meta: "Your Day Comes First, Then Whatever You Ask" },
    { icon: "edit", label: "The Message Box", meta: "Type, Talk or Paste, and HAiGEN Files It" },
    { icon: "layers", label: "The Sidebar", meta: "Every Page, Your Chats and Settings" },
  ] },
  { head: "Your Pages", rows: [
    { icon: "task", label: "Full Day and Tasks", meta: "What Is Due, and the Whole Day" },
    { icon: "calendar", label: "Schedule", meta: "Your Week, and the Time You Protect" },
    { icon: "mail", label: "Email", meta: "What Needs You, and What Is Waiting" },
    { icon: "money", label: "Money", meta: "Bills, Balances and What You Spend" },
    { icon: "brain", label: "Brain", meta: "What HAiGEN Knows, Your Notes and Contacts" },
  ] },
  { head: "Staying in Charge", rows: [
    { icon: "check", label: "Approval Cards", meta: "Anything That Matters Asks You First" },
    { icon: "redo", label: "Undo", meta: "Offered Right After a Change" },
    { icon: "idea", label: "What HAiGEN Learned", meta: "Every Rule, Yours to Keep or Forget" },
  ] },
];

export default function TourPage({ onBack }: { onBack: () => void }) {
  return (
    <Wrap>
      <LargeTitleNav title="Tour of HAiGEN" lead="What each part is called and what it is for." back="Account" onBack={onBack} />
      {PARTS.map((p) => <div key={p.head}>
        <Head label={p.head} />
        <Card>{p.rows.map((r) => <Row key={r.label} icon={r.icon} label={r.label} meta={r.meta} />)}</Card>
      </div>)}
    </Wrap>
  );
}
