// @vitest-environment jsdom
// Dave, 24 December 2026: "The ping system has to be flawless though." A phone that is not set to get pings says so in Needs You, once, where
// one tap mends it; a failure shows itself instead of going quiet.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "ilike", "in", "order", "limit"]) chain[m] = () => chain;
  (chain as { then: unknown }).then = (ok: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: [] }).then(ok);
  return { chain, status: vi.fn(), enable: vi.fn(), seats: [] as unknown[], toast: vi.fn() };
});
vi.mock("../auth/supabaseClient", () => ({ supabase: { from: () => h.chain } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => ({ access_token: "jwt-live" }) }));
vi.mock("../shared/webPush", () => ({ currentStatus: (...a: unknown[]) => h.status(...a), enableWebPush: (...a: unknown[]) => h.enable(...a) }));
vi.mock("../shared/toast", () => ({ showToast: (...a: unknown[]) => h.toast(...a) }));
vi.mock("../hub/hubClient", async (orig) => ({ ...(await orig<object>()), roomState: async () => ({ ok: true, value: { at: "", seats: h.seats, flags: [], watchdog: { last_tick_at: null, overdue: false } } }) }));
vi.mock("../email/MailJobs", () => ({ default: () => null }));
vi.mock("../intake/ownerSide", async (orig) => ({ ...(await orig<object>()), intakeDigest: async () => ({ ok: false, code: "UNAVAILABLE" }) }));

import { Needs } from "./Remodel";

const LINE = "This Phone Is Not Getting Pings";
const draw = () => render(<Needs limit={5} tasks={[]} open={() => {}} owner="user-1" hub={() => {}} more={() => {}} />);

beforeEach(() => { h.status.mockReset(); h.enable.mockReset(); h.toast.mockReset(); h.seats = [{ connection_id: "c1" }]; });
afterEach(() => { cleanup(); });

describe("a phone that is not getting pings says so", () => {
  it("alerts off in the installed app, with an assistant connected: one line, and one tap turns them on", async () => {
    h.status.mockResolvedValue("off");
    h.enable.mockResolvedValue("on");
    draw();
    const line = await screen.findByText(LINE);
    expect(screen.getByText("Tap to Turn On Alerts")).toBeTruthy();
    fireEvent.click(line);
    expect(h.enable).toHaveBeenCalledTimes(1);
    expect((h.enable.mock.calls[0] as [{ getToken: () => string }])[0].getToken()).toBe("jwt-live");
    await waitFor(() => expect(screen.queryByText(LINE)).toBeNull());
    expect(h.toast).toHaveBeenCalledWith({ message: "This Phone Gets Pings Now" });
  });
  it("alerts already on: nothing is said", async () => {
    h.status.mockResolvedValue("on");
    draw();
    await waitFor(() => expect(h.status).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(LINE)).toBeNull();
  });
  // Changed with 10/10 item 21 (24 December 2026): a phone that blocks alerts was in this list and said nothing. It is his phone and it
  // is not getting pings, so it has the line now (below); these four are not his phone's to mend.
  it("a Safari tab and a server with no key are not his phone's to mend, so the line is not drawn", async () => {
    for (const s of ["not-standalone", "no-key", "no-push", "native"]) {
      h.status.mockResolvedValue(s);
      draw();
      await new Promise((r) => setTimeout(r, 20));
      expect(screen.queryByText(LINE)).toBeNull();
      cleanup();
    }
  });
  it("with no assistant connected there is nothing to ping him about, and no line", async () => {
    h.seats = [];
    h.status.mockResolvedValue("off");
    draw();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(LINE)).toBeNull();
  });
  it("he says no to the dialog: the line stays and nothing is called a failure", async () => {
    h.status.mockResolvedValue("off");
    h.enable.mockResolvedValue("dismissed");
    draw();
    fireEvent.click(await screen.findByText(LINE));
    await waitFor(() => expect(h.enable).toHaveBeenCalled());
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(h.toast).not.toHaveBeenCalled();
  });
  it("the phone blocks alerts: it says where to allow them, and stays up", async () => {
    h.status.mockResolvedValue("off");
    h.enable.mockResolvedValue("denied");
    draw();
    fireEvent.click(await screen.findByText(LINE));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith({ error: true, message: "Alerts Are Blocked · Allow Them in iPhone Settings" }));
    // It stays up, and says why: nothing here promises a ping this phone cannot get.
    expect((await screen.findByText(LINE)).closest("button")!.textContent).toBe(LINE + "Alerts Are Blocked in iPhone Settings");
  });
  it("a phone that already blocks alerts has the line from the start, and the tap says where to allow them", async () => {
    h.status.mockResolvedValue("denied");
    draw();
    fireEvent.click(await screen.findByText(LINE));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith({ error: true, message: "Alerts Are Blocked · Allow Them in iPhone Settings" }));
    expect(h.enable).not.toHaveBeenCalled();
  });
});
