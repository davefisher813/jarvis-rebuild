// @vitest-environment jsdom
// What a review page hands the AI for one file (readWhole.ts). A season sent as a PDF used to end in "Couldn't Open That Image".
import { describe, expect, it, vi } from "vitest";
import { readWhole } from "./readWhole";
import type { AIBlock } from "../ai/AIService";

vi.mock("../shared/imageEncode", () => ({ encodeImageForVision: async () => ({ data: "PICTURE", mediaType: "image/jpeg" }) }));
/** jsdom's File has no text() of its own; every phone's has. */
const words = (text: string, name: string, type: string) => Object.assign(new File([text], name, { type }), { text: async () => text });
const kinds = (content: string | AIBlock[]) => (typeof content === "string" ? ["words"] : content.map((b) => b.type));

describe("a file a review page is to read", () => {
  it("a picture goes as it always did, with a copy of it to show him", async () => {
    const r = await readWhole("Read it", new File([new Uint8Array([1])], "Season.png", { type: "image/png" }));
    expect(kinds(r.message.content)).toEqual(["image", "text"]);
    expect(r.thumb).toBe("data:image/jpeg;base64,PICTURE");
    expect(r.tier).toBeUndefined();
  });
  it("a PDF goes whole, with its name, to the model that reads one", async () => {
    const r = await readWhole("Read it", new File(["%PDF-1.4 x"], "Season.pdf", { type: "application/pdf" }));
    expect(kinds(r.message.content)).toEqual(["text", "document", "text"]);
    expect(JSON.stringify(r.message.content)).toContain("Season.pdf");
    expect(r.tier).toBe("chat");
    expect(r.thumb).toBeUndefined();
  });
  it("a file of words goes as its words, and hands them back", async () => {
    const r = await readWhole("Read it", words("Mar 1, 6:00 PM, Game 1\n", "season.csv", "text/csv"));
    expect(r.message.content).toBe("Read it\n\nCONTENT:\nMar 1, 6:00 PM, Game 1");
    expect(r.words).toBe("Mar 1, 6:00 PM, Game 1");
  });
  it("one with nothing in it cannot be read, and says so to the page", async () => {
    await expect(readWhole("Read it", words("  \n", "season.txt", "text/plain"))).rejects.toThrow("nothing in it");
  });
});
