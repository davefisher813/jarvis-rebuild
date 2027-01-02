// @vitest-environment jsdom
// ONE PRIVATE ITEM, ONE TIME, in the conversation (fine:96; ai/sendOnce.ts). "Ask HAiGEN About This" on a record in an area he keeps private asks first, on the record's own sheet; his
// yes is for one send. What is held here is the other half: the AI is told of that one record and no other, the next line names nothing, what came of it never goes again, and an
// answer the app itself read out of a private area does not ride back to the AI with the conversation.
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { answerSendOnce, hostSendOnce, sendOnceOpen } from "../ai/sendOnce";
import { CategoriesService } from "../categories/CategoriesService";
import { rememberPrivateAreas } from "../categories/privateAreas";
import { askAbout, clearAbout } from "./aboutRecord";
import { answers, me, open, s, say, script, sent, smallAsks, tells, thread, wait } from "./battery.test.kit";

let leave: (() => void) | null = null;
afterEach(() => { leave?.(); leave = null; clearAbout(); rememberPrivateAreas([]); });
/** One area he keeps private, with two things in it. */
async function clinic() {
  await open("on", { seed: false });
  const areas = new CategoriesService(s.store!, me());
  await act(async () => { await areas.restore("clinic", { name: "Clinic", color: "blue", order: 0, private: true } as never); await areas.list(); });
  const knee = (await s.tasks.createTask("Book the knee scan", { category: "clinic", due: "2026-12-29" }))!;
  await s.tasks.createTask("Refill the blue bottle", { category: "clinic", due: "2026-12-30" });
  return { knee };
}
/** Everything the AI was handed on its latest turn. */
const handed = () => JSON.stringify(sent().at(-1));

describe("one record out of a private area, sent once", () => {
  it("the AI is told of that one and no other, and the next line names nothing", async () => {
    const { knee } = await clinic();
    await act(async () => { askAbout(me(), { kind: "task", id: knee, label: "Book the knee scan", once: true }); });
    script(answers("Ask for a morning slot, and bring the referral."));
    expect(await say("what should I have ready for this?")).toContain("bring the referral");
    expect(handed()).toContain("Book the knee scan");
    expect(handed()).not.toContain("blue bottle");
    expect(document.querySelector("[aria-label^='Stop Asking About']")).toBeNull();
    script(answers("Pasta keeps well."));
    await say("what is a good dinner for a crowd of hungry kids?");
    // His own words always go. What was said about the one he sent once does not.
    expect(handed()).toContain("what should I have ready for this?");
    expect(handed()).not.toContain("bring the referral");
    expect(handed()).not.toContain("knee scan");
  });
  it("an answer the app read out of it itself stays on the screen and does not go to the AI", async () => {
    await clinic();
    expect(await say("what's due Tuesday?")).toMatch(/knee scan/i);
    script(answers("Pasta keeps well."));
    await say("what is a good dinner for a crowd of hungry kids?");
    expect(handed()).toContain("what's due Tuesday?");
    expect(handed()).not.toMatch(/knee scan/i);
  });
});

describe("a draft to somebody in a private area", () => {
  const ask = async () => {
    await clinic();
    await act(async () => { await s.people.create({ name: "Dana Cole", email: "dana@example.com", categoryIds: ["clinic"] } as never); });
    leave = hostSendOnce();
    tells("Hi Dana, could we move it to six?");
    // Sent by hand, and not with `say`: that waits for an answer, and there is none until he has said yes or no.
    fireEvent.change(await screen.findByRole("textbox"), { target: { value: "draft an email to Dana asking to move it to six" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    for (let w = 0; w < 4000 && !sendOnceOpen(); w += 20) await wait(20);
    expect(sendOnceOpen()).toBe(true);
    expect(smallAsks()).toHaveLength(0);
  };
  it("no: nothing is asked of the AI, and the draft is his to write", async () => {
    await ask();
    await act(async () => { answerSendOnce(false); }); await wait(600);
    expect(thread()).toContain("Not Sent");
    expect(smallAsks()).toHaveLength(0);
  });
  it("yes: it is written, this once", async () => {
    await ask();
    await act(async () => { answerSendOnce(true); }); await wait(600);
    expect(thread()).toContain("could we move it to six?");
    expect(smallAsks()).toHaveLength(1);
  });
});
