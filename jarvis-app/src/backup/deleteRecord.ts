import type { SupabaseClient } from "@supabase/supabase-js";

// WHAT HE DELETED, FROM THE DATABASE'S OWN RECORD (26 December 2026). The Trash holds seven kinds of record for thirty days. A note deleted
// for good, a health log and everything else leave no copy there, so an older backup brought them back. Migration 0060 writes a row to
// item_change in the same transaction as every delete, whoever makes it: ids and times, never a value. That is what a restore asks.
//
// The second half is ids too. A record that lands under a new id (another account's backup, or one lost before 0060) has to be known by it
// afterwards, or deleting it and restoring the same file again would bring it back once more. Each restore keeps old id -> new id in the
// account's own settings rows, which its rules keep to its owner and account deletion already erases.

export interface DeleteRecord {
  /** Which of these ids this account has deleted. Throws when it cannot be read. */
  deleted(ids: readonly string[]): Promise<ReadonlySet<string>>;
  /** When this account's record begins, or null when it has none yet. A delete before it left no trace. */
  since(): Promise<string | null>;
  /** Where earlier restores put a file's records: old id to the ids it was given here. */
  landed(): Promise<ReadonlyMap<string, readonly string[]>>;
  keepLanded(pairs: readonly (readonly [string, string])[]): Promise<void>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PREFIX = "restore.ids.";
const CHUNK = 100;
const PAGE = 1000;

export function deleteRecordFor(client: SupabaseClient, ownerId: string): DeleteRecord {
  // Signed out, or signed in as somebody else, the account's rules answer with no rows and no error: "nothing was deleted" would be a lie.
  const his = async () => {
    const { data, error } = await client.auth.getSession();
    if (error || data.session?.user.id !== ownerId) throw new Error("The delete record could not be read");
  };
  const held = async <T,>(read: () => Promise<T>): Promise<T> => { await his(); const out = await read(); await his(); return out; };
  return {
    deleted: (ids) => held(async () => {
      const ask = [...new Set(ids)].filter((id) => UUID.test(id));
      const gone = new Set<string>();
      for (let i = 0; i < ask.length; i += CHUNK) {
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await client.from("item_change").select("item_id").eq("owner_id", ownerId).eq("op", "delete")
            .in("item_id", ask.slice(i, i + CHUNK)).order("id").range(from, from + PAGE - 1);
          if (error || !data) throw new Error("The delete record could not be read");
          for (const r of data as { item_id: string }[]) gone.add(r.item_id);
          if (data.length < PAGE) break;
        }
      }
      return gone;
    }),
    since: () => held(async () => {
      const { data, error } = await client.from("item_change").select("at").eq("owner_id", ownerId).order("at").limit(1);
      if (error || !data) throw new Error("The delete record could not be read");
      return (data as { at: string }[])[0]?.at ?? null;
    }),
    landed: () => held(async () => {
      const { data, error } = await client.from("scalar_setting").select("value").eq("owner_id", ownerId).like("key", PREFIX + "%");
      if (error || !data) throw new Error("The delete record could not be read");
      const map = new Map<string, string[]>();
      for (const r of data as { value: unknown }[]) {
        if (!Array.isArray(r.value)) continue;
        for (const p of r.value as unknown[]) if (Array.isArray(p) && typeof p[0] === "string" && typeof p[1] === "string") map.set(p[0], [...(map.get(p[0]) ?? []), p[1]]);
      }
      return map;
    }),
    keepLanded: async (pairs) => {
      if (!pairs.length) return;
      const { error } = await client.from("scalar_setting").upsert({ owner_id: ownerId, key: PREFIX + crypto.randomUUID(), value: pairs }, { onConflict: "owner_id,key" });
      if (error) throw new Error("The restore could not be recorded");
    },
  };
}
