// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { Capacitor } from "@capacitor/core";
import { ProfileService } from "../profile/ProfileService";
import { subscribeToast } from "../shared/toast";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";
import * as notifications from "../shared/notifications";
import * as webPush from "../shared/webPush";
import { reasonFor } from "../shared/webPush";
import NotificationsPage, { EMAIL_ALERTS, EMAIL_WRITE_FAILED, PREVIEWS_META, SHOW_PREVIEWS, emailAlertsMeta, emailFoot } from "./NotificationsPage";
import { readHealthSettings, updateHealthSettings } from "../health/settings";

describe("NotificationsPage", () => {
  // The alerts are the phone app's to schedule, so their switches are drawn there (22 December 2026).
  beforeEach(() => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("granted");
  });
  afterEach(() => vi.restoreAllMocks());

  it("toggles a pref off", async () => {
    render(<NotesProvider userId="u1"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const row = (await screen.findByText("Today's Events")).closest(".row")!;
    const sw = row.querySelector(".switch")!;
    expect(sw.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("false"));
  });

  // S1-03 (2026-09-04): "The events switch cannot work on its own." Turning
  // off Daily Check-Ins used to leave nothing that ever asked for the OS
  // permission, so an events-only user was permanently blocked with no
  // explanation. This page is now the one place that asks, on any switch's
  // off-to-on edge, whichever switch it is.
  it("asks for notification permission on the off-to-on edge, not the on-to-off one", async () => {
    const spy = vi.spyOn(notifications, "requestNotificationPermission").mockResolvedValue(true);
    render(<NotesProvider userId="u1"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const row = (await screen.findByText("Today's Events")).closest(".row")!;
    const sw = row.querySelector(".switch")!;
    fireEvent.click(sw); // on -> off
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("false"));
    expect(spy).not.toHaveBeenCalled();
    fireEvent.click(sw); // off -> on
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("true"));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  // SHELL-F-14 (2026-09-05): the switch flipped, the write failed, nothing
  // said so, and the old setting was back at the next launch.
  it("a switch whose write fails goes back and says so", async () => {
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    const save = vi.spyOn(ProfileService.prototype, "save").mockRejectedValue(new Error("network"));
    render(<NotesProvider userId="u1"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const row = (await screen.findByText("Today's Events")).closest(".row")!;
    const sw = row.querySelector(".switch")!;
    fireEvent.click(sw);
    await waitFor(() => expect(seen).toContain(WRITE_FAILED_MESSAGE));
    expect(sw.getAttribute("aria-checked")).toBe("true");
    save.mockRestore();
    stop();
  });
});

// SHARED-F-02 (2026-09-05): the page discarded the permission answer and
// promised alerts regardless. With notifications denied in iOS Settings the
// four switches turned on, saved, and nothing ever arrived.
describe("NotificationsPage tells the truth about the OS permission", () => {
  const onPhone = () => vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  afterEach(() => vi.restoreAllMocks());

  it("says notifications are off in Settings, and locks the two lock-screen switches", async () => {
    onPhone();
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("denied");
    render(<NotesProvider userId="u-notif-denied"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/Notifications are off for HAiGEN in iOS Settings/)).toBeInTheDocument());
    expect(screen.queryByText(/arrive on this phone/)).not.toBeInTheDocument();
    // 2026-10-04: only the alerts that exist as lock-screen alerts are locked.
    for (const name of ["Today's Events", "Daily Check-Ins", "Rest Timer"]) {
      expect((await screen.findByText(name)).closest(".row")!.querySelector(".switch-locked"), name).not.toBeNull();
    }
  });

  it("keeps the promise only when the OS has actually granted it", async () => {
    onPhone();
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("granted");
    render(<NotesProvider userId="u-notif-granted"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/arrive on this phone/)).toBeInTheDocument());
    const row = (await screen.findByText("Today's Events")).closest(".row")!;
    expect(row.querySelector(".switch-locked")).toBeNull();
  });

  it("says the ask is coming when iOS has not been asked yet", async () => {
    onPhone();
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("prompt");
    render(<NotesProvider userId="u-notif-prompt"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/iOS will ask to allow notifications/)).toBeInTheDocument());
  });
});

