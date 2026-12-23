// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useProfile } from "../data/NotesProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AccountPage from "./AccountPage";

// Redo Setup's window.confirm was replaced with an armed two-tap (audit
// 2026-08-07). What the confirm was protecting against is a stray tap; these
// tests pin that the protection survived the swap.
//
// S3-Q18 (2026-09-04) added two more destructive rows to this same screen --
// Sign Out (armed the same way Redo Setup already was) and Delete Account
// (new) -- so this file now wraps with the real AuthProvider (useAuth is
// called unconditionally by the component) and tests both.

// AccountPage's Delete Account row is gated on backendConfigured from
// data/store.ts, which is false in every test run (no Supabase env set).
// Spread the real module so NotesProvider's own imports from it (makeStore
// and friends) keep working, and only flip the one flag this page reads.
vi.mock("../data/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../data/store")>();
  return { ...actual, backendConfigured: true };
});

// The photo helper is the canvas half (jsdom draws nothing), so it is stood
// in for here; its crop math has its own test in profile/avatarPhoto.test.ts.
vi.mock("../profile/avatarPhoto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../profile/avatarPhoto")>();
  return { ...actual, avatarFromFile: vi.fn(async () => "data:image/jpeg;base64,QUJD") };
});

let profileSpy: { save: ReturnType<typeof vi.fn> } | null = null;
function SpyProfile() {
  const svc = useProfile();
  if (!profileSpy) {
    const save = vi.fn(svc.save.bind(svc));
    svc.save = save as typeof svc.save;
    profileSpy = { save };
  }
  return null;
}

const renderPage = (onSignOut = () => {}) =>
  render(
    <AuthProvider>
      <NotesProvider userId="u-acct">
        <SpyProfile />
        <AccountPage onBack={() => {}} onSignOut={onSignOut} />
      </NotesProvider>
    </AuthProvider>,
  );

afterEach(() => { profileSpy = null; vi.useRealTimers(); });

describe("AccountPage Redo Setup (armed two-tap)", () => {
  it("one tap only arms: it says so, explains itself, and saves nothing", () => {
    renderPage();
    fireEvent.click(screen.getByText("Redo Setup"));
    expect(screen.getByText("Tap Again to Redo Setup")).toBeInTheDocument();
    expect(screen.getByText(/Your Data Stays/)).toBeInTheDocument();
    expect(profileSpy!.save).not.toHaveBeenCalled();
  });

  it("disarms itself after a few seconds, so a stray tap never leaves a loaded button", () => {
    vi.useFakeTimers();
    renderPage();
    fireEvent.click(screen.getByText("Redo Setup"));
    expect(screen.getByText("Tap Again to Redo Setup")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(4100); });
    expect(screen.getByText("Redo Setup")).toBeInTheDocument();
    expect(screen.queryByText("Tap Again to Redo Setup")).not.toBeInTheDocument();
    expect(profileSpy!.save).not.toHaveBeenCalled();
  });
});

