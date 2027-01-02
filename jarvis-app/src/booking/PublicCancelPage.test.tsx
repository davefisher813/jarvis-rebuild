// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import PublicCancelPage, { whenLine } from "./PublicCancelPage";

// GIVING THE HOUR BACK (Track 3, 2026-09-19). The second screen with no session
// behind it. What it does when the answer is not the happy one matters most,
// because the person reading it has no other way in and no account to fall back
// on: a dead end here sends them to write an email and hope.

const ID = "3f2a1c4e-5b6d-4e8f-9a0b-1c2d3e4f5a6b";
const START = Date.parse("2026-09-22T18:00:00.000Z");
const END = Date.parse("2026-09-22T18:30:00.000Z");
const STANDING = { name: "Intro Call", status: "confirmed", startMs: START, endMs: END };

const res = (body: unknown, status = 200): Response =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);

/** A server that answers the lookup one way and the cancel another. */
function server(get: unknown, del?: { body: unknown; status: number }) {
  return vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) =>
    init?.method === "DELETE"
      ? res(del?.body ?? { cancelled: true, already: false }, del?.status ?? 200)
      : res(get, (get as { __status?: number }).__status ?? 200)) as unknown as typeof fetch;
}

describe("whenLine", () => {
  it("names the day and both ends of the meeting", () => {
    expect(whenLine(STANDING)).toBe("Tuesday, September 22, 6:00 PM to 6:30 PM");
  });
  it("still says when it is with only a start", () => {
    expect(whenLine({ ...STANDING, endMs: null })).toBe("Tuesday, September 22 at 6:00 PM");
  });
  // A screen with no time is honest; a screen with the wrong time is not.
  it("says nothing rather than a wrong time when the start did not survive", () => {
    expect(whenLine({ ...STANDING, startMs: null })).toBeNull();
  });
});

