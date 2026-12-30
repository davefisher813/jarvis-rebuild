// @vitest-environment jsdom
// YOUR DATA (the fourth of Settings' five, Dave's rulings, adopted 26 December 2026, relayed by Alfred): "Your data, two doors only: Take your data
// and Delete your information"; "Take your data is one act producing one readable export"; "Delete everything lives only behind Settings' Delete
// door, with a deliberate non-ordinary confirmation and the honesty disclosures on the card".
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";

// The delete is offered only where there is an account on a server (data/store.ts); no Supabase env is set in a test run.
vi.mock("../data/store", async (importOriginal) => ({ ...(await importOriginal<typeof import("../data/store")>()), backendConfigured: true }));
const taken = vi.hoisted(() => ({ run: vi.fn(async () => ({ kind: "sent", count: 12, stamp: "2026-12-26" })) }));
vi.mock("../backup/runExport", async (importOriginal) => ({ ...(await importOriginal<typeof import("../backup/runExport")>()), runTakeData: taken.run }));

import { NotesProvider } from "../data/NotesProvider";
import { AuthProvider } from "../auth/AuthProvider";
import YourDataPage, { DELETE_WORD } from "./YourDataPage";

const page = (onTrash?: () => void) => render(<AuthProvider><NotesProvider userId="u-data"><YourDataPage onBack={() => {}} {...(onTrash ? { onTrash } : {})} /></NotesProvider></AuthProvider>);
const card = () => { fireEvent.click(screen.getByText("Delete Your Information")); return within(document.querySelector<HTMLElement>(".form-sheet")!); };
afterEach(() => { taken.run.mockClear(); });

describe("Your Data: two doors only", () => {
  it("draws Take Your Data and Delete Your Information, in that order, and nothing else to tap", () => {
    page();
    expect([...document.querySelectorAll(".set-card .conn-name")].map((n) => n.textContent)).toEqual(["Take Your Data", "Delete Your Information"]);
    expect(document.querySelectorAll(".set-card .row")).toHaveLength(2);
    expect(screen.getByText("To delete one thing, open it and delete it there")).toBeInTheDocument();
  });

  it("Take Your Data is one act: one tap makes the one file and says how much is in it", async () => {
    page();
    fireEvent.click(screen.getByText("Take Your Data"));
    await waitFor(() => expect(screen.getByText("12 Records in the File")).toBeInTheDocument());
    expect(taken.run).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".form-sheet"), "no sheet, no second step").toBeNull();
  });

  it("a file that could not be made says so, never that it was saved", async () => {
    taken.run.mockResolvedValueOnce({ kind: "failed" } as never);
    page();
    fireEvent.click(screen.getByText("Take Your Data"));
    await waitFor(() => expect(screen.getByText("File Not Made, Try Again")).toBeInTheDocument());
  });
});

describe("Your Data: the delete card", () => {
  it("offers the copy first and says what is deleted and what deleting cannot reach", () => {
    page();
    const sheet = card();
    expect(sheet.getByText("Take Your Data")).toBeInTheDocument();
    for (const said of ["Every Record", "Photos and Files", "Connected Accounts and Assistants", "Your Sign-In", "Mail Already Sent", "A File You Already Took"]) expect(sheet.getByText(said)).toBeInTheDocument();
    expect(sheet.getByText("They Are Not Inside the Copy")).toBeInTheDocument();
    expect(sheet.getByText(/Permanent, with no undo/)).toBeInTheDocument();
  });

  it("has no delete button until he types the word, and a tap alone can never delete", () => {
    page();
    const sheet = card();
    expect(sheet.queryByText("Delete Everything for Good")).toBeNull();
    const field = sheet.getByLabelText(`Type ${DELETE_WORD}`);
    fireEvent.change(field, { target: { value: "DELE" } });
    expect(sheet.queryByText("Delete Everything for Good")).toBeNull();
    fireEvent.change(field, { target: { value: "delete" } });
    expect(sheet.getByText("Delete Everything for Good")).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "" } });
    expect(sheet.queryByText("Delete Everything for Good")).toBeNull();
  });

  it("closing the card forgets the word, so the next opening starts unarmed", () => {
    page();
    let sheet = card();
    fireEvent.change(sheet.getByLabelText(`Type ${DELETE_WORD}`), { target: { value: DELETE_WORD } });
    fireEvent.click(sheet.getByText("Keep It"));
    sheet = card();
    expect((sheet.getByLabelText(`Type ${DELETE_WORD}`) as HTMLInputElement).value).toBe("");
    expect(sheet.queryByText("Delete Everything for Good")).toBeNull();
  });

  // No Supabase env is set in tests, so the real AuthProvider's deleteAccount throws "Auth backend not configured": the honest-failure path
  // (S3-Q18). It must surface as a real message, never a silent success and never a hang.
  it("a real failure surfaces as a real message, never a silent success", async () => {
    page();
    const sheet = card();
    fireEvent.change(sheet.getByLabelText(`Type ${DELETE_WORD}`), { target: { value: DELETE_WORD } });
    fireEvent.click(sheet.getByText("Delete Everything for Good"));
    await waitFor(() => expect(screen.getByText(/Auth backend not configured/)).toBeInTheDocument());
    expect(screen.getByText("Delete Your Information")).toBeInTheDocument();
  });

  it("one thing is deleted where it is: the card names Trash and goes there", () => {
    const trash = vi.fn();
    page(trash);
    const sheet = card();
    fireEvent.click(sheet.getByText("Delete It Where It Is"));
    expect(trash).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".form-sheet")).toBeNull();
  });
});
