import type { JSONContent } from "@tiptap/core";
import type { BackupBundle, BackupItem } from "./BackupService";
import { docToPlainText } from "../notes/markdown";
import { titleCase } from "../shared/casing";
import { fmtTime } from "../schedule/calendar";

// A COPY A PERSON CAN READ (fine:58 "Human-readable PDF and JSON"; Dave, 22 December 2026: where a pick and the current app disagree, the
// pick wins). The JSON file is the one Import reads back; this is the same records in words, grouped by what they are, in the note
// exporter's own document shape so one PDF writer draws both. Every record is in it. A link to another record is that record's name.
const GROUPS: Record<string, string> = {
  note: "Notes", task: "Tasks", event: "Events", project: "Projects", goal: "Goals", person: "People", decision_record: "Decisions", waiting: "Waiting For",
  category: "Areas", life_area: "Life Areas", money_bill: "Bills", money_receipt: "Receipts", money_account: "Money Accounts", account: "Accounts", money_tx: "Transactions",
  money_budget: "Budgets", money_sub: "Subscriptions", program: "Programs", workout: "Workouts", metric_def: "Measures", metric_log: "Measurements",
  strand: "What HAiGEN Knows", brain_memory: "Memories", learned_rule: "Learned Rules", brain_doc: "Brain Documents", chat_message: "Chat", exploration_note: "Explorations",
  user_file: "Files", month_seal: "Months", routine: "Routine", profile: "Your Profile",
};
// Not words: storage places, pictures, the second copy of a note's text, and the links' own plumbing.
const SKIP = new Set(["doc", "blocks", "versions", "found", "page", "avatar", "path", "mime", "embedding", "source", "raw", "connections"]);
const TITLE_KEYS = ["title", "text", "name", "vendor", "what", "label", "statement", "decision", "to"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;

const words = (key: string): string => titleCase(key.replace(/_/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2"));
const group = (type: string): string => GROUPS[type] ?? words(type);

function say(v: unknown, names: ReadonlyMap<string, string>, depth = 0): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") {
    if (names.has(v)) return names.get(v)!;
    if (UUID.test(v) || v.startsWith("data:")) return "";
    const d = /^(\d{4})-(\d{2})-(\d{2})(T.*)?$/.exec(v);
    if (d) {
      const at = d[4] ? new Date(v) : new Date(+d[1]!, +d[2]! - 1, +d[3]!);
      if (!Number.isNaN(at.getTime())) return at.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + (d[4] ? " " + at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "");
    }
    if (/^\d{2}:\d{2}$/.test(v)) { const t = fmtTime(v); return `${t.time} ${t.ap}`; }
    return v;
  }
  if (depth > 3) return "";
  if (Array.isArray(v)) return v.map((x) => say(x, names, depth + 1)).filter(Boolean).join("; ");
  return Object.entries(v as Record<string, unknown>).filter(([k]) => !SKIP.has(k) && k !== "id")
    .map(([k, x]) => { const s = say(x, names, depth + 1); return s && `${names.get(k) ?? words(k)}: ${s}`; }).filter(Boolean).join(", ");
}

const titleKey = (d: Record<string, unknown>): string | undefined => TITLE_KEYS.find((k) => typeof d[k] === "string" && (d[k] as string).trim());

function noteText(d: Record<string, unknown>): string[] {
  if (d.doc) return docToPlainText(d.doc as JSONContent).split("\n").filter((l) => l.trim());
  const blocks = Array.isArray(d.blocks) ? (d.blocks as { text?: string; name?: string; items?: ({ text?: string } | string)[]; rows?: string[][] }[]) : [];
  return blocks.flatMap((b) => [b.text ?? b.name ?? "", ...(b.items ?? []).map((i) => (typeof i === "string" ? i : i.text ?? "")), ...(b.rows ?? []).map((r) => r.join("  |  "))]).filter((l) => l.trim());
}

const para = (type: "paragraph" | "heading", text: string, attrs?: Record<string, unknown>, bold = false): JSONContent =>
  ({ type, ...(attrs ? { attrs } : {}), content: [{ type: "text", text, ...(bold ? { marks: [{ type: "bold" }] } : {}) }] });

/** Every record's name by its id, so a link to another record reads as that record's name. */
export function namesOf(bundle: BackupBundle): Map<string, string> {
  const names = new Map<string, string>();
  for (const it of bundle.items) {
    const d = it.data as Record<string, unknown>, k = titleKey(d);
    if (it.id && k) names.set(it.id, String(d[k]).slice(0, 80));
  }
  return names;
}

/** The records by the group each belongs to, in the reader's order. */
export function groupsOf(bundle: BackupBundle): { title: string; items: BackupItem[] }[] {
  const by = new Map<string, BackupItem[]>();
  for (const it of bundle.items) by.set(group(it.entityType), [...(by.get(group(it.entityType)) ?? []), it]);
  return [...new Set([...Object.values(GROUPS), ...by.keys()])].filter((g) => by.has(g)).map((g) => ({ title: g, items: by.get(g)! }));
}

/** One group in words: its name with its count, then each record's name in bold and its facts under it. */
export function drawGroup(title: string, items: BackupItem[], names: ReadonlyMap<string, string>): JSONContent[] {
  const content: JSONContent[] = [heading(`${title} (${items.length})`)];
  for (const it of items) {
    const d = it.data as Record<string, unknown>, k = titleKey(d);
    content.push(para("paragraph", k ? String(d[k]) : "Untitled", undefined, true));
    const facts = Object.entries(d).filter(([key]) => key !== k && !SKIP.has(key)).map(([key, v]) => { const s = say(v, names); return s && `${words(key)}: ${s}`; }).filter(Boolean) as string[];
    const body = it.entityType === "note" ? noteText(d) : typeof d.doc === "object" && d.doc ? noteText(d) : [];
    for (const l of [...body, ...facts]) content.push(para("paragraph", l));
  }
  return content;
}

export const heading = (text: string, level = 1): JSONContent => para("heading", text, { level });
export const line = (text: string, bold = false): JSONContent => para("paragraph", text, undefined, bold);

export function readableDoc(bundle: BackupBundle): JSONContent {
  const names = namesOf(bundle);
  return { type: "doc", content: groupsOf(bundle).flatMap((g) => drawGroup(g.title, g.items, names)) };
}
