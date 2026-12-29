// One word, however it ends (stems.ts).
import { describe, expect, it } from "vitest";
import { alike, soundsLike, stem, wordsIn } from "./stems";

describe("one word, however it ends", () => {
  it.each([["taking", "take"], ["lessons", "lesson"], ["ordered", "order"], ["batteries", "battery"], ["planning", "plan"], ["Marco's", "marco"], ["parties", "party"]])("%s is %s", (a, b) => { expect(stem(a.toLowerCase())).toBe(stem(b)); });
  it.each([["bus", "bu"], ["plans", "plant"], ["order", "border"]])("%s is not %s", (a, b) => { expect(stem(a)).not.toBe(stem(b)); });
  it("keeps a clock, a price and a date whole", () => { expect(wordsIn("Gas $54.20 at 6:30 on 1/5")).toEqual(["gas", "54.20", "at", "6:30", "on", "1/5"]); });
  it("takes a letter for a slip of the ear, and no more than that", () => {
    expect(alike("hanger", "hangar")).toBe(true);
    expect(alike("photo", "photographer")).toBe(true);
    expect(alike("owen", "eli")).toBe(false);
    expect(alike("kim", "tim")).toBe(false);
  });
  it.each([["carrigan", "kerrigan"], ["decklin", "declan"], ["catherine", "katherine"], ["phillips", "fillips"]])("%s is heard as %s", (a, b) => { expect(soundsLike(a, b)).toBe(true); });
  it.each([["tonic", "tanaka"], ["barn", "born"], ["marco", "murphy"], ["practice", "protest"], ["garden", "gordian"]])("%s is not heard as %s", (a, b) => { expect(soundsLike(a, b)).toBe(false); });
});
