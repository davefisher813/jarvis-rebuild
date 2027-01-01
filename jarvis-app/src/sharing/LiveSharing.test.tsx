// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { definition, parsePlan, type Plan, type Session } from "../gym/coaching";
import LiveSharing from "./LiveSharing";
import { publication, type Link } from "./account";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../auth/supabaseClient", () => ({ supabase: { rpc } }));
afterEach(() => { cleanup(); rpc.mockReset(); });
const peer = "coach@example.test";
const plan: Plan = { id: "p", coach: "Coach", client: "Client", date: "2027-01-01", lighter: false,
  lifts: parsePlan("Monday,Back Squat,3,8,100,lb,90,5") };
const draft: Session = { plan, id: "s", day: "Monday", signed: "", time: "",
  actual: [{ name: "Back Squat", index: 0, reps: 7, load: 100, author: plan.coach }] };
const base = { id: "l", peer, ended: null, session: null, until: null, permission: null, client: true };
const meta = { sent: "2027-01-01T15:00:00Z", revision: "v1", accepted: null };
const link: Link = { ...base, entries: [{ ...meta, id: "e", kind: "plan", source: plan.id, body: { plan } }] };
const click = async (text: string | RegExp) => fireEvent.click(await screen.findByText(text));
const answer = (links: unknown[], choices: unknown[] = []) => ({ data: { ok: true, links, choices } });

it("requires the matching plan, viewer role and grant and never updates a sealed draft", () => {
  const pack = { plan, session: draft };
  const coach = { ...link, client: false };
  expect(publication(link, pack)).toBeNull();
  expect(publication(coach, pack)).toBeNull();
  const allowed = { ...coach, permission: "e" };
  expect(publication(allowed, pack)?.peer).toBe(peer);
  expect(publication({ ...allowed, session: "other" }, pack)).toBeNull();
  expect(publication({ ...allowed, ended: meta.sent }, pack)).toBeNull();
  expect(publication({ ...allowed, entries: [...allowed.entries, { ...meta, kind: "draft", id: "d",
    source: "s", body: pack, accepted: meta.sent }] }, pack)).toBeNull();
  expect(publication(allowed, { plan, session: { ...draft, signed: plan.client } })).toBeNull();
});

it("shows the confirmed account before connecting and the receipt after disconnecting", async () => {
  rpc.mockResolvedValueOnce(answer([])).mockResolvedValueOnce({ data: { ok: true, peer } })
    .mockResolvedValueOnce(answer([{ ...base, entries: [] }]))
    .mockResolvedValueOnce(answer([{ ...base, entries: [], ended: meta.sent }]));
  render(<LiveSharing owner="me" audience="coach" />);
  await click("Coach and Client Sharing");
  fireEvent.change(await screen.findByLabelText(/Enter Your Coach/), { target: { value: " code " } });
  await click("Check Account");
  expect(await screen.findByText("Connect to " + peer)).toBeTruthy();
  expect(rpc).toHaveBeenCalledTimes(2);
  await click("Connect to " + peer);
  expect(rpc.mock.calls[2]?.[1]).toMatchObject({ p_owner: "me", p_input: { code: "code", peer }, p_do: "connect" });
  await click("Disconnect " + peer);
  expect(rpc).toHaveBeenCalledTimes(3);
  await click("Revoke Access");
  expect(await screen.findByText(/Disconnected · coach/)).toBeTruthy();
  expect(screen.queryByText("Nothing Shared Yet")).toBeNull();
});

it("requires a fresh server revision before handing a draft to the client", async () => {
  const snapshot = () => answer([{ ...base, entries: [{ ...meta, kind: "draft", id: "d", source: "s",
    body: { version: definition, plan, session: draft } }] }]);
  const review = vi.fn();
  rpc.mockResolvedValueOnce(snapshot()).mockResolvedValueOnce({ data: { ok: false } }).mockResolvedValueOnce(answer([]));
  render(<LiveSharing owner="me" audience="coach" review={review} />);
  await click("Coach and Client Sharing");
  await click(/Finish Draft/);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(review).not.toHaveBeenCalled();
  expect(rpc.mock.calls[1]?.[1].p_input).toMatchObject({ revision: "v1", id: "d", link: "l", peer });
});

it("publishes only explicitly chosen health projections after preview and confirmation", async () => {
  const item = { id: "first", body: { category: "medication", at: 1798815600000 } };
  const results = answer([{ ...base, entries: [] }], [item, { id: "second", body: { category: "sleep", at: 1798815600000 } }]);
  rpc.mockResolvedValueOnce(results).mockResolvedValueOnce(answer([{ ...base, entries: [] }]));
  render(<LiveSharing owner="me" audience="parent" />);
  await click("Parent Sharing");
  await click("Choose Entries");
  await click(/Medication ·/);
  await click("Preview 1");
  expect(screen.queryByText(/Sleep ·/)).toBeNull();
  expect(rpc).toHaveBeenCalledTimes(1);
  await click("Confirm Selected Entries");
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  expect(rpc.mock.calls[1]?.[1]).toEqual({ p_owner: "me", p_kind: "parent", p_do: "health",
    p_input: { link: "l", peer, records: [item] } });
});

it("keeps a live stream stopped when a pending set is acknowledged later", async () => {
  const pack = (reps: number) => ({ plan, session: { ...draft, actual: [{ ...draft.actual[0]!, reps }] } });
  const view = (reps: number) => <LiveSharing owner="me" audience="coach" live={pack(reps)} />;
  const snapshot = (reps?: number) => {
    const entries = [{ ...link.entries[0], body: { version: definition, plan } },
      ...(reps ? [{ ...meta, id: "draft", source: draft.id, kind: "draft", revision: "r" + reps,
        body: { version: definition, ...pack(reps) } }] : [])];
    return answer([{ ...base, client: false, permission: "e", session: reps ? draft.id : null, entries }]);
  };
  let finish!: (reply: ReturnType<typeof snapshot>) => void;
  rpc.mockResolvedValueOnce(snapshot()).mockResolvedValueOnce(snapshot(7))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const { rerender } = render(view(7));
  await click("Coach and Client Sharing");
  await click("Share Sets Live with " + peer);
  await screen.findByText("Stop Sending New Sets");
  rerender(view(8));
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
  await click("Stop Sending New Sets");
  finish(snapshot(8));
  await screen.findByRole("status");
  rerender(view(9));
  expect(screen.queryByText("Stop Sending New Sets")).toBeNull();
  expect(screen.getByText("Share Sets Live with " + peer)).toBeTruthy();
  expect(rpc).toHaveBeenCalledTimes(3);
});
