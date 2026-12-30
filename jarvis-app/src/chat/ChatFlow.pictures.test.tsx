// @vitest-environment jsdom
// WHAT HE SENDS WITH HIS WORDS, IN THE REAL CONVERSATION (his order, 26 December 2026: "The strongest model tier available for the chat's reasoning, with the
// full thread, pictures and files included in what it reads before answering"). A picture used to be looked at alone, by a call that knew nothing of the
// conversation and could change nothing. Only the model is scripted here; the picture's own shrinking is a stand-in, because this page has no canvas.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { Store } from "@core";
import { aiIs, answers, asked, calls, held, open, s, say, script, sent, smallAsks, tap, tells, thread, thumb, wait, Watched, writes } from "./battery.test.kit";
import { FakeRoom } from "../hub/room.test.kit";

const encode = vi.hoisted(() => vi.fn());
vi.mock("../shared/imageEncode", async (real) => ({ ...(await real<object>()), encodeImageForVision: encode }));
beforeEach(() => { encode.mockReset(); encode.mockResolvedValue({ data: "QUJD", mediaType: "image/jpeg" }); });

const png = (name: string) => new File([new Uint8Array([1, 2])], name, { type: "image/png" });
const pdf = (name: string) => new File([new Uint8Array([37, 80, 68, 70])], name, { type: "application/pdf" });
const attach = async (...files: File[]) => { await act(async () => { fireEvent.change(document.querySelector("input[type=file]")!, { target: { files } }); }); await wait(30); };
/** The blocks of the message he is answered from: what the app says, what he sent, his words. */
const lastSaid = (n = 0) => (sent()[n]![0].filter((m) => m.role === "user" && Array.isArray(m.content) && (m.content as { type: string }[]).some((b) => b.type === "text")).at(-1)!.content) as { type: string; text?: string; source?: object }[];
const his = async (store: Store) => (await held(store, "chat_message")).filter((m) => (m.data as { role?: string }).role === "user").map((m) => m.data as { text: string; files?: { name: string; path?: string }[] });

