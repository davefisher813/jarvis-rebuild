// THE WORDS OF A CHANGE, AGAINST THE WORDS HE SAID (28 December 2026). Whoever finds the name for a thing says it a little differently: "that machine" is the
// Pitching Machine on his own list, "Karen" is Karen Whitlow, "I'm taking Junie to the eye doctor" is Take Junie to the Eye Doctor. A name is his when what
// carries it is: a word that only says what kind of thing it is ("lesson", "call"), a small word and a day are nobody's. What came out of a note, a mail or a
// page is not in here, so it is not his. Pure.
import { alike, stem, wordsIn } from "../stems";
import { everyNumber } from "./saidSo";

const SMALL = new Set(`a an and the to of for in on at by with my your his her their our me i you he she they it is are be been was were do does did this that these those from up out off as or if so not no new it's i'm i've we we're us him them
there there's which who what when where into onto about over under than then just also too some any all will would can could should has have had get gets got getting put s t d m re ve ll am pm vs via per`.split(/\s+/).map(stem));
const set = (s: string) => new Set(s.split(/\s+/).map(stem));
/** What kind of thing it is: said by whoever names it, and enough for him to point at one of his own ("my lesson", "the call"). */
const KINDS = set("lesson session practice training workout meeting meet appointment appt event game match call visit trip class clinic tournament show shift reservation booking pickup answer response information detail question payment town stay travel arrival flight dropoff checkup");
/** What is done with a thing, and when. In half of what he has, so it points at nothing. */
const DONE_WITH = set(`go take make work pick grab buy bring send give tell ask check see look find sign finish start text email write order pay return drop set talk follow reach confirm reply help hit handle sort review prep prepare plan need want
add task reminder remind note save list say user dave like prefer word news info number money cash paid cost thing stuff item one back due new
day date time today tonight tomorrow week month year morning afternoon evening night noon hour minute
monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december`);

export interface Words {
  /** What he said, one line of his after another. */
  said: string;
  /** What his own things are called: his tasks, his events, his people, where they are. Never a word of what is written in a note or a mail. */
  known?: readonly string[];
  /** What the two of them were just looking at, when he points back at it: its words are as good as said. */
  near?: readonly string[];
}
const parts = (s: string) => [...new Set(wordsIn(s).flatMap((w) => (/[:/-]/.test(w) ? w.split(/[:/-]/) : [w])).map(stem).filter((w) => w && !SMALL.has(w)))];
const numeric = (w: string) => /^\d/.test(w);
const COUNTED = /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|dozen|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|half|quarter)$/;
/** The words that carry a name. */
const carry = (s: string) => parts(s).filter((w) => !KINDS.has(w) && !DONE_WITH.has(w) && !numeric(w) && !COUNTED.test(w));

export function reader({ said, known = [], near = [] }: Words) {
  const mine = parts(said), numbers = everyNumber(said), has = (w: string) => mine.some((h) => alike(h, w));
  /** Things of his that he named in part, or by their number: the whole of such a name is his. */
  const theirs = [...near, ...known.filter((k) => carry(k).some(has) || [...everyNumber(k)].some((n) => n >= 10 && numbers.has(n)))];
  const more = new Set(theirs.flatMap(parts)), counts = new Set([...numbers, ...theirs.flatMap((k) => [...everyNumber(k)])]);
  const ok = (w: string) => has(w) || [...more].some((h) => alike(h, w));
  /** Is this name, or this sentence, made of what he said? One word in `of` may be somebody else's ("the certificate" is the Insurance Certificate), and no
   *  number may. */
  const his = (text: string, of = 3): boolean => {
    const need = carry(text), all = parts(text);
    // A day of the month is checked as a day, wherever a day is checked. "12U" is his when he said "12u".
    const bare = text.replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?\b/gi, " ").replace(/\b\d{1,2}(?::\d\d)?\s*(?:am|pm)\b/gi, " ")
      // "Game 1" and "Game 2" tell two of a kind apart, and nobody has to have said so.
      .replace(/\b(?:game|match|part|day|session|round)\s+[1-4]\b/gi, " ");
    if (wordsIn(bare).some((w) => /\d/.test(w) && !mine.includes(stem(w)) && !(w.match(/\d+(?:\.\d+)?/g) ?? []).every((n) => counts.has(Number(n))))) return false;
    if (!need.length) return all.length ? all.some((w) => ok(w) || (numeric(w) && counts.has(Number(w)))) : false;
    return need.filter(ok).length >= need.length - Math.floor(need.length / of);
  };
  /** Did he name this thing of his? One word of it is enough, or its number: which of two it was is what the receipt says. */
  const names = (title: string): boolean => {
    const all = parts(title).filter((w) => !COUNTED.test(w)), tells = all.filter((w) => !DONE_WITH.has(w));
    return (tells.length ? tells : all).some((w) => (numeric(w) ? w.length > 1 && mine.includes(w) : w.length > 2 && has(w))) || [...everyNumber(title)].some((n) => n >= 10 && numbers.has(n));
  };
  return { his, names };
}
export type Reader = ReturnType<typeof reader>;