describe("AccountPage Sign Out (S3-Q18: armed two-tap, same as Redo Setup)", () => {
  it("one tap only arms, and calls nothing", () => {
    const onSignOut = vi.fn();
    renderPage(onSignOut);
    fireEvent.click(screen.getByText("Sign Out"));
    expect(screen.getByText("Tap Again to Sign Out")).toBeInTheDocument();
    expect(onSignOut).not.toHaveBeenCalled();
  });

  it("the second tap actually signs out", () => {
    const onSignOut = vi.fn();
    renderPage(onSignOut);
    fireEvent.click(screen.getByText("Sign Out"));
    fireEvent.click(screen.getByText("Tap Again to Sign Out"));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("disarms after a few seconds, so a stray second tap does nothing", () => {
    vi.useFakeTimers();
    const onSignOut = vi.fn();
    renderPage(onSignOut);
    fireEvent.click(screen.getByText("Sign Out"));
    act(() => { vi.advanceTimersByTime(4100); });
    expect(screen.getByText("Sign Out")).toBeInTheDocument();
    expect(onSignOut).not.toHaveBeenCalled();
  });
});

// fine:59 "Export offer then explicit confirmation" (Dave, 22 December 2026: where a pick and the current app disagree, the pick wins): the
// row opens a sheet with the exports in it, and the armed two-tap lives at its foot.
describe("AccountPage Delete Account (S3-Q18, fine:59)", () => {
  const open = () => { fireEvent.click(screen.getByText("Delete Account")); return within(document.querySelector<HTMLElement>(".form-sheet")!); };
  it("offers a copy and says what goes before anything can be deleted", () => {
    renderPage();
    const sheet = open();
    expect(sheet.getByText("Export All Data")).toBeInTheDocument();
    expect(sheet.getByText("Export as PDF")).toBeInTheDocument();
    expect(sheet.getByText("Every Record")).toBeInTheDocument();
    expect(sheet.getByText(/Permanent/)).toBeInTheDocument();
    fireEvent.click(sheet.getAllByText("Delete Account").at(-1)!);
    expect(sheet.getByText("Tap Again to Delete Account")).toBeInTheDocument();
  });

  // No Supabase env is set in tests, so the real AuthProvider's deleteAccount
  // throws "Auth backend not configured" -- exactly the honest-failure path
  // this item exists to add. It must surface as a real message, never a
  // silent success and never a hang.
  it("a real failure surfaces as a real message, never a silent success", async () => {
    renderPage();
    const sheet = open();
    fireEvent.click(sheet.getAllByText("Delete Account").at(-1)!);
    fireEvent.click(sheet.getByText("Tap Again to Delete Account"));
    await waitFor(() => expect(screen.getByText(/Auth backend not configured/)).toBeInTheDocument());
    // Back to the row's own label, not stuck on "Deleting...".
    expect(screen.getByText("Delete Account")).toBeInTheDocument();
  });

  it("disarms after a few seconds without a second tap", () => {
    vi.useFakeTimers();
    renderPage();
    const sheet = open();
    fireEvent.click(sheet.getAllByText("Delete Account").at(-1)!);
    act(() => { vi.advanceTimersByTime(4100); });
    expect(sheet.queryByText("Tap Again to Delete Account")).not.toBeInTheDocument();
  });
});

// Dave's pick, 2026-09-26: the avatar keeps its red disc, and it is a tap
// that opens the app's one action sheet to change the picture.
describe("AccountPage avatar (a tap that changes the photo)", () => {
  it("with no name and no photo the disc is a quiet neutral one wearing a camera, never a red question mark (2026-10-05)", () => {
    const { container } = render(
      <AuthProvider><NotesProvider userId="u-acct-empty"><AccountPage onBack={() => {}} onEditProfile={() => {}} /></NotesProvider></AuthProvider>,
    );
    const btn = screen.getByRole("button", { name: "Add profile photo" });
    expect(btn.querySelector(".av.av-72.av-empty")).not.toBeNull();
    expect(btn.querySelector(".av-accent"), "no brand-red disc until there is a name or a photo").toBeNull();
    expect(btn.textContent, "no placeholder glyph").not.toContain("?");
    expect(btn.querySelector("svg")).not.toBeNull();
    // The one thing that fills it is a text action in the tap red, not a capsule inside the card.
    const add = screen.getByRole("button", { name: "Add Your Name" });
    expect(add.className).not.toMatch(/quiet-action|pill-act|row-act|btn-sm/);
    expect(container.querySelector(".account-name"), "no \"Your Name\" placeholder text").toBeNull();
  });

  it("the disc is a labelled button, and it opens the photo sheet", () => {
    renderPage();
    const btn = screen.getByRole("button", { name: "Add profile photo" });
    fireEvent.click(btn);
    expect(screen.getByRole("button", { name: "Choose Photo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    // Nothing to remove yet, so the sheet does not offer it.
    expect(screen.queryByRole("button", { name: "Remove Photo" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Choose Photo" })).toBeNull();
  });

  it("a chosen photo is saved on the profile and fills the disc; Remove Photo clears it", async () => {
    const { container } = renderPage();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toBe("image/*");
    fireEvent.change(input, { target: { files: [new File(["x"], "me.png", { type: "image/png" })] } });
    await waitFor(() => expect(profileSpy!.save).toHaveBeenCalledWith({ avatar: "data:image/jpeg;base64,QUJD" }));
    const btn = await screen.findByRole("button", { name: "Change profile photo" });
    expect(btn.querySelector("img.av-photo")?.getAttribute("src")).toBe("data:image/jpeg;base64,QUJD");
    fireEvent.click(btn);
    fireEvent.click(screen.getByRole("button", { name: "Remove Photo" }));
    await waitFor(() => expect(profileSpy!.save).toHaveBeenCalledWith({ avatar: "" }));
    await screen.findByRole("button", { name: "Add profile photo" });
  });
});

// Account > Change Password (2026-10-04, Dave: "no way to edit username or
// password"): one more row in the Account card, under Edit Profile, that opens
// the sheet. It is offered only where there is an account.
describe("AccountPage Change Password row", () => {
  it("sits in the Account card right under Edit Profile", () => {
    render(
      <AuthProvider>
        <NotesProvider userId="u-acct">
          <AccountPage onBack={() => {}} onEditProfile={() => {}} />
        </NotesProvider>
      </AuthProvider>,
    );
    const rows = [...document.querySelectorAll(".set-card .conn-name")].map((n) => n.textContent);
    expect(rows.slice(0, 3)).toEqual(["Edit Profile", "Change Password", "Template"]);
  });

  it("opens the sheet on a tap and closes it on Cancel", () => {
    renderPage();
    fireEvent.click(screen.getByText("Change Password"));
    expect(screen.getByLabelText("Current password")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
  });
});

// THE VISUAL CATALOG ON ACCOUNT (Dave 2026-10-05, "I am sick of this"). On a
// build with a backend the page draws Status, Change Password and Delete
// Account too, so it is read here, where that flag is on.
describe("AccountPage follows the catalog", () => {
  it("an active account is on track, so its Status value is the key's green fact", () => {
    renderPage();
    const status = [...document.querySelectorAll(".row")].find((r) => r.querySelector(".conn-name")?.textContent === "Status")!;
    const value = status.querySelector(".row-value .fact")!;
    expect(value.textContent).toBe("Active");
    expect(value).toHaveClass("good");
  });

  it("the plan line under the name is Title Case, and no grey line on the page carries a typed dot", async () => {
    const { container } = renderPage();
    await waitFor(() => expect(container.querySelector(".account-sub")!.textContent).toBe("Personal Plan"));
    for (const el of container.querySelectorAll(".conn-meta, .fact, .facts, .row-value, .account-sub")) {
      expect(el.textContent, el.className).not.toContain("·");
    }
  });
});
