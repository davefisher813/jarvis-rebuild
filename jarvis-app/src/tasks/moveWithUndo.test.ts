import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryAdapter, Store } from "@core";
import { TasksService } from "./TasksService";
import { moveWithUndo } from "./moveWithUndo";
import { showToast } from "../shared/toast";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";

vi.mock("../shared/toast", () => ({ showToast: vi.fn() }));
const toast = () => vi.mocked(showToast).mock.lastCall?.[0];
const first = "2027-01-08", next = "2027-01-09";
function setup() {
  const store = new Store(new InMemoryAdapter());
  return { store, svc: new TasksService(store, "u"), reload: vi.fn(async () => {}) };
}

describe("changing a task day from any page", () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it("restores the day and slip count and leaves a later rename alone", async () => {
    const { svc, reload } = setup();
    const id = (await svc.createTask("Pick up samples", { due: first }))!;
    await moveWithUndo(svc, id, next, "Moved to Tomorrow", reload);
    expect(await svc.task(id)).toMatchObject({ due: next, slips: 1 });
    expect(toast()).toMatchObject({ message: "Moved to Tomorrow", actionLabel: "Undo" });
    await svc.editText(id, "Pick up shirts");
    await toast()!.onAction!();
    const task = await svc.task(id);
    expect(task).toMatchObject({ due: first, text: "Pick up shirts" });
    expect(task?.slips ?? 0).toBe(0);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it("does not overwrite a later date when Undo is still on screen", async () => {
    const { svc } = setup();
    const id = (await svc.createTask("Ship order", { due: first }))!;
    await moveWithUndo(svc, id, null, "Date Removed");
    await svc.setDue(id, next);
    await toast()!.onAction!();
    expect((await svc.task(id))?.due).toBe(next);
    expect(toast()?.message).toContain("Nothing Undone");
  });
  it("never promises a refused move or Undo", async () => {
    const { store, svc } = setup();
    const id = (await svc.createTask("Check stock"))!;
    vi.spyOn(store, "update").mockResolvedValueOnce(false);
    await moveWithUndo(svc, id, next, "Moved to Tomorrow");
    expect(toast()?.message).toBe(WRITE_FAILED_MESSAGE);
    expect(toast()?.onAction).toBeUndefined();
    await moveWithUndo(svc, id, first, "Moved to Today");
    vi.mocked(store.update).mockResolvedValueOnce(false);
    await toast()!.onAction!();
    expect(toast()?.message).toBe(WRITE_FAILED_MESSAGE);
    expect((await svc.task(id))?.due).toBe(first);
  });
});
