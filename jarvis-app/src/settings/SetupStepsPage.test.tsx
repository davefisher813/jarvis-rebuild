// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { PeopleService } from "../people/PeopleService";
import MoreFlow from "../more/MoreFlow";

vi.mock("../auth/AuthProvider", async (orig) => ({ ...(await orig<object>()), useAuth: () => ({ session: null, deleteAccount: async () => {} }) }));

// M094 and fine:98: what the first run stopped asking is one named line in Settings, and the tour is a page he opens.
describe("Setup Questions and the Tour, from Settings", () => {
  afterEach(() => vi.restoreAllMocks());
  const open = (route: "setupsteps" | "tour") => render(<NotesProvider userId="u-steps"><MoreFlow openRoute={route} /></NotesProvider>);

  it("names every step, opens one alone, saves that answer and comes back", async () => {
    const create = vi.spyOn(PeopleService.prototype, "create");
    open("setupsteps");
    for (const name of ["Your Name and Use", "Life Areas", "Important People", "Your Top Focus", "When You Work", "How You Work", "What HAiGEN Does on Its Own", "Gmail and Calendar", "Morning Brief Time"]) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
    fireEvent.click(screen.getByText("Important People"));
    fireEvent.change(screen.getByPlaceholderText("Add a person"), { target: { value: "Sam" } });
    fireEvent.click(screen.getByLabelText("Add person"));
    fireEvent.click(screen.getByText("Continue"));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ name: "Sam", group: "contacts" }));
    expect(await screen.findByText("Your Top Focus")).toBeInTheDocument();
  });

  it("Life Areas opens the areas and backs out to the steps", () => {
    open("setupsteps");
    fireEvent.click(screen.getByText("Life Areas"));
    fireEvent.click(screen.getByText("Setup Questions"));
    expect(screen.getByText("Morning Brief Time")).toBeInTheDocument();
  });

  it("the tour labels the parts of the app", () => {
    open("tour");
    for (const name of ["The Conversation", "The Sidebar", "Approval Cards"]) expect(screen.getByText(name)).toBeInTheDocument();
  });
});
