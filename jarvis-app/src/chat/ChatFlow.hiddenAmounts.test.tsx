// @vitest-environment jsdom
// HIDE AMOUNTS, in the conversation (fine:88; money/amountView.ts: "What he is asked to approve, and what he types, always say the number"). What he spent and what an account holds are
// his records, and are hidden with the rest; the number he has just typed is said back to him.
import { afterEach, describe, expect, it } from "vitest";
import { HIDDEN_AMOUNT, setAmountsHidden } from "../money/amountView";
import { open, s, say } from "./battery.test.kit";

afterEach(() => setAmountsHidden(false));

describe("with amounts hidden", () => {
  it("how the week went says how many, and not how much", async () => {
    await open("off", { seed: {} });
    expect(await say("how was my week")).toMatch(/Spent \$\d/);
    setAmountsHidden(true);
    const hidden = await say("how was my week");
    expect(hidden).toContain(`Spent ${HIDDEN_AMOUNT}`);
    expect(hidden).not.toMatch(/\$\d/);
  });
  it("money put in an account says what he typed, and never what the account would hold", async () => {
    await open("off", { seed: {} });
    setAmountsHidden(true);
    const said = await say("I put 200 in everyday");
    expect(said).toContain("$200");
    expect(said).not.toMatch(/1,?400/);
    expect((await s.tracker.load()).accounts[0]!.data.currentBalanceCents).toBe(120000);
  });
  it("what he logs is said back to him with its number", async () => {
    await open("off", { seed: {} });
    setAmountsHidden(true);
    expect(await say("spent 40 at Lowes")).toContain("$40");
  });
});
