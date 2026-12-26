import type { JSONContent } from "@tiptap/core";
import type { BackupBundle, BackupItem } from "./BackupService";
import { drawGroup, groupsOf, heading, line, namesOf } from "./readable";

// TAKE YOUR DATA (Dave's ruling, adopted 26 December 2026, relayed by Alfred: "Take your data is one act producing one readable export (diary
// record, tasks, calendar, corrections, confirmed preferences, in that order, one openable file, stating its date and what it does not contain)").
//
// One file a person can open and read. It opens by saying when it was taken, what is in it and what is not, then his five things in his order,
// then every other record he keeps here, so nothing of his is left behind (his earlier pick, fine:58: every record is in the readable copy).
// Nothing in here is asked of a model and nothing is left out because of what he pays: it reads his own records and writes them down.
//
// WHAT EACH OF THE FIVE IS IN THIS APP. The written ruling behind these words could not be read from the repo when this was built, so each is the
// plainest reading of the record here, and docs/catalog/VISUAL-UPGRADE-2026-12-26.md says so:
//   Diary Record            his conversation with HAiGEN, day by day, in his words and its own, with the bare receipt of each change made.
//   Tasks                   every task.
//   Calendar                every event, soonest day first.
//   Corrections             what HAiGEN learned from his corrections (the learned rules), each with the corrections that made it.
//   Confirmed Preferences   what he told HAiGEN about himself, answered when it asked, or confirmed when it noticed (every strand).
export const TAKE_ORDER = ["Diary Record", "Tasks", "Calendar", "Corrections", "Confirmed Preferences"] as const;

/** What the file does not hold, in plain words. Each line is true of exportBundle: it reads his records, never his files or another service. */
export const NOT_IN_THE_FILE = [
  "Photos, pictures and files you attached. Their names are listed and the files themselves are not inside.",
  "Mail and calendar entries that live in an account you connected and were never saved here.",
  "Your password and the keys of your connected accounts and assistants.",
  "Anything you deleted, the 30 day copies in Trash included.",
] as const;

type Data = Record<string, unknown>;
const data = (it: BackupItem): Data => it.data as Data;
const dayWords = (at: Date): string => at.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const clock = (at: Date): string => at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** Every strand is one: he told it, he answered when it asked, or he confirmed what it noticed with his own tap (brain/strands/StrandsService:
 *  add, seed and accept are the only writers, and each runs on his word or his tap). Nothing HAiGEN only watched is ever stored as one. */
function confirmed(it: BackupItem): boolean {
  return it.entityType === "strand";
}

/** The conversation as a diary: a head for each day, then each line with its time and who said it. A receipt is the bare record of a change. */
function diary(items: BackupItem[]): JSONContent[] {
  const said = items.map((it) => ({ d: data(it), at: new Date(String(data(it).ts ?? "")) })).filter((m) => !Number.isNaN(m.at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const out: JSONContent[] = [heading(`Diary Record (${said.length})`)];
  let day = "";
  for (const m of said) {
    const words = dayWords(m.at);
    if (words !== day) { day = words; out.push(heading(words, 2)); }
    const who = m.d.receipt ? "Done" : m.d.role === "user" ? "You" : "HAiGEN";
    const text = String(m.d.text ?? "").trim();
    const files = Array.isArray(m.d.files) ? (m.d.files as { name?: string }[]).map((f) => f.name).filter(Boolean).join(", ") : "";
    out.push(line(`${clock(m.at)}  ${who}: ${text || "(No Words)"}${files ? `  [Sent With: ${files}]` : ""}`));
  }
  return out;
}

const eventDay = (it: BackupItem): string => `${String(data(it).date ?? "")} ${String(data(it).start ?? "")}`;

export interface TakenData { doc: JSONContent; count: number; sections: { title: string; count: number }[] }

export function takeDataDoc(bundle: BackupBundle, taken: Date = new Date(bundle.exportedAt)): TakenData {
  const names = namesOf(bundle);
  const of = (type: string) => bundle.items.filter((it) => it.entityType === type);
  const chat = of("chat_message"), tasks = of("task"), events = of("event").sort((a, b) => eventDay(a).localeCompare(eventDay(b)));
  const corrections = of("learned_rule"), prefs = bundle.items.filter(confirmed);
  const led = new Set<BackupItem>([...chat, ...tasks, ...events, ...corrections, ...prefs]);
  const rest = groupsOf({ ...bundle, items: bundle.items.filter((it) => !led.has(it)) });
  const five = [
    { title: TAKE_ORDER[0], count: chat.length, draw: () => diary(chat) },
    { title: TAKE_ORDER[1], count: tasks.length, draw: () => drawGroup(TAKE_ORDER[1], tasks, names) },
    { title: TAKE_ORDER[2], count: events.length, draw: () => drawGroup(TAKE_ORDER[2], events, names) },
    { title: TAKE_ORDER[3], count: corrections.length, draw: () => drawGroup(TAKE_ORDER[3], corrections, names) },
    { title: TAKE_ORDER[4], count: prefs.length, draw: () => drawGroup(TAKE_ORDER[4], prefs, names) },
  ];
  const sections = [...five.map((s) => ({ title: s.title, count: s.count })), ...rest.map((g) => ({ title: g.title, count: g.items.length }))];
  const content: JSONContent[] = [
    line(`Taken on ${dayWords(taken)} at ${clock(taken)}.`, true),
    line("This is a copy to read and keep. It changes nothing in HAiGEN."),
    heading("In This File", 2),
    // His five are always named, in his order, with an honest count; a zero is said, never skipped.
    ...sections.map((s) => line(`${s.title}: ${s.count}`)),
    heading("Not in This File", 2),
    ...NOT_IN_THE_FILE.map((l) => line(l)),
    ...five.flatMap((s) => (s.count > 0 ? s.draw() : [heading(`${s.title} (0)`), line("Nothing here yet.")])),
    ...rest.flatMap((g) => drawGroup(g.title, g.items, names)),
  ];
  return { doc: { type: "doc", content }, count: bundle.items.length, sections };
}
