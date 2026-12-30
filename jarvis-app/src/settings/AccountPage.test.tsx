// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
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

// DELETE ACCOUNT LEFT THIS PAGE (26 December 2026). Dave's ruling: "Delete everything lives only behind Settings' Delete door", which is Your Data
// (settings/YourDataPage.test.tsx holds the card and its typed confirmation). You keeps no way to delete anything.
describe("You holds no delete", () => {
  it("draws no Delete Account row and no delete card", () => {
    renderPage();
    expect(screen.queryByText("Delete Account")).toBeNull();
    expect(screen.queryByText(/Delete Your Information|Delete Everything/)).toBeNull();
    expect(document.querySelector(".form-sheet")).toBeNull();
  });
});

// THE DOOR HE RULED, IN HIS WORDS (Dave's W18 ruling, adopted 26 December 2026: "(1) You: his name and a 'Here's what I've noticed about how you
// work, correct me' door"). It stands right under his name, ahead of how he signs in.
describe("You: the noticed door", () => {
  it("is the first line under his name, says Correct Me, and opens what HAiGEN has noticed", () => {
    const noticed = vi.fn();
    render(<AuthProvider><NotesProvider userId="u-acct"><AccountPage onBack={() => {}} onEditProfile={() => {}} onNoticed={noticed} /></NotesProvider></AuthProvider>);
    const rows = [...document.querySelectorAll(".set-card .conn-name")].map((n) => n.textContent);
    expect(rows[0]).toBe("Here's What I've Noticed About How You Work");
    const row = screen.getByText("Here's What I've Noticed About How You Work").closest(".row")!;
    expect(row).toHaveTextContent("Correct Me");
    fireEvent.click(row);
    expect(noticed).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("You");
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
    // His plan and his status are on Your Subscription since 26 December 2026; the template is set in Edit Profile.
    expect(rows.slice(0, 3)).toEqual(["Edit Profile", "Change Password", "Redo Setup"]);
  });

  it("opens the sheet on a tap and closes it on Cancel", () => {
    renderPage();
    fireEvent.click(screen.getByText("Change Password"));
    expect(screen.getByLabelText("Current password")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
  });
});

// THE VISUAL CATALOG ON YOU (Dave 2026-10-05, "I am sick of this"). On a build with a backend the page draws Change Password too, so it is read
// here, where that flag is on. His status moved to Your Subscription with its green fact (SubscriptionPage.test.tsx), and the plan line under his
// name went with it: the template is not a plan, and nothing is sold here.
describe("You follows the catalog", () => {
  it("no plan line stands under the name, and no grey line on the page carries a typed dot", async () => {
    const { container } = renderPage();
    await waitFor(() => expect(container.querySelector(".conn-meta")).not.toBeNull());
    expect(container.querySelector(".account-sub")).toBeNull();
    expect(screen.queryByText("Status")).toBeNull();
    for (const el of container.querySelectorAll(".conn-meta, .fact, .facts, .row-value")) {
      expect(el.textContent, el.className).not.toContain("·");
    }
  });
});
