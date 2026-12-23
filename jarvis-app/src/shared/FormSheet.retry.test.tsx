// @vitest-environment jsdom
// M097 "Inline error > Keep edits > Retry" (Dave, 22 December 2026: "Where a pick and the current app disagree, the pick wins.").
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { FormSheet } from "./FormSheet";
import ToastHost from "./ToastHost";
import { attemptWrite, WRITE_FAILED_MESSAGE } from "./guard";
import { resetToasts, showToast } from "./toast";

beforeEach(resetToasts);
afterEach(() => { cleanup(); resetToasts(); });

const sheet = (write: () => Promise<void>, close: () => void) => render(<>
  <ToastHost />
  <FormSheet title="New Thing" onCancel={() => {}} onSave={() => void attemptWrite(write).then((ok) => { if (ok) close(); })}><input aria-label="Name" defaultValue="" /></FormSheet>
</>);

it("a failed save says so inside the sheet, keeps his words, and Retry saves them", async () => {
  const close = vi.fn();
  const write = vi.fn<() => Promise<void>>().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
  sheet(write, close);
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Rink fees" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  const retry = await screen.findByRole("button", { name: "Retry" });
  expect(retry.closest(".form-sheet")).not.toBeNull();
  expect(screen.getByText(WRITE_FAILED_MESSAGE)).toBeInTheDocument();
  expect(screen.getByLabelText("Name")).toHaveValue("Rink fees");
  fireEvent.click(retry);
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(write).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(WRITE_FAILED_MESSAGE)).toBeNull();
});

it("an error this sheet's Save did not cause carries no Retry", async () => {
  sheet(async () => {}, () => {});
  showToast({ error: true, message: "Couldn't Sync" });
  await screen.findByText("Couldn't Sync");
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
});
