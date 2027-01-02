// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import BookingPage from "./BookingPage";
import { readBookingSettings } from "../booking/settings";
import type { BookingFace } from "../booking/bookedEvents";
import { subscribeToast, resetToasts } from "../shared/toast";

const LINK = { slug: "wide-harbour", visibility: "link_only", days: 5 };
const BOOKED: BookingFace[] = [{
  id: "bk-1", title: "Intro Call", guestName: "Ada Lovelace", guestEmail: "ada@example.com",
  startMs: Date.parse("2026-09-22T18:00:00Z"), endMs: Date.parse("2026-09-22T18:30:00Z"),
}];
const noDays = { readDaysOffImpl: async () => [] as string[], saveDaysOffImpl: async (d: string[]) => d };
const published = (booked: BookingFace[] | null) => ({
  ...noDays,
  readLinkImpl: async () => LINK,
  readBookingsImpl: async () => booked,
});

/** The toasts a run produced, since two of them are the point of the test. */
function toasts(): string[] {
  const said: string[] = [];
  // It replays the current toast on subscribe, which at that moment is none.
  subscribeToast((t) => { if (t) said.push(t.message); });
  return said;
}

/** Tap the booking row, then the destructive action in its menu. */
async function openCancel() {
  fireEvent.click(await screen.findByText("Intro Call with Ada Lovelace"));
  fireEvent.click(await screen.findByRole("button", { name: "Cancel This Booking" }));
  return screen.findByRole("button", { name: "Cancel It" });
}

