import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readDeletedBackupIds } from "./deletedHistory";

const note = "00000000-0000-4000-8000-000000000001";
const health = "00000000-0000-4000-8000-000000000002";
function client(pages: Array<{ data: { item_id: string }[] | null; error: unknown }>) {
  const q = { select: vi.fn(), eq: vi.fn(), in: vi.fn(), order: vi.fn(), range: vi.fn() };
  q.select.mockReturnValue(q); q.eq.mockReturnValue(q); q.in.mockReturnValue(q); q.order.mockReturnValue(q);
  q.range.mockImplementation(async () => pages.shift() ?? { data: [], error: null });
  const from = vi.fn().mockReturnValue(q);
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: "u" } }, error: null });
  return { supabase: { from, auth: { getUser } } as unknown as SupabaseClient, from, q, getUser };
}
describe("owner-scoped deletion history", () => {
  it("queries IDs only, pages through repeated deletes and deduplicates", async () => {
    const { supabase, from, q } = client([
      { data: Array.from({ length: 100 }, () => ({ item_id: note })), error: null },
      { data: [{ item_id: health }], error: null },
    ]);
    expect(await readDeletedBackupIds(supabase, "u", [note, health, note])).toEqual(new Set([note, health]));
    expect(from).toHaveBeenCalledWith("item_change");
    expect(q.select).toHaveBeenCalledWith("item_id");
    expect(q.eq).toHaveBeenCalledWith("owner_id", "u");
    expect(q.eq).toHaveBeenCalledWith("op", "delete");
    expect(q.in).toHaveBeenCalledWith("item_id", [note, health]);
    expect(q.range).toHaveBeenNthCalledWith(1, 0, 99);
    expect(q.range).toHaveBeenNthCalledWith(2, 100, 199);
  });
  it("rejects an unread history rather than treating it as empty", async () => {
    const { supabase } = client([{ data: null, error: { message: "unavailable" } }]);
    await expect(readDeletedBackupIds(supabase, "u", [note])).rejects.toThrow("Deletion history unavailable");
  });
  it("does not accept an empty RLS result from a different or expired session", async () => {
    const { supabase, from, getUser } = client([]);
    getUser.mockResolvedValueOnce({ data: { user: { id: "other" } }, error: null });
    await expect(readDeletedBackupIds(supabase, "u", [note])).rejects.toThrow("Deletion history unavailable");
    expect(from).not.toHaveBeenCalled();
  });
  it("fails closed if the session switches while history is being read", async () => {
    const { supabase, getUser } = client([{ data: [], error: null }]);
    getUser.mockResolvedValueOnce({ data: { user: { id: "u" } }, error: null });
    getUser.mockResolvedValueOnce({ data: { user: { id: "other" } }, error: null });
    await expect(readDeletedBackupIds(supabase, "u", [note])).rejects.toThrow("Deletion history unavailable");
  });

});
