// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { clearOwedThing, oweThing, owedThing } from "../push/pingOwed";
import { PING_WORDS } from "../push/pingTarget";
import { MorningReport, useMorning } from "./MorningReport";

const { read, toast } = vi.hoisted(() => ({ read: vi.fn(), toast: vi.fn() }));
vi.mock("../data/inboxAccount", () => ({ hasAccount: () => true, inboxAccount: read }));
vi.mock("../shared/toast", () => ({ showToast: toast }));
const refresh = () => {};
const tap = { kind: "digest" as const, id: "report" };
const report = { id: tap.id, day: "2027-01-01", published: true, changes: [], issues: [] };
afterEach(() => { cleanup(); clearOwedThing(); read.mockReset(); toast.mockReset(); });

function Inbox() {
  const morning = useMorning("owner", refresh);
  return <>{morning.reports.map(r => <MorningReport key={r.id} report={r} history={[]} ack={morning.ack} />)}</>;
}

it("opens the report an alert named without acknowledging it", async () => {
  read.mockResolvedValue({ reports: [report] });
  oweThing(tap);
  render(<Inbox />);
  const title = await screen.findByText(/Morning Report/);
  await waitFor(() => expect(title.closest("details")?.open).toBe(true));
  expect(owedThing()).toBeNull();
  expect(read.mock.calls.every(c => c[1] === "read")).toBe(true);
  expect(toast).not.toHaveBeenCalled();
});

it("waits for the account to confirm that the report is no longer waiting", async () => {
  read.mockResolvedValueOnce({ reports: [report] }).mockResolvedValue({ reports: [] });
  render(<Inbox />);
  await screen.findByText(/Morning Report/);
  act(() => oweThing(tap));
  await waitFor(() => expect(toast).toHaveBeenCalledWith({ message: PING_WORDS.gone.digest }));
  expect(screen.queryByText(/Morning Report/)).toBeNull();
  expect(owedThing()).toBeNull();
});

it("offers to retry the same alert if the read fails", async () => {
  read.mockResolvedValue(null);
  oweThing(tap);
  render(<Inbox />);
  await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ message: PING_WORDS.unread.digest })));
  read.mockResolvedValue({ reports: [report] });
  act(() => toast.mock.calls[0]![0].onAction());
  const title = await screen.findByText(/Morning Report/);
  await waitFor(() => expect(title.closest("details")?.open).toBe(true));
});
