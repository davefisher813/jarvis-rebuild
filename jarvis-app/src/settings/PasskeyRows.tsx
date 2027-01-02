import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Row, Foot } from "./kit";
import RowActionSheet from "../shared/RowActionSheet";
import { showToast } from "../shared/toast";
import { shortDateFromMs } from "../shared/dateFormat";
import { passkeys as real, passkeyWords, type Passkey, type PasskeyList, type Passkeys } from "../auth/passkeys";

// PASSKEYS ON THE YOU PAGE (his pick fine:49: "Passkey plus email fallback"). How he signs in is about his account and changes rarely,
// so it stands with Change Password. The section is drawn only when the sign-in server says passkeys are switched on: until then there
// is nothing here, not a dead line and not a promise. What he has is listed by the phone it was made on; a tap on one offers Remove.
// Add a Passkey is drawn only on a phone that can hold one, and a passkey made on another phone can still be removed from here.
//
// A removed passkey cannot be put back (the server forgets the key), so Remove asks once and its way back is said: Add a Passkey, on the
// phone that had it. Email still signs him in whatever is here, so removing the last one locks nobody out.
const when = (iso: string): string => { const ms = Date.parse(iso); return Number.isFinite(ms) ? shortDateFromMs(ms) : ""; };
function facts(k: Passkey): string {
  const made = when(k.made), used = k.used ? when(k.used) : "";
  return [made && `Added ${made}`, used ? `Last Used ${used}` : "Not Used Yet"].filter(Boolean).join(" \u00b7 ");
}

export default function PasskeyRows({ api = real }: { api?: Passkeys }) {
  const [list, setList] = useState<PasskeyList | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<Passkey | null>(null);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  const load = useCallback(async () => { const l = await api.list(); if (live.current) setList(l); }, [api]);
  useEffect(() => { void load(); }, [load]);

  // Nothing until the server has answered, and nothing at all where passkeys are switched off: an empty section is not drawn.
  if (!list || list.state === "off") return null;
  if (list.state === "unread") {
    return <div className="set-gap"><Card><Row icon="key" label="Passkeys Could Not Be Read" meta="Try Again" onClick={() => { setList(null); void load(); }} /></Card></div>;
  }
  const can = api.can();
  if (!can && list.keys.length === 0) return null;

  const add = async () => {
    if (busy) return;
    setBusy(true); setNote("");
    const r = await api.add();
    if (!live.current) return;
    setBusy(false);
    if (!r.ok) { setNote(passkeyWords(r.why, "add")); if (r.why === "off") void load(); return; }
    showToast({ message: "Passkey Added \u00b7 This Phone Can Sign You In" });
    void load();
  };
  const remove = async (k: Passkey) => {
    // The sheet is gone before the toast is raised: a toast under an open sheet is painted behind it.
    setOpen(null);
    const ok = await api.remove(k.id);
    if (!live.current) return;
    if (!ok) { showToast({ error: true, message: "Couldn't Remove That Passkey", actionLabel: "Try Again", onAction: () => { void remove(k); } }); return; }
    showToast({ message: can ? "Passkey Removed \u00b7 Add a Passkey Makes a New One" : "Passkey Removed \u00b7 Email Still Signs You In" });
    void load();
  };
  return (
    <>
      <div className="set-gap"><Card>
        {list.keys.map((k) => (
          <Row key={k.id} icon="key" label={k.name} meta={facts(k)} onClick={() => setOpen(k)} chev />
        ))}
        {can && <Row icon="add" label={busy ? "Adding\u2026" : "Add a Passkey"} meta="Sign In With This Phone's Own Lock" onClick={() => { void add(); }} disabled={busy} />}
      </Card></div>
      {note
        ? <div className="pad-x"><div className="input-error" role="alert">{note}</div></div>
        : <Foot>A passkey signs you in without a password, and email still works.</Foot>}
      {open && (
        <RowActionSheet
          title={`${open.name} \u00b7 ${facts(open)}`}
          cancelFirst
          actions={[{ label: "Remove Passkey", destructive: true, onPick: () => { void remove(open); } }]}
          onCancel={() => setOpen(null)}
        />
      )}
    </>
  );
}