describe("PublicCancelPage", () => {
  it("shows the meeting before it offers the button", async () => {
    const f = server({ booking: STANDING });
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    expect(await screen.findByText("Intro Call")).toBeInTheDocument();
    expect(screen.getByText(/September 22/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel It" })).toBeInTheDocument();
    // Nothing was cancelled by arriving on the page.
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "DELETE")).toHaveLength(0);
  });

  it("cancels, and says the hour is free rather than saying it worked", async () => {
    render(<PublicCancelPage bookingId={ID} fetchImpl={server({ booking: STANDING })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel It" }));
    expect(await screen.findByText("Cancelled")).toBeInTheDocument();
    expect(screen.getByText(/hour is free again/)).toBeInTheDocument();
    expect(screen.getByText(/nothing else is needed/i)).toBeInTheDocument();
  });

  it("sends the booking's own id and nothing else", async () => {
    const f = server({ booking: STANDING });
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel It" }));
    await screen.findByText("Cancelled");
    const del = (f as unknown as ReturnType<typeof vi.fn>).mock.calls
      .find((c) => (c[1] as RequestInit | undefined)?.method === "DELETE")!;
    expect(JSON.parse((del[1] as RequestInit).body as string)).toEqual({ cancel: ID });
  });

  // ALREADY CANCELLED IS A SUCCESS, NOT AN ERROR. Somebody tapping the link in
  // an old email must be told the meeting is off, which it is. "No such
  // booking" reads as a broken link and sends them to write an email.
  it("tells somebody with an old link that the meeting is already off", async () => {
    render(<PublicCancelPage bookingId={ID} fetchImpl={server({ booking: { ...STANDING, status: "cancelled" } })} />);
    expect(await screen.findByText("Already Cancelled")).toBeInTheDocument();
    expect(screen.getByText(/nothing left to do/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel It" })).toBeNull();
  });

  it("treats a cancel the server says was already done as done, not as a failure", async () => {
    render(<PublicCancelPage bookingId={ID} fetchImpl={server({ booking: STANDING }, { body: { cancelled: true, already: true }, status: 200 })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel It" }));
    expect(await screen.findByText("Already Cancelled")).toBeInTheDocument();
  });

  it("a link that names nothing says so, and points at a person", async () => {
    render(<PublicCancelPage bookingId={ID} fetchImpl={server({ __status: 404, error: "No such booking" })} />);
    expect(await screen.findByText("We Could Not Find That Booking")).toBeInTheDocument();
    expect(screen.getByText(/replying to your confirmation email/)).toBeInTheDocument();
  });

  // The button stays, because the meeting is still on and they still cannot
  // make it. A dead end here is the thing this whole screen exists to avoid.
  it("keeps the button and says so when the cancel failed", async () => {
    render(<PublicCancelPage bookingId={ID} fetchImpl={server({ booking: STANDING }, { body: { error: "nope" }, status: 502 })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel It" }));
    expect(await screen.findByText("Could not cancel that booking.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel It" })).toBeInTheDocument();
  });

  it("says so when it cannot reach the service at all", async () => {
    const f = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "DELETE") throw new Error("offline");
      return res({ booking: STANDING });
    }) as unknown as typeof fetch;
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel It" }));
    expect(await screen.findByText("Could not reach the booking service.")).toBeInTheDocument();
  });

  it("cannot be double-tapped into two cancellations", async () => {
    const f = server({ booking: STANDING });
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    const btn = await screen.findByRole("button", { name: "Cancel It" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await screen.findByText("Cancelled");
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "DELETE")).toHaveLength(1);
  });

  it("asks about one booking and only by its id", async () => {
    const f = server({ booking: STANDING });
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    await waitFor(() => expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0));
    expect(String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0])).toBe(`/api/book?cancel=${ID}`);
  });
});

// A GUEST MOVES THEIR OWN BOOKING (fine:81). The policy is said before anything is tried, the times are the server's, the booking stands
// until the move is confirmed, and every refusal carries its way forward. Times are built from the clock: nothing here is a fixed date.
describe("PublicCancelPage, moving it", () => {
  const HOUR = 3_600_000;
  const S0 = Math.floor(Date.now() / HOUR) * HOUR + 72 * HOUR;
  const MINE = { name: "Intro Call", status: "confirmed", startMs: S0, endMs: S0 + HOUR / 2 };
  const OPEN = { noticeHours: 24, maxMoves: 2, moves: 0, canMove: true, canCancel: true };
  const T1 = { startMs: S0 + 24 * HOUR, endMs: S0 + 24 * HOUR + HOUR / 2 };
  const T2 = { startMs: S0 + 25 * HOUR, endMs: S0 + 25 * HOUR + HOUR / 2 };
  const chip = (ms: number) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  type Patch = { status: number; body: unknown };
  /** A server with a policy, open times, and one answer (or a list of answers) to the move. */
  function mover(o: { policy?: unknown; slots?: unknown[]; patch?: Patch | Patch[]; after?: unknown } = {}) {
    const patches = Array.isArray(o.patch) ? [...o.patch] : o.patch ? [o.patch] : [{ status: 200, body: { moved: true, startMs: T1.startMs, endMs: T1.endMs, confirmationSent: true } }];
    let moved = false;
    return vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        const p = patches.length > 1 ? patches.shift()! : patches[0]!;
        if (p.status === 200) moved = true;
        return res(p.body, p.status);
      }
      if (init?.method === "DELETE") return res({ cancelled: true, already: false });
      if (moved && o.after) return res(o.after);
      const booking = moved ? { ...MINE, ...T1 } : MINE;
      return String(u).includes("times=1")
        ? res({ booking, policy: o.policy ?? OPEN, timezone: "UTC", slots: o.slots ?? [T1, T2] })
        : res({ booking, policy: o.policy ?? OPEN });
    }) as unknown as typeof fetch;
  }
  const calls = (f: typeof fetch, method: string) =>
    (f as unknown as ReturnType<typeof vi.fn>).mock.calls.filter((c) => ((c[1] as RequestInit | undefined)?.method ?? "GET") === method);

  it("says the owner's policy before either button is tried", async () => {
    render(<PublicCancelPage bookingId={ID} fetchImpl={mover()} />);
    expect(await screen.findByText("Your Booking")).toBeInTheDocument();
    expect(screen.getByText("You can move this to another time 2 more times or cancel it, until 24 hours before it starts.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move It to Another Time" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel It" })).toBeInTheDocument();
  });

  it("asks for the times only when the guest asks to move, and changes nothing by looking", async () => {
    const f = mover();
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Move It to Another Time" }));
    expect(await screen.findByText("Pick a New Time")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: chip(T1.startMs) })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(/stays as it is until you confirm/)).toBeInTheDocument();
    expect(calls(f, "GET").map((c) => String(c[0]))).toEqual([`/api/book?cancel=${ID}`, `/api/book?cancel=${ID}&times=1`]);
    expect(calls(f, "PATCH")).toHaveLength(0);
  });

  it("moves it to the time picked, sending the booking's id and that start and nothing about who", async () => {
    const f = mover();
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Move It to Another Time" }));
    fireEvent.click(await screen.findByRole("button", { name: chip(T1.startMs) }));
    expect(screen.getByRole("button", { name: chip(T1.startMs) })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: `Move It to ${chip(T1.startMs)}` }));
    expect(await screen.findByText("Moved")).toBeInTheDocument();
    expect(screen.getByText(/old one is free again, and a new confirmation is on its way/)).toBeInTheDocument();
    expect(screen.getByText("It Was")).toBeInTheDocument();
    const sent = JSON.parse(String((calls(f, "PATCH")[0]![1] as RequestInit).body)) as Record<string, unknown>;
    expect(Object.keys(sent).sort()).toEqual(["move", "startMs", "timezone"]);
    expect(sent.move).toBe(ID);
    expect(sent.startMs).toBe(T1.startMs);
  });

  it("says plainly when the new confirmation could not be emailed", async () => {
    const f = mover({ patch: { status: 200, body: { moved: true, startMs: T1.startMs, endMs: T1.endMs, confirmationSent: false } } });
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Move It to Another Time" }));
    fireEvent.click(await screen.findByRole("button", { name: chip(T1.startMs) }));
    fireEvent.click(screen.getByRole("button", { name: `Move It to ${chip(T1.startMs)}` }));
    expect(await screen.findByText(/confirmation email could not be sent, so note the time below/)).toBeInTheDocument();
  });

  it("a time somebody else took is said, and the fresh times are asked for again", async () => {
    const f = mover({ patch: { status: 409, body: { error: "Someone just took that time", code: "TAKEN" } } });
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Move It to Another Time" }));
    fireEvent.click(await screen.findByRole("button", { name: chip(T1.startMs) }));
    fireEvent.click(screen.getByRole("button", { name: `Move It to ${chip(T1.startMs)}` }));
    expect(await screen.findByText("Someone just took that time, so pick another.")).toBeInTheDocument();
    await waitFor(() => expect(calls(f, "GET").filter((c) => String(c[0]).includes("times=1"))).toHaveLength(2));
    // Still on the times, with nothing picked: nobody confirms a time that is gone.
    expect(screen.getByText("Pick a New Time")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Move It to / })).toBeNull();
  });

  it("Keep It as It Is goes back and moves nothing", async () => {
    const f = mover();
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Move It to Another Time" }));
    fireEvent.click(await screen.findByRole("button", { name: "Keep It as It Is" }));
    expect(await screen.findByText("Your Booking")).toBeInTheDocument();
    expect(calls(f, "PATCH")).toHaveLength(0);
  });

  it("with nothing else open says so, keeps the booking, and gives the way forward", async () => {
    render(<PublicCancelPage bookingId={ID} fetchImpl={mover({ slots: [] })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Move It to Another Time" }));
    expect(await screen.findByText("No Other Times Open")).toBeInTheDocument();
    expect(screen.getByText(/your booking stays as it is, and replying to your confirmation email reaches a person/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to Your Booking" })).toBeInTheDocument();
  });

  it("too late under the owner's policy draws neither button, and the sentence says where to go", async () => {
    const late = { noticeHours: 96, maxMoves: null, moves: 0, canMove: false, canCancel: false, moveWhy: "TOO_LATE", cancelWhy: "TOO_LATE" };
    render(<PublicCancelPage bookingId={ID} fetchImpl={mover({ policy: late })} />);
    expect(await screen.findByText(/too late to move or cancel here, so reply to your confirmation email/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Move It to Another Time" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel It" })).toBeNull();
  });

  it("out of moves still offers the cancel, as the one filled button", async () => {
    const spent = { noticeHours: 0, maxMoves: 1, moves: 1, canMove: false, canCancel: true, moveWhy: "NO_MOVES_LEFT" };
    render(<PublicCancelPage bookingId={ID} fetchImpl={mover({ policy: spent })} />);
    expect(await screen.findByText(/already been moved as many times as it can be; you can still cancel it/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Move It to Another Time" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel It" }).className).toContain("btn-primary");
  });

  it("a cancel the policy refuses says why and where to go, not that it could not", async () => {
    const f = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "DELETE" ? res({ error: "Too late", code: "TOO_LATE" }, 409) : res({ booking: MINE, policy: OPEN })) as unknown as typeof fetch;
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel It" }));
    expect(await screen.findByText("It is now too late to change this here, so reply to your confirmation email and it reaches a person.")).toBeInTheDocument();
  });

  it("a server that sends no policy is the page it always was", async () => {
    render(<PublicCancelPage bookingId={ID} fetchImpl={server({ booking: STANDING })} />);
    expect(await screen.findByText("Cancel This Booking")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Move It to Another Time" })).toBeNull();
  });

  it("after a move, Back to Your Booking shows it at its new time with what is left", async () => {
    const f = mover({ after: { booking: { ...MINE, ...T1 }, policy: { ...OPEN, moves: 1 } } });
    render(<PublicCancelPage bookingId={ID} fetchImpl={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Move It to Another Time" }));
    fireEvent.click(await screen.findByRole("button", { name: chip(T1.startMs) }));
    fireEvent.click(screen.getByRole("button", { name: `Move It to ${chip(T1.startMs)}` }));
    fireEvent.click(await screen.findByRole("button", { name: "Back to Your Booking" }));
    expect(await screen.findByText(/once more or cancel it/)).toBeInTheDocument();
  });
});
