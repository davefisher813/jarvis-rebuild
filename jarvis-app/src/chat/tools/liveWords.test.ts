import { describe, expect, it } from "vitest";
import type { Outcome } from "./dispatcher";
import { deadEnd } from "./deadEnds";
import { plainSoFar, readingOf, wordsSoFar, type LiveRead } from "./liveWords";
import { claimsDone, notDoneLine, screenClaims, tallyOf } from "./turnWords";

// WHAT MAY BE DRAWN OF AN ANSWER STILL ON ITS WAY (line 19 of his list of 26 December 2026). Every case is checked at EVERY length the answer passes through, a
// letter at a time, against the judgement the whole answer gets: whole sentences only, never one the saved answer will not have, and nothing at all of an
// answer that is going to be thrown away.
const out = (name: string, more: Partial<Outcome>): Outcome => ({ call: { id: "toolu_00000001", name, input: {} }, state: "ran", content: "", isError: false, refs: [], ...more }) as Outcome;
const looked = out("search_items", {}), read = out("get_activity", {}), waiting = out("update_task", { state: "proposed", proposalId: "p1" }), made = out("create_task", { state: "done", proposalId: "p2" });
const his: LiveRead = { change: false, own: true, needs: true, words: false, again: false }, asked: LiveRead = { ...his, own: false };
const at = (text: string, outcomes: Outcome[], r: LiveRead) => Array.from({ length: text.length + 1 }, (_, n) => wordsSoFar(text.slice(0, n), outcomes, r));

/** What is kept of the whole answer in the end, or null when it is thrown away and asked again (ChatFlow, askModel). */
function saved(text: string, outcomes: Outcome[], r: LiveRead): string | null {
  const cards = tallyOf(outcomes, () => undefined), { strict, report } = readingOf(outcomes, r.change), came = cards.opened > 0;
  if (deadEnd(text, { made: came, question: !r.own, needs: r.needs, words: r.words })) return null;
  const said = screenClaims(text, cards, strict);
  if (!r.own && !came && !report && said.screened) return null;
  if (report || !said.screened) return text.trim();
  const line = notDoneLine(cards);
  return line && said.text.endsWith(line) ? said.text.slice(0, said.text.length - line.length).trim() : said.text.trim();
}

const STANDS: [string, string, Outcome[], LiveRead][] = [
  ["a plain answer", "Practice is at five today. It runs until seven, and nothing else is on.\n\n- Bring the tee\n- Bring the balls", [looked], asked],
  ["a made change, said so", "I've added both to your calendar. The first starts at 10:30. Anything else?", [made], his],
  ["a card that waits: what claims it is done is left out, what points at it stays", "I've moved the plumber to Friday. It is on a card below for you. Nothing has been changed yet. He is free at nine.", [waiting], his],
  ["one made and one waiting", "I've added the milk. The plumber is still open. Tap the card to confirm it.", [made, waiting], his],
  ["a report of what was done", "I added Call the plumber yesterday. I also moved the dentist. That is all of it.", [read], asked],
  ["a number, a pause and a mark in the middle", "It weighs 3.5 pounds... or so? Yes! That is what the label says, at least.", [looked], asked],
  ["a thing he asked to have written, and an offer after it", "Warm up for ten minutes with dynamic stretches and long toss. Then thirty minutes of infield in four groups. Finish with fifteen minutes of base running and a team talk. Want me to save it? It would go in your notes.", [], { ...his, words: true }],
];
const GOES: [string, string, Outcome[], LiveRead][] = [
  ["a claim, to a question", "Here is what I found. I've moved the plumber to Friday. It is still open.", [looked], asked],
  ["a claim, to his own words", "Got it. I've added both to your calendar. See you there.", [], { ...his, change: true }],
  ["no way to do it", "Sounds like a full day. I don't have a way to add events directly, only tasks. I can save these as tasks.", [], his],
  ["an offer where the thing itself was asked for", "That is a full day for you. Want me to add those? Just say so.", [], his],
];

