// Who has what, and what he owes somebody that is a thing to do (commitments.ts, 2 January 2027).
import { describe, expect, it } from "vitest";
import { readCommitment } from "./commitments";

const say = (line: string) => { const c = readCommitment(line); return c ? `${c.side} ${c.who}: ${c.what}` : "-"; };
describe("who has what of whose", () => {
  it.each([["Marco has my clippers", "owed Marco: my clippers"], ["Kim still has my tape measure", "owed Kim: my tape measure"], ["Jesse borrowed my projector", "owed Jesse: my projector"], ["Marco never gave back my drill", "owed Marco: my drill"], ["Coach Dana took our cones", "owed Coach Dana: our cones"],
    ["I borrowed Kim's drill", "owe Kim: return Kim's drill"], ["I still have Marco's keys", "owe Marco: return Marco's keys"]])("%s", (line, want) => { expect(say(line)).toBe(want); });
  it.each(["Kim has my number", "Marco has my back", "Kim has my vote", "Jesse has my permission", "Kim has practice friday", "Marco has my full attention", "Kim took my advice and ran", "he has my clippers", "I have Kim at 5"])("nobody hands that back: %s", (line) => { expect(say(line)).toBe("-"); });
  it.each([["I owe Kim a call", "owe Kim: call Kim"], ["I owe Marco an email", "owe Marco: email Marco"], ["I owe Kim a thank you note", "owe Kim: thank Kim"], ["I owe Dana an apology", "owe Dana: apologize to Dana"]])("what he owes is a thing to do: %s", (line, want) => { expect(say(line)).toBe(want); });
  it("leaves money he owes as it was", () => { expect(say("I owe Marco $40")).toMatch(/^owe Marco: /); expect(say("I owe Marco $40")).toContain("40"); });
});
