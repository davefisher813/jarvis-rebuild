import type { Store, ItemData } from "@core";
import type { EventInput } from "../events";
import { madeBy, type Source } from "../shared/provenance";
import { shortDateFromMs } from "../shared/dateFormat";
import {
  ENTITY_NOTE,
  ENTITY_TASK,
  TEMPLATES,
  type Block,
  type ChecklistItem,
  type Connection,
  type NoteData,
  type TaskData,
  type TemplateKey,
  type FoundCandidate,
  type NoteVersion,
} from "./types";
import { duplicatePage, type PageData } from "./pages/pageModel";
import { docToBlocks, setTaskDone, linkedTasksIn, displayTitle, applyChecklistLinks, type Doc } from "./docModel";

const VERSION_CAP = 20;
const VERSION_GAP_MS = 10 * 60 * 1000;
const TRASH_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

// The versions to write with a save: the document being replaced joins them
// when it exists, differs from the last version, and the last version is
// older than the gap (or there is none). Undefined when nothing changes.
function versionsAfterSave(note: NoteData, now: number): NoteVersion[] | undefined {
  if (!note.doc) return undefined;
  const prev = note.versions ?? [];
  const last = prev[prev.length - 1];
  if (last && now - last.at < VERSION_GAP_MS) return undefined;
  if (last && JSON.stringify(last.doc) === JSON.stringify(note.doc)) return undefined;
  return [...prev, { at: now, doc: note.doc }].slice(-VERSION_CAP);
}

/** A connection to be born with a note (createNote's third argument). */
export function newConnection(kind: string, label: string, targetId?: string): Connection {
  return { id: genId("c"), kind, label, ...(targetId ? { targetId } : {}) };
}

function genId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return prefix + "_" + crypto.randomUUID();
  }
  return prefix + "_" + Math.random().toString(36).slice(2);
}

// The real Notes feature, backed by the verified engine Store. One instance per
// signed-in user (ownerId fixed). Block and connection edits are read-modify-
// write on the note's data: read the note, change the array, write the field
// back. The engine's last-write-wins handles field-level conflicts. onEvent
// feeds the gaming event bus (no-op in tests).
export class NotesService {
  constructor(
    private store: Store,
    private ownerId: string,
    private onEvent: (e: EventInput) => void = () => {},
  ) {}

  private async getNote(id: string): Promise<NoteData | null> {
    const item = await this.store.read(this.ownerId, id);
    if (!item || item.entityType !== ENTITY_NOTE) return null;
    return item.data as unknown as NoteData;
  }

  async note(id: string): Promise<NoteData | null> {
    return this.getNote(id);
  }

  /** When a note was made and last written, epoch ms, for the note's details footer (Punch 12). A read only. A value
   *  that does not read as a real date (the in-memory store's counter, a double with no created stamp) is left out, so
   *  the footer says nothing rather than something wrong. */
  async noteTimes(id: string): Promise<{ created?: number; edited?: number }> {
    const item = await this.store.read(this.ownerId, id);
    if (!item || item.entityType !== ENTITY_NOTE) return {};
    const real = (t: unknown) => (typeof t === "number" && t > 1e12 ? t : undefined);
    const created = real(item.createdAt), edited = real(item.serverTime);
    return { ...(created ? { created } : {}), ...(edited ? { edited } : {}) };
  }

  // PICK 27 (2026-08-24): a note may be BORN linked. A note written while
  // inside a project belongs to that project, and asking the user to go find
  // the link picker afterwards is how the link never gets made. The reverse
  // lookup (notesLinkedTo) has existed since Session 6 and had nothing
  // feeding it except manual linking.
  // UP-CORE-05 (2026-09-05): `source` is the provenance stamp for a note the
  // app made on its own (a capture, a paste, a file). Absent for the ones a
  // person typed, which is what keeps the line meaningful when it appears.
  async createNote(title: string, category: string, connections: Connection[] = [], source?: Source, id?: string): Promise<string | null> {
    if (!title || !String(title).trim()) return null;
    return this.insertNote(title, category, connections, source, id);
  }

  /** A NOTE WITH NO TITLE YET (the Blank template, click-through audit
   *  2026-09-29). The writing system (2026-09-14) names a blank note by its
   *  first line, so it is born with an empty title on purpose. createNote
   *  still refuses a blank title (spec R14: a typed title must say something),
   *  which made Blank return null and the New Note screen swallow the tap. */
  async createBlankNote(category = ""): Promise<string | null> {
    return this.insertNote("", category, [], undefined);
  }

  private async insertNote(title: string, category: string, connections: Connection[], source?: Source, given?: string): Promise<string | null> {
    const data: NoteData = { title, category, blocks: [], connections, ...(source ? { source } : {}) };
    const id = await this.store.create(this.ownerId, ENTITY_NOTE, data as unknown as ItemData, given);
    this.onEvent({ type: "entity.created", entityType: ENTITY_NOTE, entityId: id });
    return id;
  }