describe("the words of an answer still being written", () => {
  it.each(STANDS)("%s: only grows, a whole sentence at a time, and is the start of what is saved", (_name, text, outcomes, r) => {
    const end = saved(text, outcomes, r)!;
    expect(end).not.toBeNull();
    let before = "";
    for (const drawn of at(text, outcomes, r)) {
      expect(drawn.startsWith(before), `${JSON.stringify(before)} then ${JSON.stringify(drawn)}`).toBe(true);
      expect(end.startsWith(drawn), `${JSON.stringify(drawn)} is not in ${JSON.stringify(end)}`).toBe(true);
      before = drawn;
    }
    // All but the sentence it ends on was up before the end.
    expect(before.length).toBeGreaterThan(20);
    expect(before).not.toBe(end);
  });
  it.each(GOES)("%s: goes the moment it shows, and never comes back", (_name, text, outcomes, r) => {
    expect(saved(text, outcomes, r)).toBeNull();
    const all = at(text, outcomes, r), last = all.reduce((n, d, i) => (d ? i : n), -1);
    for (const drawn of all) expect(claimsDone(drawn) || /don't have a way|Want me to/.test(drawn), drawn).toBe(false);
    // From the first letter after the sentence that gave it away, nothing of it is up.
    expect(all.slice(last + 1).every((d) => !d)).toBe(true);
    expect(last).toBeLessThan(text.length - 1);
  });
  it("a sentence waits until it is whole, and an opening of a word or two waits for the one after it", () => {
    expect(wordsSoFar("The plumber is booked", [], asked)).toBe("");
    expect(wordsSoFar("The plumber is booked.", [], asked)).toBe("");
    expect(wordsSoFar("The plumber is booked. H", [], asked)).toBe("The plumber is booked.");
    expect(wordsSoFar("Got it. H", [], asked)).toBe("");
    expect(wordsSoFar("Got it. He comes Friday. B", [], asked)).toBe("Got it. He comes Friday.");
  });
  it("beside choices he is looking at, the question is not asked twice; beside a job his agents have, neither is where it went", () => {
    const choices = out("offer_choices", { talk: "asked" }), team = out("hand_off", { talk: "handed" });
    expect(wordsSoFar("You have two dentists saved. Which one did you mean? P", [choices], his)).toBe("You have two dentists saved.");
    expect(wordsSoFar("I've passed this to your team. The clinic opens at eight. A", [team], his)).toBe("The clinic opens at eight.");
  });
  it("told once what it missed, HAND OFF and another dead end are nothing to draw either", () => {
    for (const t of ["HAND OFF.\nX", "I can't book flights. Try the airline. X", "I've booked it for you both. See you. X"]) expect(wordsSoFar(t, [], { ...his, again: true }), t).toBe("");
    expect(wordsSoFar("The airline opens at eight. Call them then. X", [], { ...his, again: true })).toBe("The airline opens at eight. Call them then.");
  });
  it("the plain chat draws what it will save, unless it says there is no way", () => {
    expect(plainSoFar("I added Call the plumber yesterday. I also mov", { question: true, needs: true })).toBe("I added Call the plumber yesterday.");
    expect(plainSoFar("I don't have a way to add events. I can s", { question: false, needs: true })).toBe("");
  });
});

describe("how a turn's words are read", () => {
  it("strictly when something was to be changed, by its own calls or by his line", () => {
    expect(readingOf([], false)).toEqual({ strict: false, report: false });
    expect(readingOf([], true).strict).toBe(true);
    expect(readingOf([waiting], false)).toEqual({ strict: true, report: false });
  });
  it("as a report when all it did was read what was done, and never when it is about a change", () => {
    expect(readingOf([read], false).report).toBe(true);
    expect(readingOf([read], true).report).toBe(false);
    expect(readingOf([read, waiting], false).report).toBe(false);
  });
});
