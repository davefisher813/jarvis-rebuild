// @vitest-environment jsdom
// The picture he asked about stays with his line (box/owed.ts). It used to go up in one silent try.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UploadError, type FileStore } from "../files/FileStore";
import { keepFile } from "./keep";
import { holdOwed, owe, owes, payOwed, releaseOwed, settleOwed, storable } from "./owed";

const png = () => keepFile(new File([new Uint8Array([1, 2, 3])], "Van.png", { type: "image/png" }));
const shelf = (fail: () => Error | null) => {
  const paths: string[] = [];
  const upload = vi.fn(async (id: string, file: File, o?: { uniq?: string }) => {
    const bad = fail(), path = `u/${id}/${o?.uniq}-${file.name}`;
    paths.push(path);
    if (bad) throw bad;
    return { path, name: file.name, mime: file.type, bytes: file.size };
  });
  const remove = vi.fn(async () => {});
  return { store: { upload, remove } as unknown as FileStore, upload, remove, paths };
};
beforeEach(() => localStorage.clear());

describe("a picture owed to a line", () => {
  it("is still owed after a try that did not get through, and the next one goes to the same place", async () => {
    let bad: Error | null = new UploadError("no", true);
    const { store, paths } = shelf(() => bad), keepFiles = vi.fn(async () => true);
    owe("chat:d", "m1", [png()]);
    expect(await payOwed("chat:d", store, { keepFiles })).toBe(false);
    expect(owes("chat:d")).toBe(true);
    bad = null;
    expect(await payOwed("chat:d", store, { keepFiles })).toBe(true);
    expect(owes("chat:d")).toBe(false);
    expect(new Set(paths).size).toBe(1);
    expect(keepFiles).toHaveBeenCalledExactlyOnceWith("m1", [{ name: "Van.png", mime: "image/png", path: paths[0] }]);
  });

  it("waits for its line: one that is not saved yet does not lose the picture", async () => {
    const { store, upload } = shelf(() => null), keepFiles = vi.fn(async (): Promise<boolean | "gone"> => false);
    owe("chat:d", "m1", [png()]);
    await payOwed("chat:d", store, { keepFiles });
    await payOwed("chat:d", store, { keepFiles });
    expect(owes("chat:d")).toBe(true);
    keepFiles.mockResolvedValue(true);
    await payOwed("chat:d", store, { keepFiles });
    expect(owes("chat:d")).toBe(false);
    // What is up is up: waiting for the line never sends the picture again.
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it("one that is turned down is not tried for ever: the line keeps its name", async () => {
    const { store } = shelf(() => new UploadError("too big", false)), keepFiles = vi.fn(async () => true);
    owe("chat:d", "m1", [png()]);
    await payOwed("chat:d", store, { keepFiles });
    expect(keepFiles).toHaveBeenCalledWith("m1", [{ name: "Van.png", mime: "image/png" }]);
    expect(owes("chat:d")).toBe(false);
  });

  it("two asks at once are one run", async () => {
    const { store, upload } = shelf(() => null), keepFiles = vi.fn(async () => true);
    owe("chat:d", "m1", [png()]);
    await Promise.all([payOwed("chat:d", store, { keepFiles }), payOwed("chat:d", store, { keepFiles })]);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it("he deleted the line meanwhile: the picture does not stay behind in his storage", async () => {
    const { store, remove, paths } = shelf(() => null);
    owe("chat:d", "m1", [png()]);
    expect(await payOwed("chat:d", store, { keepFiles: async () => "gone" })).toBe(false);
    expect(remove).toHaveBeenCalledWith(paths);
    expect(owes("chat:d")).toBe(false);
  });

  it("a file being filed is left alone, and is owed nothing once it is filed; if the app closed first, it goes to its line", async () => {
    const { store, upload } = shelf(() => null), f = png(), g = png();
    holdOwed("m1");
    owe("chat:d", "m1", [f, g]);
    expect(owes("chat:d")).toBe(false);
    await payOwed("chat:d", store, { keepFiles: async () => true });
    expect(upload).not.toHaveBeenCalled();
    settleOwed("chat:d", "m1", f.id);
    releaseOwed("m1");
    await payOwed("chat:d", store, { keepFiles: async () => true });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(owes("chat:d")).toBe(false);
  });

  it("one conversation's stuck upload does not stand in another's way", async () => {
    owe("chat:a", "m1", [png()]); owe("chat:b", "m2", [png()]);
    void payOwed("chat:a", { upload: () => new Promise(() => {}) } as unknown as FileStore, { keepFiles: async () => true });
    const { store } = shelf(() => null);
    expect(await payOwed("chat:b", store, { keepFiles: async () => true })).toBe(true);
  });
});

describe("a file of words goes into his storage as plain words", () => {
  const as = (name: string, type: string) => { const [f, o] = storable(new File(["a,b"], name, { type })); return [f.name, f.type, o?.table ?? false]; };
  it("a table keeps its kind, any other is plain text, and a picture or a PDF is left alone", () => {
    expect(as("roster.csv", "text/csv")).toEqual(["roster.csv", "text/csv", true]);
    expect(as("notes.md", "text/markdown")).toEqual(["notes.md", "text/plain", true]);
    expect(as("data.json", "application/json")).toEqual(["data.json", "text/plain", true]);
    expect(as("log", "")).toEqual(["log", "", false]);
    expect(as("list.txt", "")).toEqual(["list.txt", "text/plain", true]);
    expect(as("Van.png", "image/png")).toEqual(["Van.png", "image/png", false]);
  });
});