  // TEMPLATE PAGES (issue #115). A page is a note: the same item, list,
  // search, pin, area and trash. Its structure rides in `page`, written whole
  // in one update so a reader never sees half an edit.
  async createPage(title: string, page: PageData, category = ""): Promise<string | null> {
    const data: NoteData = { title: title.trim(), category, blocks: [], connections: [], page };
    const id = await this.store.create(this.ownerId, ENTITY_NOTE, data as unknown as ItemData);
    this.onEvent({ type: "entity.created", entityType: ENTITY_NOTE, entityId: id });
    return id;
  }

  async setPage(id: string, page: PageData): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    await this.store.update(this.ownerId, id, { page } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return true;
  }

  /** Duplicate Page: a new note with the same structure and a fresh set of record ids; the area and tags come along,
   *  pins, originals and snapshots do not. */
  async duplicatePage(id: string): Promise<string | null> {
    const note = await this.getNote(id);
    if (!note?.page) return null;
    const title = (note.title.trim() || "Page") + " Copy";
    const data: NoteData = { title, category: note.category, blocks: [], connections: [], page: duplicatePage(note.page), ...(note.tags?.length ? { tags: note.tags } : {}) };
    const newId = await this.store.create(this.ownerId, ENTITY_NOTE, data as unknown as ItemData);
    this.onEvent({ type: "entity.created", entityType: ENTITY_NOTE, entityId: newId });
    return newId;
  }

  async editTitle(id: string, title: string): Promise<void> {
    await this.store.update(this.ownerId, id, { title });
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
  }

