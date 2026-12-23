import type { ReactNode } from "react";
import { FormSheet, Group, Note, Row } from "./FormSheet";
import { LineGlyph, type LineIcon } from "./lineIcons";

// WHAT CHANGES, SAID BEFORE THE TAP THAT CHANGES IT (M093 "Connection > Preview loss of access > Revoke"; fine:10 "Preview reset and
// confirm"; fine:97 "Preview affected accounts and confirm"; M4 "Show affected preferences before clearing"). One sheet for all of them:
// what it is about, each thing that changes on its own line, what is left alone, then Cancel and the verb side by side in the bar.
export interface ChangeLine { key: string; icon: LineIcon; label: string; meta?: string; right?: ReactNode; onClick?: () => void }

export default function ChangeSheet({ title, about, lines, note, verb, disabled = false, onCancel, onConfirm }: {
  title: string;
  /** Who or what it happens to, over the lines: the account's address, the assistant's name. */
  about?: string;
  lines: ChangeLine[];
  /** The one thing worth knowing that is not a line: what stays, or that there is no way back. */
  note?: ReactNode;
  verb: string;
  disabled?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <FormSheet title={title} onCancel={onCancel} onSave={() => { if (!disabled) onConfirm(); }} saveLabel={verb} saveDisabled={disabled}>
      <div className="say-list"><Group label={about}>
        {lines.map((l) => (
          <Row key={l.key} lead={<LineGlyph name={l.icon} />} label={l.label} meta={l.meta} onClick={l.onClick}>{l.right}</Row>
        ))}
      </Group></div>
      {note && <Note>{note}</Note>}
    </FormSheet>
  );
}
