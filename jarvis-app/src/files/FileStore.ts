import type { SupabaseClient } from "@supabase/supabase-js";
import { buildStoragePath, prepareUpload, uploadUniquifier } from "../shared/fileStorage";

// WHERE THE BYTES GO. One interface, two homes: Supabase Storage on the
// device (the user-files bucket, migration 0020) and an in-memory shelf for
// the demo and the sandbox, where an upload becomes an object URL that
// lives as long as the page. Every upload runs through prepareUpload first
// (the size gate, the EXIF strip, the path convention), so no caller ever
// hands raw bytes to storage.

export const BUCKET = "user-files";
const SIGNED_FOR = 60 * 60; // seconds a signed read URL stays good

export interface UploadOpts { table?: boolean; uniq?: string }

/** `again`: the network or the server had a bad moment and the same file may well go up on the next try. Not `again`: it was turned down. */
export class UploadError extends Error {
  constructor(message: string, readonly again: boolean) { super(message); this.name = "UploadError"; }
}
// ONE BLINK USED TO END IT (Dave, 24 December 2026: "Uploads don't upload."). Every failure read the same, a dropped signal or a file the store will never
// take, so the first blink was the last try. A failure with no answer, a busy server or a sign-in being renewed is tried again; anything else is final.
export function mayGoUp(error: unknown): boolean {
  const e = error as { status?: unknown; statusCode?: unknown } | null;
  const n = Number(e?.statusCode ?? e?.status);
  return !Number.isFinite(n) || n === 0 || n === 401 || n === 408 || n === 429 || n >= 500;
}
/** The waits between tries of one upload, and the longest one upload takes in all: his storage has no limit of its own, and one that never answered held up
 *  everything he said after it. */
export const UPLOAD_WAITS = [1_000, 3_000];
export const UPLOAD_LIMIT_MS = 80_000;

export interface StoredFile { path: string; name: string; mime: string; bytes: number }

export interface FileStore {
  /** Uploads under {uid}/{entityId}/{uniq}-{filename}; throws a user-facing message (an UploadError when the store itself said no).
   *  `uniq`: a caller that may try the same file again names it, so every try lands on the one path. */
  upload(entityId: string, file: File, opts?: UploadOpts): Promise<StoredFile>;
  /** A URL the page can show or open, or null when the file cannot be read. */
  url(path: string): Promise<string | null>;
  /** A link somebody else can open for `seconds`: only for a file he has sent them. */
  link(path: string, seconds: number): Promise<string | null>;
  /** Best effort; a missing file is not an error. */
  remove(paths: string[]): Promise<void>;
  /** Everything under {uid}/{entityId}/: what a deleted note leaves behind. */
  removeAll(entityId: string): Promise<void>;
}

export class SupabaseFileStore implements FileStore {
  private urls = new Map<string, { url: string; until: number }>();
  constructor(private client: SupabaseClient, private uid: string) {}

  async upload(entityId: string, file: File, opts: UploadOpts = {}): Promise<StoredFile> {
    const prepared = await prepareUpload(file, opts);
    const path = buildStoragePath(this.uid, entityId, prepared.filename, opts.uniq ?? uploadUniquifier());
    const over = Date.now() + UPLOAD_LIMIT_MS;
    for (let n = 0; ; n++) {
      let limit: ReturnType<typeof setTimeout> | undefined;
      const error: unknown = await Promise.race([
        this.client.storage.from(BUCKET).upload(path, prepared.bytes, { contentType: prepared.mimeType, upsert: true }).then((r) => r.error, (e: unknown) => e ?? new Error()),
        new Promise((done) => { limit = setTimeout(() => done(new Error("timed out")), over - Date.now()); }),
      ]);
      clearTimeout(limit);
      if (!error) break;
      const again = mayGoUp(error);
      if (!again || n >= UPLOAD_WAITS.length || Date.now() + UPLOAD_WAITS[n]! >= over) throw new UploadError("Couldn't upload that file.", again);
      await new Promise((r) => setTimeout(r, UPLOAD_WAITS[n]));
    }
    return { path, name: prepared.filename, mime: prepared.mimeType, bytes: prepared.bytes.byteLength };
  }

