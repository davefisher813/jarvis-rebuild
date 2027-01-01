import { passkeysAvailable, tryPasskey } from "../auth/passkeys";
import type { LineIcon } from "../shared/lineIcons";
import { useEffect, useRef, useState } from "react";
import { useProfile } from "../data/NotesProvider";
import type { ProfileData } from "../profile/types";
import LargeTitleNav from "../shared/LargeTitleNav";
import { backendConfigured } from "../data/store";
import { AlsoHere, Card, Row, DangerRow } from "./kit";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";
import RowActionSheet from "../shared/RowActionSheet";
import { avatarFromFile, announceAvatar } from "../profile/avatarPhoto";
import ChangePasswordSheet from "./ChangePasswordSheet";
import { Camera } from "../shared/icons";

// YOU (Dave's W18 ruling, adopted 26 December 2026: "(1) You: his name and a 'Here's what I've noticed about how you work, correct me' door"). It was
// Account. His name leads, the door stands right under it, and how he signs in follows, because that is about his account and changes rarely.
// His plan moved to Your Subscription and Delete Account to Your Data, where his ruling puts the one door that deletes everything.
export default function AccountPage({ onBack, onEditProfile, onNoticed, onSignOut, also }: { onBack: () => void; onEditProfile?: () => void; /** What It Remembers: what HAiGEN learned about him, each line his to fix or forget. */ onNoticed?: () => void; onSignOut?: () => void; also?: { label: string; icon: LineIcon; onOpen: () => void }[] }) {
  const [registering, setRegistering] = useState(false);
  const addPasskey = async () => {
    if (registering) return;
    setRegistering(true);
    const ok = await tryPasskey("register");
    setRegistering(false);
    showToast(ok ? { message: "Passkey Ready" } : { error: true, message: "Passkey Not Added · Try Again or Use Email" });
  };
  const svc = useProfile();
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
  return (
    <div className="screen ruled">
      <LargeTitleNav title="You" lead="Your name, how you sign in, and what HAiGEN has noticed about you." back="Settings" onBack={onBack} />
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
      </div></div>
      {/* THE DOOR HE RULED, IN HIS WORDS. What is behind it is the list HAiGEN keeps of what it learned about him; each line is his to fix or forget. */}
      {onNoticed && <div className="set-gap"><Card>
        <Row icon="idea" label="Here's What I've Noticed About How You Work" meta="Correct Me" onClick={onNoticed} chev />
      </Card></div>}
      <div className="set-gap"><Card>
        {onEditProfile && <Row icon="edit" label="Edit Profile" onClick={onEditProfile} chev />}
        {backendConfigured && passkeysAvailable() && <Row icon="key" label={registering ? "Adding Passkey…" : "Add a Passkey"}
          meta="Email Still Works" onClick={() => void addPasskey()} chev />}
        {backendConfigured && <Row icon="key" label="Change Password" onClick={() => setPasswordSheet(true)} chev />}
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
      <AlsoHere rows={also} />
      <div className="screen-foot" />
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
