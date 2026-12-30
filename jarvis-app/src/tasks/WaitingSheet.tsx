import { useState } from "react";
import { FormSheet, Group, FieldRow, Note } from "../shared/FormSheet";
import { titleCase } from "../shared/casing";
import type { WaitingData, WaitingItem } from "../substrate/waiting/types";

// WAITING ON, ADDED AND CHANGED BY HAND (Dave, 28 December 2026: "Everything should be EASY for users."). A thing he is waiting on from
// somebody could only be made from an email or by saying it to the conversation, and once made, what it was and who owed it could not be
// changed anywhere. Three fields, the only three a person has to know: what, from whom, and the day to chase it (which may be left empty).
// It writes the Waiting record and nothing else: never a task, never a message to anybody (substrate/waiting/types.ts).
export interface WaitingFields { title: string; who: string; followUpOn: string }

/** What a filled sheet writes onto a record: the name in Title Case as every other write door stores one, an empty day as no day. */
export function waitingPatch(f: WaitingFields): Pick<WaitingData, "title" | "waitingFor" | "counterpartyDisplay"> & { followUpOn: string | undefined } {
  const title = titleCase(f.title.trim());
  return { title, waitingFor: title, counterpartyDisplay: f.who.trim(), followUpOn: f.followUpOn || undefined };
}

export default function WaitingSheet({ editing, onSave, onCancel }: {
  /** The record being changed; absent, the sheet makes a new one. */
  editing?: WaitingItem | null;
  onSave: (f: WaitingFields) => unknown;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(editing?.data.title ?? "");
  const [who, setWho] = useState(editing?.data.counterpartyDisplay ?? "");
  const [followUpOn, setFollowUpOn] = useState(editing?.data.followUpOn ?? "");
  return (
    <FormSheet title={editing ? "Edit Waiting On" : "Waiting On"} saveLabel={editing ? "Save" : "Add"} saveDisabled={!title.trim()} onCancel={onCancel}
      onSave={() => onSave({ title, who, followUpOn })}>
      <Group>
        <FieldRow label="What" value={title} onChange={setTitle} placeholder="e.g. the signed form" ariaLabel="What You Are Waiting On" autoFocus={!editing} />
        <FieldRow label="From" value={who} onChange={setWho} placeholder="e.g. Sam" ariaLabel="Who You Are Waiting On" optional />
        <FieldRow label="Follow Up On" value={followUpOn} onChange={setFollowUpOn} type="date" ariaLabel="Follow Up On" optional />
      </Group>
      <Note>Nothing is sent to anyone · This is only your own list</Note>
    </FormSheet>
  );
}