  async url(path: string): Promise<string | null> {
    if (!path) return null;
    const hit = this.urls.get(path);
    if (hit && hit.until > Date.now()) return hit.url;
    const { data, error } = await this.client.storage.from(BUCKET).createSignedUrl(path, SIGNED_FOR);
    if (error || !data?.signedUrl) return null;
    // Refresh a minute before it lapses, so a page left open never shows a
    // broken image at the hour mark.
    this.urls.set(path, { url: data.signedUrl, until: Date.now() + (SIGNED_FOR - 60) * 1000 });
    return data.signedUrl;
  }

  async link(path: string, seconds: number): Promise<string | null> {
    const { data, error } = await this.client.storage.from(BUCKET).createSignedUrl(path, seconds);
    return error ? null : data?.signedUrl ?? null;
  }

  async remove(paths: string[]): Promise<void> {
    const live = paths.filter(Boolean);
    if (live.length === 0) return;
    for (const p of live) this.urls.delete(p);
    await this.client.storage.from(BUCKET).remove(live).catch(() => undefined);
  }

  async removeAll(entityId: string): Promise<void> {
    const folder = `${this.uid}/${entityId}`;
    const { data } = await this.client.storage.from(BUCKET).list(folder, { limit: 1000 });
    const paths = (data ?? []).map((o) => `${folder}/${o.name}`);
    await this.remove(paths);
  }

  /** `removeAll` for a caller that must know: it throws when storage did not answer, so the removal can be owed and tried again (the files
   *  of a message gone from the Trash for good, data/trash.ts). Nothing there is not a failure. */
  async clear(entityId: string): Promise<void> {
    const folder = `${this.uid}/${entityId}`;
    const listed = await this.client.storage.from(BUCKET).list(folder, { limit: 1000 });
    if (listed.error) throw new Error("The files could not be read");
    const paths = (listed.data ?? []).map((o) => `${folder}/${o.name}`);
    if (!paths.length) return;
    for (const p of paths) this.urls.delete(p);
    const { error } = await this.client.storage.from(BUCKET).remove(paths);
    if (error) throw new Error("The files could not be removed");
  }
}

// The demo's shelf: object URLs, gone with the page, like the rest of the
// demo's data.
export class MemoryFileStore implements FileStore {
  private shelf = new Map<string, string>();
  constructor(private uid: string) {}

  async upload(entityId: string, file: File, opts: UploadOpts = {}): Promise<StoredFile> {
    const prepared = await prepareUpload(file, opts);
    const path = buildStoragePath(this.uid, entityId, prepared.filename, opts.uniq ?? uploadUniquifier());
    const old = this.shelf.get(path);
    if (old) URL.revokeObjectURL(old);
    const blob = new Blob([prepared.bytes as BlobPart], { type: prepared.mimeType });
    this.shelf.set(path, URL.createObjectURL(blob));
    return { path, name: prepared.filename, mime: prepared.mimeType, bytes: prepared.bytes.byteLength };
  }

  async url(path: string): Promise<string | null> {
    return this.shelf.get(path) ?? null;
  }

  async link(path: string): Promise<string | null> { return this.url(path); }

  async remove(paths: string[]): Promise<void> {
    for (const p of paths) {
      const u = this.shelf.get(p);
      if (u) { URL.revokeObjectURL(u); this.shelf.delete(p); }
    }
  }

  async removeAll(entityId: string): Promise<void> {
    const prefix = `${this.uid}/${entityId}/`;
    await this.remove([...this.shelf.keys()].filter((p) => p.startsWith(prefix)));
  }

  /** The shelf never fails to answer, so this is `removeAll`. */
  async clear(entityId: string): Promise<void> { await this.removeAll(entityId); }
}
