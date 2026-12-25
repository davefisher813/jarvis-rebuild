// @vitest-environment jsdom
// The picture he asked about stays with his line (box/owed.ts). It used to go up in one silent try.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UploadError, type FileStore } from "../files/FileStore";
import { keepFile } from "./keep";
import { owe, owes, payOwed } from "./owed";

const png = () => keepFile(new File([new Uint8Array([1, 2, 3])], "Van.png", { type: "image/png" }));
const shelf = (fail: () => Error | null) => {
  const paths: string[] = [];
  const upload = vi.fn(async (id: string, file: File, o?: { uniq?: string }) => {
    const bad = fail(), path = `u/${id}/${o?.uniq}-${file.name}`;
    paths.push(path);
    if (bad) throw bad;
    return { path, name: file.name, mime: file.type, bytes: file.size };
  });
  return { store: { upload } as unknown as FileStore, upload, paths };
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
    const { store } = shelf(() => null), keepFiles = vi.fn(async () => false);
    owe("chat:d", "m1", [png()]);
    await payOwed("chat:d", store, { keepFiles });
    expect(owes("chat:d")).toBe(true);
    keepFiles.mockResolvedValue(true);
    await payOwed("chat:d", store, { keepFiles });
    expect(owes("chat:d")).toBe(false);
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
});
