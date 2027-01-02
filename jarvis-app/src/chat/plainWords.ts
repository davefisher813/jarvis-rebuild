// WHAT HE SAID, IN PLAIN WORDS (27 December 2026; one place for the order of it, 28 December). Every reader in the conversation goes by plain words in the order
// people write them, and he types with his thumbs and talks to it. So his line is put into plain words once, before anything reads it, and each step does one
// thing: a new line he began is the stop it stands for (stops.ts), the marks the phone put in and he never said (phoneMarks.ts), what he says to it on the end (toThePoint.ts), his shorthand and his slips (spelled.ts),
// his people's names (finalMeaning.ts), a stop where he only took a breath (stops.ts), the talk around a thing (toThePoint.ts), what he says round the one that
// matters and the day he counts from another (roundIt.ts), the pauses he left out (pauses.ts), a thing said another way round
// (otherWay.ts), what he lands on when he changes his mind and the one plain way of saying it (finalMeaning.ts), and a birthday kept as a day (alsoHeard.ts).
//
// The order matters. "Move it to six please" has its hour on the end once "please" is gone; a name has to be a name before "marcos" can be Marco's; the talk
// has to be off before a line starts where it starts; and a change of mind needs its pauses. What he said stays in the conversation as he said it, and pasted
// words are never put through this. Pure.
import { bornOn } from "./alsoHeard";
import { finalMeaning, namesBig, plainly } from "./finalMeaning";
import { otherWay, rather } from "./otherWay";
import { paused } from "./pauses";
import { unmarked } from "./phoneMarks";
import { toldAlready } from "./records/sameAsk";
import { roundIt } from "./roundIt";
import { spelled } from "./spelled";
import { noStops, stopsAtLines } from "./stops";
import { noReason, tailOff, toThePoint } from "./toThePoint";

/** His line as he said it, spelled out, with his people's names as names: nothing left out of it yet (accounted.ts holds what is made of a line against this). */
export const spokenWords = (said: string, names: readonly string[] = []): string => noStops(namesBig(spelled(tailOff(unmarked(stopsAtLines(said), names))), names));

/** Spelled out, with the talk around it gone: what every early reader is given (a yes, an undo, a set, a line for his team). */
export const bareWords = (said: string, today: string, names: readonly string[] = []): string => toThePoint(spokenWords(said, names), today);

/** With what he took back gone, and nothing of it put another way: "dinner at six no wait seven" is dinner at seven. What is made of a line is held against this
 *  (certain.ts). */
export const meantWords = (said: string, today: string, names: readonly string[] = []): string => finalMeaning(rather(paused(noReason(roundIt(bareWords(said, today, names), today)))), today, names);

/** What is left of his line, in the letters he typed it in: for putting his own words in front of somebody. */
export const asTyped = (said: string, words: string): string => { const at = said.toLowerCase().indexOf(words.toLowerCase()); return at < 0 ? words : said.slice(at, at + words.length); };

/** All of it: what the line comes to, for the readers of things to do and things to find. */
export function plainWords(said: string, today: string, names: readonly string[]): string {
  const bare = roundIt(bareWords(said, today, names), today);
  // "I told you that already. Twice." is about what was just said, all of it.
  return toldAlready(bare.trim()) ? bare : bornOn(plainly(finalMeaning(otherWay(paused(bare)), today, names)), today);
}
