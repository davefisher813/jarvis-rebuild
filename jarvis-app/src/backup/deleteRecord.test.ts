import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Store, InMemoryAdapter } from "@core";
import { BackupService } from "./BackupService";
import { deleteRecordFor, type DeleteRecord } from "./deleteRecord";
import { NotesService } from "../notes/NotesService";
import { ENTITY_METRIC_LOG } from "../gym/metrics";

// "A note or health log deleted after a backup still comes back on restore" (Alfred, 26 December 2026). Neither is in the Trash, so
// asking the Trash was never enough. These run the real services over the real store, with a stand-in for the two tables that answers
// the way the database does: rows of the signed-in account only, a page at a time, and nothing at all (no error) to anybody else.

type Change = { id: string; owner_id: string; item_id: string; op: string; at: string };
type Setting = { owner_id: string; key: string; value: unknown };
function account(owner = "u") {
  const db = { changes: [] as Change[], settings: [] as Setting[], who: owner as string | null, down: false, writesDown: false, asked: [] as string[] };
  let n = 0;
  const log = (item_id: string, op: string, at = new Date().toISOString()) => db.changes.push({ id: String(n++).padStart(9, "0"), owner_id: owner, item_id, op, at });
  const from = (table: string) => {
    const tests: ((r: Record<string, unknown>) => boolean)[] = [];
    let cols = "", lo = 0, hi = Infinity, by = "";
    const q: Record<string, unknown> = {};
    const chain = (f: (...a: never[]) => void) => (...a: never[]) => { f(...a); return q; };
    q.select = chain((c: string) => { cols = c; db.asked.push(`${table}:${c}`); });
    q.eq = chain((k: string, v: unknown) => { tests.push((r) => r[k] === v); });
    q.in = chain((k: string, v: unknown[]) => { tests.push((r) => v.includes(r[k])); });
    q.like = chain((k: string, v: string) => { tests.push((r) => String(r[k]).startsWith(v.replace("%", ""))); });
    q.order = chain((k: string) => { by = k; });
    q.limit = chain((k: number) => { hi = k - 1; });
    q.range = chain((a: number, b: number) => { lo = a; hi = b; });
    q.upsert = async (row: Setting) => { if (db.down || db.writesDown) return { error: { message: "down" } }; db.settings.push(row); return { error: null }; };
    q.then = (ok: (v: unknown) => unknown) => {
      if (db.down) return Promise.resolve({ data: null, error: { message: "down" } }).then(ok);
      const rows = ((table === "item_change" ? db.changes : db.settings) as unknown as Record<string, unknown>[])
        .filter((r) => r.owner_id === db.who && tests.every((t) => t(r))).sort((a, b) => String(a[by]).localeCompare(String(b[by])));
      return Promise.resolve({ data: rows.slice(lo, hi + 1).map((r) => ({ [cols]: r[cols] })), error: null }).then(ok);
    };
    return q;
  };
  const client = { from, auth: { getSession: async () => ({ data: { session: db.who ? { user: { id: db.who } } : null }, error: null }) } } as unknown as SupabaseClient;
  // The trigger: every write that lands leaves its row, whoever made it.
  const adapter = new InMemoryAdapter();
  const create = adapter.create.bind(adapter), del = adapter.del.bind(adapter);
  adapter.create = async (...a: Parameters<typeof create>) => { const id = await create(...a); log(id, "insert"); return id; };
  adapter.del = async (...a: Parameters<typeof del>) => { await del(...a); log(a[1], "delete"); };
  const store = new Store(adapter);
  return { db, log, store, record: deleteRecordFor(client, owner), backup: () => new BackupService(store, owner, async () => new Set(), deleteRecordFor(client, owner)) };
}
const names = async (s: Store, o = "u") => (await s.listForUser(o)).map((i) => String((i.data as { title?: string; note?: string }).title ?? (i.data as { note?: string }).note)).sort();

async function noteAndLog() {
  const a = account();
  const notes = new NotesService(a.store, "u");
  const note = await a.store.create("u", "note", { title: "The private note", blocks: [] });
  const health = await a.store.create("u", ENTITY_METRIC_LOG, { note: "The private log" });
  const keep = await a.store.create("u", "task", { title: "Still here" });
  const bundle = await a.backup().exportBundle();
  await notes.deleteNote(note);
  await a.store.delete("u", health);
  return { ...a, bundle, note, health, keep };
}

