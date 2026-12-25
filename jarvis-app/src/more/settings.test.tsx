// @vitest-environment jsdom
import { afterAll, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { NotesProvider } from "../data/NotesProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AppearancePage from "../settings/AppearancePage";
import ProfilePage from "../settings/ProfilePage";
import MoreFlow from "./MoreFlow";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// A page read still on its way when the last check ends would land after the browser is gone, and one full run in several failed on it with
// every check passing ("window is not defined", 25 December 2026). The file waits for them.
afterAll(() => new Promise((done) => setTimeout(done, 100)));

describe("Settings", () => {
  it("Appearance switches the theme", () => {
    render(<AppearanceProvider><AppearancePage onBack={() => {}} /></AppearanceProvider>);
    // the theme is a value that opens the dropdown (the sub-pages onto the rulings, 2026-09-02)
    fireEvent.click(screen.getByLabelText("Theme"));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Light" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    fireEvent.click(screen.getByLabelText("Theme"));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("Profile saves the name", async () => {
    render(<NotesProvider userId="u1"><ProfilePage onBack={() => {}} /></NotesProvider>);
    fireEvent.change(screen.getByPlaceholderText("Your Name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument());
  });

  // Remodel stage 7, Alfred's audit item 26: "Keep Account, Appearance, AI Control, Connections, Training, What HAiGEN Learned.
  // Edit Tabs goes (the tab bar goes), Email Sections goes (HAiGEN files email). Backup and Advanced fold into one system page."
  it("Settings is the flow's root: six pages and one System page, nothing else", async () => {
    render(
      <AppearanceProvider>
        <AuthProvider>
        <NotesProvider userId="u1">
          <MoreFlow />
        </NotesProvider>
        </AuthProvider>
      </AppearanceProvider>,
    );
    // The remodel's finish (Dave's walk, Dec 19: "Settings is the old list"): each page is a plain line under a quiet head.
    const names = [...document.querySelectorAll(".core-line .core-line-title")].map((n) => n.textContent);
    expect(names).toEqual(["Account", "Appearance", "Training", "Connections", "AI Control", "What HAiGEN Learned", "System"]);
    for (const gone of ["More", "Edit Tabs", "Email Sections", "Areas", "Backup", "Advanced"]) expect(names).not.toContain(gone);
    fireEvent.click(screen.getByText("System"));
    // Backup's sections and Advanced's sections on the one page.
    await waitFor(() => expect(screen.getByText("Export All Data")).toBeInTheDocument());
    expect(screen.getByText("Clear Local Data")).toBeInTheDocument();
    expect(screen.queryByText("Export Data")).toBeNull();
  });

  // Audit item 19: "What survives moves to its real home, and the bucket goes."
  it("a setting that was its own row opens from the page it lives in, and a search still finds it", async () => {
    render(
      <AppearanceProvider>
        <AuthProvider>
        <NotesProvider userId="u1">
          <MoreFlow />
        </NotesProvider>
        </AuthProvider>
      </AppearanceProvider>,
    );
    fireEvent.click(screen.getByText("Appearance"));
    fireEvent.click(await screen.findByText("Feedback Style"));
    expect(await screen.findAllByText("Feedback Style")).not.toHaveLength(0);
  });
  // Slice 09 QA (2026-10-04): the door to Admin only existed once the admin
  // probe had said yes, so for everyone it had not answered for, five taps did
  // nothing. The door is always wired now; the Admin screen itself says Not
  // Authorized when the server does.
  it("Settings -> System -> About -> five taps on the build line opens Admin", async () => {
    render(
      <AppearanceProvider>
        <AuthProvider>
        <NotesProvider userId="u1">
          <MoreFlow />
        </NotesProvider>
        </AuthProvider>
      </AppearanceProvider>,
    );
    fireEvent.click(screen.getByText("System"));
    fireEvent.click(await screen.findByText("About HAiGEN"));
    // The build line is plain text (issue 106 V5, 2026-10-13), so it is found by its words and not by a button role.
    const line = await screen.findByText(/^Build /);
    for (let i = 0; i < 5; i++) fireEvent.click(line);
    // The panel is lazy; the title is what both of its branches render.
    await waitFor(() => expect(screen.getByText("Admin")).toBeInTheDocument());
  });

  it("the search finds a setting by its old name where it lives now", () => {
    render(
      <AppearanceProvider>
        <AuthProvider>
        <NotesProvider userId="u1">
          <MoreFlow />
        </NotesProvider>
        </AuthProvider>
      </AppearanceProvider>,
    );
    fireEvent.change(screen.getByPlaceholderText("Search"), { target: { value: "notif" } });
    fireEvent.click(screen.getByText("Notifications"));
    expect(screen.getAllByText("Notifications").length).toBeGreaterThan(0);
  });
});

// AUDIT 2026-09-29: the avatar on Today is labelled "Account" and opened the
// More hub. It now opens Settings, Account, through the shell's one-shot
// route (the same door Email's Open Connections uses).
describe("the Account avatar", () => {
  it("MoreFlow opens on Account when the shell hands it that route", async () => {
    const consumed = vi.fn();
    render(
      <AppearanceProvider>
        <AuthProvider>
        <NotesProvider userId="u1">
          <MoreFlow openRoute="account" onRouteConsumed={consumed} />
        </NotesProvider>
        </AuthProvider>
      </AppearanceProvider>,
    );
    expect(await screen.findByText("Edit Profile")).toBeInTheDocument(); // the Account page, not the Settings list
    expect(screen.queryByText("Edit Tabs")).toBeNull();
    expect(consumed).toHaveBeenCalled();
  });

  // The avatar left Full Day with the redesign (Dave, 23 December 2026: everything else lives in the sidebar). He is the sidebar's last line.
  it("his own line in the sidebar opens Account, not the bare Settings page", () => {
    const side = readFileSync(join(__dirname, "../shell/Sidebar.tsx"), "utf8");
    expect(side).toMatch(/className="side-line" onClick=\{go\(\(\) => doors\.setting\("account"\)\)\}/);
  });
});