// Track 3 (2026-09-14): Your Times, one screen, writes through as it goes.
describe("BookingPage", () => {
  // The toast store replays its current toast to a new subscriber, so a toast
  // left by the last test would otherwise read as this test's.
  beforeEach(() => { localStorage.clear(); resetToasts(); });
  afterEach(() => { vi.useRealTimers(); });
  it("turns availability on, toggles a day and a duration, and offers to publish when no link exists yet", () => {
    render(<BookingPage onBack={() => {}} />);
    fireEvent.click(screen.getByRole("switch", { name: "Available for Booking" }));
    expect(readBookingSettings().available).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Saturday" }));
    expect(readBookingSettings().days).toEqual([0, 1, 2, 3, 4, 5]);
    fireEvent.click(screen.getByRole("button", { name: "45 Min" }));
    expect(readBookingSettings().durationMin).toBe(45);
    // AMENDED 2026-09-19 (Track 3): the card offers to publish now. With no
    // session behind the test there is no link, which is the honest empty
    // state rather than an error.
    expect(screen.getByText("No Link Yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish My Times" })).toBeInTheDocument();
  });

  // WHO HAS ACTUALLY BOOKED (Track 3, 2026-09-19). The first question anybody
  // asks after publishing a link is whether the thing works and whether anyone
  // has used it, and the screen that publishes it is where they will look.
  it("shows the address and who has booked on it", async () => {
    render(<BookingPage onBack={() => {}} {...published(BOOKED)} />);
    expect(await screen.findByText(/wide-harbour/)).toBeInTheDocument();
    expect(await screen.findByText("Intro Call with Ada Lovelace")).toBeInTheDocument();
  });

  it("says nobody has booked yet, in its note and not in a placeholder card, when the link is live and unused", async () => {
    render(<BookingPage onBack={() => {}} {...published([])} />);
    expect(await screen.findByText("Nobody has booked yet, and new bookings land on your schedule too")).toBeInTheDocument();
    // A row with nothing to say shows nothing (2026-10-05): no "Nobody Yet" card, and the old note is not drawn beside the new one.
    expect(screen.queryByText("Nobody Yet")).toBeNull();
    expect(screen.queryByText(/These are on your schedule too/)).toBeNull();
  });

  // Nobody having booked and not being able to ask are different facts, and
  // reading the second as the first tells him his link is dead when it is not.
  it("says it could not ask, rather than claiming nobody has booked", async () => {
    render(<BookingPage onBack={() => {}} {...published(null)} />);
    expect(await screen.findByText(/Could Not Reach the Booking Server/)).toBeInTheDocument();
  });

  it("does not ask about bookings on a link that does not exist yet", async () => {
    render(<BookingPage onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText("No Link Yet")).toBeInTheDocument());
    expect(screen.queryByText("Booked So Far")).toBeNull();
  });

  // CALLING A MEETING OFF (Track 3, 2026-09-19). Two taps to reach the sheet,
  // and nothing happens until the last one: this tells a stranger their meeting
  // is off, which cannot be undone by tapping again.
  it("takes two deliberate steps to reach the cancel sheet, and touches nothing on the way", async () => {
    const cancelImpl = vi.fn(async () => ({ told: true }));
    render(<BookingPage onBack={() => {}} {...published(BOOKED)} cancelImpl={cancelImpl} />);
    await openCancel();
    expect(screen.getByText(/takes it off their calendar/)).toBeInTheDocument();
    expect(cancelImpl).not.toHaveBeenCalled();
  });

  it("cancels with the host's own line, and says the guest was emailed", async () => {
    const said = toasts();
    const cancelImpl = vi.fn(async () => ({ told: true }));
    render(<BookingPage onBack={() => {}} {...published(BOOKED)} cancelImpl={cancelImpl} />);
    const confirm = await openCancel();
    fireEvent.change(screen.getByLabelText("A line for them"), { target: { value: "Something came up" } });
    fireEvent.click(confirm);
    await waitFor(() => expect(cancelImpl).toHaveBeenCalledWith("bk-1", "Something came up"));
    await waitFor(() => expect(said).toContain("Cancelled \u00b7 They Have Been Emailed"));
  });

  // The meeting being off and the guest knowing about it are different facts.
  // Saying only the first leaves him thinking a stranger will not turn up.
  it("says plainly when the guest could not be emailed", async () => {
    const said = toasts();
    render(<BookingPage onBack={() => {}} {...published(BOOKED)} cancelImpl={async () => ({ told: false })} />);
    fireEvent.click(await openCancel());
    await waitFor(() => expect(said).toContain("Cancelled \u00b7 We Could Not Email Them"));
  });

  it("keeps the sheet open and says so when the cancel itself failed", async () => {
    render(<BookingPage onBack={() => {}} {...published(BOOKED)} cancelImpl={async () => { throw new Error("502"); }} />);
    fireEvent.click(await openCancel());
    expect(await screen.findByText("Could not cancel that booking.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel It" })).toBeInTheDocument();
  });

  // DAYS OFF (Track 3, 2026-09-19). The grid honoured a blocked day from the
  // start and nothing ever wrote one, so a holiday could not be said: he sets
  // Monday to Friday, goes away for a week, and the link hands that week out.
  it("lists the days he has marked off, in words rather than digits", async () => {
    render(<BookingPage onBack={() => {}} {...noDays} readDaysOffImpl={async () => ["2026-12-25"]} />);
    expect(await screen.findByText(/December 25/)).toBeInTheDocument();
    // AMENDED 2026-09-26 (§AK): every day off is a whole day, so the grey
    // line that said so under each row said nothing, and it is gone.
    expect(screen.queryByText("Off for the whole day")).toBeNull();
  });

  it("says so plainly when he has none, rather than showing an empty card", async () => {
    render(<BookingPage onBack={() => {}} {...noDays} />);
    expect(await screen.findByText("No Days Off")).toBeInTheDocument();
  });

  it("marks a day off, reading it back in words before it saves", async () => {
    // Said from that same year: from any other, the day says its year too.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-01T12:00:00") });
    const saveDaysOffImpl = vi.fn(async (d: string[]) => d);
    render(<BookingPage onBack={() => {}} {...noDays} saveDaysOffImpl={saveDaysOffImpl} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a Day Off" }));
    // A SHEET'S SAVE IS DIMMED BUT TAPPABLE in this app (shared/SheetBar): the
    // tap is what surfaces the missing thing. So an empty field saves nothing
    // and says why, rather than being a button that does nothing at all.
    fireEvent.click(screen.getByRole("button", { name: "Mark It Off" }));
    expect(screen.getByText("Pick a day first.")).toBeInTheDocument();
    expect(saveDaysOffImpl).not.toHaveBeenCalled();
    // Pick a future day outside this year. The read-back must include the year.
    const year = new Date().getFullYear() + 1;
    const date = `${year}-12-25`;
    const weekday = new Date(year, 11, 25, 12).toLocaleDateString("en-US", { weekday: "long" });
    fireEvent.change(screen.getByLabelText("The day"), { target: { value: date } });
    expect(screen.getByText(`${weekday}, December 25, ${year}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mark It Off" }));
    await waitFor(() => expect(saveDaysOffImpl).toHaveBeenCalledWith([date]));
  });

  // A DAY THAT DOES NOT EXIST never reaches the screen: a native date input
  // refuses to hold the 30th of February, so the field comes back empty and the
  // screen says what is missing. The guard against Date.parse rolling such a day
  // forward to March 2 lives where a value could still arrive from elsewhere,
  // and is pinned there: isDate in booking/daysOff and daysOffFrom on the server.
  it("cannot be talked into a day that does not exist", async () => {
    const saveDaysOffImpl = vi.fn(async (d: string[]) => d);
    render(<BookingPage onBack={() => {}} {...noDays} saveDaysOffImpl={saveDaysOffImpl} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a Day Off" }));
    fireEvent.change(screen.getByLabelText("The day"), { target: { value: "2026-02-30" } });
    fireEvent.click(screen.getByRole("button", { name: "Mark It Off" }));
    expect(screen.getByText(/Pick a day first|not a day on the calendar/)).toBeInTheDocument();
    expect(saveDaysOffImpl).not.toHaveBeenCalled();
  });

  it("will not add the same day twice, and says why before he taps anything", async () => {
    const saveDaysOffImpl = vi.fn(async (d: string[]) => d);
    render(<BookingPage onBack={() => {}} {...noDays}
      readDaysOffImpl={async () => ["2026-12-25"]} saveDaysOffImpl={saveDaysOffImpl} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a Day Off" }));
    fireEvent.change(screen.getByLabelText("The day"), { target: { value: "2026-12-25" } });
    expect(screen.getByText("That day is already off.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mark It Off" }));
    expect(saveDaysOffImpl).not.toHaveBeenCalled();
  });

  it("takes a day back through the row's own menu, because the whole row is the door", async () => {
    const saveDaysOffImpl = vi.fn(async (d: string[]) => d);
    render(<BookingPage onBack={() => {}} {...noDays}
      readDaysOffImpl={async () => ["2026-12-25", "2027-01-04"]} saveDaysOffImpl={saveDaysOffImpl} />);
    fireEvent.click(await screen.findByText(/December 25/));
    fireEvent.click(await screen.findByRole("button", { name: "Take This Day Back" }));
    await waitFor(() => expect(saveDaysOffImpl).toHaveBeenCalledWith(["2027-01-04"]));
  });

  it("says so when the day could not be saved, and keeps the sheet open", async () => {
    render(<BookingPage onBack={() => {}} {...noDays} saveDaysOffImpl={async () => { throw new Error("502"); }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a Day Off" }));
    fireEvent.change(screen.getByLabelText("The day"), { target: { value: "2026-12-25" } });
    fireEvent.click(screen.getByRole("button", { name: "Mark It Off" }));
    expect(await screen.findByText("Could not save that.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark It Off" })).toBeInTheDocument();
  });

  it("offers the guest's address, because writing to them is the other thing he might want", async () => {
    render(<BookingPage onBack={() => {}} {...published(BOOKED)} />);
    fireEvent.click(await screen.findByText("Intro Call with Ada Lovelace"));
    expect(await screen.findByRole("button", { name: "Copy Their Email" })).toBeInTheDocument();
  });

  // ONE ANSWER, NOT A DEAD MENU (2026-10-04). Who Can Book and Visibility were
  // stored and sent to the server and the server read neither: Approved
  // Contacts, Your Connections and Public Link all behaved as "anyone with the
  // link", and Named Contacts made the link answer 404 to everyone with no way
  // to name a contact. A menu over choices that do nothing is not offered.
  it("offers no Who Can Book or Visibility menu, and says the one thing that is true", () => {
    render(<BookingPage onBack={() => {}} />);
    expect(screen.queryByRole("button", { name: "Who can book" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Visibility" })).toBeNull();
    for (const gone of ["Approved Contacts", "Your Connections", "Named Contacts", "Public Link"]) {
      expect(screen.queryByText(gone)).toBeNull();
    }
    // Said once, as a field note under the link (round 2 review), not as a card in the settings style with no control in it.
    expect(screen.getByText("Anyone with the link can book, and it is not listed anywhere")).toHaveClass("input-hint");
    expect(screen.queryByText("Who Can Book")).toBeNull();
  });

  // The honest toast. "Live" means somebody can book on it.
  it("says the link is live only when it has hours somebody can book", async () => {
    const said = toasts();
    const saveLinkImpl = vi.fn(async () => ({ slug: "wide-harbour", visibility: "link_only", days: 5 }));
    render(<BookingPage onBack={() => {}} {...published([])} saveLinkImpl={saveLinkImpl} />);
    fireEvent.click(await screen.findByRole("button", { name: "Republish" }));
    await waitFor(() => expect(said).toContain("Your Link Is Live"));
    expect(saveLinkImpl).toHaveBeenCalledTimes(1);
  });

  it("does not call a link with no open hours live", async () => {
    const said = toasts();
    render(<BookingPage onBack={() => {}} {...published([])}
      saveLinkImpl={async () => ({ slug: "wide-harbour", visibility: "link_only", days: 0 })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Republish" }));
    await waitFor(() => expect(said).toContain("Saved \u00b7 No Hours Are Open Yet"));
    expect(said).not.toContain("Your Link Is Live");
  });

  it("does not call a link live when the server stored it as closed to everyone", async () => {
    const said = toasts();
    render(<BookingPage onBack={() => {}} {...published([])}
      saveLinkImpl={async () => ({ slug: "wide-harbour", visibility: "named_contacts", days: 5 })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Republish" }));
    await waitFor(() => expect(said).toContain("Saved \u00b7 The Link Is Closed to Everyone"));
    expect(said).not.toContain("Your Link Is Live");
  });

  it("says on the address row that a link an older build made named_contacts is closed", async () => {
    render(<BookingPage onBack={() => {}} {...noDays} readBookingsImpl={async () => []}
      readLinkImpl={async () => ({ slug: "wide-harbour", visibility: "named_contacts", days: 5 })} />);
    expect(await screen.findByText(/Closed to Everyone/)).toBeInTheDocument();
    expect(screen.queryByText(/tap to copy/)).toBeNull();
  });

  // COPY, AND SAY SO ONLY IF IT WORKED (2026-10-04). `navigator.clipboard?.`
  // short-circuited the chain where there is no clipboard: the sheet closed
  // and nothing happened, with no toast and no way to get the text.
  describe("copy actions", () => {
    const setClipboard = (c: unknown) => Object.defineProperty(navigator, "clipboard", { value: c, configurable: true });
    afterEach(() => setClipboard(undefined));

    it("Copy Their Email copies, and says Email Copied only after it did", async () => {
      const writeText = vi.fn(async () => {});
      setClipboard({ writeText });
      const said = toasts();
      render(<BookingPage onBack={() => {}} {...published(BOOKED)} />);
      fireEvent.click(await screen.findByText("Intro Call with Ada Lovelace"));
      fireEvent.click(await screen.findByRole("button", { name: "Copy Their Email" }));
      await waitFor(() => expect(said).toContain("Email Copied"));
      expect(writeText).toHaveBeenCalledWith("ada@example.com");
    });

    it("Copy Their Email with no clipboard says it could not, and shows the address to read off", async () => {
      setClipboard(undefined);
      const said = toasts();
      render(<BookingPage onBack={() => {}} {...published(BOOKED)} />);
      fireEvent.click(await screen.findByText("Intro Call with Ada Lovelace"));
      fireEvent.click(await screen.findByRole("button", { name: "Copy Their Email" }));
      await waitFor(() => expect(said).toContain("Couldn't Copy \u00b7 ada@example.com"));
      expect(said).not.toContain("Email Copied");
    });

    it("a refused write is not reported as a copy either", async () => {
      setClipboard({ writeText: async () => { throw new Error("denied"); } });
      const said = toasts();
      render(<BookingPage onBack={() => {}} {...published(BOOKED)} />);
      fireEvent.click(await screen.findByText("Intro Call with Ada Lovelace"));
      fireEvent.click(await screen.findByRole("button", { name: "Copy Their Email" }));
      await waitFor(() => expect(said).toContain("Couldn't Copy \u00b7 ada@example.com"));
      expect(said).not.toContain("Email Copied");
    });

    it("tapping the address copies the link, or shows it when it cannot", async () => {
      const writeText = vi.fn(async () => {});
      setClipboard({ writeText });
      const said = toasts();
      render(<BookingPage onBack={() => {}} {...published([])} />);
      fireEvent.click(await screen.findByText(/wide-harbour/));
      await waitFor(() => expect(said).toContain("Link Copied"));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/book/wide-harbour"));

      setClipboard(undefined);
      fireEvent.click(screen.getByText(/wide-harbour/));
      await waitFor(() => expect(said.some((m) => m.startsWith("Couldn't Copy \u00b7 ") && m.includes("/book/wide-harbour"))).toBe(true));
    });
  });
});

// WHAT A GUEST CAN CHANGE (fine:81). The owner's two controls, drawn only where the booking server keeps the policy.
describe("BookingPage, what a guest can change", () => {
  beforeEach(() => { localStorage.clear(); resetToasts(); });
  const KEPT = { ...LINK, policy: { noticeHours: 24, maxMoves: 1 } };

  it("is not drawn when the server has nowhere to keep it, and nothing else on the page changes", async () => {
    render(<BookingPage onBack={() => {}} {...published([])} />);
    expect(await screen.findByText("Booked So Far")).toBeInTheDocument();
    expect(screen.queryByText("What a Guest Can Change")).toBeNull();
  });

  it("is not drawn before there is a link either", () => {
    render(<BookingPage onBack={() => {}} {...noDays} readLinkImpl={async () => null} readBookingsImpl={async () => null} />);
    expect(screen.queryByText("What a Guest Can Change")).toBeNull();
  });

  it("shows the server's policy, takes it onto this phone, and says it in a sentence", async () => {
    render(<BookingPage onBack={() => {}} {...published([])} readLinkImpl={async () => KEPT} />);
    expect(await screen.findByText("What a Guest Can Change")).toBeInTheDocument();
    expect(screen.getByText("A guest can cancel until 24 Hours before a meeting, and can move it once")).toBeInTheDocument();
    expect(readBookingSettings().changeNoticeHours).toBe(24);
    expect(readBookingSettings().maxMoves).toBe(1);
  });

  it("publishes the policy with the link, and only then", async () => {
    const saveLinkImpl = vi.fn(async (s: { changeNoticeHours: number; maxMoves: number | null }) => ({ ...LINK, policy: { noticeHours: s.changeNoticeHours, maxMoves: s.maxMoves } }));
    render(<BookingPage onBack={() => {}} {...published([])} readLinkImpl={async () => KEPT} saveLinkImpl={saveLinkImpl as never} />);
    await screen.findByText("What a Guest Can Change");
    expect(saveLinkImpl).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Republish" }));
    await waitFor(() => expect(saveLinkImpl).toHaveBeenCalledTimes(1));
    expect(saveLinkImpl.mock.calls[0]![0]).toMatchObject({ changeNoticeHours: 24, maxMoves: 1 });
  });
});