describe("a question about a picture", () => {
  it("is answered with the picture in front of the model, beside his words, and nothing is written or filed", async () => {
    const store = new Store(new Watched());
    await open("on", { seed: { plain: true }, store });
    script(answers("It says the field is closed on Friday."));
    await attach(png("Sign.png"));
    const said = await say("What does this say?");
    expect(said).toContain("It says the field is closed on Friday.");
    expect(lastSaid().map((b) => b.type)).toEqual(["text", "text", "image", "text"]);
    expect(lastSaid()[1]!.text).toBe("(A picture, \"Sign.png\", sent with this line.)");
    expect(lastSaid().at(-1)!.text).toBe("What does this say?");
    expect(writes()).toEqual([]);
    // It is on his line for every screen of his, and he is offered a place for it.
    await wait(200);
    expect(await his(store)).toEqual([expect.objectContaining({ text: "What does this say?", files: [expect.objectContaining({ name: "Sign.png", path: expect.any(String) })] })]);
    expect(screen.getAllByRole("button", { name: /Notes|Money/ }).length).toBeGreaterThan(0);
  });

  it("the next line is answered with it still there", async () => {
    await open("on", { seed: { plain: true } });
    script(answers("It says the field is closed on Friday."), answers("El campo está cerrado el viernes."));
    await attach(png("Sign.png"));
    await say("What does this say?");
    await wait(200);
    expect(await say("And how would that read in Spanish?")).toContain("El campo");
    const second = lastSaid(1);
    expect(second.map((b) => b.type)).toEqual(["text", "text", "image", "text"]);
    expect(second[1]!.text).toMatch(/^\(A picture, "Sign\.png", which they sent on /);
  });

  it("a document and two pictures all go, each under its own name, in the order he picked them", async () => {
    await open("on", { seed: { plain: true } });
    script(answers("The second one is newer."));
    await attach(png("One.png"), png("Two.png"), pdf("Rules.pdf"));
    await say("Which of these is newer?");
    expect(lastSaid().filter((b) => b.type !== "text").map((b) => b.type)).toEqual(["image", "image", "document"]);
    expect(lastSaid().map((b) => b.text ?? "").join(" ")).toMatch(/One\.png.*Two\.png.*Rules\.pdf/);
  });
});

describe("what he wants done with what is on it", () => {
  const games = Array.from({ length: 14 }, (_, i): [string, Record<string, unknown>] => ["create_event", { title: `Game ${i + 1}`, date: `2027-03-${String(i + 1).padStart(2, "0")}`, start: "18:00", end: "20:00" }]);
  const made = async () => (await s.schedule.listEvents()).filter((e) => /^Game \d/.test(e.data.title)).length;
  it("a season on one sheet is one card with every game on it, one tap saves them all, and one takes them back", async () => {
    await open("on", { seed: { plain: true } });
    script(calls(...games), answers("All 14 games are on a card for you."));
    await attach(png("Season.png"));
    await say("Put these games on my calendar");
    // What a picture says is not his word for it: nothing is written until he has seen it.
    expect(await made()).toBe(0);
    expect(document.querySelectorAll(".ask-card")).toHaveLength(1);
    expect(document.querySelectorAll(".ask-row")).toHaveLength(0);
    for (const n of [1, 7, 14]) expect(thread()).toContain(`Game ${n}`);
    await thumb(); await tap("Approve"); await wait(400);
    expect(await made()).toBe(14);
    await thumb(); await tap(/^Undo/); await wait(400);
    expect(await made()).toBe(0);
  });

  it("a receipt is kept with his receipts, and what it says he spent goes on a card", async () => {
    await open("on", { seed: { plain: true } });
    script(calls(["log_expense", { merchant: "Dugout Grill", amount: 23.5, date: "2026-12-26" }]), answers("Lunch at Dugout Grill is on a card."));
    await attach(png("IMG_4410.png"));
    await say("receipt from lunch");
    await wait(300);
    expect(thread()).toContain("Filed to Money as a receipt");
    expect(lastSaid().some((b) => b.type === "image")).toBe(true);
    expect((await s.tracker.load()).txs).toHaveLength(0);
    expect(thread()).toMatch(/Dugout Grill/);
    await thumb(); await tap(/^(?:Approve|Save)/); await wait(300);
    expect((await s.tracker.load()).txs.map((t) => t.data.amountCents)).toEqual([2350]);
  });

  it("\"save this in my camp note\" goes in that note, without asking the model, and what else he said is still done", async () => {
    await open("on", { seed: { plain: true } });
    await attach(png("Field.png"));
    await say("Save this in my camp ideas note");
    await wait(300);
    expect(asked()).toBe(0);
    expect(thread()).toMatch(/Attached to your note/);
    const notes = await s.notes.listNotes();
    expect(notes).toHaveLength(1);
    expect(JSON.stringify(notes[0]!.data)).toContain("Field.png");
  });
});

describe("something sent with no words", () => {
  const sendIt = async () => { await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); }); await wait(400); };
  it("a receipt is kept with his receipts, and what he spent goes up as a card", async () => {
    await open("on", { seed: { plain: true } });
    tells("money");
    script(calls(["log_expense", { merchant: "Dugout Grill", amount: 23.5, date: "2026-12-26" }]), answers("Lunch at Dugout Grill, $23.50."));
    await attach(png("IMG_4410.png"));
    await sendIt();
    expect(thread()).toMatch(/Filed to Money as a receipt/);
    expect(lastSaid().at(-1)!.text).toBe("Look at this");
    expect(lastSaid().some((b) => b.type === "image")).toBe(true);
    expect(thread()).toMatch(/Dugout Grill/);
    expect((await s.tracker.load()).txs).toHaveLength(0);
  });
  it("a season sent as a PDF opens the page that reads one, and the page is handed the PDF", async () => {
    await open("on", { seed: { plain: true } });
    tells(JSON.stringify({ events: [] }));
    await attach(pdf("Spring 2027 Schedule.pdf"));
    await sendIt();
    expect(thread()).toMatch(/Reading it as a schedule/);
    const [messages, , opts] = smallAsks().at(-1)!;
    expect((messages[0]!.content as { type: string }[]).map((b) => b.type)).toEqual(["text", "document", "text"]);
    expect(opts.tier).toBe("chat");
  });
  it("anything else is kept in a note, as it always was", async () => {
    await open("on", { seed: { plain: true } });
    tells("note");
    await attach(png("Van.png"));
    await sendIt();
    expect(thread()).toMatch(/Attached to a new note/);
    expect(sent()).toHaveLength(0);
  });
});

