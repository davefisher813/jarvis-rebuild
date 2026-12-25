import { describe, it, expect } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { BackupService } from "./BackupService";

// 10/10 ITEM 29 (Astra): "Restore a test backup and reconcile newer records without resurrecting deleted private data or replaying
// external writes." A backup is older than the account it is restored into. What he deleted since stays deleted; what he made since
// is untouched; what the file holds that the account lost comes back; and a restore writes records and nothing else.

describe("restoring an older backup into the account it came from", () => {
  it("leaves a deleted record in the Trash, keeps the newer ones, brings back only what is missing, and says how many it left", async () => {
    const store = new Store(new InMemoryAdapter());
    const keep = await store.create("u", "task", { title: "Call the dentist" });
    const secret = await store.create("u", "task", { title: "Private thing he deleted" });
    const lost = await store.create("u", "note", { title: "A note that went missing" });
    const bundle = await new BackupService(store, "u").exportBundle();

    // After the backup: he deletes one (it is in the Trash), loses one some other way, edits one and makes a new one.
    await store.delete("u", secret);
    await store.delete("u", lost);
    await store.update("u", keep, { title: "Call the orthodontist" });
    const newer = await store.create("u", "task", { title: "Made after the backup" });

    const r = await new BackupService(store, "u", async () => new Set([secret])).importBundle(bundle);
    expect(r).toMatchObject({ imported: 1, leftInTrash: 1 });

    const now = await store.listForUser("u");
    const titles = now.map((i) => (i.data as { title: string }).title).sort();
    // The deleted one did not come back. The edit was not written over and the file's older copy of it was left in the file. The
    // new one is untouched. The one the account had lost is back.
    expect(titles).not.toContain("Private thing he deleted");
    expect(titles).not.toContain("Call the dentist");
    expect(titles).toContain("Call the orthodontist");
    expect(titles).toContain("Made after the backup");
    expect(titles).toContain("A note that went missing");
    expect(now.find((i) => i.id === newer)).toBeTruthy();
    expect(now.find((i) => i.id === secret)).toBeUndefined();
  });

  it("changes nothing when the Trash cannot be read: an unread Trash is never an empty one", async () => {
    const store = new Store(new InMemoryAdapter());
    const id = await store.create("u", "task", { title: "Deleted since" });
    const bundle = await new BackupService(store, "u").exportBundle();
    await store.delete("u", id);
    const svc = new BackupService(store, "u", async () => { throw new Error("offline"); });
    await expect(svc.importBundle(bundle)).rejects.toThrow("Import Failed · The Trash Could Not Be Read · Nothing Changed");
    expect(await store.listForUser("u")).toEqual([]);
  });

  it("a second restore of the same file is a no-op: nothing is written twice", async () => {
    const from = new Store(new InMemoryAdapter());
    await from.create("u", "task", { title: "One" });
    const bundle = await new BackupService(from, "u").exportBundle();
    const to = new Store(new InMemoryAdapter());
    const svc = new BackupService(to, "u2", async () => new Set());
    expect((await svc.importBundle(bundle)).imported).toBe(1);
    expect((await svc.importBundle(bundle)).imported).toBe(0);
    expect(await to.listForUser("u2")).toHaveLength(1);
  });
});

describe("restore with server deletion history", () => {
  it("leaves expired/purged notes and private health logs deleted even when Trash is empty", async () => {
    const store = new Store(new InMemoryAdapter());
    const note = await store.create("u", "note", { title: "Private note" });
    const health = await store.create("u", "health_lights_out", { note: "Private health log" });
    const keep = await store.create("u", "task", { title: "Keep this" });
    const bundle = await new BackupService(store, "u").exportBundle();
    await store.delete("u", note);
    await store.delete("u", health);
    const svc = new BackupService(store, "u", async () => new Set(), async (ids) => {
      expect(ids).toEqual(expect.arrayContaining([note, health, keep]));
      return new Set([note, health]);
    });
    expect(await svc.importBundle(bundle)).toMatchObject({ imported: 0, leftInTrash: 0, leftDeleted: 2 });
    expect(await svc.importBundle(bundle)).toMatchObject({ imported: 0, leftDeleted: 2 });
    expect((await store.listForUser("u")).map((row) => row.id)).toEqual([keep]);
  });

  it("refuses before writing if deletion history cannot be read", async () => {
    const store = new Store(new InMemoryAdapter());
    const id = await store.create("u", "note", { title: "Previously deleted" });
    const bundle = await new BackupService(store, "u").exportBundle();
    await store.delete("u", id);
    const svc = new BackupService(store, "u", async () => new Set(), async () => { throw new Error("offline"); });
    await expect(svc.importBundle(bundle)).rejects.toThrow("Deletion History Could Not Be Read");
    expect(await store.listForUser("u")).toEqual([]);
  });

  it("refuses to import while a local delete is still pending synchronization", async () => {
    const store = new Store(new InMemoryAdapter());
    const id = await store.create("u", "note", { title: "Deleting offline" });
    const bundle = await new BackupService(store, "u").exportBundle();
    store.goOffline();
    await store.delete("u", id);
    const svc = new BackupService(store, "u", async () => new Set(), async () => { throw new Error("should not run"); });
    await expect(svc.importBundle(bundle)).rejects.toThrow("Sync Pending");
    expect(await store.listForUser("u")).toEqual([]);
  });

  it("does not overwrite an explicit restore that already brought back the exact id", async () => {
    const store = new Store(new InMemoryAdapter());
    const id = await store.create("u", "note", { title: "Before deletion" });
    const bundle = await new BackupService(store, "u").exportBundle();
    await store.delete("u", id);
    await store.create("u", "note", { title: "Explicitly restored then edited" }, id);
    const svc = new BackupService(store, "u", async () => new Set(), async () => new Set([id]));
    expect(await svc.importBundle(bundle)).toMatchObject({ imported: 0, leftDeleted: 0 });
    expect((await store.read("u", id))?.data).toEqual({ title: "Explicitly restored then edited" });
  });

});
