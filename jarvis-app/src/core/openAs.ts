import type { RecordKind } from "./RecordSheet";

// EDIT GOES STRAIGHT TO THE EDITOR (detail B). A link to a record opens its reading sheet. Edit on that sheet, when the editor lives on
// another page, travels the same link, and would open the reading sheet a second time. The tap leaves word here first; the page that
// answers the link takes it once and opens its editor instead.
let wanted: string | null = null;
export function askEditor(kind: RecordKind, id: string): void { wanted = kind + ":" + id; }
export function takeEditor(kind: RecordKind, id: string): boolean {
  const yes = wanted === kind + ":" + id;
  if (yes) wanted = null;
  return yes;
}
