// @vitest-environment jsdom
// EDIT AND RESEND, AND TRY AGAIN, AS THEY LOOK (2 January 2027; inPlaceOf.ts). A line he changes takes the place of the first one: the strip over the box says so, the first
// line and what was said to it leave, and its words wait in the Trash. Another try takes the place of the first answer once there is a second, and never before.
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { answers, open, s, say, script, tap, wait, me, aiIs } from "./battery.test.kit";
import { ChatService } from "./ChatService";
import { insteadOf } from "./inPlaceOf";

const lines = () => [...document.querySelectorAll<HTMLElement>(".chat-row")].map((r) => `${r.classList.contains("chat-row-user") ? "you" : "app"}: ${(r.querySelector(".chat-text") ?? r).textContent!.replace(/\s+/g, " ").trim()}`);
const strip = () => document.querySelector("[data-changing]")?.textContent ?? null;
const box = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const change = async (of: RegExp) => {
  const row = [...document.querySelectorAll<HTMLElement>(".chat-row-user")].filter((r) => of.test(r.querySelector("[data-user-text]")?.textContent ?? "")).at(-1)!;
  await act(async () => { fireEvent.click(row.querySelector("[aria-label^='More Actions']")!); });
  await act(async () => { fireEvent.click(await screen.findByText("More")); });
  await act(async () => { fireEvent.click(await screen.findByText("Edit and Resend")); });
};
const send = async (text: string) => { fireEvent.change(box(), { target: { value: text } }); await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); }); await wait(700); };
/** What waits in his Trash on this phone (data/trash.ts keeps it here until the account has it). */
const inTrash = (): string => Object.keys(localStorage).filter((k) => k.startsWith("jarvis.trash.v1")).map((k) => localStorage.getItem(k)).join("");

describe("a line he changed and sent again", () => {
  it("says what it stands in for, and takes its place whole", async () => {
    await open("off", { seed: false });
    await say("remind me to call Kim tomorrow at 9am");
    await change(/call Kim/);
    expect(box().value).toBe("remind me to call Kim tomorrow at 9am");
    expect(strip()).toBe("In Place of: remind me to call Kim tomorrow at 9am");
    await send("remind me to call Kim tomorrow at 10am");
    expect(strip()).toBeNull();
    expect(lines().filter((l) => l.startsWith("you"))).toEqual(["you: remind me to call Kim tomorrow at 10am"]);
    expect(document.body.textContent).not.toMatch(/9:00 AM|Undone/);
    expect(await s.tasks.listTasks()).toHaveLength(1);
    // What he said first is not gone for good.
    expect(inTrash()).toContain("call Kim tomorrow at 9am");
  });
  it("Keep Both is one tap, and then it is a line like any other", async () => {
    await open("off", { seed: false });
    await say("buy tape");
    await change(/buy tape/);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Keep Both" })); });
    expect(strip()).toBeNull();
    expect(box().value).toBe("buy tape");
    await send("buy rope");
    expect(lines().filter((l) => l.startsWith("you"))).toEqual(["you: buy tape", "you: buy rope"]);
  });
  it("is kept with the draft, so an app closed halfway still knows", async () => {
    await open("off", { seed: false });
    await say("buy tape");
    await change(/buy tape/);
    const key = Object.keys(localStorage).find((k) => k.startsWith("haigen.instead.v1:"))!;
    expect(insteadOf(key.slice("haigen.instead.v1:".length))?.text).toBe("buy tape");
    // By account: the key has whose it is.
    expect(key).toContain(me());
  });
  it("a first line the server will not let go of stays, said to be undone, and the new one is done all the same", async () => {
    await open("off", { seed: false });
    await say("buy tape");
    const store = s.store!, real = store.delete.bind(store);
    const no = vi.spyOn(store, "delete").mockImplementation(async (owner, id) => {
      if ((await store.read(owner, id))?.entityType === "chat_message") throw new Error("refused");
      return real(owner, id);
    });
    await change(/buy tape/);
    await send("buy rope");
    expect((await s.tasks.listTasks()).map((t) => t.data.text)).toEqual(["Buy Rope"]);
    expect(lines().filter((l) => l.startsWith("you"))).toEqual(["you: buy tape", "you: buy rope"]);
    expect(document.body.textContent).toContain("Undone");
    expect(document.body.textContent).not.toMatch(/Holding this/);
    no.mockRestore();
  });
  it("where nobody can read the new line yet, what the first one did stands until somebody can", async () => {
    await open("off", { seed: false });
    await say("buy tape");
    await change(/buy tape/);
    await send("whatever you think we need for the thing with the parents, sort it out between you");
    await waitFor(() => expect(document.body.textContent).toMatch(/Holding this/));
    expect((await s.tasks.listTasks()).map((t) => t.data.text)).toEqual(["Buy Tape"]);
    expect(lines().some((l) => l === "you: buy tape")).toBe(true);
  });
});

