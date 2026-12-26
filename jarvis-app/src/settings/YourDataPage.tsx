import { useState } from "react";
import LargeTitleNav from "../shared/LargeTitleNav";
import { useBackup } from "../data/NotesProvider";
import { useAuth } from "../auth/AuthProvider";
import { backendConfigured } from "../data/store";
import { runTakeData } from "../backup/runExport";
import { DeleteRow, FieldRow, FormSheet, Group, Note, Row as SheetRow } from "../shared/FormSheet";
import { LineGlyph } from "../shared/lineIcons";
import { showToast } from "../shared/toast";
import { Card, Row, Foot } from "./kit";

/** The word he types to turn Delete on. A tap can be a slip; a typed word cannot. */
export const DELETE_WORD = "DELETE";

// YOUR DATA: TWO DOORS ONLY (Dave's rulings, adopted 26 December 2026, relayed by Alfred: "Your data, two doors only: Take your data and Delete
// your information"; "Take your data is one act producing one readable export"; "Delete everything lives only behind Settings' Delete door, with a
// deliberate non-ordinary confirmation and the honesty disclosures on the card"; "Deleting one thing starts from the thing itself").
//
// Take Your Data is the act itself: one tap makes the one file and hands it to the phone. Delete Your Information opens the card. Everything
// the card says is true of the server's delete (api/account/delete) and of the copy, and the confirmation is a typed word, because the two-tap
// arm the rest of the app uses is the ordinary one and this is not an ordinary delete. Delete Account stood on Account until this page.
export default function YourDataPage({ onBack, onTrash }: { onBack: () => void; /** The 30 day copies of single deletes, named on the card. */ onTrash?: () => void }) {
  const backup = useBackup();
  const { deleteAccount } = useAuth();
  const [taking, setTaking] = useState(false);
  const [taken, setTaken] = useState<string | null>(null);
  const [card, setCard] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const take = async () => {
    if (taking) return;
    setTaking(true);
    const r = await runTakeData(backup);
    setTaking(false);
    if (r.kind === "sent") { setTaken(`${r.count} ${r.count === 1 ? "Record" : "Records"} in the File`); showToast({ message: `Your Data File Is Ready \u00b7 ${r.count} ${r.count === 1 ? "Record" : "Records"}` }); }
    else if (r.kind === "failed") { setTaken("File Not Made, Try Again"); showToast({ error: true, message: "File Not Made \u00b7 Try Again" }); }
  };
  const close = () => { setCard(false); setWord(""); };
  const armed = word.trim().toUpperCase() === DELETE_WORD;
  const runDelete = async () => {
    if (!armed || busy) return;
    close();
    setBusy(true);
    setError("");
    try {
      await deleteAccount();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete your information \u00b7 Try again");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen ruled">
      <LargeTitleNav title="Your Data" lead="What you keep here is yours to take or to delete." back="Settings" onBack={onBack} />
      <Card>
        <Row icon="download" label={taking ? "Making Your File" : "Take Your Data"} meta={taken ?? "One File You Can Open and Read"} onClick={() => void take()} disabled={taking} chev />
        <Row icon="trash" label={busy ? "Deleting" : "Delete Your Information"} meta="Everything, for Good" onClick={() => { setError(""); setCard(true); }} disabled={busy} chev />
      </Card>
      {error && <Foot><span className="slip-warn">{error}</span></Foot>}
      <Foot>To delete one thing, open it and delete it there</Foot>
      <div className="screen-foot" />
      {card && (
        <FormSheet title="Delete Everything" onCancel={close} onSave={close} saveLabel="Keep It">
          <Group label="Take a Copy First">
            <SheetRow lead={<LineGlyph name="download" />} label={taking ? "Making Your File" : "Take Your Data"} meta={taken ?? "One File You Can Open and Read"} chev onClick={() => void take()} />
          </Group>
          <Group label="What Is Deleted">
            <SheetRow lead={<LineGlyph name="layers" />} label="Every Record" meta="Tasks, Notes, Events, Money, Health and Chat" />
            <SheetRow lead={<LineGlyph name="attach" />} label="Photos and Files" meta="They Are Not Inside the Copy" />
            <SheetRow lead={<LineGlyph name="link" />} label="Connected Accounts and Assistants" meta="All of Them Lose Access" />
            <SheetRow lead={<LineGlyph name="account" />} label="Your Sign-In" meta="This Account Ends" />
          </Group>
          <Group label="What Deleting Cannot Reach">
            <SheetRow lead={<LineGlyph name="send" />} label="Mail Already Sent" meta="It Stays With Who Got It" />
            <SheetRow lead={<LineGlyph name="file" />} label="A File You Already Took" meta="It Stays Where You Saved It" />
          </Group>
          {onTrash && (
            <Group label="Only One Thing to Delete">
              <SheetRow lead={<LineGlyph name="trash" />} label="Delete It Where It Is" meta="It Waits 30 Days in Trash" chev onClick={() => { close(); onTrash(); }} />
            </Group>
          )}
          {backendConfigured ? (
            <>
              <Group label={`Type ${DELETE_WORD} to Go On`}>
                <FieldRow ariaLabel={`Type ${DELETE_WORD}`} placeholder={DELETE_WORD} value={word} onChange={setWord} autoComplete="off" right={false} />
              </Group>
              {armed && <Group className="xs-actions"><DeleteRow label="Delete Everything for Good" onClick={() => void runDelete()} /></Group>}
              <Note>Permanent, with no undo and no copy kept</Note>
            </>
          ) : <Note>Nothing is kept on a server here, so there is no account to delete</Note>}
        </FormSheet>
      )}
    </div>
  );
}