describe("with the AI off", () => {
  it("one that asks for something goes to his team with the picture, and none of it is filed away", async () => {
    const room = new FakeRoom();
    await open("off", { seed: { plain: true }, room, main: true });
    await attach(png("Van.png"));
    await say("Find me one of these for less");
    await wait(300);
    await act(async () => { window.dispatchEvent(new Event("online")); }); await wait(150);
    expect(thread()).toMatch(/Handed to your team/);
    expect(room.his).toHaveLength(1);
    expect(room.his[0]!.body).toContain("Van.png");
    expect(writes().filter((w) => /note|file/i.test(w))).toEqual([]);
  });
  it("a schedule waits for the AI: no page opens that could not read it", async () => {
    await open("off", { seed: { plain: true } });
    await attach(pdf("Spring.pdf"));
    expect(await say("Here’s the spring schedule")).toMatch(/^Holding this/);
    expect(thread()).not.toMatch(/Reading it as/);
    expect(asked()).toBe(0);
  });
  it("where he says to keep it, it is kept, and what else he said is done", async () => {
    await open("off", { seed: { plain: true } });
    await attach(png("Field.png"));
    await say("Save this in my camp ideas note and remind me Friday to call the field office");
    await wait(400);
    expect(thread()).toMatch(/Attached to your note/);
    expect(JSON.stringify((await s.notes.listNotes())[0]!.data)).toContain("Field.png");
    const made = (await s.tasks.listTasks()).find((t) => /field office/i.test(t.data.text));
    expect(made?.data.reminder ?? made?.data.due).toBeTruthy();
    expect(thread()).not.toMatch(/Holding this/);
  });
  it("a question waits for it, with its picture, and is answered from the picture when it is back", async () => {
    const store = new Store(new Watched());
    await open("off", { seed: { plain: true }, store });
    await attach(png("Sign.png"));
    expect(await say("What does this say?")).toMatch(/^Holding this · It goes through by itself when the AI is on/);
    await wait(300);
    expect((await his(store))[0]!.files![0]).toMatchObject({ name: "Sign.png", path: expect.any(String) });
    expect(writes().filter((w) => /note|money|file/i.test(w))).toEqual([]);
    aiIs(true);
    script(answers("It says the field is closed on Friday."));
    await tap("Try Now"); await wait(400);
    expect(lastSaid().some((b) => b.type === "image")).toBe(true);
    expect(thread()).toContain("It says the field is closed on Friday.");
    expect(thread()).not.toContain("Holding this");
    // One line of his, answered once.
    expect(await his(store)).toHaveLength(1);
  });

  it("a line that says what it wants by itself is done, and the picture stays with it", async () => {
    const store = new Store(new Watched());
    await open("off", { seed: { plain: true }, store });
    await attach(png("Shelf.png"));
    await say("Add baseballs to my list");
    await wait(300);
    expect((await s.tasks.listTasks()).map((t) => t.data.text)).toContain("Baseballs");
    expect((await his(store))[0]!.files![0]).toMatchObject({ name: "Shelf.png", path: expect.any(String) });
  });
});

describe("one that cannot be opened", () => {
  it("is said to be that, to the model, and is never guessed at", async () => {
    encode.mockRejectedValue(new Error("unreadable image"));
    await open("on", { seed: { plain: true } });
    script(answers("I couldn’t open that picture. Send it once more and I’ll read it."));
    await attach(png("Broken.png"));
    await say("What does this say?");
    expect(lastSaid().some((b) => b.type === "image")).toBe(false);
    expect(lastSaid().map((b) => b.text ?? "").join(" ")).toMatch(/Broken\.png.*could not be opened just now/);
  });
});
