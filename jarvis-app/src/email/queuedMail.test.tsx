// @vitest-environment jsdom
// QUEUED ON MAIL (fine:85 "Queued, sent, failed with retry"; M096; Dave, 28 December 2026: "Queued on mail"). A message he approved that is still
// in the send queue says Queued: on its row in Drafts and in Sent from HAiGEN, on the page that row opens, and on the receipt he lands on after
// the tap. Sending is only for one a worker has taken. The word is read from the server's own outbox state; nothing here queues anything.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import DraftsScreen from "./DraftsScreen";
import SendOutcomeScreen from "./SendOutcomeScreen";
import HeldSendScreen from "./HeldSendScreen";
import { NOT_SENT_YET, PREPARING_LINE, QUEUED_BADGE, SENDING_BADGE, SENT_BADGE, SENT_FOLDER } from "./copy";
import { emptyFields, isQueued, type DraftRow } from "./drafts";
import type { RpcClient } from "./emailClient";
import type { HeldState } from "./useHeldSend";

const at = new Date().toISOString();
const row = (id: string, subject: string, o: Partial<DraftRow>): DraftRow => ({
  ...emptyFields(), to_addresses: ["coach@example.test"], subject, body_text: "Words", id, account_id: "acct", account: "me@example.test", send_state: "sending", saved_at: at,
  revision: 2, updated_at: at, sent_action_id: "act-" + id, provider_message_id: null, action_state: "queued", action_verb: null, outbox_state: "queued", error_code: null, provider_ack: null, ...o,
});
const client = (drafts: DraftRow[], sent: DraftRow[]): RpcClient => ({ rpc: async (fn) => ({ data: fn === "draft_list" ? { drafts, sent } : null, error: null }) });
const noop = () => {};
const QUEUED_LEAD = "Waiting in the send queue, and nothing has gone out yet.";
const lineOf = (subject: string) => within(screen.getByText(subject).closest(".row") as HTMLElement);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("isQueued reads the server's own queue", () => {
  it("queued while the outbox row is queued; not once a worker has it, and never for a draft or a settled send", () => {
    expect(isQueued({ send_state: "sending", action_state: "queued", outbox_state: "queued" })).toBe(true);
    expect(isQueued({ send_state: "sending", action_state: "running", outbox_state: "claimed" })).toBe(false);
    expect(isQueued({ send_state: "sending", action_state: "running", outbox_state: "dispatched" })).toBe(false);
    expect(isQueued({ send_state: "sending", action_state: null, outbox_state: null })).toBe(false);
    expect(isQueued({ send_state: "draft", action_state: null, outbox_state: "queued" })).toBe(false);
    expect(isQueued({ send_state: "sent", action_state: "succeeded", outbox_state: "confirmed" })).toBe(false);
    expect(isQueued({ send_state: "sending", action_state: "failed", outbox_state: "cancelled" })).toBe(false);
  });
});

describe("a row of outgoing mail", () => {
  it("says Queued while it waits, Sending once a worker has it, Sent when Gmail took it", async () => {
    render(<DraftsScreen client={client([], [row("q", "Waiting One", {}), row("s", "Going One", { outbox_state: "claimed", action_state: "running" }), row("d", "Gone One", { send_state: "sent", outbox_state: "confirmed" })])}
      userId="u-queued" offline={false} onBack={noop} onCompose={noop} onOpenDraft={noop} onOpenLocal={noop} onOpenSent={noop} />);
    expect(await screen.findByText(SENT_FOLDER)).toBeInTheDocument();
    expect(lineOf("Waiting One").getByText(QUEUED_BADGE)).toHaveClass("warn");
    expect(lineOf("Waiting One").queryByText(SENDING_BADGE)).toBeNull();
    expect(lineOf("Going One").getByText(SENDING_BADGE)).toBeInTheDocument();
    expect(lineOf("Going One").queryByText(QUEUED_BADGE)).toBeNull();
    expect(lineOf("Gone One").getByText(SENT_BADGE)).toBeInTheDocument();
  });
  it("says it in the Drafts section too, where the server lists a send that is not settled", async () => {
    render(<DraftsScreen client={client([row("q", "Waiting One", {}), row("p", "Plain Draft", { send_state: "draft", outbox_state: null, action_state: null, sent_action_id: null })], [])}
      userId="u-queued" offline={false} onBack={noop} onCompose={noop} onOpenDraft={noop} onOpenLocal={noop} onOpenSent={noop} />);
    expect(await screen.findByText("Waiting One")).toBeInTheDocument();
    expect(lineOf("Waiting One").getByText(QUEUED_BADGE)).toBeInTheDocument();
    expect(lineOf("Plain Draft").queryByText(QUEUED_BADGE)).toBeNull();
  });
});

describe("the page a queued row opens", () => {
  const open = (d: DraftRow) => render(<SendOutcomeScreen draft={d} offline={false} checking={false} checkLine={null} onBack={noop} onReviewAgain={noop} onCheckAgain={noop} onReceipt={noop} />);
  it("is named Queued and says nothing has gone out", () => {
    open(row("q", "Waiting One", {}));
    expect(screen.getByRole("heading", { name: QUEUED_BADGE })).toBeInTheDocument();
    expect(screen.getByText(QUEUED_LEAD)).toBeInTheDocument();
  });
  it("is Sending once a worker has it", () => {
    open(row("s", "Going One", { outbox_state: "dispatched", action_state: "running" }));
    expect(screen.getByRole("heading", { name: SENDING_BADGE })).toBeInTheDocument();
    expect(screen.queryByText(QUEUED_LEAD)).toBeNull();
  });
});

describe("the receipt after Send This Message", () => {
  const held = (o: Partial<HeldState> = {}): HeldState => ({ phase: "held", seconds: 24, note: null, status: null, undoing: false, ...o });
  const show = (h: HeldState) => render(<HeldSendScreen held={h} subject="Waiting One" from="me@example.test" recipients={["coach@example.test"]} onUndo={noop} onBack={noop} />);
  const facts = (c: HTMLElement) => [...c.querySelectorAll(".email-review-card .conn-meta .fact")].map((f) => f.textContent);
  it("leads with Queued, in the one amber, through the hold and until a worker takes it", () => {
    const a = show(held());
    expect(facts(a.container)).toEqual([QUEUED_BADGE, NOT_SENT_YET, "24s"]);
    expect(a.container.querySelector(".conn-meta .fact")).toHaveClass("warn");
    expect(a.container.querySelectorAll(".conn-meta .fact.warn")).toHaveLength(1);
    cleanup();
    const b = show(held({ phase: "preparing", seconds: 0 }));
    expect(facts(b.container)).toEqual([QUEUED_BADGE, NOT_SENT_YET, PREPARING_LINE]);
    expect(b.container.querySelectorAll(".conn-meta .fact.warn")).toHaveLength(1);
  });
  it("no longer says Queued once it is sending", () => {
    const c = show(held({ phase: "sending", seconds: 0 }));
    expect(facts(c.container)).toEqual([SENDING_BADGE]);
  });
});