describe("a restore leaves deleted what he deleted for good", () => {
  it("THE BUG: a note and a health log deleted after the backup do not come back, however often it is restored", async () => {
    const a = await noteAndLog();
    for (let i = 0; i < 3; i++) {
      expect(await a.backup().importBundle(a.bundle)).toMatchObject({ imported: 0, leftDeleted: 2, leftInTrash: 0, unchecked: 0 });
      expect(await names(a.store)).toEqual(["Still here"]);
    }
  });

  it("without the record they do come back, which is what was live until now", async () => {
    const a = await noteAndLog();
    await new BackupService(a.store, "u", async () => new Set()).importBundle(a.bundle);
    expect(await names(a.store)).toEqual(["Still here", "The private log", "The private note"]);
  });

  it("brings them back only when he says so, under their own ids, and an ordinary restore afterwards changes nothing", async () => {
    const a = await noteAndLog();
    expect(await a.backup().importBundle(a.bundle, { bringBack: true })).toMatchObject({ imported: 2, leftDeleted: 0 });
    expect((await a.store.listForUser("u")).map((i) => i.id).sort()).toEqual([a.note, a.health, a.keep].sort());
    expect(await a.backup().importBundle(a.bundle)).toMatchObject({ imported: 0, leftDeleted: 0 });
  });

  it("a record brought back and deleted again stays deleted", async () => {
    const a = await noteAndLog();
    await a.backup().importBundle(a.bundle, { bringBack: true });
    await a.store.delete("u", a.note);
    expect(await a.backup().importBundle(a.bundle)).toMatchObject({ imported: 0, leftDeleted: 1 });
  });

  it("another account's backup lands under new ids, and one deleted here afterwards does not come back either", async () => {
    const old = await noteAndLog();
    const b = account("u2");
    expect(await b.backup().importBundle(old.bundle)).toMatchObject({ imported: 3, unchecked: 0 });
    const landed = (await b.store.listForUser("u2")).find((i) => i.entityType === ENTITY_METRIC_LOG)!;
    expect(landed.id).not.toBe(old.health);
    await b.store.delete("u2", landed.id);
    expect(await b.backup().importBundle(old.bundle)).toMatchObject({ imported: 0, leftDeleted: 1 });
    expect(await names(b.store, "u2")).toEqual(["Still here", "The private note"]);
  });

  it("and one he has edited since is known by its new id, not brought in a second time", async () => {
    const old = await noteAndLog();
    const b = account("u2");
    await b.backup().importBundle(old.bundle);
    const task = (await b.store.listForUser("u2", "task"))[0]!;
    await b.store.update("u2", task.id, { title: "Edited here" });
    expect((await b.backup().importBundle(old.bundle)).imported).toBe(0);
    expect(await names(b.store, "u2")).toEqual(["Edited here", "The private log", "The private note"]);
  });

  it("changes nothing when the record cannot be read, when nobody is signed in, and when somebody else is", async () => {
    const a = await noteAndLog();
    const refuse = "Import Failed · What You Deleted Could Not Be Read · Nothing Changed";
    a.db.down = true; await expect(a.backup().importBundle(a.bundle)).rejects.toThrow(refuse); a.db.down = false;
    a.db.who = null; await expect(a.backup().importBundle(a.bundle)).rejects.toThrow(refuse);
    a.db.who = "other"; await expect(a.backup().importBundle(a.bundle)).rejects.toThrow(refuse);
    expect(await names(a.store)).toEqual(["Still here"]);
  });

  it("a restore that cannot be remembered is rolled back whole", async () => {
    const old = await noteAndLog();
    const b = account("u2");
    b.db.writesDown = true;
    await expect(b.backup().importBundle(old.bundle)).rejects.toThrow("Import Failed · Rolled Back · Nothing Changed");
    expect(await b.store.listForUser("u2")).toEqual([]);
    b.db.writesDown = false;
    expect((await b.backup().importBundle(old.bundle)).imported).toBe(3);
  });

  it("a delete still waiting on the phone goes up before the record is asked", async () => {
    const a = await noteAndLog();
    await a.backup().importBundle(a.bundle, { bringBack: true });
    a.store.goOffline();
    await a.store.delete("u", a.note);
    expect(a.store.pending()).toBe(true);
    expect(await a.backup().importBundle(a.bundle)).toMatchObject({ imported: 0, leftDeleted: 1 });
    expect(a.store.pending()).toBe(false);
  });

  it("deleted on another device while the restore is reading: not brought back", async () => {
    const a = await noteAndLog();
    const list = a.store.listForUser.bind(a.store);
    a.store.listForUser = async (...x: Parameters<typeof list>) => { const rows = await list(...x); await a.store.delete("u", a.keep).catch(() => {}); return rows; };
    expect((await a.backup().importBundle(a.bundle)).imported).toBe(0);
  });

  it("says so when a file is older than the record, or carries no ids, because then it cannot know", async () => {
    const a = await noteAndLog();
    const lost = { entityType: "note", id: "00000000-0000-4000-8000-0000000000aa", data: { title: "Gone before the record began", blocks: [] } };
    const early = { ...a.bundle, exportedAt: "2026-08-01T00:00:00Z", items: [...a.bundle.items, lost] };
    expect(await a.backup().importBundle(early)).toMatchObject({ imported: 1, leftDeleted: 2, unchecked: 1 });
    const b = await noteAndLog();
    expect(await b.backup().importBundle({ ...b.bundle, version: 1, items: b.bundle.items.map(({ entityType, data }) => ({ entityType, data })) })).toMatchObject({ imported: 2, unchecked: 2 });
  });
});

describe("reading the record", () => {
  it("asks for ids and times only, a hundred at a time, and reads every page", async () => {
    const a = account();
    const ids = Array.from({ length: 250 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    for (const id of ids) a.log(id, "delete");
    for (let i = 0; i < 1500; i++) a.log(ids[0]!, "delete");
    a.log(ids[249]!, "insert");
    const r: DeleteRecord = a.record;
    expect((await r.deleted([...ids, "not-an-id"])).size).toBe(250);
    expect(new Set(a.db.asked)).toEqual(new Set(["item_change:item_id"]));
    expect(await r.since()).toBe(a.db.changes[0]!.at);
  });
});