// THE REMINDERS REBUILD (push D): "morning" is one setting for the whole
// app, and a test send says what happened on this phone.
describe("NotificationsPage, reminders", () => {
  afterEach(() => vi.restoreAllMocks());

  it("the morning time is remembered app-wide", async () => {
    window.localStorage.removeItem("jarvis.reminders.morning.v1");
    render(<NotesProvider userId="u1"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const menu = await screen.findByLabelText("Morning time");
    expect(menu.textContent).toContain("8:00 AM");
    fireEvent.click(menu);
    fireEvent.click(screen.getByRole("menuitemradio", { name: "6:30 AM" }));
    expect(window.localStorage.getItem("jarvis.reminders.morning.v1")).toBe("06:30");
  });

  it("on the web there is no test row; on the phone it sends and says so", async () => {
    const { unmount } = render(<NotesProvider userId="u1"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByLabelText("Morning time");
    expect(screen.queryByText("Send a Test Reminder")).toBeNull();
    unmount();
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("granted");
    const send = vi.spyOn(notifications, "sendTestReminder").mockResolvedValue("sent");
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    render(<NotesProvider userId="u1"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Send a Test Reminder"));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    // Casing sweep 3 (2026-09-27): Title Case by the whole rule (§H2); durations through shared/duration ("45 Min", "About 1 Min").
    await waitFor(() => expect(seen.some((m) => m.startsWith("Test Reminder in"))).toBe(true));
    stop();
  });
});

// AUDIT 2026-09-29: on the web the "Alerts on This Phone" switch needs OS or
// browser permission and, in a Safari tab, a Home Screen launch. When it
// cannot turn on it stayed off with nothing on screen saying why.
describe("NotificationsPage, the Alerts switch says why it will not turn on", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows the reason on the row and again as a toast when tapped", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("denied");
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    render(<NotesProvider userId="u-alerts-denied"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const sw = await screen.findByRole("switch", { name: "Alerts on This Phone" });
    await waitFor(() => expect(sw).toHaveAttribute("aria-disabled", "true"));
    const row = sw.closest(".row")!;
    // The row says it in one Title Case fragment with no typed dot (2026-10-05,
    // the catalog gate); the toast keeps reasonFor's whole sentence.
    expect(row.querySelector(".conn-meta")!.textContent).toBe("Blocked in Phone or Browser Settings");
    expect(row.textContent).not.toContain("\u00b7");
    fireEvent.click(sw);
    expect(seen).toContain(reasonFor("denied"));
    expect(sw).toHaveAttribute("aria-checked", "false");
    stop();
  });

  it("a Safari tab is told to add JARVIS to the Home Screen, on the row", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("not-standalone");
    render(<NotesProvider userId="u-alerts-tab"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const sw = await screen.findByRole("switch", { name: "Alerts on This Phone" });
    await waitFor(() => expect(sw.closest(".row")!.textContent).toContain("Home Screen"));
  });

  it("a switch that can be turned on carries no reason and no lock", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("off");
    render(<NotesProvider userId="u-alerts-off"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const sw = await screen.findByRole("switch", { name: "Alerts on This Phone" });
    await waitFor(() => expect(sw).not.toHaveAttribute("aria-disabled"));
    expect(sw.closest(".row")!.querySelector(".conn-meta")).toBeNull();
  });
});

// 2026-10-04 (audit): with notifications denied the five switches were all
// locked with no answer to a tap, though three of them still filter the
// in-app Notifications screen; and the phone's own permission was read only
// on open, so granting it in iOS Settings left the page locked.
describe("NotificationsPage, the lock is honest", () => {
  const onPhone = () => vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  afterEach(() => vi.restoreAllMocks());
  const rowOf = async (name: string) => (await screen.findByText(name)).closest(".row")!;

  it("a locked tap says why, and changes nothing", async () => {
    onPhone();
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("denied");
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    render(<NotesProvider userId="u-lock-says"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    for (const name of ["Today's Events", "Daily Check-Ins", "Rest Timer"]) {
      const row = await rowOf(name);
      await waitFor(() => expect(row.querySelector(".switch-locked")).not.toBeNull());
      const sw = row.querySelector(".switch")!;
      const before = sw.getAttribute("aria-checked");
      seen.length = 0;
      fireEvent.click(sw);
      expect(seen, name + " switch tap").toEqual(["Notifications Are Off for HAiGEN in iOS Settings · Turn Them on There"]);
      fireEvent.click(row);
      expect(seen, name + " row tap").toHaveLength(2);
      expect(sw.getAttribute("aria-checked")).toBe(before);
    }
    stop();
  });

  it("coming back to the app after allowing notifications in iOS Settings unlocks the switches", async () => {
    onPhone();
    const state = vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("denied");
    render(<NotesProvider userId="u-lock-resume"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const row = await rowOf("Daily Check-Ins");
    await waitFor(() => expect(row.querySelector(".switch-locked")).not.toBeNull());
    state.mockResolvedValue("granted");
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(row.querySelector(".switch-locked")).toBeNull());
    expect(screen.getByText(/arrive on this phone/)).toBeInTheDocument();
  });
});

// 2026-10-04 (audit): Daily Check-Ins and Rest timer are lock-screen alerts
// the phone app schedules; the web build never does, so on the web the two
// switches saved a value nothing read.
describe("NotificationsPage, on the web", () => {
  afterEach(() => vi.restoreAllMocks());

  it("draws no switch that would do nothing: the alerts are the phone app's to schedule", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("off");
    render(<NotesProvider userId="u-web-switches"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/iOS will ask to allow notifications/)).toBeInTheDocument());
    for (const name of ["Overdue and Due Tasks", "Today's Events", "Goal and Life-Area Nudges", "Daily Check-Ins", "Rest Timer"]) expect(screen.queryByRole("switch", { name }), name).toBeNull();
    expect(screen.queryByText("Tell Me About")).toBeNull();
    // The Notifications screen those words pointed at is gone.
    expect(document.body.textContent).not.toMatch(/Notifications (screen|Tab)/);
  });

  // 10/10 ITEM 21 (Astra: "Honor quiet hours and an explicit urgent bypass."). The phone he uses is the Home Screen app, whose pings the
  // server sends. Quiet hours were drawn only in the native app, so that phone could not be given any.
  it("a phone getting pings can set quiet hours, and the one thing it can let through is trouble from his assistants", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("on");
    vi.spyOn(webPush, "phoneBoard").mockResolvedValue(null as never);
    render(<NotesProvider userId="u-web-quiet"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByRole("switch", { name: "Quiet Hours" }));
    expect(await screen.findByLabelText("Quiet From")).toHaveValue("21:00");
    expect(screen.getByLabelText("Quiet To")).toHaveValue("08:00");
    // Only the kind this phone can get: the six the native app schedules are not offered here.
    const bypass = screen.getByRole("switch", { name: "Assistant Trouble in Quiet Hours" });
    expect(bypass).toHaveAttribute("aria-checked", "false");
    for (const name of ["Reminders in Quiet Hours", "Events in Quiet Hours", "Rest Timer in Quiet Hours"]) expect(screen.queryByRole("switch", { name }), name).toBeNull();
    fireEvent.click(bypass);
    await waitFor(() => expect(screen.getByRole("switch", { name: "Assistant Trouble in Quiet Hours" })).toHaveAttribute("aria-checked", "true"));
  });
  it("a phone not getting pings is not offered quiet hours for them", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("off");
    render(<NotesProvider userId="u-web-noquiet"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/iOS will ask to allow notifications/)).toBeInTheDocument());
    expect(screen.queryByRole("switch", { name: "Quiet Hours" })).toBeNull();
  });

  it("draws the three real ones on the phone app", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("granted");
    render(<NotesProvider userId="u-phone-switches"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Today's Events");
    for (const name of ["Today's Events", "Daily Check-Ins", "Rest Timer"]) expect(screen.getByRole("switch", { name })).toBeInTheDocument();
    for (const name of ["Overdue and Due Tasks", "Goal and Life-Area Nudges"]) expect(screen.queryByRole("switch", { name }), name).toBeNull();
  });
});

