// @vitest-environment jsdom
// NO LOST WORDS (Dave, 24 December 2026). A save the server refuses gives him back what he said, the picture with it, and says so once. It used to say it
// twice, one notice over the other, and the first told him to check a connection that was fine.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider } from "../data/NotesProvider";
import ToastHost from "../shared/ToastHost";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { forgetSaying } from "../box/saying";
import { keepFile } from "../box/keep";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
class Picky extends InMemoryAdapter {
  refuse = true; made: string[] = []; asked: string[] = []; gate: Promise<void> | null = null;
  override async create(...a: Parameters<InMemoryAdapter["create"]>) {
    if (!/chat/.test(a[1])) return super.create(...a);
    this.asked.push(a[3] ?? "");
    await this.gate;
    if (this.refuse) throw Object.assign(new Error("row-level security"), { code: "42501" });
    this.made.push(a[3] ?? "");
    return super.create(...a);
  }
}
let net: Picky;
const start = () => { net = new Picky(); return render(<NotesProvider userId="refused" store={new Store(net)}><ChatFlow /><ToastHost /></NotesProvider>); };
const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const type = (v: string) => fireEvent.change(box(), { target: { value: v } });
const send = () => act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });

beforeEach(() => { localStorage.clear(); forgetSaying(); });
afterEach(cleanup);

describe("a save that is refused", () => {
  it("puts his words back in the box, with one notice and no other", async () => {
    start();
    type("Move practice to six");
    await send();
    await waitFor(() => expect(box()).toHaveValue("Move practice to six"));
    expect(screen.getByRole("alert")).toHaveTextContent("Not Sent · Your Words Are in the Box");
    expect(document.body.textContent).not.toContain("Couldn't Save");
    expect(document.body.textContent).not.toContain("Check Your Connection");
  });

  it("one he sent in place of an earlier line comes back as that, and takes its place when it goes", async () => {
    start(); net.refuse = false;
    type("buy tape"); await send();
    await screen.findByText(/^Saved: Buy Tape/i);
    await act(async () => { fireEvent.click(document.querySelector(".chat-row-user [aria-label^='More Actions']")!); });
    await act(async () => { fireEvent.click(await screen.findByText("More")); });
    await act(async () => { fireEvent.click(await screen.findByText("Edit and Resend")); });
    net.refuse = true;
    type("buy rope"); await send();
    await waitFor(() => expect(box()).toHaveValue("buy rope"));
    // Nothing of the first was touched, and the box still says what this one stands for.
    expect(screen.getByText("In Place of: buy tape")).toBeInTheDocument();
    expect(screen.getByText(/^Saved: Buy Tape/i)).toBeInTheDocument();
    net.refuse = false; await send();
    await screen.findByText(/^Saved: Buy Rope/i);
    await waitFor(() => expect(document.body.textContent).not.toMatch(/tape/i));
  });

  it("gives the picture back with the words", async () => {
    start();
    await act(async () => { fireEvent.change(document.querySelector("input[type=file]")!, { target: { files: [new File([new Uint8Array([1])], "Van.png", { type: "image/png" })] } }); });
    type("Whose van is this?");
    await send();
    await waitFor(() => expect(box()).toHaveValue("Whose van is this?"));
    expect(screen.getByRole("button", { name: "Remove Van.png" })).toBeInTheDocument();
  });

  it("newer words in the box stand, and the first line waits in the thread; Try Again saves it once", async () => {
    start();
    let answer!: () => void;
    net.gate = new Promise((done) => { answer = done; });
    type("First thing");
    await send();
    type("Second thing");
    await act(async () => { answer(); });
    await screen.findByText("Not Sent");
    expect(box()).toHaveValue("Second thing");
    net.refuse = false; net.gate = null;
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Try Again" })); });
    await waitFor(() => expect(screen.queryByText("Not Sent")).toBeNull());
    expect(box()).toHaveValue("Second thing");
    expect(new Set(net.made).size).toBe(net.made.length);
  });
});

describe("the app closed on a save", () => {
  // It is said again as it was, so it is one line and it gets its answer (26 December 2026: "his words never lost on a failed send"). It used to be saved and
  // left with nothing under it. He asked something about the picture, so with no AI to look at it the question is held until there is one, with the picture on its
  // line: it was put away in a note, and what he asked was never answered (the same order: "it never dead-ends").
  it("a line with a picture is saved under its own id and held for its answer: never handed back to be sent, and never saved or filed twice", async () => {
    const id = "11111111-1111-4111-8111-111111111111", f = keepFile(new File([new Uint8Array([1])], "Van.png", { type: "image/png" }));
    localStorage.setItem("haigen.saying.v1:chat:refused", JSON.stringify([{ id, text: "Whose van is this?", files: [f], pasted: null, at: Date.now(), state: "saving" }]));
    start();
    net.refuse = false;
    await screen.findByText("Whose van is this?");
    expect(box()).toHaveValue("");
    await screen.findByText(/^Holding this · It goes through by itself when the AI is on/);
    await waitFor(() => expect(localStorage.getItem("haigen.owed.v1:chat:refused")).toBeNull());
    const rows = (await net.listForUser("refused", "chat_message")).filter((r) => r.data.role === "user");
    expect(rows.map((r) => r.id)).toEqual([id]);
    expect(rows[0]!.data.files).toEqual([expect.objectContaining({ name: "Van.png", path: expect.stringContaining(id) })]);
    expect((await net.listForUser("refused", "note")).filter((n) => JSON.stringify(n.data).includes("Van.png"))).toHaveLength(0);
    expect(localStorage.getItem("haigen.saying.v1:chat:refused")).toBeNull();
  });

  it("a line that came back and is sent as it was keeps its id: if the first save had landed after all, it is still one line", async () => {
    start();
    type("Move practice to six");
    await send();
    await waitFor(() => expect(box()).toHaveValue("Move practice to six"));
    const first = net.asked.at(-1);
    net.refuse = false;
    await send();
    await waitFor(() => expect(net.made).toContain(first));
  });
});