describe("what goes with a changed line", () => {
  const WHOSE = "whose van is this";
  /** A line of his with a picture that is up already, answered by the AI. */
  const withPicture = async () => {
    await open("on", { seed: false });
    const chat = new ChatService(s.store!, me());
    await act(async () => { await chat.append({ role: "user", text: WHOSE, files: [{ name: "Van.png", mime: "image/png", path: `${me()}/first/Van.png` }], star: new Date().toISOString() }, "first"); await chat.append({ role: "jarvis", text: "A white van.", provenance: { kind: "ai" } }); });
    await screen.findByText("A white van.");
  };
  it("the picture, and his star; and the first line waits in the Trash without it, so nothing ever takes the picture away", async () => {
    await withPicture();
    await change(/whose van/);
    script(answers("It says Diaz Plumbing."));
    await send("what does the side of the van say");
    const now = (await new ChatService(s.store!, me()).list()).filter((m) => m.data.role === "user");
    expect(now.map((m) => m.data.text)).toEqual(["what does the side of the van say"]);
    expect(now[0]!.data).toMatchObject({ star: expect.any(String), files: [{ name: "Van.png", path: `${me()}/first/Van.png`, of: "first" }] });
    expect(now[0]!.data.instead).toBeUndefined();
    expect(inTrash()).toContain(WHOSE);
    expect(inTrash()).not.toContain("Van.png");
    expect(lines().at(-1)).toBe("app: It says Diaz Plumbing.");
  });
  it("and a line from another day is only a start for a new one", async () => {
    await open("off", { seed: false, main: true });
    const chat = new ChatService(s.store!, me()), old = new Date(Date.now() - 3 * 86_400_000).toISOString();
    await act(async () => { await s.store!.create(me(), "chat_message", { role: "user", text: "buy tape", ts: old } as never, "old"); await chat.append({ role: "jarvis", text: "Morning.", provenance: { kind: "records" } }); });
    await act(async () => { fireEvent.click(await screen.findByRole("button", { name: "Earlier Conversation" })); });
    await change(/buy tape/);
    expect(box().value).toBe("buy tape");
    expect(strip()).toBeNull();
  });
});

describe("another try at an answer", () => {
  const ASK = "what would you cook for eleven hungry kids";
  it("takes the place of the first one", async () => {
    await open("on", { seed: false });
    script(answers("Pasta, and plenty of it."));
    await say(ASK);
    script(answers("Chili and rice."));
    await tap(/^Try Again/); await wait(400);
    expect(lines()).toEqual([`you: ${ASK}`, "app: Chili and rice."]);
  });
  it("and when no second comes, the first is the answer still", async () => {
    await open("on", { seed: false });
    script(answers("Pasta, and plenty of it."));
    await say(ASK);
    aiIs(false);
    await tap(/^Try Again/); await wait(600);
    expect(lines()).toContain("app: Pasta, and plenty of it.");
  });
});
