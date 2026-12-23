// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useGoals } from "../data/NotesProvider";
import TrashPage from "./TrashPage";

describe("TrashPage", () => {
  beforeEach(() => localStorage.clear());
  it("says what will appear, lists a deleted goal by name, and Restore puts it back", async () => {
    let goals!: ReturnType<typeof useGoals>;
    const Grab = () => { goals = useGoals(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
    rerender(<NotesProvider userId="u-tp"><Grab /></NotesProvider>);
    const id = await goals.create({ title: "Run a 10K", state: "active" });
    await goals.remove(id!);
    rerender(<NotesProvider userId="u-tp"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Run a 10K"));
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(async () => expect((await goals.list()).map((g) => g.id)).toEqual([id]));
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
  });
});
