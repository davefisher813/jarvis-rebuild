import type { SupabaseClient } from "@supabase/supabase-js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Migration 0060 writes a keys-only delete row in the same transaction as
// the deletion, including health logs. Read only IDs belonging to the
// signed-in owner and present in the selected file; no history values.
export async function readDeletedBackupIds(client: SupabaseClient | null, ownerId: string, ids: readonly string[]): Promise<ReadonlySet<string>> {
  if (!client) throw new Error("Deletion history unavailable");
  // RLS returns an empty list, not an error, when the client belongs to a
  // different signed-in account. Verify the actual identity before and
  // after the reads so a lost/switched session cannot masquerade as no deletes.
  const assertOwner = async () => {
    const { data, error } = await client.auth.getUser();
    if (error || data.user?.id !== ownerId) throw new Error("Deletion history unavailable");
  };
  await assertOwner();
  const wanted = [...new Set(ids.filter((id) => UUID.test(id)))];
  const deleted = new Set<string>();
  // Bounded URL and deterministic paging, including repeated delete/undo.
  const pageSize = 100;
  for (let i = 0; i < wanted.length; i += 80) {
    const batch = wanted.slice(i, i + 80);
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from("item_change").select("item_id")
        .eq("owner_id", ownerId).eq("op", "delete").in("item_id", batch)
        .order("id").range(offset, offset + pageSize - 1);
      if (error || !data) throw new Error("Deletion history unavailable");
      for (const row of data) if (typeof row.item_id === "string" && batch.includes(row.item_id)) deleted.add(row.item_id);
      if (data.length < pageSize) break;
    }
  }
  await assertOwner();
  return deleted;
}
