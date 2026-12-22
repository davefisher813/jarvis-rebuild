// THE HUB'S SMALL SHEETS, on the shared form sheet kit: a name for a new
// assistant, a reason for a withdrawal, a pasted conversation, and one
// confirmation for the single destructive verb (deleting a receipt).

import { KindGlyph } from "../shared/anatomy";
import { useState } from "react";
import { FormSheet, Group, FieldRow, TextRow, Note, ErrorLine } from "../shared/FormSheet";
import { COMMAND_LINES } from "../substrate/commands/errors";
import { EXPORT_DISCLOSURE } from "../substrate/context/exportImport";
import HubFacts from "./HubFacts";
import { IMPORT_LANDS, KEY_COPIED, KEY_COPY, KEY_GUIDE, KEY_REPLACE, KEY_REPLACE_NOTE, KEY_SHOWN_ONCE } from "./copy";
import { showToast } from "../shared/toast";

// Dave's ruling, 20 December 2026: "Many users won't name their agents." Adding one is picking what it is; the name is optional
// decoration, never a setup step. Left blank, the assistant is called what it is.
export const ASSISTANT_KINDS = [
  // The agents (Alfred's correction, 2026-12-20: "Dot is ChatGPT's agent, Duet is Claude's agent"). Their default names are what they are.
  { key: "duet", name: "Duet" },
  { key: "dot", name: "Dot" },
  { key: "claude", name: "Claude" },
  { key: "chatgpt", name: "ChatGPT" },
  { key: "gemini", name: "Gemini" },
  { key: "other", name: "Assistant" },
] as const;
const KIND_LABEL: Record<string, string> = { duet: "Duet, Claude's Agent", dot: "Dot, ChatGPT's Agent", claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini", other: "Something Else" };

export function AddAssistantSheet({ onSave, onCancel, busy = false }: { onSave: (name: string) => void; onCancel: () => void; busy?: boolean }) {
  const [kind, setKind] = useState<string>("duet");
  const [name, setName] = useState("");
  const fallback = ASSISTANT_KINDS.find((k) => k.key === kind)?.name ?? "Assistant";
  return (
    <FormSheet title="Add Assistant" onCancel={onCancel} saveLabel={busy ? "Adding…" : "Add"} saveDisabled={busy} dirty={kind !== "duet"}
      onSave={() => { if (!busy) onSave(name.trim() || fallback); }}>
      <Group label="What It Is">
        <div role="radiogroup" aria-label="What it is">
          {ASSISTANT_KINDS.map((k) => (
            <div key={k.key} className="row set-row" role="radio" aria-checked={kind === k.key} tabIndex={0}
              onClick={() => setKind(k.key)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setKind(k.key); } }}>
              <div className="row-grow"><div className="conn-name">{KIND_LABEL[k.key]}</div></div>
              <div className={"radio" + (kind === k.key ? " on" : "")} />
            </div>
          ))}
        </div>
      </Group>
      <Group label="Name, if You Like">
        <FieldRow value={name} onChange={setName} placeholder={fallback} ariaLabel="Assistant name" right={false} />
      </Group>
      <Note>Starts Manual · Connect With a Key on Its Page to Wire It In</Note>
    </FormSheet>
  );
}

export function WithdrawSheet({ title, onSave, onCancel, busy = false }: { title: string; onSave: (reason: string) => void; onCancel: () => void; busy?: boolean }) {
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const missing = reason.trim().length === 0;
  return (
    <FormSheet title="Withdraw Decision" onCancel={onCancel} saveLabel={busy ? "Withdrawing…" : "Withdraw Decision"} saveDisabled={missing || busy}
      onSave={() => { setTried(true); if (!missing && !busy) onSave(reason.trim()); }}>
      <Group label="Decision"><div className="row"><KindGlyph kind="decision" /><div className="conn-name">{title}</div></div></Group>
      <Group label="Why">
        <TextRow value={reason} onChange={setReason} placeholder="What Changed" ariaLabel="Reason for withdrawing" />
      </Group>
      <Note>Withdrawn Decisions No Longer Guide New Plans · The History and Every Related Record Stay</Note>
      {tried && missing && <ErrorLine text={COMMAND_LINES.MISSING_DETAILS} />}
    </FormSheet>
  );
}

export function ImportSheet({ projectTitle, onSave, onCancel, busy = false, error }: { projectTitle: string; onSave: (text: string) => void; onCancel: () => void; busy?: boolean; error?: string | null }) {
  const [text, setText] = useState("");
  const empty = text.trim().length === 0;
  return (
    <FormSheet title="Paste a Conversation" onCancel={onCancel} saveLabel={busy ? "Importing…" : "Import"} saveDisabled={empty || busy}
      onSave={() => { if (!empty && !busy) onSave(text); }}>
      <Group label="Into">
        <div className="row"><KindGlyph kind="project" /><div className="row-grow"><div className="conn-name">{projectTitle}</div><HubFacts facts={[{ text: IMPORT_LANDS }]} /></div></div>
      </Group>
      <Group label="The Words">
        <TextRow value={text} onChange={setText} placeholder="A HAiGEN Context Response or the Conversation Itself" ariaLabel="Pasted conversation" rows={8} />
      </Group>
      <Note>{EXPORT_DISCLOSURE}</Note>
      {error && <ErrorLine text={error} />}
    </FormSheet>
  );
}

export function ConfirmSheet({ title, line, verb, onConfirm, onCancel, busy = false }: { title: string; line: string; verb: string; onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  return (
    <FormSheet title={title} onCancel={onCancel} saveLabel={busy ? "Working…" : verb} saveDisabled={busy} onSave={() => { if (!busy) onConfirm(); }}>
      <Note>{line}</Note>
    </FormSheet>
  );
}

// THE KEY, SHOWN ONCE (0079). The key lives only in this sheet's props: closing it lets it go. Nothing here stores or logs it.
export function KeySheet({ name, agentKey, onDone }: { name: string; agentKey: string; onDone: () => void }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(agentKey); showToast({ message: KEY_COPIED }); } catch { /* the key stays on screen to select by hand */ }
  };
  return (
    <FormSheet title={`Key for ${name}`} onCancel={onDone} onSave={onDone} saveLabel="Done">
      <Group label="The Key">
        <div className="row"><div className="row-grow"><div className="conn-name hub-key" data-agent-key>{agentKey}</div></div></div>
      </Group>
      {/* The action stands under the card, never in it (Dave 2026-10-05, rule 12). */}
      <div className="hub-key-acts"><button type="button" className="row-act" onClick={() => void copy()}>{KEY_COPY}</button></div>
      <Note>{KEY_SHOWN_ONCE}</Note>
      <Note>{KEY_GUIDE}</Note>
    </FormSheet>
  );
}

export function ReplaceKeySheet({ name, onSave, onCancel, busy = false }: { name: string; onSave: () => void; onCancel: () => void; busy?: boolean }) {
  return (
    <FormSheet title={KEY_REPLACE} onCancel={onCancel} onSave={onSave} saveLabel={busy ? "Replacing…" : KEY_REPLACE} saveDisabled={busy}>
      <Group label="Assistant"><div className="row"><KindGlyph kind="assistant" /><div className="conn-name">{name}</div></div></Group>
      <Note>{KEY_REPLACE_NOTE}</Note>
    </FormSheet>
  );
}
