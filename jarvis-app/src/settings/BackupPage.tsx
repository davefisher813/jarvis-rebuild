import { useRef, useState } from "react";
import LargeTitleNav from "../shared/LargeTitleNav";
import { useBackup, useStore } from "../data/NotesProvider";
import { backendConfigured } from "../data/store";
import { LAST_EXPORT_KEY, runBackupExport, runReadableExport } from "../backup/runExport";
import { useSyncState, syncFacts } from "../data/useSyncState";
import { attemptWrite } from "../shared/guard";
import { Wrap, Head, Card, Row, Foot } from "./kit";

/** `embedded`: drawn inside the System page (remodel stage 7: "Backup and Advanced fold into one system page"), without its own bar. */
export default function BackupPage({ onBack, embedded }: { onBack: () => void; embedded?: boolean }) {
  const backup = useBackup();
  const store = useStore();
  const sync = useSyncState();
  const [retrying, setRetrying] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ bundle: unknown; label: string } | null>(null);
  // What the last import left deleted, and the file it is in, so he can say he wants it after all.
  const [left, setLeft] = useState<{ bundle: unknown; count: number } | null>(null);
  const [lastExport, setLastExport] = useState<string>(() => {
    try { return localStorage.getItem(LAST_EXPORT_KEY) ?? ""; } catch { return ""; }
  });

  const onExport = async () => {
    setBusy(true);
    // SHELL-F-23 (2026-09-05): dismissing the iOS share sheet used to read
    // "Export Failed · Try Again". Nothing failed: the person closed the
    // sheet. Nothing left the app either, so nothing is claimed and the
    // Last exported stamp is left where it was.
    const r = await runBackupExport(backup);
    setBusy(false);
    if (r.kind === "cancelled") { setStatus(""); return; }
    if (r.kind === "failed") { setStatus("Export Failed · Try Again"); return; }
    setStatus(`Exported ${r.count} ${r.count === 1 ? "Item" : "Items"}`);
    setLastExport(r.stamp);
  };

  const onReadable = async () => {
    setBusy(true);
    const r = await runReadableExport(backup);
    setBusy(false);
    setStatus(r.kind === "sent" ? `${r.count} ${r.count === 1 ? "Item" : "Items"} in the PDF` : r.kind === "failed" ? "Export Failed · Try Again" : "");
  };

  // UP-PLAT-05: drains the queue now instead of waiting out the backoff in
  // data/offlineSync.ts. Through attemptWrite, so a retry that cannot reach
  // the server says so in the one voice every other failed write in the app
  // uses; a success needs no toast, because the row above it just changed.
  const onRetry = async () => {
    if (!store) return;
    setRetrying(true);
    await attemptWrite(() => store.reconnect());
    setRetrying(false);
  };

  const onPickFile = () => fileRef.current?.click();
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLeft(null);
    try {
      const text = await file.text();
      const bundle = JSON.parse(text) as { exportedAt?: string; items?: unknown[] };
      const when = typeof bundle.exportedAt === "string" ? bundle.exportedAt.slice(0, 10) : "Unknown Date";
      const count = Array.isArray(bundle.items) ? bundle.items.length : 0;
      setPending({ bundle, label: `Backup from ${when}, ${count} ${count === 1 ? "Item" : "Items"}` });
      setStatus("");
    } catch {
      setStatus("Could Not Read That File.");
    }
  };

  const runImport = async (bundle: unknown, bringBack = false) => {
    setBusy(true);
    setLeft(null);
    try {
      const { imported, unsupportedTypes, leftInTrash, leftDeleted, unchecked } = await backup.importBundle(
        bundle as Parameters<typeof backup.importBundle>[0], { bringBack },
      );
      let msg = imported === 0 ? "Nothing New · All Already Here" : `Imported ${imported} ${imported === 1 ? "Item" : "Items"} · Duplicates Skipped`;
      // What he deleted since the backup stays deleted, and he is told where it is.
      if (leftInTrash > 0) msg = (imported === 0 ? "Nothing New" : msg) + ` · ${leftInTrash} Left in Trash · You Deleted ${leftInTrash === 1 ? "It" : "Them"}`;
      if (leftDeleted > 0) {
        msg = (imported === 0 && leftInTrash === 0 ? "Nothing New" : msg) + ` · ${leftDeleted} You Deleted ${leftDeleted === 1 ? "Stays" : "Stay"} Deleted`;
        setLeft({ bundle, count: leftDeleted });
      }
      if (unchecked > 0) msg += ` · ${unchecked} Could Be Something You Deleted Long Ago`;
      if (unsupportedTypes.length > 0) {
        const shown = unsupportedTypes.slice(0, 3).join(", ");
        const rest = unsupportedTypes.length > 3 ? ` +${unsupportedTypes.length - 3} more` : "";
        msg += ` · This build can't restore: ${shown}${rest}`;
      }
      setStatus(msg);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Import Failed.");
    } finally {
      setPending(null);
      setBusy(false);
    }
  };

  return (
    <Wrap embedded={embedded}>
      {!embedded && <LargeTitleNav title="Backup" lead="A copy of everything you own." back="Settings" onBack={onBack} />}
      <Head label="Your Data" />
      <Card>
        {/* §AM F5 (2026-09-26): the stamp is a neutral date on a row, so it
            is small caps; the fallback is one fact, with no dot typed in. */}
        <Row icon="export" label="Export All Data" meta={lastExport ? <span className="fact date">{`Last Exported ${lastExport}`}</span> : "Everything in One JSON File"} onClick={onExport} disabled={busy} chev />
        <Row icon="read" label="Export as PDF" meta="The Same Records to Read or Print" onClick={() => void onReadable()} disabled={busy} chev />
        {/* CATALOG PASS (2026-10-05, Dave "I am sick of this"): "Adds from a backup
            file" under Import from File and "Sends what is waiting" under Retry
            Now only said what the row's own name says, so they are gone; every
            grey line left is Title Case. */}
        <Row icon="download" label="Import from File" onClick={onPickFile} disabled={busy} chev />
      </Card>
      {pending && (
        <div className="set-gap"><Card>
          <Row icon="file" label={pending.label} meta="Identical Items Skipped" />
          <Row icon="download" label={busy ? "Importing..." : "Import"} onClick={() => void runImport(pending.bundle)} disabled={busy} className="set-act" />
          <Row icon="cancel" label="Cancel" onClick={() => setPending(null)} disabled={busy} className="set-quiet" />
        </Card></div>
      )}
      {/* Catalog V3.1: the import receipt is a card row, not floating text. */}
      {status && <Foot>{status}</Foot>}
      {left && !pending && (
        <div className="set-gap"><Card>
          <Row icon="redo" label={`Bring Back ${left.count} You Deleted`} onClick={() => void runImport(left.bundle, true)} disabled={busy} className="set-act" />
          <Row icon="cancel" label="Leave Deleted" onClick={() => { setLeft(null); setStatus(""); }} disabled={busy} className="set-quiet" />
        </Card></div>
      )}
      <Head label="Account Sync" />
      {/* Catalog V3.1: the explainer paragraph became three short card rows.
          B4 (2026-09-04): these used to be hardcoded "Off" / "on this device"
          no matter what, so a signed-in build with every record already in
          Supabase still claimed local-only storage. App.tsx guarantees
          backendConfigured implies a real session wherever this page can be
          reached, so it alone is the honest signal. */}
      <Card>
        {/* UP-PLAT-05 (2026-09-06): this row said "On" and nothing else, so
            the one place a person looks after watching a note vanish told
            them nothing. It is the live state now: what is waiting, whether
            the phone is online, and when something last actually left it.
            §AM (2026-09-26): "On" is on track, so green; what is held is
            amber and the last sync a small-caps time, so the row spends one
            grey at most. The line only shows with sync on: without a backend
            the Store is in memory, and "Last synced" under "Off" named a
            sync that never left the phone. */}
        <Row icon="cloud"
          label="iCloud / Account Sync"
          value={backendConfigured ? <span className="fact good">On</span> : "Off"}
          meta={backendConfigured && sync ? syncFacts(sync).map((f) => <span key={f.text} className={f.tone ? "fact " + f.tone : "fact"}>{f.text}</span>) : undefined}
        />
        {/* Retry only exists when there is something to retry: a button that
            can do nothing is a promise the screen cannot keep. */}
        {sync && sync.queued > 0 && (
          <Row icon="sync"
            label={retrying ? "Sending..." : "Retry Now"}
            disabled={retrying}
            className="set-act"
            onClick={() => void onRetry()}
          />
        )}
        <Row icon="database"
          label={backendConfigured ? "Data Lives in Your Account" : "Data Lives on This Device"}
          meta="Export Keeps Your Own Copy"
        />
        <Row icon="add" label="Import Adds, Never Removes" meta="Duplicates Skipped, Nothing Overwritten" />
        {/* PLUMB-F-12 (2026-09-05): a restore used to bring every record back
            with its links pointing at ids from the old account, and the
            receipt said nothing about it. Links survive now, so the row says
            so, and it says the one thing that still does not travel: the
            bundle is JSON, so a photo or receipt's bytes stay in the storage
            of the account they were uploaded to. */}
        <Row icon="link" label="Links Come Back with the Records" meta="Photos and Files Stay in the Old Account" />
        <Row icon="account" label="Sync Follows Your Account" meta="Turns on with a Synced Sign-In" />
      </Card>
      <input ref={fileRef} className="visually-hidden-input" type="file" accept="application/json,.json" onChange={onFile} />
      {!embedded && <div className="screen-foot" />}
    </Wrap>
  );
}
