// @vitest-environment jsdom
import { afterAll, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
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
  const arrange = vi.fn(), permissions = vi.fn(), sidebar = vi.fn();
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

  // SETTINGS IS A CLOSED LIST OF FIVE, IN THIS ORDER (Dave's W18 ruling, adopted 26 December 2026, relayed by Alfred: "(1) You ... (2) Your
  // subscription; (3) Where your information comes from; (4) Your data, two doors only: Take your data and Delete your information; (5) Voice and
  // speaking ... Never in Settings: per-AI freedom rows, notification or check-in rhythm controls, appearance or theme pickers, any 'advanced'
  // section."). It supersedes Build B's four groups (25 December) and stage 7's list (audit item 26).
  const flow = (props: Record<string, unknown> = {}) => render(
    <AppearanceProvider>
      <AuthProvider>
      <NotesProvider userId="u1">
        <MoreFlow {...props} />
      </NotesProvider>
      </AuthProvider>
    </AppearanceProvider>,
  );
  const lines = () => [...document.querySelectorAll(".core-line .core-line-title")].map((n) => n.textContent);
  it("Settings is the flow's root: his five in his order, and nothing else", () => {
    flow({ onArrange: arrange, onArrangeSidebar: sidebar, onPermissions: permissions });
    expect(lines()).toEqual(["You", "Your Subscription", "Where Your Information Comes From", "Your Data", "Voice and Speaking"]);
    // A closed list has no groups and no search of its own: the sidebar's search finds a page that left.
    expect(document.querySelectorAll(".core-sect .core-h2")).toHaveLength(0);
    expect(screen.queryByPlaceholderText("Search")).toBeNull();
    // Your Data says its two doors under its name.
    expect(screen.getByText("Your Data").closest(".core-line")).toHaveTextContent("Take Your Data");
    expect(screen.getByText("Your Data").closest(".core-line")).toHaveTextContent("Delete Your Information");
    for (const gone of ["AI Control", "What HAiGEN May Do", "What It Sees", "Feedback Style", "Appearance", "When It Interrupts You", "Arrange Needs You", "Arrange the Sidebar", "System", "Email Signatures", "Booking", "Training Settings", "Advanced", "Backup"]) {
      expect(lines(), gone).not.toContain(gone);
    }
  });

  it("each of the five opens its own page and comes back to Settings", async () => {
    flow();
    // The third, Where Your Information Comes From, is the Connections page, which needs the Google session the shell provides; its own tests
    // (settingsRound3.test.tsx, connections/) hold its name and its back.
    const pages: [string, string][] = [["You", "You"], ["Your Subscription", "Your Subscription"], ["Your Data", "Your Data"], ["Voice and Speaking", "Voice and Speaking"]];
    for (const [line, title] of pages) {
      fireEvent.click(screen.getByText(line));
      await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title));
      fireEvent.click(screen.getByRole("button", { name: "Settings" }));
      await waitFor(() => expect(lines()).toHaveLength(5));
    }
  });

  it("You holds the door to what HAiGEN noticed, which backs out to You", async () => {
    flow();
    fireEvent.click(screen.getByText("You"));
    fireEvent.click(await screen.findByText("Here's What I've Noticed About How You Work"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("What It Remembers"));
    fireEvent.click(screen.getByRole("button", { name: "You" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("You"));
  });

  // A page that left Settings is still this flow's page, opened by its key: from the sidebar's search, or as a guest of its subject's page.
  it("a page that left opens by its key, and one tap inside it still works", async () => {
    flow({ openRoute: "maydo", onPermissions: permissions });
    fireEvent.click(await screen.findByText("Chat Tools"));
    expect(permissions).toHaveBeenCalledTimes(1);
  });

  it("as a guest, a page's back says the host's name and leaves, and never lands on Settings", async () => {
    const leave = vi.fn();
    flow({ guest: { route: "aicontrol", back: "Assistants", onLeave: leave } });
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("AI Control"));
    fireEvent.click(screen.getByRole("button", { name: "Assistants" }));
    expect(leave).toHaveBeenCalledTimes(1);
    expect(lines()).toEqual([]);
  });

  it("System left Settings whole: Backup, Advanced, Appearance and Arrange the Sidebar are on it", async () => {
    flow({ openRoute: "system", onArrangeSidebar: sidebar });
    // Backup's sections and Advanced's sections on the one page.
    await waitFor(() => expect(screen.getByText("Export All Data")).toBeInTheDocument());
    expect(screen.getByText("Clear Local Data")).toBeInTheDocument();
    expect(screen.queryByText("Export Data")).toBeNull();
    fireEvent.click(screen.getByText("Arrange the Sidebar"));
    expect(sidebar).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Appearance"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Appearance"));
    fireEvent.click(screen.getByRole("button", { name: "System" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("System"));
  });

  // Audit item 19: "What survives moves to its real home, and the bucket goes."
  it("a setting that was its own row opens from the page it lives in", async () => {
    flow({ openRoute: "learned" });
    fireEvent.click(await screen.findByText("Brain"));
    expect(await screen.findAllByText("Brain")).not.toHaveLength(0);
  });
  // Slice 09 QA (2026-10-04): the door to Admin only existed once the admin
  // probe had said yes, so for everyone it had not answered for, five taps did
  // nothing. The door is always wired now; the Admin screen itself says Not
  // Authorized when the server does. About stands on Your Subscription since 26 December 2026.
  it("Settings -> Your Subscription -> About -> five taps on the build line opens Admin", async () => {
    flow();
    fireEvent.click(screen.getByText("Your Subscription"));
    fireEvent.click(await screen.findByText("About HAiGEN"));
    // The build line is plain text (issue 106 V5, 2026-10-13), so it is found by its words and not by a button role.
    const line = await screen.findByText(/^Build /);
    for (let i = 0; i < 5; i++) fireEvent.click(line);
    // The panel is lazy; the title is what both of its branches render. It wears the signed head since 29 December 2026, so its name is
    // the page's one heading (and the bar's small copy of it), as on every other page.
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Admin" })).toBeInTheDocument());
  });
});

// AUDIT 2026-09-29: the avatar on Today is labelled "Account" and opened the
// More hub. It now opens Settings, Account, through the shell's one-shot
// route (the same door Email's Open Connections uses).
describe("the Account avatar", () => {
  it("MoreFlow opens on You when the shell hands it that route", async () => {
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
    expect(await screen.findByText("Edit Profile")).toBeInTheDocument(); // the You page, not the Settings list
    expect(screen.queryByText("Edit Tabs")).toBeNull();
    expect(consumed).toHaveBeenCalled();
  });

  // The avatar left Full Day with the redesign (Dave, 23 December 2026: everything else lives in the sidebar). He is the sidebar's last line.
  it("his own line in the sidebar opens Account, not the bare Settings page", () => {
    const side = readFileSync(join(__dirname, "../shell/Sidebar.tsx"), "utf8");
    expect(side).toMatch(/className="side-line" onClick=\{go\(\(\) => doors\.setting\("account"\)\)\}/);
  });
});
