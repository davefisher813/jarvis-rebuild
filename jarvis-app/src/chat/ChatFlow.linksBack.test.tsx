// @vitest-environment jsdom
// WHAT WAS TIED TO IT COMES BACK WITH IT (M050, 29 December 2026; data/trash.ts), when the delete or the putting back is said in the conversation. A contact deleted there stayed named on
// every task of theirs, and one put back from the Trash said nothing of the links it brought with it.
import { describe, expect, it } from "vitest";
import { drawn, open, s, say, tap, words } from "./battery.test.kit";

const last = () => words(drawn().at(-1)!);
async function kimWithTask() {
  await open("off", { seed: { plain: true } });
  const kim = (await s.people.list()).find((p) => p.data.name === "Kim Lee")!;
  const tape = (await s.tasks.createTask("Order the tape", { personId: kim.id }))!;
  return { kim: kim.id, tape };
}
const whose = async (id: string) => (await s.tasks.task(id))?.personId ?? null;

describe("a contact deleted in the conversation", () => {
  it("is taken off what names them, and Undo puts them back on it", async () => {
    const { kim, tape } = await kimWithTask();
    await say("delete Kim Lee from my contacts");
    await tap(/^Delete/);
    expect((await s.people.list()).some((p) => p.id === kim)).toBe(false);
    expect(await whose(tape)).toBeNull();
    await tap("Undo");
    expect((await s.people.list()).some((p) => p.id === kim)).toBe(true);
    expect(await whose(tape)).toBe(kim);
  });
  it("put back from the Trash, the receipt says what came back with them", async () => {
    const { kim, tape } = await kimWithTask();
    await say("delete Kim Lee from my contacts");
    await tap(/^Delete/);
    await say("bring back Kim Lee");
    expect((await s.people.list()).some((p) => p.id === kim)).toBe(true);
    expect(await whose(tape)).toBe(kim);
    expect(last()).toMatch(/Kim Lee.*1 Link Restored/);
  });
});
