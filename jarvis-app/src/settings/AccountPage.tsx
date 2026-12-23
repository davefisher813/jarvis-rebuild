import type { LineIcon } from "../shared/lineIcons";
import { useEffect, useRef, useState } from "react";
import { useBackup, useProfile } from "../data/NotesProvider";
import { runBackupExport, runReadableExport } from "../backup/runExport";
import { DeleteRow, FormSheet, Group, Note, Row as SheetRow } from "../shared/FormSheet";
import { LineGlyph } from "../shared/lineIcons";
import { useAuth } from "../auth/AuthProvider";
import type { ProfileData } from "../profile/types";
import LargeTitleNav from "../shared/LargeTitleNav";
import { backendConfigured } from "../data/store";
import { AlsoHere, Head, Card, Row, DangerRow, Foot } from "./kit";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";
import RowActionSheet from "../shared/RowActionSheet";
import { avatarFromFile, announceAvatar } from "../profile/avatarPhoto";
import ChangePasswordSheet from "./ChangePasswordSheet";
import { Camera } from "../shared/icons";

export default function AccountPage({ onBack, onEditProfile, onSignOut, also }: { onBack: () => void; onEditProfile?: () => void; onSignOut?: () => void; also?: { label: string; icon: LineIcon; onOpen: () => void }[] }) {
  const svc = useProfile();
  const backup = useBackup();
  const { deleteAccount } = useAuth();
  const [p, setP] = useState<ProfileData | null>(null);
  useEffect(() => { void svc.get().then(setP); }, [svc]);
  // Armed two-tap (2026-08-09): Redo Setup used to fire on one tap and drop
  // him into intake with no way to say "I didn't mean that". Arms for four
  // seconds, then relaxes.
  const [redoArmed, setRedoArmed] = useState(false);
  useEffect(() => {
    if (!redoArmed) return;
    const id = setTimeout(() => setRedoArmed(false), 4000);
    return () => clearTimeout(id);
  }, [redoArmed]);

  // S3-Q18 (2026-09-04): Sign Out used to fire on one unguarded tap while
  // Redo Setup right above it was already an armed two-tap -- same screen,
  // same red row styling, two different levels of protection. Same pattern,
  // same four seconds, now.
  const [signOutArmed, setSignOutArmed] = useState(false);
  useEffect(() => {
    if (!signOutArmed) return;
    const id = setTimeout(() => setSignOutArmed(false), 4000);
    return () => clearTimeout(id);
  }, [signOutArmed]);

  // S3-Q18: there was no way to delete an account at all, though the Privacy
  // Policy already promises "request deletion of your account." Armed the
  // same way -- this is the one action on this screen an undo can never
  // reach.
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  useEffect(() => {
    if (!deleteArmed) return;
    const id = setTimeout(() => setDeleteArmed(false), 4000);
    return () => clearTimeout(id);
  }, [deleteArmed]);
  // A COPY IS OFFERED FIRST (fine:59 "Export offer then explicit confirmation"; Dave, 22 December 2026: where a pick and the current app
  // disagree, the pick wins). The row opens a sheet: the two files he can keep, what goes, then the same armed two-tap that was here.
  const [deleteSheet, setDeleteSheet] = useState(false);
  const [exporting, setExporting] = useState<"json" | "pdf" | null>(null);
  const [kept, setKept] = useState<{ json?: string; pdf?: string }>({});
  const keepCopy = async (as: "json" | "pdf") => {
    if (exporting) return;
    setExporting(as);
    const r = await (as === "json" ? runBackupExport(backup) : runReadableExport(backup));
    setExporting(null);
    setKept((k) => ({ ...k, [as]: r.kind === "sent" ? "Exported" : r.kind === "failed" ? "Export Failed, Try Again" : undefined }));
  };
  const closeDelete = () => { setDeleteSheet(false); setDeleteArmed(false); };
  const runDelete = async () => {
    if (!deleteArmed) { setDeleteArmed(true); setDeleteError(""); return; }
    closeDelete();
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await deleteAccount();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Couldn't delete your account · Try again");
    } finally {
      setDeleteBusy(false);
    }
  };
  // THE DISC IS A TAP (Dave's pick, 2026-09-26: "your avatar keeps its
  // brand-red disc, and it is a tap"). It opens the app's one action sheet
  // (RowActionSheet): Choose Photo, Remove Photo when there is one, Cancel.
  // Choose Photo opens the system picker through a hidden file input; the
  // photo is cut to a 256px square on the phone and saved on the profile.
  const [photoSheet, setPhotoSheet] = useState(false);
  // Change Password is one more row of the Account card and one sheet; it is
  // only offered where there is an account to change a password on.
  const [passwordSheet, setPasswordSheet] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photo = p?.avatar ?? "";
  const savePhoto = async (next: string): Promise<boolean> => {
    const ok = await attemptWrite(async () => setP(await svc.save({ avatar: next })));
    if (!ok) return false;
    announceAvatar(next);
    return true;
  };
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    let next: string;
    try { next = await avatarFromFile(file); } catch {
      showToast({ error: true, message: "Couldn't Read That Photo · Try Another" });
      return;
    }
    await savePhoto(next);
  };
  const removePhoto = async () => {
    const was = photo;
    if (!(await savePhoto(""))) return;
    showToast({ message: "Photo Removed", actionLabel: "Undo", onAction: () => { void savePhoto(was); } });
  };
  // NO NAME YET IS NOT A "?" (2026-10-05, Dave "he opens the app and finds nothing": a solid red disc with a white question mark
  // over "Your Name" read as an unfinished template). With no photo and no name the disc is a quiet neutral one wearing a camera
  // (it is still the tap that opens the photo sheet), and the name line is the one action that fills it.
  const named = !!p?.name?.trim();
  const initial = (p?.name?.trim()?.[0] ?? "").toUpperCase();
  const tmpl = p?.template ? p.template[0]!.toUpperCase() + p.template.slice(1) : "Personal";
  return (
    <div className="screen ruled">
      <LargeTitleNav title="Account" lead="Who you are here, and how you sign in." back="Settings" onBack={onBack} />
      <div className="pad-x"><div className="card list-card-ruled set-card account-hero">
        <button type="button" className="account-av" aria-haspopup="dialog"
          aria-label={photo ? "Change profile photo" : "Add profile photo"} onClick={() => setPhotoSheet(true)}>
          <div className={"av av-72 " + (photo || named ? "av-accent" : "av-empty")}>{photo ? <img className="av-photo" src={photo} alt="" /> : named ? initial : <Camera className="ic" aria-hidden="true" />}</div>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden aria-label="Profile photo"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void onFile(f); }} />
        {named
          ? <div className="account-name">{p?.name}</div>
          : onEditProfile && <button type="button" className="account-set-name" onClick={onEditProfile}>Add Your Name</button>}
        {/* CATALOG PASS (2026-10-05, Dave "I am sick of this"): Title Case on
            every grey line the app writes, so "Personal plan" is "Personal Plan". */}
        <div className="account-sub">{`${tmpl} Plan`}</div>
      </div></div>
      {/* No "Account" head here (2026-10-05): it repeated the page title directly above it. */}
      <div className="set-gap"><Card>
        {onEditProfile && <Row icon="edit" label="Edit Profile" onClick={onEditProfile} chev />}
        {backendConfigured && <Row icon="key" label="Change Password" onClick={() => setPasswordSheet(true)} chev />}
        <Row icon="layout" label="Template" value={tmpl} />
        {/* B4 (2026-09-04): "Active" was a literal string, true only by
            coincidence when a real account exists. This page also renders in
            the no-backend local/demo build (App.tsx), where there is no
            account to be active, so the honest value follows the same signal
            BackupPage uses. */}
        {/* 2026-10-05: an account that is active is on track, so the key draws
            it green (the way Backup draws sync On); Local is a plain fact. */}
        <Row icon="check" label="Status" value={backendConfigured ? <span className="fact good">Active</span> : "Local"} />
        {/* THE ARMED STEP LOOKS ARMED, AND THE ROW NEVER CHANGES HEIGHT (2026-10-05, the round 2 review: this row reserved a second line it
            was not drawing, so it stood 67px among 48px siblings with its title floating mid-row). The reassurance is now the row's
            own grey line, there before the first tap and after it, so nothing grows when the row arms; the title takes the confirm amber. */}
        <Row icon="redo" label={redoArmed ? "Tap Again to Redo Setup" : "Redo Setup"} meta="Your Data Stays" chev
          className={redoArmed ? "set-armed" : undefined}
          onClick={async () => {
            if (!redoArmed) { setRedoArmed(true); return; }
            // SHELL-F-14 (2026-09-05): this write had no catch, so a failed
            // save reloaded the app straight back into the same screen with
            // nothing to explain why intake had not started.
            const ok = await attemptWrite(() => svc.save({ onboarded: false, redoSetup: true }));
            if (!ok) return;
            window.location.reload();
          }} />
      </Card></div>
      {onSignOut && (
        <div className="set-gap"><Card>
          <DangerRow icon="signout"
            label={signOutArmed ? "Tap Again to Sign Out" : "Sign Out"} armed={signOutArmed}
            onClick={() => { if (!signOutArmed) { setSignOutArmed(true); return; } onSignOut(); }}
          />
        </Card></div>
      )}
      {backendConfigured && (
        <div className="set-gap">
          <Card>
            <DangerRow icon="trash"
              label={deleteBusy ? "Deleting..." : "Delete Account"}
              onClick={() => { setDeleteError(""); setDeleteSheet(true); }}
              disabled={deleteBusy}
            />
          </Card>
          {deleteError && <Foot><span className="slip-warn">{deleteError}</span></Foot>}
        </div>
      )}
      <AlsoHere rows={also} />
      <div className="screen-foot" />
      {deleteSheet && (
        <FormSheet title="Delete Account" onCancel={closeDelete} onSave={closeDelete} saveLabel="Keep It">
          <Group label="Keep a Copy First">
            <SheetRow lead={<LineGlyph name="export" />} label={exporting === "json" ? "Exporting..." : "Export All Data"} meta={kept.json ?? "One JSON File HAiGEN Can Import"} chev onClick={() => void keepCopy("json")} />
            <SheetRow lead={<LineGlyph name="read" />} label={exporting === "pdf" ? "Exporting..." : "Export as PDF"} meta={kept.pdf ?? "The Same Records to Read or Print"} chev onClick={() => void keepCopy("pdf")} />
          </Group>
          <Group label="What Is Erased">
            <SheetRow lead={<LineGlyph name="layers" />} label="Every Record" meta="Notes, Tasks, Events, Money, Health, and Chat" />
            <SheetRow lead={<LineGlyph name="attach" />} label="Photos and Files" meta="Not Inside Either Export" />
            <SheetRow lead={<LineGlyph name="link" />} label="Connected Accounts and Assistants" meta="All of Them Lose Access" />
          </Group>
          <Group className="xs-actions"><DeleteRow label={deleteArmed ? "Tap Again to Delete Account" : "Delete Account"} onClick={() => void runDelete()} /></Group>
          <Note>Permanent, With No Undo</Note>
        </FormSheet>
      )}
      {passwordSheet && <ChangePasswordSheet onClose={() => setPasswordSheet(false)} />}
      {photoSheet && (
        <RowActionSheet
          title="Profile Photo"
          actions={[
            { label: "Choose Photo", onPick: () => fileRef.current?.click() },
            ...(photo ? [{ label: "Remove Photo", destructive: true, onPick: () => { void removePhoto(); } }] : []),
          ]}
          onCancel={() => setPhotoSheet(false)}
        />
      )}
    </div>
  );
}
