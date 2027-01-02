// TURNED TO FACE THE ONE IT IS SAID TO (2 January 2027). "Can you let me know what you wants to eat?" was put in front of him to send.
import { describe, expect, it } from "vitest";
import { askedOf } from "./messageWords";

describe("what goes with you is not what goes with he", () => {
  it.each([
    ["what he wants to eat", "Can you let me know what you want to eat?"], ["where he is", "Can you let me know where you are?"], ["when she's free", "Can you let me know when you're free?"], ["if it works for him", "Can you let me know if it works for you?"],
    ["when she gets off work", "Can you let me know when you get off work?"], ["what she watches", "Can you let me know what you watch?"], ["when he goes home", "Can you let me know when you go home?"], ["if he still needs the van", "Can you let me know if you still need the van?"],
    ["what he has for friday", "Can you let me know what you have for friday?"], ["if he called the printer", "Can you let me know if you called the printer?"], ["if she doesn't want it", "Can you let me know if you don't want it?"], ["how he tries out", "Can you let me know how you try out?"],
    ["what they want", "Can you let me know what you want?"], ["if he was there", "Can you let me know if you were there?"],
  ])("%s", (said, out) => { expect(askedOf(said)).toBe(out); });
  // Somebody else in it stays who they are.
  it.each([["if he can come with her", /with her\?/i], ["if she called Marco", /called Marco\?/], ["when practice starts", /when practice starts\?/]])("%s", (said, re) => { expect(askedOf(said)).toMatch(re); });
});
