// ONE EXPORT, TWO DOORS (slice 09 QA, 2026-10-04). Settings > Advanced > Export
// Data used to open the Backup page, so a person who tapped Export saw another
// screen and no file. Both doors now run this: read every record, hand the
// file to the platform, and say honestly what happened. Backup's "Last
// exported" stamp is written here, so it is right whichever door was used.
import type { BackupService } from "./BackupService";
import { saveFile } from "../shared/saveFile";
import { saveBackupFile } from "./exportFile";

export const LAST_EXPORT_KEY = "jarvis.backup.lastExport";

export type ExportOutcome =
  | { kind: "sent"; count: number; stamp: string }
  /** The person closed the share sheet. Nothing failed and nothing left the app, so nothing is claimed. */
  | { kind: "cancelled" }
  | { kind: "failed" };

export async function runBackupExport(backup: Pick<BackupService, "exportBundle">): Promise<ExportOutcome> {
  try {
    const bundle = await backup.exportBundle();
    const sent = await saveBackupFile(bundle);
    if (!sent) return { kind: "cancelled" };
    const stamp = bundle.exportedAt.slice(0, 10);
    try { localStorage.setItem(LAST_EXPORT_KEY, stamp); } catch { /* cosmetic */ }
    return { kind: "sent", count: bundle.items.length, stamp };
  } catch {
    return { kind: "failed" };
  }
}

/** The same records as a PDF a person can read (fine:58). It is a copy to keep, not one to import, so it never moves the Last Exported stamp. */
export async function runReadableExport(backup: Pick<BackupService, "exportBundle">): Promise<ExportOutcome> {
  try {
    const bundle = await backup.exportBundle();
    const stamp = bundle.exportedAt.slice(0, 10);
    const [{ readableDoc }, { buildExport }] = await Promise.all([import("./readable"), import("../notes/exportDoc")]);
    const pdf = await buildExport("pdf", { doc: readableDoc(bundle), title: "Everything in HAiGEN", includeTitle: true, images: [], attachmentNames: [] });
    if (!(await saveFile(pdf, `haigen-${stamp}.pdf`, { title: "HAiGEN Export" }))) return { kind: "cancelled" };
    return { kind: "sent", count: bundle.items.length, stamp };
  } catch {
    return { kind: "failed" };
  }
}

/** TAKE YOUR DATA (Dave's ruling, adopted 26 December 2026): one act, one file he can open, his five things first, its date and what it does not
 *  hold said at the top (backup/takeData.ts). It reads his own records and asks no model, so it works whatever his AI allowance is. */
export async function runTakeData(backup: Pick<BackupService, "exportBundle">): Promise<ExportOutcome> {
  try {
    const bundle = await backup.exportBundle();
    const stamp = bundle.exportedAt.slice(0, 10);
    const [{ takeDataDoc }, { buildExport }] = await Promise.all([import("./takeData"), import("../notes/exportDoc")]);
    const pdf = await buildExport("pdf", { doc: takeDataDoc(bundle).doc, title: "Your HAiGEN Data", includeTitle: true, images: [], attachmentNames: [] });
    if (!(await saveFile(pdf, `haigen-your-data-${stamp}.pdf`, { title: "Your HAiGEN Data" }))) return { kind: "cancelled" };
    return { kind: "sent", count: bundle.items.length, stamp };
  } catch {
    return { kind: "failed" };
  }
}