// 2026-10-05 (review): the Rest timer switch read profile.notify.rest, which
// only this page read, while the buzz is gated by health settings restNotify.
// Health Settings changes only the latter, so the two switches could disagree.
describe("NotificationsPage, the Rest timer switch and the rest buzz share one setting", () => {
  afterEach(() => { vi.restoreAllMocks(); window.localStorage.clear(); });
  const restSwitch = async () => (await screen.findByText("Rest Timer")).closest(".row")!.querySelector(".switch")!;
  const phone = () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("granted");
    vi.spyOn(notifications, "requestNotificationPermission").mockResolvedValue(true);
  };

  it("shows what Health Settings holds, and tapping it writes that same setting", async () => {
    phone();
    updateHealthSettings({ restNotify: false });
    render(<NotesProvider userId="u-rest-one-home"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const sw = await restSwitch();
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("true"));
    expect(readHealthSettings().restNotify).toBe(true);
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("false"));
    expect(readHealthSettings().restNotify).toBe(false);
  });

  it("follows a change made in Health Settings while the page is mounted, on return to the app", async () => {
    phone();
    updateHealthSettings({ restNotify: true });
    render(<NotesProvider userId="u-rest-reread"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    const sw = await restSwitch();
    expect(sw.getAttribute("aria-checked")).toBe("true");
    updateHealthSettings({ restNotify: false });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(sw.getAttribute("aria-checked")).toBe("false"));
  });

  it("keeps no second copy in the profile", async () => {
    phone();
    // A profile saved by an earlier build still carries the old copy.
    vi.spyOn(ProfileService.prototype, "get").mockResolvedValue({ notify: { overdue: true, events: true, goals: true, rest: false } } as never);
    const save = vi.spyOn(ProfileService.prototype, "save");
    render(<NotesProvider userId="u-rest-no-copy"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await restSwitch();
    await new Promise((r) => setTimeout(r, 50));
    fireEvent.click((await screen.findByText("Today's Events")).closest(".row")!.querySelector(".switch")!);
    await waitFor(() => expect(save).toHaveBeenCalled());
    for (const call of save.mock.calls) expect((call[0] as { notify?: object }).notify).not.toHaveProperty("rest");
  });

  it("the denied foot names the event alerts too", async () => {
    phone();
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("denied");
    render(<NotesProvider userId="u-rest-denied-foot"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/the rest timer and event alerts wait until you turn them on there/)).toBeInTheDocument());
  });
});