  // A note's category is a real connection, not a label chosen once at
  // creation. Changing it is how a note moves between areas of your life.
  async setCategory(id: string, category: string): Promise<void> {
    if (!category) return;
    await this.store.update(this.ownerId, id, { category } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
  }

  /** File a note under an area, or "" to unfile it (the swipe's File, 2026-09-02). */
  async fileUnder(id: string, category: string): Promise<void> {
    await this.store.update(this.ownerId, id, { category } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
  }

  /**
   * THE GREAT UNFILING (2026-08-30). A one-time cleanup for the notes written
   * before creation was fixed to be born unfiled (Law 11, finding 4).
   *
   * The old createNote silently filed every note into catList[0] -- whatever
   * category happened to sort first, which for Dave is Family -- so a library
   * he never filed by hand rendered as one uniform colour and the colour said
   * nothing. Fixing creation only helps notes written from now on; the
   * existing library still wears a category nobody chose. This clears it, so
   * those notes fall back to the unfiled yellow and filing becomes a real
   * choice again.
   *
   * Idempotent by construction: it only touches notes that still HAVE a
   * category, so a second run is a no-op and the notes he has since refiled by
   * hand are the ones it must not touch. Returns how many it cleared, which is
   * what makes "it already ran" observable in a test rather than assumed.
   *
   * setCategory refuses an empty string on purpose (an empty category is not a
   * category), so this writes through the store directly rather than lying to
   * that guard.
   */
  async unfileAllNotes(): Promise<number> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_NOTE);
    let cleared = 0;
    for (const it of items) {
      const data = it.data as unknown as NoteData;
      if (!data.category) continue;
      await this.store.update(this.ownerId, it.id, { category: "" } as unknown as ItemData);
      this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: it.id });
      cleared++;
    }
    return cleared;
  }

  async addBlock(id: string, block: Omit<Block, "id">): Promise<string | null> {
    const note = await this.getNote(id);
    if (!note) return null;
    const b: Block = { id: genId("b"), ...block };
    const blocks = [...note.blocks, b];
    await this.store.update(this.ownerId, id, { blocks } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return b.id;
  }

  // Canvas typing flow: pressing Enter continues the document, so new blocks
  // land right after the one being written, not at the end of the note.
  async insertBlockAfter(id: string, afterBlockId: string, block: Omit<Block, "id">): Promise<string | null> {
    const note = await this.getNote(id);
    if (!note) return null;
    const idx = note.blocks.findIndex((b) => b.id === afterBlockId);
    if (idx < 0) return this.addBlock(id, block);
    const b: Block = { id: genId("b"), ...block };
    const blocks = [...note.blocks.slice(0, idx + 1), b, ...note.blocks.slice(idx + 1)];
    await this.store.update(this.ownerId, id, { blocks } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return b.id;
  }

  async addChecklist(id: string, items: string[]): Promise<string | null> {
    const checklistItems: ChecklistItem[] = items.map((t) => ({ text: t, done: false }));
    return this.addBlock(id, { type: "checklist", items: checklistItems });
  }

  async editBlock(id: string, blockId: string, patch: Partial<Block>): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const idx = note.blocks.findIndex((b) => b.id === blockId);
    if (idx < 0) return false;
    const blocks = note.blocks.slice();
    blocks[idx] = { ...blocks[idx]!, ...patch, id: blockId };
    // A note with a document (the writing system): a checklist edit made on
    // the blocks (a task made from a line, a line ticked) is copied onto the
    // document in the same write, or the next save would project it away.
    if (note.doc && blocks[idx]!.type === "checklist") {
      const doc = applyChecklistLinks(note.doc, blocks);
      await this.store.update(this.ownerId, id, (doc === note.doc ? { blocks } : { blocks, doc }) as unknown as ItemData);
      return true;
    }
    await this.store.update(this.ownerId, id, { blocks } as unknown as ItemData);
    return true;
  }

  // Undo support (2026-08-19): a note's blocks are one array, so undo is a
  // wholesale restore of a prior snapshot. The flow owns the history stack.
  async setBlocks(id: string, blocks: Block[]): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    await this.store.update(this.ownerId, id, { blocks } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return true;
  }

  // THE DOCUMENT SAVE (the writing system, 2026-09-14). One write carries the
  // document and its projection, so a reader of either sees the same note.
  async setDoc(id: string, doc: Doc): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const blocks = docToBlocks(doc, note.blocks);
    const versions = versionsAfterSave(note, Date.now());
    await this.store.update(this.ownerId, id, { doc, blocks, ...(versions ? { versions } : {}) } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return true;
  }

  /** Put a kept version back as the document. The current document is kept
   *  as a version first, whatever the clock says. */
  async restoreVersion(id: string, at: number): Promise<boolean> {
    const note = await this.getNote(id);
    const v = note?.versions?.find((x) => x.at === at);
    if (!note || !v) return false;
    const kept = note.doc ? [...(note.versions ?? []), { at: Date.now(), doc: note.doc }].slice(-VERSION_CAP) : note.versions;
    await this.store.update(this.ownerId, id, { doc: v.doc, blocks: docToBlocks(v.doc, note.blocks), ...(kept ? { versions: kept } : {}) } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return true;
  }

  // RECENTLY DELETED (wave 3b). A note deleted from the app is marked, not
  // removed: it leaves every list but Recently Deleted and comes back whole
  // on Restore. deleteNote below stays the hard delete (Delete Forever and
  // the purge).
  async trashNote(id: string): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    await this.store.update(this.ownerId, id, { deletedAt: Date.now() } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return true;
  }
  async untrashNote(id: string): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    await this.store.update(this.ownerId, id, { deletedAt: null } as unknown as ItemData);
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return true;
  }
  /** Remove for good every note deleted longer ago than the window.
   *  Returns the ids removed, so the caller can sweep their files. */
  async purgeTrash(olderThanMs = TRASH_WINDOW_MS, now = Date.now()): Promise<string[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_NOTE);
    const gone: string[] = [];
    for (const it of items) {
      const d = it.data as unknown as NoteData;
      if (d.deletedAt && now - d.deletedAt >= olderThanMs) { await this.deleteNote(it.id); gone.push(it.id); }
    }
    return gone;
  }

  // QUICK APPEND (wave 3): new blocks on the end of a note's document,
  // through the same save as typing. A trailing empty line is taken first.
  async appendToDoc(id: string, nodes: import("@tiptap/core").JSONContent[]): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const { blocksToDoc } = await import("./docModel");
    const doc = note.doc ?? blocksToDoc(note.blocks);
    const content = [...(doc.content ?? [])];
    const last = content[content.length - 1];
    if (last && last.type === "paragraph" && !last.content) content.pop();
    return this.setDoc(id, { ...doc, content: [...content, ...nodes] });
  }

  /** Undo: fields put back as they were just before a change. */
  async putBack(id: string, fields: Record<string, unknown>): Promise<boolean> {
    if (!await this.getNote(id)) return false;
    if (await this.store.update(this.ownerId, id, fields as ItemData) === false) return false;
    this.onEvent({ type: "entity.updated", entityType: ENTITY_NOTE, entityId: id });
    return true;
  }

  // SAID TO A NOTE (26 December 2026: "add eggs to my grocery list"). Each line goes on the end: the next item when the note ends in a list,
  // the next paragraph when it does not. `list`: a note with nothing in it yet starts as a checklist.
  async addLines(id: string, lines: string[], list = false): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const { blocksToDoc } = await import("./docModel");
    const doc = note.doc ?? blocksToDoc(note.blocks), content = [...(doc.content ?? [])];
    while (content.length && content[content.length - 1]!.type === "paragraph" && !content[content.length - 1]!.content) content.pop();
    const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
    const last = content[content.length - 1], ends = last && ["taskList", "bulletList", "orderedList"].includes(last.type ?? "") ? last : null;
    const item = (kind: string, text: string) => kind === "taskList" ? { type: "taskItem", attrs: { checked: false, taskId: null }, content: [para(text)] } : { type: "listItem", content: [para(text)] };
    if (ends) content[content.length - 1] = { ...ends, content: [...(ends.content ?? []), ...lines.map((l) => item(ends.type!, l))] };
    else if (list && !content.length) content.push({ type: "taskList", content: lines.map((l) => item("taskList", l)) });
    else content.push(...lines.map(para));
    return this.setDoc(id, { ...doc, content });
  }

  /** Those lines off the end again, for Undo: the last ones that say exactly that, and nothing else he has written since. False when they are gone. */
  async cutLines(id: string, lines: string[]): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note?.doc) return false;
    const { nodePlainText } = await import("./docModel");
    let content = [...(note.doc.content ?? [])], cut = 0;
    for (const line of [...lines].reverse()) {
      for (let i = content.length - 1; i >= 0; i--) {
        const node = content[i]!, inside = ["taskList", "bulletList", "orderedList"].includes(node.type ?? "") ? node.content ?? [] : null;
        const at = inside ? inside.map((n) => nodePlainText(n).trim()).lastIndexOf(line.trim()) : nodePlainText(node).trim() === line.trim() ? 0 : -1;
        if (at < 0) continue;
        const left = inside ? inside.filter((_, k) => k !== at) : [];
        content = left.length ? content.map((n, k) => (k === i ? { ...node, content: left } : n)) : content.filter((_, k) => k !== i);
        cut++;
        break;
      }
    }
    return cut > 0 && this.setDoc(id, { ...note.doc, content: content.length ? content : [{ type: "paragraph" }] });
  }

  /** One line of a list checked off, or back on, by what it says (the chat's "cross milk off the grocery list"). A plain bulleted line has no
   *  box to check, so checking it off takes the line out and `done: false` puts one back on the end. False when no line says that. */
  async tickLine(id: string, line: string, done: boolean): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const { blocksToDoc, nodePlainText } = await import("./docModel");
    const doc = note.doc ?? blocksToDoc(note.blocks), said = line.trim().toLowerCase();
    let hit = false;
    const walk = (nodes: import("@tiptap/core").JSONContent[]): import("@tiptap/core").JSONContent[] => nodes.flatMap((n) => {
      if (hit) return [n];
      if (n.type === "taskItem" && nodePlainText(n).trim().toLowerCase() === said && !!n.attrs?.checked !== done) { hit = true; return [{ ...n, attrs: { ...n.attrs, checked: done } }]; }
      if (done && n.type === "listItem" && nodePlainText(n).trim().toLowerCase() === said) { hit = true; return []; }
      return n.content ? [{ ...n, content: walk(n.content) }] : [n];
    }).filter((n) => !["bulletList", "orderedList", "taskList"].includes(n.type ?? "") || !!n.content?.length);
    const content = walk(doc.content ?? []);
    if (hit) return this.setDoc(id, { ...doc, content: content.length ? content : [{ type: "paragraph" }] });
    return done ? false : this.addLines(id, [line]);
  }

  /** One line of the note said another way, where it stands: what is bold or linked in the rest of it stays so. Nothing in `to` takes the line out, and
   *  nothing in `line` puts `to` in under the line that reads `after`, or at the top. False when no line reads that way any more. */
  async rewordLine(id: string, line: string, to: string, after?: string): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const { blocksToDoc, putLine, rewordLine } = await import("./docModel");
    const doc = note.doc ?? blocksToDoc(note.blocks), next = line ? rewordLine(doc, line, to) : putLine(doc, to, after);
    return !!next && this.setDoc(id, next);
  }

  async moveBlock(id: string, from: number, to: number): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const blocks = note.blocks.slice();
    if (from < 0 || from >= blocks.length || to < 0 || to >= blocks.length) return false;
    const [moved] = blocks.splice(from, 1);
    blocks.splice(to, 0, moved!);
    await this.store.update(this.ownerId, id, { blocks } as unknown as ItemData);
    return true;
  }

  async deleteBlock(id: string, blockId: string): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const idx = note.blocks.findIndex((b) => b.id === blockId);
    if (idx < 0) return false;
    const blocks = note.blocks.slice();
    blocks.splice(idx, 1);
    await this.store.update(this.ownerId, id, { blocks } as unknown as ItemData);
    return true;
  }

  async applyTemplate(id: string, key: TemplateKey): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const template = TEMPLATES[key];
    if (!template) return false;
    const blocks: Block[] = template.map((b) => ({ id: genId("b"), ...JSON.parse(JSON.stringify(b)) }));
    // The dated pieces a static template can't carry: a meeting opens with
    // its date and attendee line; a journal opens with today's first entry.
    const today = shortDateFromMs(Date.now());
    if (key === "meeting") blocks.unshift({ id: genId("b"), type: "meta", text: today + " · Attendees" });
    if (key === "journal") blocks.push({ id: genId("b"), type: "heading", text: today }, { id: genId("b"), type: "text", text: "" });
    await this.store.update(this.ownerId, id, { blocks } as unknown as ItemData);
    return true;
  }

  // A NOTE FOR THIS MEETING, ALREADY LINKED (UP-CORE-08, 2026-09-05).
  //
  // Walking into the 2 PM with a page titled and linked is the whole ask.
  // Everything this needs already existed and had never been put together:
  // the meeting template (Agenda, Decisions, Action Items), createNote, and
  // addConnection(kind "event"), whose reverse lookup notesLinkedTo is read
  // for tasks, projects and people and was never once read for an event.
  //
  // The connection LABEL carries the occurrence date, not just the title, so
  // a weekly stand-up has one note per week rather than every occurrence
  // pointing at the first one's page. The connection's targetId is still the
  // series id, because that is what the row can look up.
  //
  // The provenance stamp is "event", so the note's own head line says "From
  // your calendar" and opens the meeting it belongs to.
  async createForEvent(event: { id: string; title: string; date: string; category?: string }): Promise<string | null> {
    const title = event.title.trim();
    if (!title || !event.date) return null;
    // THE DATE IS NOT IN THE TITLE (§AK, 2026-09-21). It used to be baked
    // in -- "Meeting Notes · Sep 17" -- and then the row's own meta line
    // printed the date again under it, so one note said its date twice, the
    // second time in grey. The meta line is where a date lives; the title
    // is the meeting's name. Two notes for a weekly meeting still read apart,
    // because the meta line is what tells them apart.
    const id = await this.createNote(
      title,
      event.category ?? "",
      [],
      madeBy("event", event.id),
    );
    if (!id) return null;
    await this.applyTemplate(id, "meeting");
    await this.addConnection(id, "event", `${title} · ${event.date}`, event.id);
    return id;
  }

  // Which of these events have a note already, in ONE pass over the notes
  // list. The row needs a yes or no per event and a read per row would be a
  // list scan per row.
  async eventsWithNotes(eventIds: string[]): Promise<Set<string>> {
    const want = new Set(eventIds.filter(Boolean));
    if (want.size === 0) return new Set();
    const items = await this.store.listForUser(this.ownerId, ENTITY_NOTE);
    const out = new Set<string>();
    for (const it of items) {
      const d = it.data as unknown as NoteData;
      for (const c of d.connections ?? []) {
        if (c.kind === "event" && c.targetId && want.has(c.targetId)) out.add(c.targetId);
      }
    }
    return out;
  }

  async addConnection(
    id: string,
    kind: string,
    label: string,
    targetId?: string,
  ): Promise<string | null> {
    const note = await this.getNote(id);
    if (!note) return null;
    const conn: Connection = { id: genId("c"), kind, label };
    if (targetId) conn.targetId = targetId;
    const connections = [...note.connections, conn];
    await this.store.update(this.ownerId, id, { connections } as unknown as ItemData);
    return conn.id;
  }

  async removeConnection(id: string, connId: string): Promise<boolean> {
    const note = await this.getNote(id);
    if (!note) return false;
    const idx = note.connections.findIndex((c) => c.id === connId);
    if (idx < 0) return false;
    const connections = note.connections.slice();
    connections.splice(idx, 1);
    await this.store.update(this.ownerId, id, { connections } as unknown as ItemData);
    return true;
  }

  // Each checklist item becomes a task item, linked one-way to the note and
  // inheriting the note's category. Tasks are independent items, so they
  // survive note deletion.
  //
  // Idempotent: items that already have a taskId are skipped (running it twice
  // no longer duplicates every task), blanks are skipped, and each created
  // task's id is stored back on the item so the two stay in sync.
  //
  // B4 (2026-09-04): the Create Tasks screen previews exactly ONE checklist
  // (the note's first) filtered to undone items, and its copy promises
  // "Completed ones skipped." This used to walk every checklist block and
  // skip only blanks and already-linked items, so a done item, or a second
  // checklist the preview never showed, silently produced tasks the button's
  // own count didn't account for. Now it operates over the same first
  // checklist, the same way, so what gets created is what was shown.
  //
  // S6-Q38 (2026-09-05): "a task made from a checklist is not connected to
  // its note." fromNote made the link one-way -- the task's provenance named
  // the note, but the note's own Connections list, and the reverse lookup
  // (notesLinkedTo) that feeds the task sheet's Linked Notes section, both
  // read only note.connections, which this never wrote to. Each created task
  // now gets a real connection back on the note, so both of the app's
  // existing "find the other end" screens light up rather than staying blind
  // to a link that in fact exists.
  /** `only`: the lines he chose, each used once, so two lines with the same words are two choices (M068). Absent takes every line. */
  async tasksFromChecklist(id: string, only?: string[]): Promise<string[]> {
    const left = only?.map((t) => t.trim());
    const note = await this.getNote(id);
    if (!note) return [];
    const block = note.blocks.find((b) => b.type === "checklist" && !!b.items);
    if (!block || block.type !== "checklist" || !block.items) return [];
    const made: string[] = [];
    const items = this.normalizeItems(block.items);
    let changed = false;
    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      if (!it.text.trim() || it.taskId || it.done) continue;
      if (left) { const at = left.indexOf(it.text.trim()); if (at < 0) continue; left.splice(at, 1); }
      const data: TaskData = { text: it.text, fromNote: id, category: note.category, done: it.done, source: madeBy("note", id) };
      const tid = await this.store.create(this.ownerId, ENTITY_TASK, data as unknown as ItemData);
      await this.addConnection(id, "task", it.text, tid);
      items[i] = { ...it, taskId: tid };
      changed = true;
      made.push(tid);
    }
    if (changed) await this.editBlock(id, block.id, { items });
    return made;
  }

  // ONE LINE, ONE TASK (UP-CORE-16, 2026-09-05).
  //
  // Meeting notes produce action items one at a time, and the only way to
  // get one out was the bulk Create Tasks screen three taps away, which
  // makes tasks out of the WHOLE list. So the line that is actually an
  // action stayed in the note. This is tasksFromChecklist's body for a
  // single item, deliberately sharing every one of its rules: the same
  // fromNote and "From a note" provenance, the same connection written back
  // on the note so both directions of the link light up (S6-Q38), the same
  // taskId stored on the item so the two stay in sync, and the same refusal
  // to promote a blank line or one that is already linked.
  //
  // Returns the new task's id, or null when there was nothing to promote,
  // so the caller can offer an Undo only when something happened.
  async taskFromChecklistItem(noteId: string, blockId: string, index: number): Promise<string | null> {
    const note = await this.getNote(noteId);
    if (!note) return null;
    const block = note.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== "checklist" || !block.items) return null;
    const items = this.normalizeItems(block.items);
    const it = items[index];
    if (!it || !it.text.trim() || it.taskId) return null;
    const data: TaskData = { text: it.text, fromNote: noteId, category: note.category, done: it.done, source: madeBy("note", noteId) };
    const tid = await this.store.create(this.ownerId, ENTITY_TASK, data as unknown as ItemData);
    await this.addConnection(noteId, "task", it.text, tid);
    items[index] = { ...it, taskId: tid };
    await this.editBlock(noteId, blockId, { items });
    return tid;
  }

  // The other half of the Undo: the task itself is deleted by the caller
  // (TasksService owns tasks), and this takes the line back to unlinked and
  // drops the connection the promotion added, so the note is exactly as it
  // was rather than carrying a chip pointing at a deleted task.
  async unlinkChecklistItem(noteId: string, blockId: string, index: number): Promise<boolean> {
    const note = await this.getNote(noteId);
    if (!note) return false;
    const block = note.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== "checklist" || !block.items) return false;
    const items = this.normalizeItems(block.items);
    const it = items[index];
    if (!it?.taskId) return false;
    const conn = (note.connections ?? []).find((c) => c.kind === "task" && c.targetId === it.taskId);
    if (conn) await this.removeConnection(noteId, conn.id);
    const { taskId: _gone, ...rest } = it;
    void _gone;
    items[index] = rest;
    await this.editBlock(noteId, blockId, { items });
    return true;
  }

  // Pull linked-task completion states back into the note's checklist, so a
  // task checked off in Tasks shows checked here too. Writes only on drift.
  async reconcileChecklistTasks(id: string): Promise<void> {
    const note = await this.getNote(id);
    if (!note) return;
    const tasks = await this.listTasks();
    const doneById = new Map(tasks.map((t) => [t.id, !!(t.data as unknown as TaskData).done]));
    // The document first (the writing system): a checked line there is the
    // truth, and its projection follows in the same write.
    if (note.doc) {
      let doc = note.doc;
      for (const l of linkedTasksIn(doc)) {
        const taskDone = doneById.get(l.taskId);
        if (taskDone !== undefined && taskDone !== l.checked) doc = setTaskDone(doc, l.taskId, taskDone);
      }
      if (doc !== note.doc) await this.store.update(this.ownerId, id, { doc, blocks: docToBlocks(doc, note.blocks) } as unknown as ItemData);
      return;
    }
    for (const block of note.blocks) {
      if (block.type !== "checklist" || !block.items) continue;
      const items = this.normalizeItems(block.items);
      let changed = false;
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        if (!it.taskId || !doneById.has(it.taskId)) continue;
        const taskDone = doneById.get(it.taskId)!;
        if (it.done !== taskDone) { items[i] = { ...it, done: taskDone }; changed = true; }
      }
      if (changed) await this.editBlock(id, block.id, { items });
    }
  }

  private normalizeItems(items: Block["items"]): ChecklistItem[] {
    return (items ?? []).map((it) => (typeof it === "string" ? { text: it, done: false } : it));
  }

  async toggleChecklistItem(noteId: string, blockId: string, index: number): Promise<boolean> {
    const note = await this.getNote(noteId);
    if (!note) return false;
    const block = note.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== "checklist") return false;
    const items = this.normalizeItems(block.items);
    if (index < 0 || index >= items.length) return false;
    const next = !items[index]!.done;
    items[index] = { ...items[index]!, done: next };
    const ok = await this.editBlock(noteId, blockId, { items });
    // Keep the linked task (if this item was promoted) in the same state.
    const taskId = items[index]!.taskId;
    if (ok && taskId) {
      try { await this.store.update(this.ownerId, taskId, { done: next } as unknown as ItemData); }
      catch { /* the task may have been deleted; the note toggle still stands */ }
    }
    return ok;
  }

  async setChecklistItemText(noteId: string, blockId: string, index: number, text: string): Promise<boolean> {
    const note = await this.getNote(noteId);
    if (!note) return false;
    const block = note.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== "checklist") return false;
    const items = this.normalizeItems(block.items);
    if (index < 0 || index >= items.length) return false;
    items[index] = { ...items[index]!, text };
    return this.editBlock(noteId, blockId, { items });
  }

  // Append a blank checklist item (the editor focuses it for typing). Returns
  // the new item's index so the caller can focus it.
  async addChecklistItem(noteId: string, blockId: string): Promise<number | null> {
    const note = await this.getNote(noteId);
    if (!note) return null;
    const block = note.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== "checklist") return null;
    const items = this.normalizeItems(block.items);
    items.push({ text: "", done: false });
    const ok = await this.editBlock(noteId, blockId, { items });
    return ok ? items.length - 1 : null;
  }

  // Remove a checklist item (used when an item is left blank on blur, so no
  // orphaned empty checkboxes remain).
  async deleteChecklistItem(noteId: string, blockId: string, index: number): Promise<boolean> {
    const note = await this.getNote(noteId);
    if (!note) return false;
    const block = note.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== "checklist") return false;
    const items = this.normalizeItems(block.items);
    if (index < 0 || index >= items.length) return false;
    items.splice(index, 1);
    return this.editBlock(noteId, blockId, { items });
  }

  async deleteNote(id: string): Promise<void> {
    await this.store.delete(this.ownerId, id);
    this.onEvent({ type: "entity.deleted", entityType: ENTITY_NOTE, entityId: id });
  }

  // Recreate a just-deleted note whole: blocks, connections, everything. This
  // exists so note deletion can use the app's one convention for destructive
  // actions, delete-then-Undo-toast (tasks set it), instead of the
  // window.confirm dialog it had (audit 2026-08-07).
  //
  // HMN-F-15 (2026-09-05): under its OLD id when the caller has it. The note
  // used to come back under a new one, so the tasks made from its checklist
  // (fromNote) and the Where You Were spot on Today still pointed at an id
  // that opened nothing. The row is gone by the time Undo is tappable, so
  // the id is free to take again.
  async restoreNote(data: NoteData, id?: string): Promise<string | null> {
    const newId = await this.store.create(this.ownerId, ENTITY_NOTE, data as unknown as ItemData, id);
    this.onEvent({ type: "entity.created", entityType: ENTITY_NOTE, entityId: newId });
    return newId;
  }

  /** Every note that is not in Recently Deleted; the whole list when asked. */
  async listNotes(opts: { includeDeleted?: boolean } = {}) {
    const items = await this.store.listForUser(this.ownerId, ENTITY_NOTE);
    return opts.includeDeleted ? items : items.filter((it) => !(it.data as unknown as NoteData).deletedAt);
  }

  /**
   * The demo seed's one door to "edited when". The library's second line
   * reads each note's server time as its last edit; the in-memory store
   * hands out a bare counter, so the seed stamps its notes with real epoch
   * millis (oldest first: the store's clock only moves forward). Production
   * never calls this, and its server would ignore the stamp anyway: the
   * live adapter owns time (updated_at) and drops the argument.
   */
  async stampEdited(id: string, epochMs: number): Promise<void> {
    await this.store.update(this.ownerId, id, {}, epochMs);
  }

  // Reverse lookup: every note whose connections point at the given entity id.
  // Returns light summaries so callers (project/task/person screens) can show a
  // "Linked Notes" section without loading full note bodies.
  // C-18 (Astra, 2026-09-12): pin, archive, tag. Flags on the note, nothing
  // moves; the list reads them.
  async setPinned(id: string, pinned: boolean): Promise<void> {
    await this.store.update(this.ownerId, id, { pinned } as unknown as ItemData);
  }
  async setArchived(id: string, archived: boolean): Promise<void> {
    await this.store.update(this.ownerId, id, { archived } as unknown as ItemData);
  }
  async setTags(id: string, tags: string[]): Promise<void> {
    const clean = [...new Set(tags.map((t) => t.trim().replace(/^#/, "")).filter(Boolean))];
    await this.store.update(this.ownerId, id, { tags: clean } as unknown as ItemData);
  }
  // C-20: the last pass's candidates, and a tap that used one.
  async setFound(id: string, found: FoundCandidate[]): Promise<void> {
    await this.store.update(this.ownerId, id, { found } as unknown as ItemData);
  }
  async markFoundAdded(id: string, index: number, added = true): Promise<void> {
    const note = await this.getNote(id);
    if (!note) return;
    const found = (note.found ?? []).map((c, i) => (i === index ? { ...c, added } : c));
    await this.store.update(this.ownerId, id, { found } as unknown as ItemData);
  }

  // C-19: the notes that share a person, project or goal connection with
  // this one, most shared first. Archived notes and the note itself never
  // appear. No embeddings, no AI: a shared link is the whole signal.
  async relatedNotes(id: string): Promise<{ id: string; title: string; category: string; shared: number }[]> {
    const me = await this.getNote(id);
    if (!me) return [];
    const mine = new Set((me.connections ?? []).filter((c) => (c.kind === "person" || c.kind === "project" || c.kind === "goal") && c.targetId).map((c) => c.kind + ":" + c.targetId));
    if (mine.size === 0) return [];
    const items = await this.store.listForUser(this.ownerId, ENTITY_NOTE);
    const out: { id: string; title: string; category: string; shared: number }[] = [];
    for (const it of items) {
      if (it.id === id) continue;
      const d = it.data as unknown as NoteData;
      if (d.archived || d.deletedAt) continue;
      const shared = (d.connections ?? []).filter((c) => c.targetId && mine.has(c.kind + ":" + c.targetId)).length;
      if (shared > 0) out.push({ id: it.id, title: displayTitle(d), category: d.category || "", shared });
    }
    return out.sort((a, b) => b.shared - a.shared || a.title.localeCompare(b.title));
  }

  async notesLinkedTo(targetId: string): Promise<{ id: string; title: string; category: string }[]> {
    if (!targetId) return [];
    const items = await this.store.listForUser(this.ownerId, ENTITY_NOTE);
    const out: { id: string; title: string; category: string }[] = [];
    for (const it of items) {
      // connections membership is a JSONB predicate the DB query does not
      // express; that filtering stays in memory by design.
      const d = it.data as unknown as NoteData;
      if (d.deletedAt) continue;
      if (Array.isArray(d.connections) && d.connections.some((c) => c.targetId === targetId)) {
        out.push({ id: it.id, title: displayTitle(d), category: d.category || "" });
      }
    }
    return out;
  }

  async listTasks() {
    return this.store.listForUser(this.ownerId, ENTITY_TASK);
  }

  // UP-MIND-23 class (2026-09-07): brain/related.ts has taken a `notes` list
  // shaped like this since the day it shipped (title + connections, the same
  // shape decisions.list() already returns for its own kind), so a scoped AI
  // context could say "Note: <title>" the same way it says "Already decided:
  // <x>". Nothing ever called it: useAIContext.ts passed a hardcoded []
  // instead, so a note connected to the person or project being written
  // about never once reached the prompt. Connection.kind/targetId are
  // renamed here to relatedLines' type/id - the two modules picked different
  // words for the same idea before either could see the other's shape.
  async list(): Promise<{ title: string; category?: string; connections?: { type: string; id: string }[] }[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_NOTE);
    return items.filter((it) => !(it.data as unknown as NoteData).deletedAt).map((it) => {
      const d = it.data as unknown as NoteData;
      return {
        title: displayTitle(d),
        ...(d.category ? { category: d.category } : {}),
        connections: (d.connections ?? [])
          .filter((c) => !!c.targetId)
          .map((c) => ({ type: c.kind, id: c.targetId! })),
      };
    });
  }

  // offline controls pass through to the engine store
  goOffline() {
    this.store.goOffline();
  }
  reconnect() {
    return this.store.reconnect();
  }
  queueLen() {
    return this.store.queueLen();
  }
}
