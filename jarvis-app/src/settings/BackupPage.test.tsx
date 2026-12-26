// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import BackupPage from "./BackupPage";
import { BackupService } from "../backup/BackupService";

// S3-Q16 (2026-09-04): BackupPage had no test file at all before this one.
// The page-level flow (export button -> saveBackupFile -> receipt copy) is
// covered here; exportFile.test.ts covers the native/web branching itself in
// depth, so this file mocks saveBackupFile rather than duplicating that.
const saveBackupFile = vi.fn();
vi.mock("../backup/exportFile", () => ({
  saveBackupFile: (bundle: unknown) => saveBackupFile(bundle),
}));

beforeEach(() => {
  saveBackupFile.mockReset();
  try { localStorage.clear(); } catch { /* ignore */ }
});

describe("BackupPage export", () => {
  it("saves a real file, then shows the count and stamps Last exported", async () => {
    saveBackupFile.mockResolvedValue(true);
    render(<NotesProvider userId="u1"><BackupPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(screen.getByText("Export All Data"));
    await waitFor(() => expect(saveBackupFile).toHaveBeenCalledTimes(1));
    await screen.findByText(/^Exported \d+ Items?$/);
    await screen.findByText(/Last Exported \d{4}-\d{2}-\d{2}/);
  });

  // S3-Q16: the old code called URL.createObjectURL + an anchor click
  // directly and reported success no matter what happened, which is exactly
  // how the iOS web view swallowed it silently. Now a real failure from
  // saveBackupFile must surface, not be papered over.
  // SHELL-F-23 (2026-09-05): tapping outside the iOS share sheet read
  // "Export Failed · Try Again". Nothing failed and nothing was exported, so
  // the page says nothing and leaves the Last exported stamp alone.
  it("dismissing the share sheet says nothing and stamps nothing", async () => {
    let dismiss: (sent: boolean) => void = () => {};
    saveBackupFile.mockReturnValue(new Promise<boolean>((r) => { dismiss = r; }));
    render(<NotesProvider userId="u1"><BackupPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(screen.getByText("Export All Data"));
    await waitFor(() => expect(saveBackupFile).toHaveBeenCalledTimes(1));
    // Settle the share sheet inside act, so the receipt (or its absence) is
    // what the page decided, not what it had not got to yet.
    await act(async () => { dismiss(false); });
    // Casing sweep 3 (2026-09-27): Title Case by the whole rule (§H2); durations through shared/duration ("45 Min", "About 1 Min").
    expect(screen.queryByText("Export Failed · Try Again")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Exported /)).not.toBeInTheDocument();
    expect(screen.queryByText(/Last Exported/)).not.toBeInTheDocument();
  });

  it("a failed save shows the honest failure message, not a false success", async () => {
    saveBackupFile.mockRejectedValue(new Error("disk full"));
    render(<NotesProvider userId="u1"><BackupPage onBack={() => {}} /></NotesProvider>);
    fireEvent.click(screen.getByText("Export All Data"));
    await screen.findByText("Export Failed · Try Again");
    expect(screen.queryByText(/Last Exported/)).not.toBeInTheDocument();
  });
});

describe("BackupPage import receipt", () => {
  // jsdom's File has no text() (see files.test.ts for the same workaround
  // with arrayBuffer()); give it the one the browser has.
  function jsonFile(bundle: unknown): File {
    const text = JSON.stringify(bundle);
    const f = new File([text], "backup.json", { type: "application/json" });
    Object.defineProperty(f, "text", { value: () => Promise.resolve(text) });
    return f;
  }

  it("names unsupported types instead of silently dropping them (S3-Q15)", async () => {
    render(<NotesProvider userId="u1"><BackupPage onBack={() => {}} /></NotesProvider>);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const bundle = {
      app: "jarvis", version: 1, exportedAt: "2026-09-01T00:00:00.000Z",
      items: [
        { entityType: "task", data: { text: "Pack the bag" } },
        { entityType: "a_future_type", data: { x: 1 } },
      ],
    };
    fireEvent.change(input, { target: { files: [jsonFile(bundle)] } });
    await screen.findByText(/Backup from 2026-09-01/);
    fireEvent.click(screen.getByText("Import"));
    await screen.findByText(/^Imported 1 Item · Duplicates Skipped/);
    await screen.findByText(/This build can't restore: a_future_type/);
  });

  it("a fully-understood bundle shows no unsupported-types line", async () => {
    render(<NotesProvider userId="u1"><BackupPage onBack={() => {}} /></NotesProvider>);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const bundle = {
      app: "jarvis", version: 1, exportedAt: "2026-09-01T00:00:00.000Z",
      items: [{ entityType: "task", data: { text: "Pack the bag" } }],
    };
    fireEvent.change(input, { target: { files: [jsonFile(bundle)] } });
    await screen.findByText(/Backup from 2026-09-01/);
    fireEvent.click(screen.getByText("Import"));
    await screen.findByText(/^Imported 1 Item · Duplicates Skipped$/);
  });
});

// 26 December 2026: what he deleted for good stays deleted, he is told how many, and bringing them back is his own tap.
describe("BackupPage import, what he deleted for good", () => {
  it("says how many stay deleted, and brings them back only when he taps it", async () => {
    const importBundle = vi.spyOn(BackupService.prototype, "importBundle")
      .mockResolvedValueOnce({ imported: 0, unsupportedTypes: [], leftInTrash: 0, leftDeleted: 2, unchecked: 0 })
      .mockResolvedValueOnce({ imported: 2, unsupportedTypes: [], leftInTrash: 0, leftDeleted: 0, unchecked: 0 });
    const { container } = render(<NotesProvider userId="u1"><BackupPage onBack={() => {}} /></NotesProvider>);
    const words = JSON.stringify({ app: "jarvis", version: 2, exportedAt: "2026-12-01T00:00:00Z", items: [{}, {}] });
    // jsdom's File has no text().
    const file = Object.assign(new File([words], "b.json", { type: "application/json" }), { text: async () => words });
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [file] } });
    fireEvent.click(await screen.findByText("Import"));
    await screen.findByText("Nothing New · 2 You Deleted Stay Deleted");
    expect(importBundle.mock.calls[0]![1]).toEqual({ bringBack: false });
    fireEvent.click(screen.getByText("Bring Back 2 You Deleted"));
    await screen.findByText("Imported 2 Items · Duplicates Skipped");
    expect(importBundle.mock.calls[1]![1]).toEqual({ bringBack: true });
    expect(screen.queryByText(/^Bring Back/)).not.toBeInTheDocument();
    importBundle.mockRestore();
  });
});
