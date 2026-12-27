// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useChat, useFileStore, useGoals, useTrash } from "../data/NotesProvider";
import TrashPage from "./TrashPage";

describe("TrashPage", () => {
  beforeEach(() => localStorage.clear());
  it("says what will appear, lists a deleted goal by name, and Restore puts it back", async () => {
    let goals!: ReturnType<typeof useGoals>;
    const Grab = () => { goals = useGoals(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
    rerender(<NotesProvider userId="u-tp"><Grab /></NotesProvider>);
    const id = await goals.create({ title: "Run a 10K", state: "steady" });
    await goals.remove(id!);
    rerender(<NotesProvider userId="u-tp"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Run a 10K"));
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(async () => expect((await goals.list()).map((g) => g.id)).toEqual([id]));
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
  });

  // 27 December 2026: what a message carried is his until the message is gone for good, and goes with it then.
  it("a deleted message's picture is there while it waits, kept by Restore, and gone with Delete Forever", async () => {
    let chat!: ReturnType<typeof useChat>, trash!: ReturnType<typeof useTrash>, files!: ReturnType<typeof useFileStore>;
    const Grab = () => { chat = useChat(); trash = useTrash(); files = useFileStore(); return null; };
    const { rerender } = render(<NotesProvider userId="u-tp2"><Grab /></NotesProvider>);
    const send = async (words: string) => {
      const id = await chat.append({ role: "user", text: words });
      const up = await files!.upload(id, new File([new Uint8Array([1, 2, 3])], "plan.pdf", { type: "application/pdf" }));
      await chat.keepFiles(id, [{ name: up.name, mime: up.mime, path: up.path }]);
      const was = (await chat.remove(id))!;
      await trash.keep({ id, entityType: "chat_message", data: was.data as never, deletedAt: new Date().toISOString() });
      return up.path;
    };
    const kept = await send("The floor plan"), dropped = await send("The old quote");
    rerender(<NotesProvider userId="u-tp2"><Grab /><TrashPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(await screen.findByText("The Floor Plan"));
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(async () => expect((await chat.list()).map((m) => m.data.text)).toEqual(["The floor plan"]));
    fireEvent.click(await screen.findByText("The Old Quote"));
    expect(await files!.url(dropped), "still in the Trash, so still his").not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete Forever" }));
    await waitFor(async () => expect(await files!.url(dropped)).toBeNull());
    expect(await files!.url(kept)).not.toBeNull();
    expect(await screen.findByText("Nothing in the Trash")).toBeInTheDocument();
  });
});