// V14 (2026-10-12): the Email pair, and the web's words matching what the web can deliver.
describe("NotificationsPage: Email Alerts and Show Previews", () => {
  afterEach(() => vi.restoreAllMocks());
  const sw = (label: string) => screen.getByText(label).closest(".row")!.querySelector(".switch")!;

  it("Email Alerts on and Show Previews off by default, and each saves to the profile the server reads at dispatch", async () => {
    const save = vi.spyOn(ProfileService.prototype, "save");
    render(<NotesProvider userId="u-email-prefs"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText(EMAIL_ALERTS);
    expect(sw(EMAIL_ALERTS).getAttribute("aria-checked")).toBe("true");
    expect(sw(SHOW_PREVIEWS).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(PREVIEWS_META)).toBeInTheDocument();
    fireEvent.click(sw(SHOW_PREVIEWS));
    await waitFor(() => expect(sw(SHOW_PREVIEWS).getAttribute("aria-checked")).toBe("true"));
    expect(save).toHaveBeenLastCalledWith({ notify: expect.objectContaining({ emailAlerts: true, emailPreviews: true }) });
    fireEvent.click(sw(EMAIL_ALERTS));
    await waitFor(() => expect(sw(EMAIL_ALERTS).getAttribute("aria-checked")).toBe("false"));
    expect(save).toHaveBeenLastCalledWith({ notify: expect.objectContaining({ emailAlerts: false }) });
  });

  it("a write that did not land puts the switch back and says so on the page", async () => {
    vi.spyOn(ProfileService.prototype, "save").mockRejectedValue(new Error("network"));
    render(<NotesProvider userId="u-email-prefs-fail"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText(EMAIL_ALERTS);
    fireEvent.click(sw(EMAIL_ALERTS));
    expect(await screen.findByText(EMAIL_WRITE_FAILED)).toBeInTheDocument();
    expect(sw(EMAIL_ALERTS).getAttribute("aria-checked")).toBe("true");
  });

  it("on the web: email alerts are said to arrive in the iPhone app, and no lock-screen alert is claimed", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("on");
    const { container } = render(<NotesProvider userId="u-email-web"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText(EMAIL_ALERTS);
    expect(screen.getByText(emailAlertsMeta(false))).toBeInTheDocument();
    expect(screen.getByText(emailFoot(false))).toBeInTheDocument();
    expect(emailFoot(false)).toMatch(/iPhone app/);
    expect(container.textContent).not.toMatch(/Lock-Screen/);
    // Nothing on the web page says this browser receives email alerts.
    expect(container.textContent).not.toMatch(/email alerts arrive (here|in this browser|on this phone)/i);
  });

  it("on the phone: the lock-screen line stays, and the email foot says what a preview may show", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    vi.spyOn(notifications, "notificationPermissionState").mockResolvedValue("granted");
    render(<NotesProvider userId="u-email-native"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText(EMAIL_ALERTS);
    expect(screen.getByText("Lock-Screen Alert 15 Min Before")).toBeInTheDocument();
    expect(screen.getByText(emailAlertsMeta(true))).toBeInTheDocument();
    expect(screen.getByText(emailFoot(true))).toBeInTheDocument();
  });
});
